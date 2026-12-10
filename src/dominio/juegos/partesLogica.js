// Lógica pura de «Partes y funciones»: cada parte de un todo (planta, cuerpo, computadora…) y para qué sirve.
//   - funcion: ¿para qué sirve la raíz?
//   - parte:   ¿qué parte hace esto?
// Con conjuntos preparados o con el que escriba el docente (parte + función).

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: '¿Para qué sirve? y «¿qué parte es?»', funcion: '¿Para qué sirve cada parte?', parte: '¿Qué parte hace esto?' };
export const MIN_PARTES = 4;

export const CONJUNTOS = {
  planta: { nombre: 'La planta', emoji: '🌱', partes: [['La raíz', 'Sujeta la planta y absorbe agua y sales del suelo'], ['El tallo', 'Sostiene la planta y lleva el agua a las hojas'], ['Las hojas', 'Fabrican el alimento con la luz del sol'], ['La flor', 'Produce las semillas para que nazcan nuevas plantas'], ['El fruto', 'Protege y cuida las semillas']] },
  cuerpo: { nombre: 'El cuerpo humano', emoji: '🫀', partes: [['El corazón', 'Bombea la sangre por todo el cuerpo'], ['Los pulmones', 'Permiten respirar y llevan el oxígeno a la sangre'], ['El estómago', 'Digiere los alimentos'], ['El cerebro', 'Controla el cuerpo y permite pensar'], ['Los huesos', 'Sostienen el cuerpo y protegen los órganos'], ['Los riñones', 'Limpian la sangre y producen la orina']] },
  computadora: { nombre: 'La computadora', emoji: '💻', partes: [['El teclado', 'Sirve para escribir letras y números'], ['El mouse', 'Sirve para mover el puntero y hacer clic'], ['El monitor', 'Muestra las imágenes y los textos'], ['Los parlantes', 'Reproducen el sonido'], ['La CPU', 'Procesa la información y ejecuta los programas']] },
  celula: { nombre: 'La célula', emoji: '🔬', partes: [['La membrana', 'Rodea la célula y controla lo que entra y sale'], ['El núcleo', 'Dirige la célula y guarda la información'], ['El citoplasma', 'Es el líquido donde flotan las partes de la célula'], ['Las mitocondrias', 'Producen la energía de la célula']] },
};
export const NOMBRES_CONJUNTO = { todos: 'Todos los temas', ...Object.fromEntries(Object.entries(CONJUNTOS).map(([k, c]) => [k, c.nombre])) };

export function partesPropias(actividad = {}) {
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
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), conjunto: opcionDe(actividad.conjunto, NOMBRES_CONJUNTO, 'todos'), rondas: rondasDe(actividad), propias: partesPropias(actividad), nombrePropio: String(actividad.nombreTodo || '').trim() || 'Mi tema' };
}

export function problemasPartes(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const hay = (Array.isArray(actividad.pares) ? actividad.pares : []).some((p) => String(p?.[0] ?? '').trim() || String(p?.[1] ?? '').trim());
  if (hay && partesPropias(actividad).length < MIN_PARTES) out.push(`escribe al menos ${MIN_PARTES} partes completas, cada una con su función (si dejas una casilla vacía, no cuenta)`);
  return out;
}

function conjuntoDe(cfg, r) {
  if (cfg.propias.length >= MIN_PARTES) return { nombre: cfg.nombrePropio, emoji: '📘', partes: cfg.propias };
  return cfg.conjunto === 'todos' ? elegir(Object.values(CONJUNTOS), r) : CONJUNTOS[cfg.conjunto];
}

export function generarRonda(modo, cfg, r = Math.random) {
  const c = conjuntoDe(cfg, r);
  const [parte, funcion] = elegir(c.partes, r);
  if (modo === 'funcion') return { id: `f${c.nombre}${parte}`, tipo: 'funcion', conjunto: c.nombre, emoji: c.emoji, parte, funcion, pregunta: `${c.nombre}: ¿para qué sirve ${parte.toLowerCase()}?`, ...conDistractores(funcion, c.partes.map((p) => p[1]), 3, String, r) };
  return { id: `p${c.nombre}${parte}`, tipo: 'parte', conjunto: c.nombre, emoji: c.emoji, parte, funcion, pregunta: `${c.nombre}: ¿qué parte hace esto?`, ...conDistractores(parte, c.partes.map((p) => p[0]), 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['funcion', 'parte'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

export const evaluarRespuesta = (ronda, respuesta) => respuesta === ronda.correcta;
export const pistaRonda = (ronda) => (ronda.tipo === 'funcion' ? `Piensa qué le pasaría a ${ronda.conjunto.toLowerCase()} si le faltara ${ronda.parte.toLowerCase()}.` : 'Lee la función y piensa qué parte se encarga de eso.');
export const explicacionRonda = (ronda) => `${ronda.parte}: ${ronda.funcion.charAt(0).toLowerCase()}${ronda.funcion.slice(1)}.`;
