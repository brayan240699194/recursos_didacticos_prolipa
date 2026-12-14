// Lógica pura de «Calendario»: días, meses y fechas importantes.
//   - secuencia: ¿qué día/mes viene después (o antes)?
//   - dias:      ¿cuántos días tiene el mes?
//   - fechas:    ¿qué se celebra en esta fecha? (fechas del Ecuador, o las del docente)

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Secuencias, días del mes y fechas', secuencia: '¿Qué día o mes viene?', dias: '¿Cuántos días tiene el mes?', fechas: 'Fechas importantes' };
export const MIN_FECHAS = 4;
export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DIAS_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** [celebración, "día de mes"]. Fechas fijas del Ecuador. */
export const FECHAS = [
  ['Año Nuevo', '1 de enero'], ['Día del Trabajo', '1 de mayo'], ['Batalla de Pichincha', '24 de mayo'], ['Primer Grito de Independencia', '10 de agosto'],
  ['Independencia de Guayaquil', '9 de octubre'], ['Día de los Difuntos', '2 de noviembre'], ['Independencia de Cuenca', '3 de noviembre'], ['Navidad', '25 de diciembre'],
];

export function fechasPropias(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const p of Array.isArray(actividad.pares) ? actividad.pares : []) {
    const a = String(p?.[0] ?? '').trim();
    const b = String(p?.[1] ?? '').trim();
    if (a && b && !vistas.has(a.toLowerCase()) && !vistas.has(b.toLowerCase())) { vistas.add(a.toLowerCase()); vistas.add(b.toLowerCase()); out.push([a, b]); }
  }
  return out;
}

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), rondas: rondasDe(actividad), propias: fechasPropias(actividad) };
}

export function problemasCalendario(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const hay = (Array.isArray(actividad.pares) ? actividad.pares : []).some((p) => String(p?.[0] ?? '').trim() || String(p?.[1] ?? '').trim());
  if (hay && fechasPropias(actividad).length < MIN_FECHAS) out.push(`escribe al menos ${MIN_FECHAS} fechas completas: la celebración y su fecha (por ejemplo «10 de agosto»)`);
  return out;
}

function secuencia(r) {
  const meses = r() < 0.5;
  const lista = meses ? MESES : DIAS;
  const antes = r() < 0.3;
  const i = Math.floor(r() * lista.length);
  const j = (i + (antes ? lista.length - 1 : 1)) % lista.length;
  const unidad = meses ? 'mes' : 'día';
  return { id: `s${unidad}${i}${antes}`, tipo: 'secuencia', sujeto: cap(lista[i]), unidad, antes, pregunta: antes ? `¿Qué ${unidad} viene antes de ${lista[i]}?` : `¿Qué ${unidad} viene después de ${lista[i]}?`, texto: lista[j], explicacion: antes ? `Antes de ${lista[i]} está ${lista[j]}.` : `Después de ${lista[i]} sigue ${lista[j]}.`, ...conDistractores(cap(lista[j]), lista.map(cap), 3, String, r) };
}

function diasMes(r) {
  const i = Math.floor(r() * 12);
  return { id: `d${i}`, tipo: 'dias', sujeto: cap(MESES[i]), pregunta: `¿Cuántos días tiene ${MESES[i]}?`, explicacion: `${cap(MESES[i])} tiene ${DIAS_MES[i]} días${i === 1 ? ' (29 en año bisiesto)' : ''}.`, ...conDistractores(String(DIAS_MES[i]), ['28', '29', '30', '31'], 3, String, r) };
}

function fecha(cfg, r) {
  const lista = cfg.propias.length >= MIN_FECHAS ? cfg.propias : FECHAS;
  const [celebracion, cuando] = elegir(lista, r);
  return { id: `f${celebracion}`, tipo: 'fechas', sujeto: celebracion, pregunta: `¿Cuándo es: ${celebracion}?`, explicacion: `${celebracion}: ${cuando}.`, ...conDistractores(cuando, lista.map((x) => x[1]), 3, String, r) };
}

export function generarRonda(modo, cfg, r = Math.random) {
  return modo === 'secuencia' ? secuencia(r) : modo === 'dias' ? diasMes(r) : fecha(cfg, r);
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['secuencia', 'dias', 'fechas'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

export const evaluarRespuesta = (ronda, respuesta) => respuesta === ronda.correcta;
export const pistaRonda = (ronda) => (ronda.tipo === 'dias' ? 'Truco de los nudillos: los picos tienen 31 días y los huecos 30 (febrero, 28).' : ronda.tipo === 'fechas' ? 'Recuerda en qué mes del año se celebra.' : 'Recita la lista completa en orden y detente en el que te pide.');
export const explicacionRonda = (ronda) => ronda.explicacion;
