// Lógica pura de «Armar oraciones».
//   - ordenar: palabras desordenadas → tocarlas en orden para formar la oración (mayúscula y signos incluidos en la explicación)
//   - signos:  una oración sin signos → ¿termina en punto, es pregunta (¿ ?) o es exclamación (¡ !)?
// El docente puede escribir sus oraciones con sus signos: «El gato duerme.», «¿Dónde vive el cóndor?», «¡Qué susto!».

import { mezclar } from '../comun/utilidades.js';
import { opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Ordenar y poner signos', ordenar: 'Ordenar las palabras', signos: 'Elegir los signos' };
export const NIVELES = { facil: 'Fácil (3 a 4 palabras)', medio: 'Medio (5 a 6 palabras)', dificil: 'Difícil (7 o más palabras)' };
export const TIPOS_ORACION = ['punto', 'pregunta', 'exclamacion'];
export const MAX_PALABRAS = 10;

export const BANCO = {
  facil: ['El gato duerme.', 'Mi mamá cocina.', 'La luna brilla.', 'Yo leo un libro.', '¿Dónde está Ana?', '¿Quién llegó tarde?', '¡Qué susto!', '¡Feliz cumpleaños, abuela!', 'Los niños juegan.', 'El sol sale.'],
  medio: ['Mi perro corre por el parque.', 'La maestra escribe en la pizarra.', '¿Cuántos años tiene tu hermano?', '¿Qué te gustaría comer hoy?', '¡Qué bonito está el cielo!', '¡Ganamos el partido de fútbol!', 'Los pájaros cantan en la mañana.', 'Mañana iremos a la playa.'],
  dificil: ['Mi abuela prepara un delicioso locro los domingos.', '¿Por qué los cóndores vuelan tan alto en los Andes?', '¡Qué alegría ver a toda mi familia reunida!', 'En las islas Galápagos viven tortugas gigantes.', '¿Cuál es el río más largo del Ecuador?', 'Los estudiantes visitaron el museo con su maestra.', 'El volcán Cotopaxi se ve desde muchos lugares.'],
};

/** «¿Dónde está Ana?» → { oracion, palabras: ['dónde','está','Ana'], clase: 'pregunta', final: '¿Dónde está Ana?' }; null si no sirve. */
export function parsearOracion(texto) {
  const t = String(texto ?? '').trim().replace(/\s+/g, ' ');
  if (!t) return null;
  const clase = t.startsWith('¿') ? 'pregunta' : t.startsWith('¡') ? 'exclamacion' : 'punto';
  const limpio = t.replace(/^[¿¡]/, '').replace(/[.?!]+$/, '').trim();
  const palabras = limpio.split(' ').filter(Boolean);
  if (palabras.length < 2 || palabras.length > MAX_PALABRAS || palabras.some((p) => /[¿¡?!.]/.test(p) && !/^\p{L}+[,;:]?$/u.test(p))) return null;
  const primera = palabras[0];
  const minuscula = primera[0].toLowerCase() + primera.slice(1);
  const final = clase === 'pregunta' ? `¿${limpio}?` : clase === 'exclamacion' ? `¡${limpio}!` : `${limpio}.`;
  return { oracion: limpio, palabras: [minuscula, ...palabras.slice(1)], clase, final: final[0] === '¿' || final[0] === '¡' ? final[0] + final[1].toUpperCase() + final.slice(2) : final[0].toUpperCase() + final.slice(1) };
}

export function oracionesDe(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const t of Array.isArray(actividad.oraciones) ? actividad.oraciones : []) {
    const o = parsearOracion(t);
    if (o && !vistas.has(o.final)) { vistas.add(o.final); out.push(o); }
  }
  return out;
}

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad), propias: oracionesDe(actividad) };
}

export function problemasOraciones(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  for (const t of Array.isArray(actividad.oraciones) ? actividad.oraciones : []) {
    if (String(t ?? '').trim() && !parsearOracion(t)) out.push(`«${String(t).trim()}» no se puede usar (de 2 a ${MAX_PALABRAS} palabras; los signos van al principio y al final, como ¿Dónde vive el cóndor?)`);
  }
  return out;
}

/** Palabras en un orden distinto al correcto (si es posible). */
export function desordenar(palabras, r = Math.random) {
  for (let i = 0; i < 12; i++) {
    const m = mezclar(palabras, r);
    if (m.some((p, k) => p !== palabras[k])) return m;
  }
  return [...palabras].reverse();
}

export function generarRonda(modo, cfg, r = Math.random) {
  const lista = cfg.propias.length ? cfg.propias : BANCO[cfg.nivel].map(parsearOracion);
  const o = lista[Math.floor(r() * lista.length)];
  if (modo === 'ordenar') return { id: `o${o.final}`, tipo: 'ordenar', ...o, mezcladas: desordenar(o.palabras, r), pregunta: 'Ordena las palabras para formar la oración' };
  return { id: `s${o.final}`, tipo: 'signos', ...o, correcta: TIPOS_ORACION.indexOf(o.clase), pregunta: '¿Qué signos lleva esta oración?' };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['ordenar', 'signos'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: lista de palabras elegidas en orden (ordenar) o índice (signos). */
export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'signos') return respuesta === ronda.correcta;
  return Array.isArray(respuesta) && respuesta.length === ronda.palabras.length && respuesta.every((p, i) => p === ronda.palabras[i]);
}

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'signos') return 'Una pregunta se abre con ¿ y se cierra con ?; una exclamación, con ¡ y !; lo demás termina en punto.';
  const bien = (respuesta || []).findIndex((p, i) => p !== ronda.palabras[i]);
  const k = bien === -1 ? (respuesta || []).length : bien;
  return k === 0 ? 'Piensa cómo empieza la oración: ¿qué palabra va primero?' : `Las primeras ${k} palabra${k > 1 ? 's' : ''} van bien. Revisa lo que sigue.`;
}

export const explicacionRonda = (ronda) => `La oración completa es: «${ronda.final}» Empieza con mayúscula${ronda.clase === 'pregunta' ? ' y es una pregunta (¿ ?)' : ronda.clase === 'exclamacion' ? ' y es una exclamación (¡ !)' : ' y termina con punto'}.`;
