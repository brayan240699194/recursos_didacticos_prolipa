// Lógica pura de «Medir con regla y balanza».
//   - regla:   un objeto junto a una regla → ¿cuánto mide? (en cm)
//   - balanza: una balanza equilibrada con una pesa escondida → ¿cuántos kg faltan?

import { conDistractores, elegir, entre, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Regla y balanza', regla: 'Medir con la regla', balanza: 'Equilibrar la balanza' };
export const NIVELES = {
  facil: { nombre: 'Fácil (hasta 10, números enteros)', max: 10, medios: false },
  medio: { nombre: 'Medio (hasta 15, números enteros)', max: 15, medios: false },
  dificil: { nombre: 'Difícil (hasta 20, con medios)', max: 20, medios: true },
};

const OBJETOS = [['✏️', 'El lápiz'], ['🖍️', 'El crayón'], ['🥕', 'La zanahoria'], ['🔑', 'La llave'], ['🪥', 'El cepillo'], ['🍌', 'El banano'], ['📏', 'La tira'], ['🧵', 'El hilo']];

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad) };
}
export const problemasMedidas = (actividad = {}) => problemasRondas(actividad);

/** 7.5 → «7,5 cm» (la coma decimal es la que se usa en la escuela). */
export const formatoCm = (n) => `${String(n).replace('.', ',')} cm`;
export const formatoKg = (n) => `${n} kg`;

export function generarRonda(modo, cfg, r = Math.random) {
  const { max, medios } = NIVELES[cfg.nivel];
  if (modo === 'regla') {
    const [emoji, nombre] = elegir(OBJETOS, r);
    const largo = medios && r() < 0.5 ? entre(2, max - 1, r) + 0.5 : entre(2, max - 1, r);
    const paso = medios ? 0.5 : 1;
    const cand = [largo + paso, largo - paso, largo + 1, largo - 1, largo + 2, largo - 2].filter((x) => x > 0 && x <= max);
    return { id: `r${largo}${emoji}`, tipo: 'regla', emoji, nombre, largo, escala: max, pregunta: `¿Cuánto mide ${nombre.toLowerCase()}?`, ...conDistractores(largo, cand, 3, String, r) };
  }
  const total = entre(4, max, r);
  const conocido = entre(1, total - 1, r);
  const faltante = total - conocido;
  const cand = [faltante + 1, faltante - 1, faltante + 2, total, conocido, total + conocido].filter((x) => x > 0 && x !== faltante);
  return { id: `b${total}-${conocido}`, tipo: 'balanza', total, conocido, faltante, pregunta: '¿Cuántos kg faltan para equilibrar la balanza?', ...conDistractores(faltante, cand, 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['regla', 'balanza'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

export const evaluarRespuesta = (ronda, respuesta) => respuesta === ronda.correcta;

export const pistaRonda = (ronda) => (ronda.tipo === 'regla'
  ? 'Mira dónde termina el objeto: el principio está en el 0 de la regla.'
  : 'Los dos lados deben pesar lo mismo: ¿cuánto le falta al lado que tiene la pesa escondida?');

export function explicacionRonda(ronda) {
  if (ronda.tipo === 'regla') return `El objeto empieza en el 0 y termina en el ${String(ronda.largo).replace('.', ',')}: mide ${formatoCm(ronda.largo)}.`;
  return `Un lado pesa ${formatoKg(ronda.total)} y el otro ya tiene ${formatoKg(ronda.conocido)}: ${ronda.total} − ${ronda.conocido} = ${ronda.faltante}. Faltan ${formatoKg(ronda.faltante)}.`;
}
