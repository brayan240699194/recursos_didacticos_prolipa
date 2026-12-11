// Lógica pura de «Escalada del conocimiento» (sin React ni DOM): se prueba con node:test.
//
// Un escalador sube una montaña, un tramo por cada respuesta correcta. Con cámara, el niño elige la respuesta
// pasando la mano abierta sobre ella y cerrando el puño (dominio/camara/eleccionMano.js); sin cámara, la toca.
// Una respuesta equivocada es un resbalón: quita una vida y esa opción se descarta.
// Usa el formato `rondas` (pregunta, opciones, correcta), así que sirve para cualquier materia y grado.

import { mezclar } from '../comun/utilidades.js';

export const VIDAS_ESCALADA = 3;
export const RONDAS_MIN_ESCALADA = 3;
export const TRAMOS_MAX = 10; // preguntas por partida
export const SEG_REFERENCIA = 10; // responder antes de esto da bonus por rapidez

/** Rondas válidas de la actividad (acepta `preguntas` como alias): 2 a 4 opciones y una correcta. */
export function rondasDe(actividad = {}) {
  const lista = actividad.rondas || actividad.preguntas || [];
  return lista.filter(
    (r) =>
      r &&
      typeof r.pregunta === 'string' &&
      r.pregunta.trim() &&
      Array.isArray(r.opciones) &&
      r.opciones.length >= 2 &&
      r.opciones.length <= 4 &&
      r.opciones.every((o) => String(o ?? '').trim()) &&
      Number.isInteger(r.correcta) &&
      r.correcta >= 0 &&
      r.correcta < r.opciones.length,
  );
}

/** Problemas de datos para el docente (lista vacía = OK). */
export function problemasEscalada(actividad = {}) {
  const total = (actividad.rondas || actividad.preguntas || []).length;
  const buenas = rondasDe(actividad).length;
  if (buenas < RONDAS_MIN_ESCALADA) return [`escribe al menos ${RONDAS_MIN_ESCALADA} preguntas completas (2 a 4 respuestas y una correcta)`];
  if (buenas < total) return [`hay ${total - buenas} pregunta(s) incompletas: se ignorarán`];
  return [];
}

/** Partida: preguntas mezcladas (máx. TRAMOS_MAX) y con las respuestas en otro orden cada vez. */
export function armarPartida(actividad = {}, aleatorio = Math.random) {
  return mezclar(rondasDe(actividad), aleatorio)
    .slice(0, TRAMOS_MAX)
    .map((r) => {
      const orden = mezclar(r.opciones.map((_, i) => i), aleatorio);
      return {
        pregunta: r.pregunta.trim(),
        opciones: orden.map((i) => String(r.opciones[i])),
        correcta: orden.indexOf(r.correcta),
        explicacion: typeof r.explicacion === 'string' ? r.explicacion : '',
      };
    });
}

/** Respuesta correcta: sube un tramo (la racha y los puntos los calcula `puntosAcierto` de dominio/camara). */
export const subir = (altura, tramos) => Math.min(tramos, altura + 1);

/** Resbalón: pierde una vida y la racha; la partida termina sin vidas. */
export function resbalar({ vidas }) {
  const v = Math.max(0, vidas - 1);
  return { vidas: v, racha: 0, termina: v === 0 };
}
