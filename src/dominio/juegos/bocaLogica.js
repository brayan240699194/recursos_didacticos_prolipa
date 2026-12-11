// «Come la respuesta» — lógica pura (sin DOM): rondas, burbujas en el escenario y lectura de la boca
// a partir de la malla del rostro de MediaPipe FaceLandmarker (478 puntos + blendshapes).
//
// Puntos usados (coordenadas 0..1 de la imagen SIN espejar): 13 labio superior (centro), 14 labio inferior
// (centro), 10 frente y 152 mentón (para medir la apertura si no hay blendshapes).
// El escenario se ve espejado: x en pantalla = 1 − x de la imagen.

import { limitar, mezclar } from '../comun/utilidades.js';
import { normalizarRondas } from './kartLogica.js';

export const VIDAS_BOCA = 3;
export const SEGUNDOS_BOCA = 20; // por ronda
export const ABRE_BOCA = 0.45; // jawOpen para «abrir» (comer)
export const CIERRA_BOCA = 0.25; // jawOpen para volver a «cerrada» (histéresis: no come dos veces seguidas)
export const ZONA_BOCA = 0.6; // la boca se mueve en el 60 % central de la imagen; se amplía a todo el escenario
// Medio ancho y medio alto de una burbuja, en fracciones del escenario (4:3; burbuja de 30 × 16 cqw).
export const RADIO_X = 0.16;
export const RADIO_Y = 0.13;

/**
 * Rondas listas para jugar: pregunta + opciones mezcladas, cada una con su marca de correcta.
 * @returns {{ pregunta: string, opciones: { texto: string, correcta: boolean }[], explicacion: string }[]}
 */
export function rondasBoca(actividad = {}, aleatorio = Math.random) {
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
export function problemasBoca(actividad = {}) {
  return normalizarRondas(actividad).length ? [] : ['escribe al menos una pregunta con 2 respuestas'];
}

// Lugares de las burbujas (centro, fracciones del escenario) según cuántas haya. Separados de sobra.
const LUGARES = {
  2: [
    [0.22, 0.45],
    [0.78, 0.45],
  ],
  3: [
    [0.22, 0.3],
    [0.78, 0.3],
    [0.5, 0.72],
  ],
  4: [
    [0.22, 0.3],
    [0.78, 0.3],
    [0.22, 0.72],
    [0.78, 0.72],
  ],
};

/** Centros de `n` burbujas (2–4) con un pequeño desvío al azar; nunca se solapan. */
export function posicionesBurbujas(n, aleatorio = Math.random) {
  const base = LUGARES[limitar(Math.round(n) || 2, 2, 4)];
  const desvio = () => (aleatorio() * 2 - 1) * 0.03;
  return base.map(([x, y]) => ({ x: limitar(x + desvio(), 0.18, 0.82), y: limitar(y + desvio(), 0.16, 0.84) }));
}

/** Índice de la burbuja activa bajo el punto (x, y) — la más cercana dentro de su elipse — o -1. */
export function burbujaBajo(x, y, burbujas, rx = RADIO_X, ry = RADIO_Y) {
  let mejor = -1;
  let dist = Infinity;
  burbujas.forEach((b, k) => {
    if (!b || b.activa === false) return;
    const d = ((x - b.x) / rx) ** 2 + ((y - b.y) / ry) ** 2;
    if (d <= 1 && d < dist) {
      mejor = k;
      dist = d;
    }
  });
  return mejor;
}

/** Centro de la boca en el escenario (0..1, espejado y ampliado desde la zona central), o null. */
export function bocaEnEscena(puntos, zona = ZONA_BOCA) {
  const a = puntos?.[13];
  const b = puntos?.[14];
  if (!a || !b) return null;
  const desde = 0.5 - zona / 2;
  const ampliar = (v) => limitar((v - desde) / zona, 0, 1);
  return { x: ampliar(1 - (a.x + b.x) / 2), y: ampliar((a.y + b.y) / 2) };
}

/**
 * Apertura de la boca (0..1): el blendshape jawOpen si existe; si no, la distancia entre labios
 * respecto del alto de la cara (boca bien abierta ≈ 0,12 del alto → 0,6).
 */
export function aperturaDe(gestos, puntos) {
  if (gestos && Number.isFinite(gestos.jawOpen)) return limitar(gestos.jawOpen, 0, 1);
  const [a, b, frente, menton] = [puntos?.[13], puntos?.[14], puntos?.[10], puntos?.[152]];
  if (!a || !b || !frente || !menton) return 0;
  const alto = Math.hypot(menton.x - frente.x, menton.y - frente.y);
  if (alto < 0.01) return 0;
  return limitar((Math.hypot(b.x - a.x, b.y - a.y) / alto) * 5, 0, 1);
}

/** Estado del lector de la boca (uno por partida). */
export const crearLectorBoca = () => ({ abierta: false });

/**
 * Procesa una lectura de la apertura (0..1). Modifica `lector`.
 * @returns {{ abierta: boolean, recienAbierta: boolean }}  recienAbierta: se abrió en esta lectura (= un mordisco).
 */
export function leerBoca(lector, apertura) {
  const v = Number.isFinite(apertura) ? apertura : 0;
  if (!lector.abierta && v >= ABRE_BOCA) {
    lector.abierta = true;
    return { abierta: true, recienAbierta: true };
  }
  if (lector.abierta && v <= CIERRA_BOCA) lector.abierta = false;
  return { abierta: lector.abierta, recienAbierta: false };
}
