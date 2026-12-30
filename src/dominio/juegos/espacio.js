// Lógica pura del juego «Atrapa en el espacio» (esquivar y atrapar). Sin DOM → se prueba con node:test.
// Unidades: píxeles lógicos del tablero (viewBox) y segundos. El eje y crece hacia abajo.
import { circuloRect } from './resortera.js';
import { limitar } from '../comun/utilidades.js';

export const ESPACIO = { ancho: 360, alto: 500, radioPieza: 42, naveY: 440, naveAncho: 54, naveAlto: 66 };
export const VEL_NAVE = 430; // px/s con la entrada al máximo (inclinación, teclas)
export const VEL_ARRASTRE = 950; // px/s máximos siguiendo el dedo
export const MAX_PIEZAS = 3;

const progreso = (indice, total) => (total > 1 ? limitar(indice / (total - 1), 0, 1) : 0);

/** Velocidad de caída (px/s): tranquila al principio y un poco más rápida en las últimas rondas. */
export function velocidadCaida(indice, total) {
  return Math.round(68 + 42 * progreso(indice, total));
}

/** Segundos entre una pieza y la siguiente (también se acorta un poco con las rondas). */
export function intervaloAparicion(indice, total) {
  return 2.1 - 0.5 * progreso(indice, total);
}

/** Centros x de los carriles por donde caen las piezas (separadas: nunca se tapan). */
export function carriles(ancho = ESPACIO.ancho, radio = ESPACIO.radioPieza, sep = 14) {
  const n = Math.max(1, Math.floor(ancho / (2 * radio + sep)));
  const paso = ancho / n;
  return Array.from({ length: n }, (_, k) => paso * (k + 0.5));
}

/**
 * Elige qué opción cae. La correcta aparece seguido: obligatoriamente si lleva `sinCorrecta` ≥ 2
 * apariciones sin salir, y con buena probabilidad en otro caso. Nunca dos copias de la correcta a la vez.
 */
export function elegirOpcion({ n, correcta, enPantalla = [], sinCorrecta = 0, rng = Math.random }) {
  const correctaVisible = enPantalla.includes(correcta);
  if (!correctaVisible && (sinCorrecta >= 2 || rng() < 0.45)) return correcta;
  let malas = Array.from({ length: n }, (_, k) => k).filter((k) => k !== correcta && !enPantalla.includes(k));
  if (!malas.length) {
    if (!correctaVisible) return correcta;
    malas = Array.from({ length: n }, (_, k) => k).filter((k) => k !== correcta);
  }
  if (!malas.length) return correcta;
  return malas[Math.min(malas.length - 1, Math.floor(rng() * malas.length))];
}

/**
 * Decide si cae una nueva pieza y dónde. Devuelve { opcion, x, y } o null si no hay sitio.
 * Reglas de separación: un carril está libre si la pieza más cercana ya bajó lo suficiente,
 * y nunca nacen dos piezas en la misma «fila» (quedan escalonadas, fáciles de esquivar).
 */
export function planificarAparicion({ piezas = [], n, correcta, sinCorrecta = 0, rng = Math.random, tablero = ESPACIO, maxPiezas = MAX_PIEZAS }) {
  if (piezas.length >= maxPiezas) return null;
  const r = tablero.radioPieza;
  if (piezas.some((p) => p.y < r * 1.2)) return null; // otra acaba de nacer: escalonar
  const libres = carriles(tablero.ancho, r).filter((x) => piezas.every((p) => Math.abs(p.x - x) >= 2 * r + 8 || p.y > r * 3.2));
  if (!libres.length) return null;
  const x = libres[Math.min(libres.length - 1, Math.floor(rng() * libres.length))];
  const opcion = elegirOpcion({ n, correcta, enPantalla: piezas.map((p) => p.opcion), sinCorrecta, rng });
  return { opcion, x, y: -r };
}

/** Mueve las piezas hacia abajo. Devuelve { piezas (aún visibles), escapadas (salieron por abajo) }. */
export function caerPiezas(piezas, dt, tablero = ESPACIO) {
  const quedan = [];
  const escapadas = [];
  for (const p of piezas) {
    const y = p.y + p.vel * dt;
    (y - tablero.radioPieza > tablero.alto ? escapadas : quedan).push({ ...p, y });
  }
  return { piezas: quedan, escapadas };
}

/**
 * Mueve la nave suavemente hacia la velocidad deseada (px/s) y la mantiene dentro del tablero.
 * nave = { x, vx }.
 */
export function moverNave(nave, velObjetivo, dt, tablero = ESPACIO) {
  const suavizado = 1 - Math.exp(-14 * dt);
  let vx = nave.vx + (velObjetivo - nave.vx) * suavizado;
  const min = tablero.naveAncho / 2 + 4;
  const max = tablero.ancho - min;
  let x = nave.x + vx * dt;
  if (x < min || x > max) {
    x = limitar(x, min, max);
    vx = 0;
  }
  return { x, vx };
}

/** Velocidad para seguir el dedo: rápida si está lejos, suave al llegar (sin pasarse). */
export function velocidadHaciaDedo(x, dedoX) {
  return limitar((dedoX - x) * 10, -VEL_ARRASTRE, VEL_ARRASTRE);
}

/** Caja de choque de la nave (algo más estrecha que el dibujo: más amable). */
export function cajaNave(x, tablero = ESPACIO) {
  const w = tablero.naveAncho * 0.8;
  return { x: x - w / 2, y: tablero.naveY - tablero.naveAlto / 2, w, h: tablero.naveAlto };
}

/**
 * ¿La pieza toca la nave? Para la correcta se usa casi todo el radio (fácil de atrapar) y para las
 * incorrectas solo el 70 % (fácil de esquivar): la dificultad queda a favor del niño.
 */
export function tocaNave(pieza, naveX, esCorrecta, tablero = ESPACIO) {
  const r = tablero.radioPieza * (esCorrecta ? 0.95 : 0.7);
  return circuloRect(pieza, r, cajaNave(naveX, tablero));
}

/**
 * Tablero para una escena de `cw × ch` píxeles: vertical (celular) → 360 de ancho y más alto; horizontal (PC, celular girado)
 * → más ancho que alto, con más carriles. `esc` es la escala de las piezas y de la nave; `kx` y `ky` escalan las velocidades
 * (lateral y de caída) para que el juego se sienta igual en cualquier tamaño.
 */
export function tableroEspacio(cw, ch) {
  const r = cw > 0 && ch > 0 ? cw / ch : 0.72;
  let ancho;
  let alto;
  if (r < 1) {
    ancho = 360;
    alto = limitar(Math.round(360 / r), 440, 700);
  } else {
    alto = r > 1.9 ? 340 : 400;
    ancho = limitar(Math.round(alto * r), 420, 1200);
  }
  const esc = limitar(alto / 500, 0.72, 1.12);
  return {
    ancho,
    alto,
    radioPieza: Math.round(ESPACIO.radioPieza * esc),
    naveAncho: Math.round(ESPACIO.naveAncho * esc),
    naveAlto: Math.round(ESPACIO.naveAlto * esc),
    naveY: alto - Math.round(60 * esc),
    esc,
    kx: limitar(ancho / 360, 1, 2.6),
    ky: alto / ESPACIO.alto,
  };
}
