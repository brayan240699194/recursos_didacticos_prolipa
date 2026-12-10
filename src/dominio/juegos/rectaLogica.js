// Lógica pura de «Recta numérica».
//   - ubicar: se pide un número → tocar su lugar en la recta
//   - leer:   una bandera marca un lugar → ¿qué número es?

import { conDistractores, elegir, entre, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Ubicar y leer', ubicar: 'Ubicar números', leer: 'Leer números' };
/** Cada nivel: desde, hasta y de cuánto en cuánto va la recta; `cada` = cada cuántas marcas se escribe el número. */
export const NIVELES = {
  diez: { nombre: 'Del 0 al 10', min: 0, max: 10, paso: 1, cada: 1 },
  veinte: { nombre: 'Del 0 al 20', min: 0, max: 20, paso: 1, cada: 5 },
  cien: { nombre: 'Del 0 al 100 (de 10 en 10)', min: 0, max: 100, paso: 10, cada: 1 },
  decimales: { nombre: 'Decimales (de 0 a 1)', min: 0, max: 1, paso: 0.1, cada: 1 },
  negativos: { nombre: 'Con negativos (−10 a 10)', min: -10, max: 10, paso: 1, cada: 5 },
};

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'diez'), rondas: rondasDe(actividad) };
}
export const problemasRecta = (actividad = {}) => problemasRondas(actividad);

const r1 = (x) => Math.round(x * 100) / 100;

/** Todas las marcas de la recta: [{ valor, escribir }]. Las que no se escriben hay que contarlas. */
export function marcas(nivel) {
  const { min, max, paso, cada } = NIVELES[nivel];
  const n = Math.round((max - min) / paso);
  return Array.from({ length: n + 1 }, (_, k) => ({ valor: r1(min + k * paso), escribir: k % cada === 0 || k === n }));
}

/** 0.3 → «0,3»; −4 → «−4». */
export const formato = (v) => String(v).replace('.', ',').replace('-', '−');

export function generarRonda(modo, cfg, r = Math.random) {
  const { min, max, paso } = NIVELES[cfg.nivel];
  const todas = marcas(cfg.nivel).filter((m) => !m.escribir || modo === 'ubicar').map((m) => m.valor);
  const lista = todas.length >= 4 ? todas : marcas(cfg.nivel).map((m) => m.valor);
  const interiores = lista.filter((v) => v > min && v < max);
  const valor = elegir(interiores.length ? interiores : lista, r);
  if (modo === 'ubicar') return { id: `u${valor}`, tipo: 'ubicar', valor, pregunta: `Toca el ${formato(valor)} en la recta` };
  const cand = [valor + paso, valor - paso, valor + 2 * paso, valor - 2 * paso, -valor, valor + 5 * paso].map(r1).filter((x) => x >= min && x <= max);
  return { id: `l${valor}`, tipo: 'leer', valor, pregunta: '¿Qué número marca la bandera?', ...conDistractores(valor, cand, 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['ubicar', 'leer'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: el número tocado (ubicar) o el índice de la opción (leer). */
export const evaluarRespuesta = (ronda, respuesta) => (ronda.tipo === 'ubicar' ? respuesta === ronda.valor : respuesta === ronda.correcta);

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'ubicar') return `Tocaste el ${formato(respuesta)}: el ${formato(ronda.valor)} está ${ronda.valor > respuesta ? 'más a la derecha' : 'más a la izquierda'}.`;
  return 'Cuenta las marcas desde el número escrito más cercano.';
}

export const explicacionRonda = (ronda) => (ronda.tipo === 'ubicar'
  ? `El ${formato(ronda.valor)} va ahí: los números crecen hacia la derecha.`
  : `La bandera está en el ${formato(ronda.valor)}: se cuenta desde el número escrito más cercano.`);
