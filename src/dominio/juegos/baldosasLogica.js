// Lógica pura de «Baldosas gigantes» (sin React ni DOM): se prueba con node:test.
//
// Las respuestas son baldosas grandes en la pantalla. Con cámara, el estudiante pasa la MANO ABIERTA sobre la baldosa
// que cree correcta y CIERRA LA MANO (puño) para elegirla (el gesto está en dominio/camara/eleccionMano.js); sin
// cámara, la toca. Pensado para el proyector: sirve para un jugador (3 vidas) o para dos equipos por turnos.
// Usa el formato `rondas` (pregunta, opciones, correcta), así que sirve para cualquier materia y grado.

import { armarPartida, problemasEscalada, rondasDe } from './escaladaLogica.js';

export { armarPartida, rondasDe };
export const VIDAS_BALDOSAS = 3;
export const SEG_REFERENCIA = 12;
export const EQUIPOS = ['Equipo azul', 'Equipo naranja'];

/** 1 jugador (por defecto) o 2 equipos por turnos. */
export const equiposDe = (actividad = {}) => (String(actividad.equipos) === '2' ? 2 : 1);

export const problemasBaldosas = (actividad = {}) => problemasEscalada(actividad);

/** Equipo que juega la pregunta `indice` (empieza el 0 y se alternan). */
export const equipoDeTurno = (indice, equipos = 2) => (equipos > 1 ? indice % equipos : 0);

/** Resultado de una partida por equipos: índice del ganador o -1 si empatan. */
export function ganadorEquipos(puntos) {
  const max = Math.max(...puntos);
  const lideres = puntos.map((p, i) => (p === max ? i : -1)).filter((i) => i >= 0);
  return lideres.length === 1 ? lideres[0] : -1;
}
