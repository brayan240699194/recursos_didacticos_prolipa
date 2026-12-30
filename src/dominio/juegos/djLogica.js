// Lógica pura del juego «DJ de mezclas» (sin React ni Web Audio): se prueba con node:test.

/** Normaliza las rondas: acepta `preguntas` como alias, recorta a 4 opciones y descarta rondas inválidas. */
export function normalizarRondas(actividad = {}) {
  const lista = Array.isArray(actividad.rondas) ? actividad.rondas : Array.isArray(actividad.preguntas) ? actividad.preguntas : [];
  return lista
    .filter((r) => r && typeof r.pregunta === 'string' && Array.isArray(r.opciones) && r.opciones.length >= 2)
    .map((r) => {
      const opciones = r.opciones.slice(0, 4).map((o) => String(o ?? ''));
      let correcta = Number.isInteger(r.correcta) ? r.correcta : 0;
      if (correcta < 0 || correcta >= opciones.length) correcta = 0;
      return { ...r, opciones, correcta };
    });
}

// Emoji inicial: pictograma (con variantes, tonos de piel y uniones ZWJ), bandera o tecla numérica.
const RE_EMOJI = /^\s*((?:\p{Regional_Indicator}{2})|(?:[#*0-9]️?⃣)|(?:\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})*)*))\s*/u;

/** «🔋 Batería» → { emoji: '🔋', texto: 'Batería' }. Sin emoji → { emoji: null, texto }. */
export function separarEmoji(opcion = '') {
  const s = String(opcion);
  const m = s.match(RE_EMOJI);
  if (!m) return { emoji: null, texto: s.trim() };
  const texto = s.slice(m[0].length).trim();
  return { emoji: m[1], texto: texto || s.trim() };
}

/** Teclas 1-4 o A-D → índice de carátula (o -1). */
export function teclaAOpcion(tecla, n = 4) {
  if (typeof tecla !== 'string' || tecla.length !== 1) return -1;
  const k = tecla.toLowerCase();
  let i = -1;
  if (k >= '1' && k <= '4') i = k.charCodeAt(0) - 49;
  else if (k >= 'a' && k <= 'd') i = k.charCodeAt(0) - 97;
  return i >= 0 && i < n ? i : -1;
}

/**
 * Zona de soltar: 'dentro' si el punto cae en el rectángulo ampliado `margen` px,
 * 'cerca' si está a menos de `radio` px de él, si no 'lejos'.
 */
export function zonaSoltar(x, y, rect, margen = 48, radio = 150) {
  if (!rect) return 'lejos';
  const dx = Math.max(rect.left - x, 0, x - rect.right);
  const dy = Math.max(rect.top - y, 0, y - rect.bottom);
  const d = Math.hypot(dx, dy);
  if (d <= margen) return 'dentro';
  if (d <= radio) return 'cerca';
  return 'lejos';
}

/**
 * Imán de la zona de soltar: cuánto hay que desplazar la carátula (px) para acercarla al centro del vinilo
 * mientras el dedo está a menos de `radio` px de la zona. Cuanto más cerca, más fuerte (hasta `fuerza`).
 */
export function imanSoltar(x, y, rect, radio = 150, fuerza = 0.7) {
  if (!rect) return { dx: 0, dy: 0 };
  const fx = Math.max(rect.left - x, 0, x - rect.right);
  const fy = Math.max(rect.top - y, 0, y - rect.bottom);
  const d = Math.hypot(fx, fy);
  if (d >= radio) return { dx: 0, dy: 0 };
  const k = fuerza * (1 - d / radio);
  return { dx: ((rect.left + rect.right) / 2 - x) * k, dy: ((rect.top + rect.bottom) / 2 - y) * k };
}

// ---------- Música ----------
// Cada ronda trae su propia pista: tonalidad, tempo y progresión de acordes distintas.
const PROGRESIONES = [
  [0, 7, 9, 5], // I V vi IV
  [9, 5, 0, 7], // vi IV I V
  [0, 5, 7, 5], // I IV V IV
  [2, 7, 0, 9], // ii V I vi
  [0, 9, 5, 7], // I vi IV V
  [5, 0, 7, 9], // IV I V vi
];
const TONALIDADES = [0, 2, -3, 5, -1, 3, -5, 4];
const TEMPOS = [100, 94, 106, 98, 110, 92, 104];
const MENORES = new Set([2, 4, 9]);

export function midiAFrecuencia(m) {
  return 440 * 2 ** ((m - 69) / 12);
}

/** Pista de una ronda: { bpm, acordes: [[midi, midi, midi] × 4] }. */
export function pistaRonda(indice = 0) {
  const i = Math.abs(Math.trunc(indice));
  const prog = PROGRESIONES[i % PROGRESIONES.length];
  const tono = TONALIDADES[i % TONALIDADES.length];
  const acordes = prog.map((g) => {
    const raiz = 55 + tono + g;
    return [raiz, raiz + (MENORES.has(g) ? 3 : 4), raiz + 7];
  });
  return { bpm: TEMPOS[i % TEMPOS.length], acordes };
}

/** Qué suena en la semicorchea `paso` (16 por compás, 4 compases por vuelta). */
export function pasoPista(paso, pista) {
  const p = Math.max(0, Math.trunc(paso));
  const s = p % 16;
  const acorde = pista.acordes[Math.floor(p / 16) % pista.acordes.length];
  const arp = [0, 3, 6, 8, 11, 14].indexOf(s);
  return {
    bombo: s === 0 || s === 8 || s === 10,
    palmada: s === 4 || s === 12,
    hihat: s % 2 === 0 ? 'cerrado' : s === 15 ? 'abierto' : null,
    acorde: s === 0 ? acorde : null,
    bajo: s === 0 || s === 8 || s === 11 ? acorde[0] - 24 : null,
    arpegio: arp >= 0 ? acorde[arp % 3] + 12 : null,
  };
}

// ---------- Estética ----------
// Degradados sobrios de las carátulas y sus motivos geométricos (la opción sin emoji del docente se distingue por color y forma).
export const PALETAS = [
  ['#6d28d9', '#be185d'],
  ['#0e7490', '#3730a3'],
  ['#c2410c', '#9f1239'],
  ['#1d4ed8', '#7e22ce'],
  ['#a21caf', '#c2410c'],
  ['#b45309', '#7c2d12'],
  ['#be185d', '#4c1d95'],
  ['#0369a1', '#831843'],
];
export const MOTIVOS = ['ondas', 'circulos', 'rayas', 'sol', 'cuadros', 'estrellas'];

/** Carátula de la opción en la posición k de la ronda: distinta para cada posición de la misma ronda. */
export function caratula(indiceRonda = 0, k = 0) {
  const r = Math.abs(Math.trunc(indiceRonda));
  return { colores: PALETAS[(r * 3 + k) % PALETAS.length], motivo: MOTIVOS[(r + k * 5) % MOTIVOS.length] };
}
