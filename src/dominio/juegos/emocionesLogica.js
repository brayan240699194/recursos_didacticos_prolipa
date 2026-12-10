// Lógica pura de «Emociones»: reconocer cómo se siente alguien.
//   - cara:      una carita → ¿qué emoción es?
//   - situacion: «Se rompe tu juguete» → ¿cómo te sientes?
// Con situaciones preparadas o con las que escriba el docente (situación + emoción).

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Caritas y situaciones', cara: '¿Qué emoción es?', situacion: '¿Cómo te sientes si…?' };
export const MIN_SITUACIONES = 4;

export const EMOCIONES = { alegría: '😄', tristeza: '😢', enojo: '😠', miedo: '😨', sorpresa: '😮', asco: '🤢', vergüenza: '😳', cansancio: '😴' };
export const NOMBRES = Object.keys(EMOCIONES);

export const SITUACIONES = [
  ['Te regalan tu juguete favorito', 'alegría'], ['Hoy es tu cumpleaños y llega tu familia', 'alegría'], ['Se rompe tu juguete preferido', 'tristeza'], ['Tu mejor amigo se muda lejos', 'tristeza'],
  ['Alguien te quita tu lugar en la fila', 'enojo'], ['Te rompen un dibujo a propósito', 'enojo'], ['Escuchas un trueno muy fuerte de noche', 'miedo'], ['Ves un perro grande que ladra mucho', 'miedo'],
  ['Abres la puerta y todos gritan «¡Sorpresa!»', 'sorpresa'], ['Encuentras un regalo que no esperabas', 'sorpresa'], ['Hueles comida podrida', 'asco'], ['Ves un bicho en tu sopa', 'asco'],
  ['Te caes delante de toda la clase', 'vergüenza'], ['Se te olvida tu nombre al presentarte', 'vergüenza'], ['Llevas muchas horas sin dormir', 'cansancio'], ['Terminas una carrera larga', 'cansancio'],
];

export function situacionesPropias(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const p of Array.isArray(actividad.pares) ? actividad.pares : []) {
    const s = String(p?.[0] ?? '').trim();
    const e = String(p?.[1] ?? '').trim().toLowerCase();
    if (s && EMOCIONES[e] && !vistas.has(s.toLowerCase())) { vistas.add(s.toLowerCase()); out.push([s, e]); }
  }
  return out;
}

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), rondas: rondasDe(actividad), propias: situacionesPropias(actividad) };
}

export function problemasEmociones(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const escritas = (Array.isArray(actividad.pares) ? actividad.pares : []).filter((p) => String(p?.[0] ?? '').trim() || String(p?.[1] ?? '').trim());
  if (escritas.length) {
    const malas = escritas.filter((p) => !EMOCIONES[String(p?.[1] ?? '').trim().toLowerCase()]);
    if (malas.length) out.push(`la emoción debe ser una de: ${NOMBRES.join(', ')}`);
    else if (situacionesPropias(actividad).length < MIN_SITUACIONES) out.push(`escribe al menos ${MIN_SITUACIONES} situaciones distintas, cada una con su emoción`);
  }
  return out;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const opcionesDe = (correcta, r) => conDistractores(correcta, NOMBRES, 3, String, r);
const conEmoji = (nombre) => `${EMOCIONES[nombre]} ${cap(nombre)}`;

export function generarRonda(modo, cfg, r = Math.random) {
  if (modo === 'cara') {
    const nombre = elegir(NOMBRES, r);
    const { opciones, correcta } = opcionesDe(nombre, r);
    return { id: `c${nombre}`, tipo: 'cara', emoji: EMOCIONES[nombre], emocion: nombre, pregunta: '¿Qué emoción muestra esta cara?', opciones: opciones.map(cap), correcta };
  }
  const lista = cfg.propias.length >= MIN_SITUACIONES ? cfg.propias : SITUACIONES;
  const [situacion, emocion] = elegir(lista, r);
  const { opciones, correcta } = opcionesDe(emocion, r);
  return { id: `s${situacion}`, tipo: 'situacion', situacion, emocion, pregunta: `${situacion}: ¿cómo te sientes?`, opciones: opciones.map(conEmoji), correcta };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['cara', 'situacion'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

export const evaluarRespuesta = (ronda, respuesta) => respuesta === ronda.correcta;
export const pistaRonda = (ronda) => (ronda.tipo === 'cara' ? 'Mira la boca y las cejas: ¿qué te dicen?' : 'Imagina que te pasa a ti. ¿Qué sentirías?');
export const explicacionRonda = (ronda) => (ronda.tipo === 'cara' ? `Esa cara muestra ${ronda.emocion}.` : `«${ronda.situacion}» nos hace sentir ${ronda.emocion}.`);
