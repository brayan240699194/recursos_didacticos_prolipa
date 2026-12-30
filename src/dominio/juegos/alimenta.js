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

/** Zona de la boca para soltar la comida: su diámetro en pantalla nunca baja de 2 cm (≈ 76 px). */
export const BOCA_MIN_PX = 40; // radio mínimo en píxeles de pantalla
export const RADIO_BOCA_MAX = 110;
/** Radio (unidades del mundo) de la zona de la boca según los píxeles de pantalla por unidad del mundo. */
export function radioToqueBoca(pxPorUnidad, radio = ESCENA_MONSTRUO.radioBoca) {
  const px = Number.isFinite(pxPorUnidad) && pxPorUnidad > 0 ? pxPorUnidad : 1;
  return Math.min(RADIO_BOCA_MAX, Math.max(radio, Math.ceil(BOCA_MIN_PX / px)));
}

/**
 * Escena (mundo) para un área de pantalla con proporción `ratio` = ancho / alto.
 * - Alta o casi cuadrada (ratio < 1,15, celular vertical): la escena original, con el monstruo arriba y las comidas en una fila abajo.
 * - Ancha: el monstruo a la izquierda y las comidas en una cuadrícula a la derecha (`ancha: true`). `dx` es lo que se
 *   corre el dibujo del monstruo (se dibuja a 360 de ancho) y `boca` ya lleva ese desplazamiento.
 * Lo que sobre lo rellena el decorado, que se dibuja más allá de la escena.
 */
export function mundoMonstruo(ratio) {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : ESCENA_MONSTRUO.ancho / ESCENA_MONSTRUO.alto;
  if (r < 1.15) return { ...ESCENA_MONSTRUO, dx: 0, ancha: false };
  const alto = 400;
  const ancho = Math.round(Math.max(560, Math.min(960, alto * r)) / 2) * 2;
  const dx = Math.round(ancho * 0.27 - 180);
  const b = ESCENA_MONSTRUO.boca;
  return { ancho, alto, boca: { x: b.x + dx, y: b.y }, radioBoca: ESCENA_MONSTRUO.radioBoca, alcanceApertura: ESCENA_MONSTRUO.alcanceApertura, filaComida: 0, dx, ancha: true, suelo: 372 };
}

/** Posición de reposo (x, y) de cada una de las `n` comidas: en una fila (escena alta) o en una cuadrícula a la derecha (ancha). */
export function lugaresComida(n, escena = ESCENA_MONSTRUO) {
  const k = Math.max(1, n);
  if (escena.ancha) {
    const desde = escena.ancho * 0.54;
    const hasta = escena.ancho - 6;
    const colAncho = (hasta - desde) / 2;
    const filas = k <= 2 ? [236] : [112, 262];
    return Array.from({ length: k }, (_, i) => {
      const fila = k <= 2 ? 0 : Math.floor(i / 2);
      const enFila = k <= 2 ? k : Math.min(2, k - fila * 2);
      const col = k <= 2 ? i : i - fila * 2;
      const ancho = k <= 2 ? (hasta - desde) / k : colAncho;
      // una fila incompleta (3 comidas) queda centrada
      const corrimiento = k > 2 && enFila === 1 ? colAncho / 2 : 0;
      return { x: Math.round(desde + ancho * (col + 0.5) + corrimiento), y: filas[fila] };
    });
  }
  const ancho = escena.ancho / k;
  return Array.from({ length: k }, (_, i) => ({ x: Math.round(ancho * (i + 0.5)), y: escena.filaComida }));
}

/** Ancho disponible para la etiqueta de cada comida (sin chocar con la vecina). */
export function anchoEtiqueta(n, escena = ESCENA_MONSTRUO) {
  if (escena.ancha) return Math.min(150, ((escena.ancho * 0.46 - 6) / (n <= 2 ? n : 2)) - 10);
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
