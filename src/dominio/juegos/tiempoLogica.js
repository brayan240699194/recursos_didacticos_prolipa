// Lógica pura de «Línea de tiempo»: hechos con su año.
//   - ordenar: tocar los hechos del más antiguo al más reciente
//   - primero: ¿cuál ocurrió primero?
//   - anio:    ¿en qué año ocurrió?
// Con hechos preparados (Ecuador, el mundo) o con los que escriba el docente (hecho + año).

import { mezclar } from '../comun/utilidades.js';
import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';
import { desordenar } from './ciclosLogica.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Ordenar, «¿cuál fue primero?» y año', ordenar: 'Ordenar de más antiguo a más reciente', primero: '¿Cuál ocurrió primero?', anio: '¿En qué año ocurrió?' };
export const TEMAS = { ecuador: 'Historia del Ecuador', mundo: 'Historia del mundo', todos: 'Ecuador y el mundo' };
export const MIN_HECHOS = 4;

export const BANCO = {
  ecuador: [
    ['Se funda San Francisco de Quito', 1534], ['Primer Grito de Independencia en Quito', 1809], ['Independencia de Guayaquil', 1820],
    ['Batalla de Pichincha', 1822], ['Ecuador se constituye como república', 1830], ['Galápagos pasan a ser parte del Ecuador', 1832],
    ['Revolución Liberal de Eloy Alfaro', 1895], ['Regreso a la democracia', 1979], ['Constitución de Montecristi', 2008],
  ],
  mundo: [
    ['Colón llega a América', 1492], ['Revolución francesa', 1789], ['Primer vuelo de los hermanos Wright', 1903],
    ['Comienza la Primera Guerra Mundial', 1914], ['Comienza la Segunda Guerra Mundial', 1939], ['El ser humano llega a la Luna', 1969], ['Cae el Muro de Berlín', 1989],
  ],
};

/** Hechos del docente: [texto, año] con año entero y sin repetir año ni texto. */
export function hechosPropios(actividad = {}) {
  const anios = new Set();
  const textos = new Set();
  const out = [];
  for (const p of Array.isArray(actividad.pares) ? actividad.pares : []) {
    const t = String(p?.[0] ?? '').trim();
    const raw = String(p?.[1] ?? '').trim();
    const a = /^\d{1,4}$/.test(raw) ? Number(raw) : NaN;
    if (t && a >= 1 && !anios.has(a) && !textos.has(t.toLowerCase())) { anios.add(a); textos.add(t.toLowerCase()); out.push([t, a]); }
  }
  return out;
}

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), tema: opcionDe(actividad.tema, TEMAS, 'ecuador'), rondas: rondasDe(actividad), propios: hechosPropios(actividad) };
}

export function problemasTiempo(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const hay = (Array.isArray(actividad.pares) ? actividad.pares : []).some((p) => String(p?.[0] ?? '').trim() || String(p?.[1] ?? '').trim());
  if (hay && hechosPropios(actividad).length < MIN_HECHOS) out.push(`escribe al menos ${MIN_HECHOS} hechos con su año (números de 1 a 4 cifras, sin repetir años)`);
  return out;
}

const hechosDe = (cfg) => (cfg.propios.length >= MIN_HECHOS ? cfg.propios : cfg.tema === 'todos' ? [...BANCO.ecuador, ...BANCO.mundo] : BANCO[cfg.tema]);

export function generarRonda(modo, cfg, r = Math.random) {
  const todos = hechosDe(cfg);
  if (modo === 'anio') {
    const [texto, anio] = elegir(todos, r);
    const salto = anio > 1000 ? [10, 20, 50, 100, 5] : [5, 10, 20, 50, 2];
    const cand = salto.flatMap((d) => [anio - d, anio + d]).filter((x) => x >= 1 && x <= 2100);
    return { id: `a${anio}`, tipo: 'anio', texto, anio, pregunta: `¿En qué año ocurrió? ${texto}`, ...conDistractores(anio, cand, 3, String, r) };
  }
  const n = modo === 'ordenar' ? Math.min(4, todos.length) : 3;
  const eleg = mezclar(todos, r).slice(0, n).sort((a, b) => a[1] - b[1]);
  if (modo === 'ordenar') return { id: `o${eleg.map((e) => e[1]).join('-')}`, tipo: 'ordenar', eventos: eleg, orden: desordenar(n, r), pregunta: 'Ordena del más antiguo al más reciente' };
  const orden = desordenar(n, r);
  return { id: `p${eleg.map((e) => e[1]).join('-')}`, tipo: 'primero', eventos: eleg, orden, opciones: orden.map((i) => eleg[i][0]), correcta: orden.indexOf(0), pregunta: '¿Cuál ocurrió primero?' };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['ordenar', 'primero', 'anio'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** ordenar: lista de rangos (0 = más antiguo) en el orden tocado; primero y anio: índice de opción. */
export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'ordenar') return Array.isArray(respuesta) && respuesta.length === ronda.eventos.length && respuesta.every((e, i) => e === i);
  return respuesta === ronda.correcta;
}

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'anio') return ronda.anio > 1000 ? 'Piensa en el siglo: ¿fue hace mucho o hace poco?' : 'Piensa en la década: ¿fue hace mucho o hace poco?';
  if (ronda.tipo === 'primero') return 'Piensa cuál de los tres pasó hace más tiempo.';
  const k = (respuesta || []).findIndex((e, i) => e !== i);
  const bien = k === -1 ? (respuesta || []).length : k;
  return bien === 0 ? '¿Cuál ocurrió hace más tiempo? Empieza por ese.' : `Los primeros ${bien} van bien. ¿Cuál sigue?`;
}

export function explicacionRonda(ronda) {
  if (ronda.tipo === 'anio') return `${ronda.texto}: ${ronda.anio}.`;
  return `El orden es: ${ronda.eventos.map((e) => `${e[0]} (${e[1]})`).join(', ')}.`;
}
