// Lógica pura de «Letra y dibujo» (para los más pequeños).
//   - inicial: un dibujo → ¿con qué letra empieza?
//   - imagen:  una letra → tocar el dibujo que empieza con ella
// Con vocales, letras comunes o todo el abecedario, o con las letras que elija el docente.

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Dibujo → letra y letra → dibujo', inicial: '¿Con qué letra empieza?', imagen: 'Toca el dibujo de la letra' };
export const VOCALES = [...'AEIOU'];
export const COMUNES = [...'AEIOUMPSLTNDCBRFG'];
export const NIVELES = { vocales: 'Solo vocales', comunes: 'Letras comunes', todas: 'Todo el abecedario' };

/** Dibujos por letra (emoji + nombre). El nombre empieza con la letra. */
export const BANCO = {
  A: [['🐝', 'abeja'], ['✈️', 'avión'], ['🌳', 'árbol']],
  B: [['🐳', 'ballena'], ['⚽', 'balón'], ['🚲', 'bicicleta']],
  C: [['🏠', 'casa'], ['🐴', 'caballo'], ['🚗', 'carro'], ['🐊', 'cocodrilo']],
  D: [['🐬', 'delfín'], ['🎲', 'dado'], ['🦖', 'dinosaurio']],
  E: [['🐘', 'elefante'], ['⭐', 'estrella'], ['🪜', 'escalera']],
  F: [['🍓', 'fresa'], ['🔥', 'fuego'], ['🌸', 'flor']],
  G: [['🐱', 'gato'], ['🎸', 'guitarra'], ['🦍', 'gorila']],
  H: [['🥚', 'huevo'], ['🐜', 'hormiga'], ['🪓', 'hacha']],
  I: [['🏝️', 'isla'], ['🧲', 'imán'], ['🦎', 'iguana']],
  J: [['🦒', 'jirafa'], ['🧼', 'jabón'], ['🫙', 'jarra']],
  K: [['🥝', 'kiwi'], ['🐨', 'koala']],
  L: [['🌙', 'luna'], ['🦁', 'león'], ['🍋', 'limón'], ['📚', 'libro']],
  M: [['🍎', 'manzana'], ['🐒', 'mono'], ['🦋', 'mariposa']],
  N: [['☁️', 'nube'], ['🪺', 'nido'], ['🍊', 'naranja']],
  O: [['🐻', 'oso'], ['🐑', 'oveja'], ['👁️', 'ojo']],
  P: [['🐧', 'pingüino'], ['🍞', 'pan'], ['🐶', 'perro'], ['🍍', 'piña']],
  Q: [['🧀', 'queso']],
  R: [['🐭', 'ratón'], ['🌹', 'rosa'], ['📻', 'radio']],
  S: [['☀️', 'sol'], ['🪑', 'silla'], ['🐍', 'serpiente'], ['🐸', 'sapo']],
  T: [['🐢', 'tortuga'], ['🍅', 'tomate'], ['🚂', 'tren'], ['🐅', 'tigre']],
  U: [['🍇', 'uvas'], ['🦄', 'unicornio'], ['💅', 'uña']],
  V: [['🐄', 'vaca'], ['🥤', 'vaso'], ['🌋', 'volcán']],
  Y: [['🪀', 'yoyó'], ['🛥️', 'yate']],
  Z: [['🥕', 'zanahoria'], ['🦊', 'zorro'], ['👟', 'zapato']],
};
export const LETRAS_BANCO = Object.keys(BANCO);

/** Letras que escribió el docente (una por casillero; solo las que tienen dibujos). */
export function letrasPropias(actividad = {}) {
  const vistas = new Set();
  for (const t of Array.isArray(actividad.letras) ? actividad.letras : []) {
    const l = String(t ?? '').trim().toUpperCase();
    if (BANCO[l]) vistas.add(l);
  }
  return [...vistas];
}

export function configDe(actividad = {}) {
  const propias = letrasPropias(actividad);
  const nivel = opcionDe(actividad.nivel, NIVELES, 'vocales');
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel, rondas: rondasDe(actividad), letras: propias.length >= 4 ? propias : nivel === 'vocales' ? VOCALES : nivel === 'comunes' ? COMUNES : LETRAS_BANCO, propias };
}

export function problemasAlfabeto(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const escritas = (Array.isArray(actividad.letras) ? actividad.letras : []).map((t) => String(t ?? '').trim()).filter(Boolean);
  const malas = escritas.filter((t) => !BANCO[t.toUpperCase()]);
  if (malas.length) out.push(`no hay dibujos para ${malas.map((m) => `«${m}»`).join(', ')} (letras con dibujos: ${LETRAS_BANCO.join(' ')})`);
  if (escritas.length && letrasPropias(actividad).length < 4) out.push('escribe al menos 4 letras distintas para que haya opciones');
  return out;
}

export function generarRonda(modo, cfg, r = Math.random) {
  const letra = elegir(cfg.letras, r);
  const [emoji, nombre] = elegir(BANCO[letra], r);
  if (modo === 'inicial') {
    return { id: `i${letra}${nombre}`, tipo: 'inicial', letra, emoji, nombre, pregunta: '¿Con qué letra empieza este dibujo?', ...conDistractores(letra, cfg.letras, 3, String, r) };
  }
  // imagen: los otros dibujos empiezan con letras distintas
  const otros = cfg.letras.filter((l) => l !== letra).map((l) => elegir(BANCO[l], r));
  const { opciones, correcta } = conDistractores([emoji, nombre], otros, 3, (x) => x[1], r);
  return { id: `m${letra}${nombre}`, tipo: 'imagen', letra, emoji, nombre, pregunta: `Toca el dibujo que empieza con la letra «${letra}»`, opciones, correcta };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['inicial', 'imagen'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

export const evaluarRespuesta = (ronda, respuesta) => respuesta === ronda.correcta;
export const pistaRonda = (ronda) => (ronda.tipo === 'inicial' ? `Di «${ronda.nombre}» despacio: ¿con qué sonido empieza?` : 'Di el nombre de cada dibujo y escucha con qué sonido empieza.');
export const explicacionRonda = (ronda) => `${ronda.nombre[0].toUpperCase()}${ronda.nombre.slice(1)} empieza con la letra ${ronda.letra} (${ronda.letra}${ronda.letra.toLowerCase()}).`;
