// Lógica pura de «Oferta relámpago» (sin React ni DOM): se prueba con node:test.

export const SEGUNDOS_OFERTA = 12; // duración constante de cada oferta flash
export const VIDAS_OFERTA = 3;
export const CAJA_MISTERIOSA = '🎁';

/** Rondas de la actividad (acepta `preguntas` como alias) y descarta las mal formadas. */
export function rondasDe(actividad = {}) {
  const lista = actividad.rondas || actividad.preguntas || [];
  return lista.filter(
    (r) =>
      r &&
      typeof r.pregunta === 'string' &&
      Array.isArray(r.opciones) &&
      r.opciones.length >= 2 &&
      r.opciones.length <= 4 &&
      Number.isInteger(r.correcta) &&
      r.correcta >= 0 &&
      r.correcta < r.opciones.length,
  );
}

// Emoji al inicio: pictograma (o bandera) con modificadores, selectores de variación y uniones ZWJ.
const EMOJI_INICIAL =
  /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})(?:️|\p{Emoji_Modifier}|‍\p{Extended_Pictographic}️?)*)\s*/u;

/** Separa el emoji inicial de una opción: «🔋 Batería» → { emoji: '🔋', nombre: 'Batería', misterio: false }. */
export function separarEmoji(texto = '') {
  const t = String(texto).trim();
  const m = t.match(EMOJI_INICIAL);
  if (!m) return { emoji: CAJA_MISTERIOSA, nombre: t, misterio: true };
  const nombre = t.slice(m[0].length).trim();
  return { emoji: m[1], nombre: nombre || t, misterio: false };
}

/**
 * Plan de stock de una ronda (por posición original de opción). Cada producto baja a un ritmo distinto
 * (curva propia). La correcta NUNCA llega a 0 durante la oferta; con 3 o más opciones, como mucho UN
 * distractor se agota antes de tiempo (pone presión sin dejar la respuesta sola por eliminación).
 */
export function planStock(n, correcta, aleatorio = Math.random) {
  const distractores = Array.from({ length: n }, (_, k) => k).filter((k) => k !== correcta);
  const seAgota = n >= 3 ? distractores[Math.floor(aleatorio() * distractores.length)] : -1;
  const descuentos = [20, 30, 40, 50, 60, 70];
  return Array.from({ length: n }, (_, k) => {
    const inicial = 9 + Math.floor(aleatorio() * 12); // 9..20
    const curva = 0.6 + aleatorio() * 1.2; // <1: baja rápido al principio; >1: se desploma al final
    const descuento = descuentos[Math.floor(aleatorio() * descuentos.length)];
    if (k === seAgota) return { inicial, final: 0, curva, agotaEn: 0.6 + aleatorio() * 0.25, descuento };
    const final = k === correcta ? 1 + Math.floor(aleatorio() * 3) : 1 + Math.floor(aleatorio() * 4);
    return { inicial, final, curva, agotaEn: null, descuento };
  });
}

/** Unidades que quedan de un producto cuando ha transcurrido la fracción `t` (0 → 1) de la oferta. */
export function stockEn(item, t) {
  const f = Math.max(0, Math.min(1, t));
  const fin = item.agotaEn ?? 1;
  if (f >= fin) return item.final;
  const p = f / fin;
  return Math.max(item.final, Math.ceil(item.inicial - (item.inicial - item.final) * p ** item.curva));
}

/** Puntos de una compra correcta: base + bonus por rapidez (fracción de tiempo restante) + racha. */
export function puntosOferta({ fraccion = 0, racha = 1, primerIntento = true }) {
  const f = Math.max(0, Math.min(1, fraccion));
  const base = primerIntento ? 100 : 50;
  const rapidez = Math.round(f * 50);
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 20;
  return { base, rapidez, racha: bonoRacha, total: base + rapidez + bonoRacha };
}

/** Tecla → posición de la tarjeta (1-4 o A-D). Devuelve -1 si no corresponde. */
export function teclaAOpcion(tecla = '', n = 4) {
  const t = String(tecla).toLowerCase();
  let k = -1;
  if (/^[1-4]$/.test(t)) k = Number(t) - 1;
  else if (/^[a-d]$/.test(t)) k = t.charCodeAt(0) - 97;
  return k >= 0 && k < n ? k : -1;
}

/** "0:09" a partir de segundos. */
export function formatoReloj(segundos) {
  const s = Math.max(0, Math.ceil(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Media (1 decimal) de una lista de segundos; 0 si está vacía. */
export function media(valores = []) {
  if (!valores.length) return 0;
  return Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 10) / 10;
}
