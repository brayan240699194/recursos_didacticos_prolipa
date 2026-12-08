// Lógica pura del «Chat de misterio» (sin React ni DOM): se prueba con node:test.

export const SEGUNDOS_CHAT = 15; // tiempo para responder antes de que el contacto se desconecte
export const VIDAS_CHAT = 3;

export const PERSONAJE_DEFECTO = { nombre: 'Sofi', avatar: '🦊', color: '#7c3aed' };

/** Primeros mensajes urgentes cuando la ronda no trae `contexto`. */
export const APERTURAS = [
  '¡Ayuda! Estoy atascada con la tarea 😰',
  'Oye, ¿me echas una mano? Es urgente 🙏',
  'Tengo prueba en 10 minutos y me surgió esta duda 😱',
  'En el grupo no nos ponemos de acuerdo… ¿quién tiene razón? 🤔',
  'Perdón por escribir tanto, pero esta no me sale 😅',
  'Necesito tu cerebro un segundo 🧠⚡',
];

/** Rondas de la actividad (acepta `preguntas` como alias) y descarta las mal formadas. */
export function rondasDe(actividad = {}) {
  const lista = actividad.rondas || actividad.preguntas || [];
  return lista.filter(
    (r) => r && typeof r.pregunta === 'string' && Array.isArray(r.opciones) && r.opciones.length >= 2 && Number.isInteger(r.correcta) && r.correcta >= 0 && r.correcta < r.opciones.length,
  );
}

/** Personaje del chat: acepta un objeto parcial o solo un nombre. */
export function personajeDe(actividad = {}) {
  const p = actividad.personaje;
  if (typeof p === 'string' && p.trim()) return { ...PERSONAJE_DEFECTO, nombre: p.trim() };
  if (p && typeof p === 'object') {
    return {
      nombre: (typeof p.nombre === 'string' && p.nombre.trim()) || PERSONAJE_DEFECTO.nombre,
      avatar: (typeof p.avatar === 'string' && p.avatar.trim()) || PERSONAJE_DEFECTO.avatar,
      color: /^#[0-9a-f]{3,8}$/i.test(p.color || '') ? p.color : PERSONAJE_DEFECTO.color,
    };
  }
  return { ...PERSONAJE_DEFECTO };
}

/** Mensajes con los que el personaje plantea la ronda: apertura (o `contexto`) y la pregunta. */
export function mensajesDeRonda(ronda, indice) {
  const apertura = typeof ronda.contexto === 'string' && ronda.contexto.trim() ? ronda.contexto.trim() : APERTURAS[indice % APERTURAS.length];
  return [apertura, ronda.pregunta];
}

/** Tiempo (ms) que el personaje "escribe" un mensaje: proporcional a su largo, con límites. */
export function retrasoEscritura(texto = '', reducido = false) {
  if (reducido) return 250;
  return Math.round(Math.min(1700, Math.max(550, 380 + texto.length * 22)));
}

/** Puntos de una respuesta correcta: base + bonus por rapidez (fracción de tiempo restante) + racha. */
export function puntosChat({ fraccion = 0, racha = 1, primerIntento = true }) {
  const f = Math.max(0, Math.min(1, fraccion));
  const base = primerIntento ? 100 : 50;
  const rapidez = Math.round(f * 60);
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 15;
  return base + rapidez + bonoRacha;
}

/** "HH:MM" con dos dígitos. */
export function horaChat(fecha = new Date()) {
  return `${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}`;
}

/** Tecla → posición de la opción (1-4 o A-D). Devuelve -1 si no corresponde. */
export function teclaAOpcion(tecla = '', n = 4) {
  const t = String(tecla).toLowerCase();
  let k = -1;
  if (/^[1-4]$/.test(t)) k = Number(t) - 1;
  else if (/^[a-d]$/.test(t)) k = t.charCodeAt(0) - 97;
  return k >= 0 && k < n ? k : -1;
}

/** Media en segundos (1 decimal) de una lista de milisegundos; 0 si está vacía. */
export function mediaSegundos(ms = []) {
  if (!ms.length) return 0;
  return Math.round(ms.reduce((a, b) => a + b, 0) / ms.length / 100) / 10;
}
