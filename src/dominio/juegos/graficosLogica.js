// Lógica pura de «Gráficos de barras».
//   - leer:  un gráfico de barras → preguntas (cuántos, quién tiene más o menos, cuántos más, cuántos en total)
//   - armar: una tabla de datos → subir y bajar las barras hasta que el gráfico quede igual

import { mezclar } from '../comun/utilidades.js';
import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Leer y armar gráficos', leer: 'Leer gráficos', armar: 'Armar gráficos' };
/** Categorías, valor máximo y qué preguntas hay en cada nivel. */
export const NIVELES = {
  facil: { nombre: 'Fácil (3 barras, hasta 5, con números)', n: 3, max: 5, numeros: true, preguntas: ['valor', 'mayor', 'menor'] },
  medio: { nombre: 'Medio (4 barras, hasta 10)', n: 4, max: 10, numeros: false, preguntas: ['valor', 'mayor', 'menor', 'diferencia'] },
  dificil: { nombre: 'Difícil (5 barras, hasta 20)', n: 5, max: 20, numeros: false, preguntas: ['valor', 'diferencia', 'total', 'mayor'] },
};

const TEMAS = [
  { titulo: 'Frutas favoritas', cats: [['🍎', 'manzana'], ['🍌', 'banano'], ['🍇', 'uvas'], ['🍓', 'fresas'], ['🍊', 'naranja']] },
  { titulo: 'Mascotas del salón', cats: [['🐶', 'perro'], ['🐱', 'gato'], ['🐰', 'conejo'], ['🐟', 'pez'], ['🐹', 'hámster']] },
  { titulo: 'Deportes preferidos', cats: [['⚽', 'fútbol'], ['🏀', 'básquet'], ['🏐', 'vóley'], ['🏊', 'natación'], ['🚴', 'ciclismo']] },
  { titulo: 'Juguetes de la clase', cats: [['🧸', 'oso'], ['🚗', 'carro'], ['🎲', 'dado'], ['🪁', 'cometa'], ['🎨', 'pinturas']] },
  { titulo: 'Clima de la semana', cats: [['☀️', 'sol'], ['☁️', 'nublado'], ['🌧️', 'lluvia'], ['💨', 'viento'], ['🌈', 'arcoíris']] },
];

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad) };
}
export const problemasGraficos = (actividad = {}) => problemasRondas(actividad);

const texto = (c) => `${c.emoji} ${c.nombre}`;

/** Datos del gráfico: n categorías con valores TODOS distintos (así «el que más» y «el que menos» son únicos). */
export function generarDatos(nivel, r = Math.random) {
  const { n, max } = NIVELES[nivel];
  const tema = elegir(TEMAS, r);
  const cats = mezclar(tema.cats, r).slice(0, n);
  const valores = mezclar(Array.from({ length: max }, (_, i) => i + 1), r).slice(0, n);
  return { titulo: tema.titulo, barras: cats.map(([emoji, nombre], i) => ({ emoji, nombre, valor: valores[i] })) };
}

export function generarRonda(modo, cfg, r = Math.random) {
  const { max, numeros, preguntas } = NIVELES[cfg.nivel];
  const datos = generarDatos(cfg.nivel, r);
  const { barras } = datos;
  const base = { id: `${modo}${barras.map((b) => b.nombre + b.valor).join('')}`, datos, max, numeros };
  if (modo === 'armar') return { ...base, tipo: 'armar', pregunta: 'Sube cada barra hasta su número de la tabla' };
  const kind = elegir(preguntas, r);
  const ordenadas = [...barras].sort((a, b) => b.valor - a.valor);
  if (kind === 'valor') {
    const b = elegir(barras, r);
    const cand = [b.valor + 1, b.valor - 1, b.valor + 2, b.valor - 2, ...barras.map((x) => x.valor)].filter((x) => x > 0 && x <= max);
    return { ...base, tipo: 'leer', kind, pregunta: `¿Cuántos votos tiene ${b.emoji} ${b.nombre}?`, objetivo: b, ...conDistractores(b.valor, cand, 3, String, r) };
  }
  if (kind === 'mayor' || kind === 'menor') {
    const b = kind === 'mayor' ? ordenadas[0] : ordenadas.at(-1);
    return { ...base, tipo: 'leer', kind, pregunta: kind === 'mayor' ? '¿Cuál tiene más votos?' : '¿Cuál tiene menos votos?', objetivo: b, opcionesTexto: true, ...conDistractores(texto(b), barras.map(texto), 3, String, r) };
  }
  if (kind === 'diferencia') {
    const [a, b] = ordenadas.slice(0, 2);
    const dif = a.valor - b.valor;
    return { ...base, tipo: 'leer', kind, pregunta: `¿Cuántos votos más tiene ${a.emoji} ${a.nombre} que ${b.emoji} ${b.nombre}?`, mayor: a, menor: b, ...conDistractores(dif, [dif + 1, dif - 1, dif + 2, a.valor, b.valor, a.valor + b.valor].filter((x) => x > 0 && x <= 2 * max), 3, String, r) };
  }
  const total = barras.reduce((t, b) => t + b.valor, 0);
  return { ...base, tipo: 'leer', kind: 'total', pregunta: '¿Cuántos votos hay en total?', total, ...conDistractores(total, [total + 1, total - 1, total + 2, total - 2, total + 10, total - 10].filter((x) => x > 0), 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['leer', 'armar'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: índice (leer) o lista de valores de las barras (armar). */
export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'armar') return Array.isArray(respuesta) && ronda.datos.barras.every((b, i) => respuesta[i] === b.valor);
  return respuesta === ronda.correcta;
}

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'armar') {
    const mal = ronda.datos.barras.filter((b, i) => respuesta[i] !== b.valor).length;
    return `Hay ${mal} barra${mal > 1 ? 's' : ''} que no coincide${mal > 1 ? 'n' : ''} con la tabla. Compara cada barra con su número.`;
  }
  return 'Mira la altura de cada barra y compárala con los números del lado izquierdo.';
}

export function explicacionRonda(ronda) {
  const { barras } = ronda.datos;
  if (ronda.tipo === 'armar') return `Cada barra debe llegar al número de la tabla: ${barras.map((b) => `${b.emoji} ${b.valor}`).join(', ')}.`;
  if (ronda.kind === 'valor') return `La barra de ${ronda.objetivo.emoji} ${ronda.objetivo.nombre} llega hasta el ${ronda.objetivo.valor}.`;
  if (ronda.kind === 'mayor' || ronda.kind === 'menor') return `La barra más ${ronda.kind === 'mayor' ? 'alta' : 'baja'} es la de ${texto(ronda.objetivo)} (${ronda.objetivo.valor} votos).`;
  if (ronda.kind === 'diferencia') return `${ronda.mayor.valor} − ${ronda.menor.valor} = ${ronda.mayor.valor - ronda.menor.valor}.`;
  return `${barras.map((b) => b.valor).join(' + ')} = ${ronda.total}.`;
}
