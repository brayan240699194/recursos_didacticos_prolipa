// Lógica pura de «Fútbol del saber»: tablero que se adapta a la pantalla, arcos, porteros que patrullan y defensas.
// Sin DOM ni React: se prueba con node:test (tests/futbol.test.mjs). La física de la esfera sigue en fisica.js.
import { limitar } from '../comun/utilidades.js';
import { GROSOR_POSTE } from './fisica.js';

/** Franja de los arcos (arriba del tablero): la misma que usa el campo. */
export const ARCO = { y: 14, alto: 78 };
/** Alto de la caja del portero (justo delante de la línea de gol). */
export const ALTO_PORTERO = 14;
/** Primera fila donde pueden ir defensas: debajo de la línea de gol y de los porteros. */
export const YDEFENSAS = ARCO.y + ARCO.alto + ALTO_PORTERO + 44;

/**
 * Tablero lógico para una escena de `cw × ch` píxeles: vertical (celular) → 360 de ancho y más alto;
 * horizontal (PC, celular girado) → más ancho que alto. Así el campo llena la pantalla en cualquier forma.
 */
export function tableroFutbol(cw, ch) {
  const r = cw > 0 && ch > 0 ? cw / ch : 0.78;
  if (r < 1) return { ancho: 360, alto: limitar(Math.round(360 / r), 440, 700), radio: 13 };
  const alto = r > 1.9 ? 340 : 400;
  return { ancho: limitar(Math.round(alto * r), 400, 1200), alto, radio: 13 };
}

/** Arcos repartidos por la franja superior, centrados, sin pasar de un ancho cómodo. */
export function zonasArcos(n, tablero) {
  const margen = 8;
  const sep = 8;
  const maxW = n <= 2 ? 230 : n === 3 ? 190 : 160;
  const w = Math.min(maxW, (tablero.ancho - margen * 2 - sep * (n - 1)) / n);
  const x0 = (tablero.ancho - (n * w + sep * (n - 1))) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + sep), y: ARCO.y, w, h: ARCO.alto }));
}

/** Posición de salida del balón (punto penal). */
export const salidaDelBalon = (tablero) => ({ x: tablero.ancho / 2, y: tablero.alto - 34 });

/**
 * Datos del portero de un arco: patrulla de lado a lado entre los postes. Cada arco tiene su propio
 * ritmo y fase para que no se muevan todos iguales. Su caja de choque está delante de la línea de gol.
 */
export function porteroDe(zona, k = 0) {
  const interior = zona.w - 2 * GROSOR_POSTE;
  const w = limitar(Math.round(interior * 0.24), 14, 30);
  const amp = Math.max(0, (interior - w) / 2 - 1.5);
  return { w, alto: ALTO_PORTERO, y: zona.y + zona.h - 2, cx: zona.x + zona.w / 2, amp, periodo: 3.8 + (k % 2) * 0.9, fase: k * 1.9 };
}

/** Centro x del portero en el instante `t` (segundos). */
export const xPortero = (p, t) => p.cx + p.amp * Math.sin((2 * Math.PI * t) / p.periodo + p.fase);

/** Rectángulo sólido del portero en el instante `t` (para la física). */
export function cajaPortero(p, t) {
  return { x: xPortero(p, t) - p.w / 2, y: p.y, w: p.w, h: p.alto };
}

/**
 * Defensas (paredes) de cada mapa, en proporción al tablero: son 3 formas que se alternan por ronda.
 * Siempre dejan pasillos de al menos 3 diámetros del balón.
 */
export function mapasFutbol(tablero) {
  const { ancho: W, alto: H } = tablero;
  const top = YDEFENSAS;
  const area = Math.max(60, H - 78 - top);
  const g = 18; // grosor de una fila de defensas
  return [
    [
      { x: 0, y: top, w: 0.34 * W, h: g },
      { x: 0.66 * W, y: top, w: 0.34 * W, h: g },
      { x: 0.3 * W, y: top + 0.62 * area, w: 0.4 * W, h: g },
    ],
    [
      { x: 0, y: top + 0.08 * area, w: 0.6 * W, h: g },
      { x: 0.4 * W, y: top + 0.62 * area, w: 0.6 * W, h: g },
    ],
    [
      { x: 0.2 * W, y: top, w: g, h: 0.55 * area },
      { x: 0.8 * W - g, y: top + 0.4 * area, w: g, h: 0.6 * area },
      { x: 0.42 * W, y: top + 0.45 * area, w: 0.16 * W, h: g },
    ],
  ];
}

/** Distancia (hacia abajo desde la línea de gol) a partir de la cual se resalta el arco al que se acerca el balón. */
export const ALCANCE_ARCO = 150;

/**
 * Arco hacia el que va el balón: el que tiene encima (dentro de sus postes, con un poco de margen) cuando está a menos de
 * `ALCANCE_ARCO` de su línea de gol. Se resalta para que nadie elija un arco por un empujón sin darse cuenta. -1 si no hay.
 */
export function arcoDestacado(pos, zonas, radio = 13) {
  for (let n = 0; n < zonas.length; n++) {
    const z = zonas[n];
    if (Math.abs(pos.x - (z.x + z.w / 2)) <= z.w / 2 + radio * 0.5 && pos.y <= z.y + z.h + ALCANCE_ARCO) return n;
  }
  return -1;
}
