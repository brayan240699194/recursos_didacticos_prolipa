// Elegir con la mano: «mano abierta sobre la opción y puño para elegirla» (funciones puras: se prueban en
// tests/eleccionMano.test.mjs). Lo usan los juegos con respuestas en fila para el proyector (Escalada del
// conocimiento y Baldosas gigantes). Los puntos de la mano son los 21 de MediaPipe HandLandmarker.
//
// Gesto: mano abierta un instante sobre una opción («armada», se resalta) y luego puño. Un puño sin haber abierto
// antes no elige nada, y cerrar la mano pasa por gestos intermedios, por eso hay un tiempo de gracia.

import { limitar } from '../comun/utilidades.js';
import { estadoDedos } from '../senas/handShape.js';

export const ABIERTA_MIN_MS = 250; // mano abierta sobre la misma opción antes de poder elegir
export const PUNO_MIN_MS = 90; // puño sostenido (descarta un cuadro dudoso de la cámara)
export const GRACIA_MS = 450; // gestos intermedios o mano perdida un instante: no se desarma de inmediato

const ZONA = 0.7; // solo se usa el 70 % central de la cámara: no hay que estirar el brazo hasta los bordes
const MARGEN = (1 - ZONA) / 2;
const zona = (v) => limitar((v - MARGEN) / ZONA, 0, 1);
const PALMA = [0, 5, 9, 13, 17]; // muñeca y base de los dedos: el centro de la palma casi no se mueve al cerrar la mano

/** Qué opción señala una posición horizontal (0 → 1) cuando hay `n` opciones en fila. */
export const agarreDe = (x, n) => Math.min(n - 1, Math.max(0, Math.floor(x * n)));

/**
 * Centro de la palma en pantalla ESPEJADA (la mano derecha se mueve a la derecha), 0 → 1 en el 70 % central de la
 * cámara. Se usa la palma y no la punta del índice porque la punta se mueve mucho al cerrar la mano.
 */
export function posicionMano(lm) {
  if (!Array.isArray(lm) || lm.length < 21) return null;
  const pts = PALMA.map((i) => lm[i]);
  const x = pts.reduce((a, p) => a + p.x, 0) / pts.length;
  const y = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  return { x: zona(1 - x), y: zona(y) };
}

/** 'abierta' (los 4 dedos extendidos), 'puno' (los 4 doblados) u 'otro'. El pulgar no cuenta: es el menos fiable. */
export function gestoMano(lm) {
  const e = estadoDedos(lm);
  if (!e) return 'otro';
  const dedos = e.indice + e.medio + e.anular + e.menique;
  return dedos === 4 ? 'abierta' : dedos === 0 ? 'puno' : 'otro';
}

/** Suavizado exponencial de la posición (quita el temblor de la detección). */
export const suavizar = (previa, nueva, alfa = 0.35) => (previa == null ? nueva : previa + (nueva - previa) * alfa);

/**
 * Opción bajo la mano, con histéresis: si ya estás sobre una, no la sueltas hasta pasar `margen` de su borde
 * (así no parpadea cuando la mano está justo en la línea entre dos opciones).
 */
export function baldosaConHisteresis(x, n, actual = null, margen = 0.04) {
  if (actual != null && actual < n) {
    const ini = actual / n - margen;
    const fin = (actual + 1) / n + margen;
    if (x >= ini && x <= fin) return actual;
  }
  return agarreDe(x, n);
}

export const PUNO_INICIAL = { abiertaMs: 0, indice: null, armado: false, punoMs: 0, fueraMs: 0, listo: false, elegida: null };

/**
 * Máquina del gesto «abrir y cerrar». `entrada` = { gesto: 'abierta'|'puno'|'otro'|null (null = no se ve la mano),
 * indice: opción bajo la mano o null }, `dt` = ms desde el cuadro anterior.
 *  - Mano abierta sobre la MISMA opción ≥ ABIERTA_MIN_MS → «armado» (la opción se resalta: ya se puede cerrar).
 *  - Puño estando armado ≥ PUNO_MIN_MS → `listo` con la opción donde estaba la mano abierta.
 *  - Un puño sin haber abierto antes no elige nada (así no se elige al bajar la mano cerrada).
 *  - Otros gestos o perder la mano desarman tras GRACIA_MS.
 */
export function avanzarPuno(est = PUNO_INICIAL, { gesto, indice }, dt) {
  const d = Math.max(0, dt);
  if (gesto === 'abierta' && indice != null) {
    const abiertaMs = est.indice === indice ? est.abiertaMs + d : d; // cambiar de opción reinicia
    return { ...PUNO_INICIAL, abiertaMs, indice, armado: abiertaMs >= ABIERTA_MIN_MS };
  }
  if (gesto === 'puno') {
    if (!est.armado) return { ...PUNO_INICIAL };
    const punoMs = est.punoMs + d;
    if (punoMs >= PUNO_MIN_MS) return { ...PUNO_INICIAL, listo: true, elegida: est.indice };
    return { ...est, punoMs, fueraMs: 0, listo: false, elegida: null };
  }
  const fueraMs = est.fueraMs + d;
  if (fueraMs > GRACIA_MS) return { ...PUNO_INICIAL };
  return { ...est, punoMs: 0, fueraMs, listo: false, elegida: null };
}
