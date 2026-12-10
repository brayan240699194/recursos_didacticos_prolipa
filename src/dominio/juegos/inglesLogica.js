// Lógica pura de «Inglés con imágenes»: vocabulario básico con dibujos.
//   - imagen:  una palabra en inglés → tocar su dibujo
//   - palabra: un dibujo → ¿cómo se dice en inglés?
//   - espanol: una palabra en inglés → ¿qué significa en español?
// Con temas preparados o con las palabras del docente (inglés + emoji).

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Dibujos, palabras y significados', imagen: 'Toca el dibujo', palabra: '¿Cómo se dice en inglés?', espanol: '¿Qué significa?' };
export const MIN_PALABRAS = 4;

/** [inglés, español, emoji] */
export const TEMAS = {
  animales: { nombre: 'Animals', palabras: [['dog', 'perro', '🐶'], ['cat', 'gato', '🐱'], ['bird', 'pájaro', '🐦'], ['fish', 'pez', '🐟'], ['horse', 'caballo', '🐴'], ['cow', 'vaca', '🐮'], ['rabbit', 'conejo', '🐰'], ['monkey', 'mono', '🐵']] },
  frutas: { nombre: 'Fruits', palabras: [['apple', 'manzana', '🍎'], ['banana', 'banano', '🍌'], ['grapes', 'uvas', '🍇'], ['orange', 'naranja', '🍊'], ['strawberry', 'fresa', '🍓'], ['pineapple', 'piña', '🍍'], ['watermelon', 'sandía', '🍉'], ['lemon', 'limón', '🍋']] },
  escuela: { nombre: 'School', palabras: [['book', 'libro', '📖'], ['pencil', 'lápiz', '✏️'], ['backpack', 'mochila', '🎒'], ['scissors', 'tijeras', '✂️'], ['clock', 'reloj', '🕒'], ['computer', 'computadora', '💻'], ['ruler', 'regla', '📏'], ['paint', 'pintura', '🎨']] },
  casa: { nombre: 'Home', palabras: [['house', 'casa', '🏠'], ['bed', 'cama', '🛏️'], ['chair', 'silla', '🪑'], ['door', 'puerta', '🚪'], ['key', 'llave', '🔑'], ['lamp', 'lámpara', '💡'], ['window', 'ventana', '🪟'], ['table', 'mesa', '🍽️']] },
  naturaleza: { nombre: 'Nature', palabras: [['sun', 'sol', '☀️'], ['moon', 'luna', '🌙'], ['star', 'estrella', '⭐'], ['tree', 'árbol', '🌳'], ['flower', 'flor', '🌸'], ['rain', 'lluvia', '🌧️'], ['cloud', 'nube', '☁️'], ['mountain', 'montaña', '⛰️']] },
  transporte: { nombre: 'Transport', palabras: [['car', 'carro', '🚗'], ['bus', 'bus', '🚌'], ['bike', 'bicicleta', '🚲'], ['train', 'tren', '🚆'], ['plane', 'avión', '✈️'], ['boat', 'barco', '⛵'], ['truck', 'camión', '🚚'], ['helicopter', 'helicóptero', '🚁']] },
};
export const NOMBRES_TEMA = { todos: 'Todos los temas', ...Object.fromEntries(Object.entries(TEMAS).map(([k, t]) => [k, t.nombre])) };

/** Palabras del docente: [inglés, emoji] (el emoji o dibujo se muestra tal cual). */
export function palabrasPropias(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const p of Array.isArray(actividad.pares) ? actividad.pares : []) {
    const a = String(p?.[0] ?? '').trim();
    const e = String(p?.[1] ?? '').trim();
    if (a && e && !vistas.has(a.toLowerCase()) && !vistas.has(e)) { vistas.add(a.toLowerCase()); vistas.add(e); out.push([a, a, e]); }
  }
  return out;
}

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), tema: opcionDe(actividad.tema, NOMBRES_TEMA, 'todos'), rondas: rondasDe(actividad), propias: palabrasPropias(actividad) };
}

export function problemasIngles(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const hay = (Array.isArray(actividad.pares) ? actividad.pares : []).some((p) => String(p?.[0] ?? '').trim() || String(p?.[1] ?? '').trim());
  if (hay && palabrasPropias(actividad).length < MIN_PALABRAS) out.push(`escribe al menos ${MIN_PALABRAS} palabras con su dibujo (un emoji)`);
  return out;
}

function banco(cfg, r) {
  if (cfg.propias.length >= MIN_PALABRAS) return { propio: true, palabras: cfg.propias };
  return { propio: false, palabras: (cfg.tema === 'todos' ? TEMAS[elegir(Object.keys(TEMAS), r)] : TEMAS[cfg.tema]).palabras };
}

export function generarRonda(modo, cfg, r = Math.random) {
  const { propio, palabras } = banco(cfg, r);
  const [en, es, emoji] = elegir(palabras, r);
  // con palabras propias no hay traducción: «espanol» se cambia por «palabra»
  const m = propio && modo === 'espanol' ? 'palabra' : modo;
  if (m === 'imagen') {
    const otros = palabras.filter((p) => p[0] !== en);
    const { opciones, correcta } = conDistractores([en, es, emoji], otros, 3, (p) => p[0], r);
    return { id: `i${en}`, tipo: 'imagen', en, es, emoji, pregunta: `Touch the ${en}`, opciones, correcta };
  }
  if (m === 'palabra') return { id: `p${en}`, tipo: 'palabra', en, es, emoji, pregunta: 'How do you say it in English?', ...conDistractores(en, palabras.map((p) => p[0]), 3, String, r) };
  return { id: `e${en}`, tipo: 'espanol', en, es, emoji, pregunta: `¿Qué significa «${en}»?`, ...conDistractores(es, palabras.map((p) => p[1]), 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['imagen', 'palabra', 'espanol'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

export const evaluarRespuesta = (ronda, respuesta) => respuesta === ronda.correcta;
export const pistaRonda = (ronda) => (ronda.tipo === 'imagen' ? 'Mira bien los dibujos y busca el de la palabra.' : ronda.tipo === 'palabra' ? `Empieza con la letra «${ronda.en[0].toUpperCase()}».` : `En español empieza con «${ronda.es[0].toUpperCase()}».`);
export const explicacionRonda = (ronda) => (ronda.es === ronda.en ? `${ronda.emoji} = ${ronda.en}` : `${ronda.emoji} ${ronda.en} = ${ronda.es}`);
