// Alimenta al monstruo: geometría del arrastre, apertura de la boca y mirada (funciones puras, sin DOM).
// Unidades: píxeles lógicos de la escena (viewBox).

export const ESCENA_MONSTRUO = {
  ancho: 360,
  alto: 540,
  boca: { x: 180, y: 222 }, // centro de la boca
  radioBoca: 64, // soltar dentro de este radio = dárselo de comer
  alcanceApertura: 230, // a esta distancia la boca empieza a abrirse
  filaComida: 432, // y del centro de las comidas en la bandeja
};

export const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Posición de reposo (x, y) de cada una de las `n` comidas, repartidas a lo ancho. */
export function lugaresComida(n, escena = ESCENA_MONSTRUO) {
  const k = Math.max(1, n);
  const ancho = escena.ancho / k;
  return Array.from({ length: k }, (_, i) => ({ x: Math.round(ancho * (i + 0.5)), y: escena.filaComida }));
}

/** Ancho disponible para la etiqueta de cada comida (sin chocar con la vecina). */
export function anchoEtiqueta(n, escena = ESCENA_MONSTRUO) {
  return Math.min(120, escena.ancho / Math.max(1, n) - 10);
}

/** Apertura de la boca 0..1 según lo cerca que está la comida (1 = encima de la boca). */
export function aperturaBoca(pos, escena = ESCENA_MONSTRUO) {
  if (!pos) return 0;
  const d = distancia(pos, escena.boca);
  const { radioBoca: r, alcanceApertura: lejos } = escena;
  if (d <= r) return 1;
  if (d >= lejos) return 0;
  const p = 1 - (d - r) / (lejos - r);
  return p * p * (3 - 2 * p); // suavizado
}

/** ¿La comida soltada en `pos` cae dentro de la boca? */
export function dentroDeBoca(pos, escena = ESCENA_MONSTRUO) {
  return !!pos && distancia(pos, escena.boca) <= escena.radioBoca;
}

/** Desplazamiento de la pupila (máx. `max` px) para mirar hacia `objetivo` desde el centro del ojo. */
export function mirada(ojo, objetivo, max = 7) {
  if (!objetivo) return { x: 0, y: 0 };
  const dx = objetivo.x - ojo.x;
  const dy = objetivo.y - ojo.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return { x: 0, y: 0 };
  const f = Math.min(1, d / 120) * max; // de cerca mira menos de lado
  return { x: (dx / d) * f, y: (dy / d) * f };
}

/** ¿Fue un toque simple (sin arrastrar)? */
export function esToque(desde, hasta, ms, { umbral = 10, maxMs = 450 } = {}) {
  return distancia(desde, hasta) <= umbral && ms <= maxMs;
}

/**
 * Punto de una trayectoria en arco de `a` a `b` (p de 0 a 1), con altura `altura` px hacia arriba.
 * Se usa para el escupitajo (vuelve en parábola) y para lanzar la comida a la boca.
 */
export function enArco(a, b, p, altura = 80) {
  const q = Math.max(0, Math.min(1, p));
  return { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q - altura * 4 * q * (1 - q) };
}

/** Acerca `actual` a `objetivo` de forma exponencial e independiente de los fps. */
export function acercar(actual, objetivo, dt, rapidez = 12) {
  return objetivo + (actual - objetivo) * Math.exp(-rapidez * dt);
}

/** Puntos por respuesta correcta: 10 base, la racha multiplica (×1, ×1.5, ×2… hasta ×3). */
export function puntosComida(racha) {
  return Math.round(10 * Math.min(3, 1 + (Math.max(1, racha) - 1) * 0.5));
}
