// Kart de respuestas — lógica pura, sin DOM (fácil de probar).
// Reutiliza la perspectiva y los carriles del runner; aquí solo va lo propio del kart:
// olas de ítems (una o dos filas por ronda), cómo se resuelve cada fila y las reglas de castigo.

import { CARRILES, repartirCarriles } from './runner.js';

export const SEP_FILA = 0.62; // distancia (en z) entre la 1.ª y la 2.ª fila de una ola
export const INICIO_FILAS = 1.25; // la 1.ª fila sale del horizonte un poco después de empezar (deja leer)
export const MONEDAS_OLA = 4;
export const SEP_MONEDA = 0.08;
export const INICIO_MONEDAS = 0.5; // las monedas llegan antes que los ítems

const mezclarCon = (arr, rng) => {
  const a = [...arr];
  for (let k = a.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [a[k], a[j]] = [a[j], a[k]];
  }
  return a;
};

/**
 * Normaliza los datos de la actividad: acepta `rondas` o `preguntas`, descarta rondas sin
 * pregunta o con menos de 2 opciones, recorta a 4 opciones y admite `correcta` como índice o como texto.
 */
export function normalizarRondas(actividad = {}) {
  const lista = Array.isArray(actividad.rondas) ? actividad.rondas : Array.isArray(actividad.preguntas) ? actividad.preguntas : [];
  return lista
    .filter((r) => r && String(r.pregunta ?? '').trim() && Array.isArray(r.opciones) && r.opciones.length >= 2)
    .map((r) => {
      const opciones = r.opciones.slice(0, 4).map((o) => String(o));
      let correcta = typeof r.correcta === 'string' && !/^\d+$/.test(r.correcta) ? opciones.indexOf(r.correcta) : Number(r.correcta);
      if (!Number.isInteger(correcta) || correcta < 0 || correcta >= opciones.length) correcta = 0;
      return { pregunta: String(r.pregunta).trim(), opciones, correcta, explicacion: r.explicacion ? String(r.explicacion) : '' };
    });
}

/**
 * Arma la ola de una ronda: lista de filas, cada una con 3 casillas (una por carril):
 *   { tipo: 'opcion', indice } · { tipo: 'cono' } · { tipo: 'libre' }
 * - 2 o 3 opciones → una fila (con 2 opciones el carril sobrante lleva un cono).
 * - 4 opciones → dos filas: la que trae la correcta (correcta + 1 incorrecta + cono) y otra para
 *   esquivar (2 incorrectas + un carril libre). El orden de las filas es al azar.
 * Siempre hay un camino sin errores: ninguna fila tiene 3 respuestas incorrectas.
 */
export function planificarOla(nOpciones, correcta, rng = Math.random) {
  const conv = (it) => (it.tipo === 'valla' ? { tipo: 'cono' } : it);
  if (nOpciones <= CARRILES) return [repartirCarriles(nOpciones, correcta, rng).map(conv)];
  const incorrectas = mezclarCon(
    Array.from({ length: nOpciones }, (_, k) => k).filter((k) => k !== correcta),
    rng,
  );
  const filaCorrecta = mezclarCon([{ tipo: 'opcion', indice: correcta }, { tipo: 'opcion', indice: incorrectas[0] }, { tipo: 'cono' }], rng);
  const filaEsquivar = mezclarCon([...incorrectas.slice(1, 3).map((indice) => ({ tipo: 'opcion', indice })), { tipo: 'libre' }], rng);
  return rng() < 0.5 ? [filaCorrecta, filaEsquivar] : [filaEsquivar, filaCorrecta];
}

export const filaTieneCorrecta = (fila, correcta) => fila.some((it) => it.tipo === 'opcion' && it.indice === correcta);

/**
 * Qué pasa cuando el kart cruza una fila por `carril`:
 *   'acierto'  recogió la respuesta correcta
 *   'error'    recogió una respuesta incorrecta
 *   'cono'     chocó el cono de la fila que traía la correcta (no recogió nada)
 *   'pasada'   la fila con la correcta pasó sin recoger nada
 *   'sigue'    esquivó una fila sin la correcta: sigue la ola
 */
export function resolverFila(fila, carril, correcta) {
  const it = fila[carril];
  if (it?.tipo === 'opcion') return it.indice === correcta ? 'acierto' : 'error';
  if (!filaTieneCorrecta(fila, correcta)) return 'sigue';
  return it?.tipo === 'cono' ? 'cono' : 'pasada';
}

/**
 * Regla de «se te pasó» (decisión pedagógica): la 1.ª vez en una ronda no quita vida
 * (un niño de 1.º puede estar leyendo todavía); desde la 2.ª sí, para que no se quede quieto.
 * `pasadas` = cuántas van en esta ronda, contando la actual.
 */
export const pasadaQuitaVida = (pasadas) => pasadas >= 2;

/** Posiciones (distancia en la pista) de las filas y de las monedas de una ola. */
export function trazarOla(nFilas, { conMonedas = true } = {}) {
  return {
    filas: Array.from({ length: nFilas }, (_, k) => INICIO_FILAS + k * SEP_FILA),
    monedas: conMonedas ? Array.from({ length: MONEDAS_OLA }, (_, k) => INICIO_MONEDAS + k * SEP_MONEDA) : [],
  };
}

/** Carril de la fila de monedas: distinto del actual cuando se puede (invita a moverse). */
export function carrilMonedas(actual, rng = Math.random) {
  const otros = Array.from({ length: CARRILES }, (_, k) => k).filter((c) => c !== actual);
  return otros[Math.floor(rng() * otros.length)];
}

/** Distancia desde la que debe reaparecer la fila `k` (justo en el horizonte) tras «se te pasó». */
export const distanciaParaRepetir = (posFila) => Math.max(0, posFila - 1);
