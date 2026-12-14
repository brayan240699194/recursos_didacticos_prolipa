// Lógica pura de «Moderador del directo» (stream-chat): sin React ni DOM, para poder probarla con node:test.
import { mezclar } from '../comun/utilidades.js';

/** Velocidad del chat (px/s) en la primera ronda; sube un poco en cada ronda hasta VEL_CHAT_MAX. */
export const VEL_CHAT_BASE = 34;
export const VEL_CHAT_PASO = 4;
export const VEL_CHAT_MAX = 62;
/** Factor de velocidad con prefers-reduced-motion. */
export const FACTOR_REDUCIDO = 0.6;
/** Segundos por intento antes de perder una vida. */
export const SEGUNDOS_RONDA = 20;

export function velocidadChat(indiceRonda = 0, reducido = false) {
  const v = Math.min(VEL_CHAT_MAX, VEL_CHAT_BASE + VEL_CHAT_PASO * Math.max(0, indiceRonda));
  return reducido ? v * FACTOR_REDUCIDO : v;
}

/** Puntos por fijar la correcta: base + rapidez (fracción de tiempo restante) + racha. */
export function puntosFijado({ restante = 0, racha = 1 } = {}) {
  const r = Math.min(1, Math.max(0, restante));
  return 100 + Math.round(100 * r) + Math.min(4, Math.max(0, racha - 1)) * 25;
}

/** Normaliza las rondas: acepta `preguntas` como alias y `correcta` como índice o como texto de la opción. */
/**
 * Quita el «Chat,» del inicio de la pregunta (las preguntas de ejemplo lo traen y el juego ya
 * se lo dice al chat: se repetía «Chat, Chat, …» en cada ronda). Deja la primera letra en mayúscula.
 */
export function sinVocativo(texto = '') {
  const sin = String(texto).trim().replace(/^(?:chat\s*[,:!]\s*|chat\s+(?=[¿¡]|chat\b))+/i, '');
  return sin.replace(/^([¿¡"«]*)(\p{L})/u, (_, signos, letra) => signos + letra.toUpperCase());
}

export function normalizarRondas(actividad = {}) {
  const crudas = Array.isArray(actividad.rondas) ? actividad.rondas : Array.isArray(actividad.preguntas) ? actividad.preguntas : [];
  return crudas
    .map((r) => {
      if (!r || !Array.isArray(r.opciones)) return null;
      const opciones = r.opciones.map((o) => String(o ?? '').trim()).filter(Boolean).slice(0, 4);
      let correcta = typeof r.correcta === 'string' && !/^\d+$/.test(r.correcta) ? opciones.indexOf(r.correcta.trim()) : Number(r.correcta);
      if (opciones.length < 2 || !Number.isInteger(correcta) || correcta < 0 || correcta >= opciones.length) return null;
      return { pregunta: sinVocativo(r.pregunta || ''), opciones, correcta, explicacion: r.explicacion || '' };
    })
    .filter(Boolean);
}

/** Formas distintas de escribir una respuesta en el chat. {X} = texto de la opción. */
export const PLANTILLAS = [
  'es {X}',
  'obvio {X}',
  '{X} 100%',
  'yo digo {X}',
  'creo que es {X} 🤔',
  '{X}, fácil',
  'seguro es {X}',
  'respuesta: {X}',
  '{X} sin duda',
  '{X}!!! 🔥',
  'jaja es {X}',
  'me la sé: {X}',
];

export const DISTRACTORES = [
  'jajaja',
  'primer comentario',
  'saludos desde Quito 👋',
  'saludos desde Cuenca',
  'holaaa desde Guayaquil',
  'buenas noches, chat',
  'GG',
  '👀👀👀',
  '🔥🔥🔥',
  '😂😂😂',
  '💯',
  'qué setup tan bonito',
  '¿qué música es esa?',
  'llegué tarde, ¿qué me perdí?',
  'el chat va rapidísimo',
  '¿alguien más estudiando? 📚',
  'ni idea jaja',
  'hmm 🤔',
  'la pregunta está difícil',
  'clipeen eso 🎬',
  '¿a qué hora es el torneo?',
  'saludos a mi prima que está viendo',
  'no sé, pero saludos',
  '¿cuál era la pregunta?',
  'Nova, ¿me saludas? 🙏',
  'esas luces 😍',
  'lol',
  'ayer no pude ver el directo 😭',
];

export const USUARIOS = [
  { nombre: 'pixel_andino', color: '#67e8f9', insignia: '🎧' },
  { nombre: 'lunaRex', color: '#fda4af', insignia: '💎' },
  { nombre: 'kevo.exe', color: '#fcd34d', insignia: '' },
  { nombre: 'cami_sk8', color: '#93c5fd', insignia: '🛹' },
  { nombre: 'ZetaMora', color: '#fdba74', insignia: '🧠' },
  { nombre: 'nachito2011', color: '#86efac', insignia: '🌱' },
  { nombre: 'vale.draws', color: '#f9a8d4', insignia: '🎨' },
  { nombre: 'TioByte', color: '#a5f3fc', insignia: '🛰️' },
  { nombre: 'majo_qtx', color: '#fecaca', insignia: '' },
  { nombre: 'ElCondorGG', color: '#fde68a', insignia: '🦅' },
  { nombre: 'sofi.wav', color: '#bae6fd', insignia: '🎵' },
  { nombre: 'brunoPlay', color: '#fed7aa', insignia: '' },
  { nombre: 'dani_lof1', color: '#bbf7d0', insignia: '☕' },
  { nombre: 'Ari404', color: '#e9d5ff', insignia: '🌙' },
  { nombre: 'mateo.tkd', color: '#99f6e4', insignia: '🥋' },
  { nombre: 'paula_volcán', color: '#fca5a5', insignia: '🌋' },
];

/** Escribe una respuesta con una plantilla. */
export function escribirRespuesta(texto, plantilla) {
  return plantilla.replace('{X}', texto);
}

function elegir(lista, aleatorio) {
  return lista[Math.floor(aleatorio() * lista.length) % lista.length];
}

/**
 * Genera un bloque de mensajes del chat para una ronda.
 * - La correcta aparece `repCorrecta` veces (escrita de formas distintas).
 * - Cada incorrecta aparece 1 vez (2 si hay pocas opciones), también con plantillas variadas.
 * - El resto son distractores sin respuesta.
 * - En el primer bloque (bloque 0) no hay respuestas en las 2 primeras posiciones (tiempo para leer)
 *   y la primera correcta llega entre las posiciones 2 y 6 (siempre hay una oportunidad pronto).
 * Devuelve [{ id, usuario, color, insignia, texto, tipo: 'correcta'|'incorrecta'|'distractor', indice }].
 */
export function generarBloque(ronda, { aleatorio = Math.random, bloque = 0, idInicial = 0, distractores = [], usuarios = USUARIOS, repCorrecta = 2, nDistractores = 7 } = {}) {
  const incorrectas = ronda.opciones.map((_, k) => k).filter((k) => k !== ronda.correcta);
  const repIncorrecta = incorrectas.length === 1 ? 2 : 1;
  const respuestas = [];
  const plantillasPorOpcion = new Map();
  const plantilla = (k) => {
    if (!plantillasPorOpcion.has(k)) plantillasPorOpcion.set(k, mezclar(PLANTILLAS, aleatorio));
    const lista = plantillasPorOpcion.get(k);
    return lista.shift() ?? elegir(PLANTILLAS, aleatorio);
  };
  for (let n = 0; n < repCorrecta; n++) respuestas.push({ tipo: 'correcta', indice: ronda.correcta });
  for (const k of incorrectas) for (let n = 0; n < repIncorrecta; n++) respuestas.push({ tipo: 'incorrecta', indice: k });

  const banco = [...DISTRACTORES, ...distractores.filter((d) => typeof d === 'string' && d.trim())];
  const distrac = mezclar(banco, aleatorio)
    .slice(0, nDistractores)
    .map((texto) => ({ tipo: 'distractor', indice: -1, texto }));
  while (distrac.length < nDistractores) distrac.push({ tipo: 'distractor', indice: -1, texto: elegir(banco, aleatorio) });

  let orden = mezclar([...respuestas, ...distrac], aleatorio);
  if (bloque === 0) {
    // Dos distractores al inicio
    for (let pos = 0; pos < 2; pos++) {
      if (orden[pos].tipo !== 'distractor') {
        const j = orden.findIndex((m, idx) => idx > 1 && m.tipo === 'distractor');
        if (j > -1) [orden[pos], orden[j]] = [orden[j], orden[pos]];
      }
    }
    // Primera correcta entre 2 y 6
    const primera = orden.findIndex((m) => m.tipo === 'correcta');
    if (primera > 6) {
      const destino = 2 + Math.floor(aleatorio() * 5);
      [orden[destino], orden[primera]] = [orden[primera], orden[destino]];
    }
  }

  let anterior = null;
  return orden.map((m, idx) => {
    let u = elegir(usuarios, aleatorio);
    if (anterior && u.nombre === anterior.nombre) u = usuarios[(usuarios.indexOf(u) + 1) % usuarios.length];
    anterior = u;
    const texto = m.tipo === 'distractor' ? m.texto : escribirRespuesta(ronda.opciones[m.indice], plantilla(m.indice));
    return { id: idInicial + idx, usuario: u.nombre, color: u.color, insignia: u.insignia, texto, tipo: m.tipo, indice: m.indice };
  });
}

/** Clasifica lo que pasa al fijar un mensaje. */
export function evaluarFijado(mensaje) {
  if (!mensaje) return 'nada';
  if (mensaje.tipo === 'correcta') return 'correcto';
  if (mensaje.tipo === 'incorrecta') return 'falso';
  return 'distractor';
}

/** Siguiente número de espectadores (paseo aleatorio acotado). */
export function fluctuarEspectadores(actual, aleatorio = Math.random, impulso = 0) {
  const delta = Math.round((aleatorio() - 0.45) * 40) + impulso;
  return Math.max(120, Math.min(99999, actual + delta));
}

/** Tiempo medio (s, 1 decimal) de una lista de tiempos en segundos. */
export function tiempoMedio(tiempos = []) {
  if (!tiempos.length) return 0;
  return Math.round((tiempos.reduce((a, b) => a + b, 0) / tiempos.length) * 10) / 10;
}
