// Lógica pura de «Multiplicación con arreglos» (filas × columnas de puntos).
//   - contar: se ve un arreglo → ¿cuántos puntos hay en total?
//   - armar:  se pide «3 filas de 4» → armar el arreglo con − y +

import { conDistractores, entre, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Contar y armar', contar: 'Contar los puntos', armar: 'Armar el arreglo' };
export const NIVELES = { 5: 'Tablas hasta el 5', 7: 'Tablas hasta el 7', 10: 'Tablas hasta el 10' };

export function configDe(actividad = {}) {
  const max = Number(actividad.maxFactor);
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), maxFactor: [5, 7, 10].includes(max) ? max : 5, rondas: rondasDe(actividad) };
}
export const problemasArreglos = (actividad = {}) => problemasRondas(actividad);

export function generarRonda(modo, cfg, r = Math.random) {
  const f = entre(2, cfg.maxFactor, r);
  const c = entre(2, cfg.maxFactor, r);
  if (modo === 'armar') return { id: `a${f}x${c}`, tipo: 'armar', f, c, max: cfg.maxFactor, pregunta: `Arma ${f} filas de ${c} puntos` };
  const total = f * c;
  const cand = [f + c, (f + 1) * c, (f - 1) * c, f * (c + 1), f * (c - 1), total + 1, total - 1, total + 2].filter((x) => x > 0);
  return { id: `c${f}x${c}`, tipo: 'contar', f, c, total, pregunta: '¿Cuántos puntos hay en total?', ayudaTexto: `Son ${f} filas con ${c} puntos en cada fila: ${f} × ${c}.`, ...conDistractores(total, cand, 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['contar', 'armar'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: índice de opción (contar) o { f, c } (armar). */
export const evaluarRespuesta = (ronda, respuesta) => (ronda.tipo === 'armar' ? respuesta?.f === ronda.f && respuesta?.c === ronda.c : respuesta === ronda.correcta);

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'armar') {
    if (respuesta.f !== ronda.f && respuesta.c !== ronda.c) return 'Ni las filas ni las columnas coinciden. Las filas ↓ van hacia abajo y las columnas → hacia el lado.';
    return respuesta.f !== ronda.f ? 'Las columnas están bien; revisa las filas (hacia abajo).' : 'Las filas están bien; revisa las columnas (hacia el lado).';
  }
  return 'Cuenta cuántas filas hay y cuántos puntos hay en cada una. Multiplicar es sumar el mismo número varias veces.';
}

export const explicacionRonda = (ronda) => (ronda.tipo === 'armar'
  ? `${ronda.f} filas de ${ronda.c} puntos: ${ronda.f} × ${ronda.c} = ${ronda.f * ronda.c}.`
  : `Hay ${ronda.f} filas de ${ronda.c} puntos: ${ronda.f} × ${ronda.c} = ${ronda.total}.`);
