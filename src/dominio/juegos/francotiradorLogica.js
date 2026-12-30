// «Francotirador de respuestas» — lógica pura (sin DOM): rondas, trayectorias de las dianas (carteles de
// madera con la respuesta) que se deslizan por rieles o asoman detrás de cajas, vaivén («respiración») de la
// mira y qué diana hay bajo un punto. Coordenadas del mundo SVG: ancho 400, alto 300 (o más alto en un celular
// en vertical). El tiempo `t` va en segundos.

import { limitar, mezclar } from '../comun/utilidades.js';
import { normalizarRondas } from './kartLogica.js';

export const VIDAS_FRANCO = 3;
export const SEGUNDOS_FRANCO = 20; // por ronda
export const ZOOM_MIRA = 1.8; // aumento de la lente
export const RADIO_MIRA = 46; // radio de la lente (unidades del mundo)
export const ANCHO_DIANA = 132;
export const ALTO_DIANA = 48;
export const VISIBLE_MIN = 0.55; // una diana que asoma solo se puede acertar si se ve al menos esta fracción
export const MUNDO = { ancho: 400, alto: 300 };
/**
 * Campo de tiro para un área de pantalla con proporción `ratio` = ancho / alto:
 * - ancha (ratio ≥ 1,2): alto 300 y más ancho (hasta 700), así los carteles recorren más campo;
 * - alta o casi cuadrada: ancho 400 y más alto (300–600), con más rieles a lo alto.
 * Lo que sobre lo rellena el decorado, que se dibuja más allá del campo.
 */
export function mundoFranco(ratio) {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : MUNDO.ancho / MUNDO.alto;
  if (r >= 1.2) return { ancho: Math.round(limitar(MUNDO.alto * r, MUNDO.ancho, 700) / 2) * 2, alto: MUNDO.alto };
  return { ancho: MUNDO.ancho, alto: Math.round(limitar(MUNDO.ancho / r, MUNDO.alto, 600) / 2) * 2 };
}
const BORDE = 10; // margen lateral de los rieles
const CIELO = 46; // franja de arriba sin rieles (y en el mundo vertical, más)

/**
 * Rondas listas para jugar: las opciones mezcladas, cada una con `correcta`.
 * @returns {{ pregunta: string, opciones: { texto: string, correcta: boolean }[], explicacion: string }[]}
 */
export function rondasFrancotirador(actividad = {}, aleatorio = Math.random) {
  return normalizarRondas(actividad).map((r) => ({
    pregunta: r.pregunta,
    opciones: mezclar(
      r.opciones.map((texto, k) => ({ texto, correcta: k === r.correcta })),
      aleatorio,
    ),
    explicacion: r.explicacion,
  }));
}

/** Problemas de los datos (lista vacía = bien). */
export function problemasFrancotirador(actividad = {}) {
  return normalizarRondas(actividad).length ? [] : ['escribe al menos una pregunta con 2 a 4 respuestas'];
}

/** Alturas (y del centro) de los rieles: uno por diana, repartidos sin que los carteles se toquen. */
export function alturasRieles(n, mundo = MUNDO) {
  const k = limitar(Math.round(n) || 2, 1, 4);
  const arriba = mundo.alto > MUNDO.alto ? CIELO + 40 : CIELO;
  const abajo = mundo.alto - 34 - ALTO_DIANA / 2;
  const desde = arriba + ALTO_DIANA / 2;
  if (k === 1) return [(desde + abajo) / 2];
  return Array.from({ length: k }, (_, i) => desde + (i * (abajo - desde)) / (k - 1));
}

/**
 * Plan de las dianas de una ronda (una por opción, cada una en su riel: nunca se solapan).
 * tipo 'riel': se desliza de lado a lado; tipo 'asoma': está quieta y sube y baja detrás de una caja.
 * `nivel` (0, 1, 2…) acelera un poco las dianas en las rondas siguientes.
 */
export function planDianas(n, { mundo = MUNDO, nivel = 0, aleatorio = Math.random } = {}) {
  const ys = mezclar(alturasRieles(n, mundo), aleatorio);
  const minX = BORDE + ANCHO_DIANA / 2;
  const maxX = mundo.ancho - BORDE - ANCHO_DIANA / 2;
  const centro = (minX + maxX) / 2;
  const rapidez = 1 + Math.min(nivel, 6) * 0.08;
  // Como mucho una diana que asoma por ronda (solo con 3 o más opciones): la del riel de más abajo, que se
  // esconde detrás de una caja puesta en el suelo (así la caja nunca tapa otro riel). Las demás se deslizan.
  const asoma = n >= 3 && aleatorio() < 0.75 ? ys.indexOf(Math.max(...ys)) : -1;
  return ys.map((y, k) => {
    if (k === asoma) {
      return { tipo: 'asoma', y, x: minX + aleatorio() * (maxX - minX), periodo: 3.2 / rapidez, fase: aleatorio() * Math.PI * 2 };
    }
    return {
      tipo: 'riel',
      y,
      x: centro,
      amplitud: (maxX - minX) / 2,
      velocidad: (0.55 + aleatorio() * 0.35) * rapidez * (aleatorio() < 0.5 ? -1 : 1), // rad/s
      fase: aleatorio() * Math.PI * 2,
    };
  });
}

/**
 * Posición de una diana en el instante `t` (s): { x, y, visible: 0..1, giro }.
 * `caida` = instante en que la tumbaron (diana incorrecta): cae y gira hasta salir de la escena.
 */
export function posicionDiana(d, t, caida = null) {
  let x = d.x;
  let y = d.y;
  let visible = 1;
  if (d.tipo === 'riel') x = d.x + d.amplitud * Math.sin(d.velocidad * t + d.fase);
  else {
    // Asoma (sube), se queda un rato arriba y se esconde: 0 = escondida, 1 = toda a la vista.
    const s = Math.sin((2 * Math.PI * t) / d.periodo + d.fase);
    visible = limitar(0.5 + s * 0.9, 0, 1);
    y = d.y + (1 - visible) * ALTO_DIANA;
  }
  if (caida != null && t >= caida) {
    const dt = t - caida;
    return { x, y: y + 260 * dt * dt, visible, giro: Math.min(80, dt * 160) };
  }
  return { x, y, visible, giro: 0 };
}

export const FALLOS_PARA_AYUDA = 2; // fallos de una pregunta tras los que el vaivén baja más y la correcta se resalta

/**
 * Cuánto del vaivén normal queda (0..1): baja mucho cuando la mira está sobre un cartel (se puede apuntar con calma) y baja más
 * tras `FALLOS_PARA_AYUDA` fallos en la pregunta. Con «reducir movimiento» nunca pasa de 0,3.
 */
export function fuerzaVaiven({ sobreCartel = false, fallos = 0, quieto = false } = {}) {
  let f = fallos >= FALLOS_PARA_AYUDA ? 0.5 : 1;
  if (sobreCartel) f *= 0.4;
  return quieto ? Math.min(f, 0.3) : f;
}

/** ¿Se resalta la respuesta correcta con un pulso de luz? Tras el segundo fallo de la pregunta. */
export const resaltarCorrecta = (fallos) => fallos >= FALLOS_PARA_AYUDA;

/** Vaivén de la mira (respiración): un leve movimiento en forma de ocho, en unidades del mundo. */
export function vaivenMira(t, fuerza = 1) {
  return { dx: fuerza * 3.4 * Math.sin(t * 1.3), dy: fuerza * 2.6 * Math.sin(t * 2.1 + 1) };
}

/**
 * Índice de la diana bajo el punto (x, y) en el instante `t`, o -1. No cuentan las tumbadas (`fuera`),
 * ni las que asoman sin verse lo suficiente. Si dos coinciden, gana la de más abajo (está delante).
 */
export function dianaBajo(x, y, dianas, t, fuera = new Set(), margen = 4) {
  let mejor = -1;
  let mejorY = -Infinity;
  dianas.forEach((d, k) => {
    if (fuera.has(k)) return;
    const p = posicionDiana(d, t);
    if (d.tipo === 'asoma' && p.visible < VISIBLE_MIN) return;
    // En las que asoman, solo cuenta la parte que se ve (la caja tapa lo de abajo).
    const tope = p.y - ALTO_DIANA / 2 - margen;
    const base = d.tipo === 'asoma' ? d.y + ALTO_DIANA / 2 + margen : p.y + ALTO_DIANA / 2 + margen;
    if (Math.abs(x - p.x) <= ANCHO_DIANA / 2 + margen && y >= tope && y <= base && p.y > mejorY) {
      mejor = k;
      mejorY = p.y;
    }
  });
  return mejor;
}

/** Resultado de un disparo: 'acierto' (diana correcta), 'error' (incorrecta) o 'aire' (no dio en ninguna). */
export function impacto(ronda, indice) {
  if (indice < 0 || !ronda?.opciones?.[indice]) return 'aire';
  return ronda.opciones[indice].correcta ? 'acierto' : 'error';
}

/** Mueve la mira hacia el objetivo con suavidad y la mantiene dentro del mundo. */
export function moverMira(mira, objetivo, dt, mundo = MUNDO, tau = 0.06) {
  const a = 1 - Math.exp(-Math.max(0, dt) / tau);
  return {
    x: limitar(mira.x + (objetivo.x - mira.x) * a, 0, mundo.ancho),
    y: limitar(mira.y + (objetivo.y - mira.y) * a, 0, mundo.alto),
  };
}
