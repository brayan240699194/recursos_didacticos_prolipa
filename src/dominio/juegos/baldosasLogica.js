// Lógica pura de «Baldosas gigantes» (sin React ni DOM): se prueba con node:test.
//
// Las respuestas son baldosas grandes en la pantalla. Con cámara, el estudiante pasa la MANO ABIERTA sobre la baldosa
// que cree correcta y CIERRA LA MANO (puño) para elegirla (el gesto está en dominio/camara/eleccionMano.js); sin
// cámara, la toca. Pensado para el proyector: sirve para un jugador (3 vidas) o para dos equipos por turnos.
// Usa el formato `rondas` (pregunta, opciones, correcta), así que sirve para cualquier materia y grado.

import { armarPartida, problemasEscalada, rondasDe } from './escaladaLogica.js';

export { armarPartida, rondasDe };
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

export const IMAN_DIANA = 0.17; // la zona de captura de cada diana es un 17 % mayor que la dibujada (imán)

/**
 * Diana que señala la mano. `rects` = [{ x0, y0, x1, y1 }] de cada diana (fracciones de la escena), `x`/`y` la mano.
 * Cada diana capta un `iman` más grande que su dibujo; la que ya estaba señalada (`actual`) capta aún más, para que no
 * parpadee en el borde. Con varias candidatas gana la de centro más cercano (pero se mantiene `actual` si empata casi).
 * `excluidas` = índices que no se pueden elegir (descartadas). Devuelve el índice o null.
 */
export function dianaBajo(rects, x, y, actual = null, excluidas = [], iman = IMAN_DIANA) {
  let mejor = null;
  let md = Infinity;
  let da = Infinity;
  rects.forEach((r, k) => {
    if (!r || excluidas.includes(k)) return;
    const w = r.x1 - r.x0;
    const h = r.y1 - r.y0;
    if (w <= 0 || h <= 0) return;
    const m = k === actual ? iman : iman / 2;
    if (x < r.x0 - w * m || x > r.x1 + w * m || y < r.y0 - h * m || y > r.y1 + h * m) return;
    const d = Math.max(Math.abs(x - (r.x0 + r.x1) / 2) / w, Math.abs(y - (r.y0 + r.y1) / 2) / h);
    if (k === actual) da = d;
    if (d < md) {
      md = d;
      mejor = k;
    }
  });
  return da <= md + 0.08 && Number.isFinite(da) ? actual : mejor;
}
