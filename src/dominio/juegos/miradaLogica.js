// «Elige con la mirada» — lógica pura (sin DOM): rondas, lugar de las tarjetas, dirección de la mirada
// (cabeza + ojos) a partir de la malla del rostro de MediaPipe FaceLandmarker, y permanencia sobre una tarjeta.
//
// Malla (coordenadas 0..1 de la imagen SIN espejar): 1 punta de la nariz · 234 y 454 lados de la cara ·
// 10 frente · 152 mentón. Blendshapes de los ojos: eyeLookInLeft/OutLeft/UpLeft/DownLeft (y …Right),
// donde «Left»/«Right» son los ojos de la persona.
// En la pantalla el video va espejado: la izquierda de la persona es la izquierda de la pantalla.

import { limitar, mezclar } from '../comun/utilidades.js';
import { normalizarRondas } from './kartLogica.js';

export const VIDAS_MIRADA = 3;
export const SEGUNDOS_MIRADA = 20; // por ronda
export const PERMANENCIA_MS = 900; // sostener la mirada (leyendo) sobre una tarjeta para elegirla
export const GRACIA_MS = 350; // un temblor corto fuera de la tarjeta no reinicia la cuenta
export const CALIBRACION_MS = 1000; // mirar la estrella del centro para saber dónde está «el frente»
export const PESO_OJOS_X = 0.5; // cuánto suman los ojos al giro de la cabeza
export const PESO_OJOS_Y = 0.35;
export const GANANCIA_X = 4.6; // un giro pequeño (≈ 0,1) ya llega al borde
export const GANANCIA_Y = 7;
export const ZONA_CENTRO = 0.13; // alrededor del centro no se elige nada (para descansar la vista)

/**
 * Rondas listas para jugar: pregunta y 2–4 opciones en orden al azar.
 * @returns {{ pregunta: string, opciones: string[], correcta: number, explicacion: string }[]}
 */
export function rondasMirada(actividad = {}, aleatorio = Math.random) {
  return normalizarRondas(actividad).map((r) => {
    const orden = mezclar(r.opciones.map((_, k) => k), aleatorio);
    return { pregunta: r.pregunta, opciones: orden.map((k) => r.opciones[k]), correcta: orden.indexOf(r.correcta), explicacion: r.explicacion };
  });
}

/** Problemas de los datos (lista vacía = bien). */
export function problemasMirada(actividad = {}) {
  return normalizarRondas(actividad).length ? [] : ['escribe al menos una pregunta con 2 a 4 respuestas'];
}

/**
 * Lugar de cada tarjeta en el escenario (fracciones 0..1 del ancho y del alto), lejos del centro:
 * 2 → izquierda y derecha · 3 → arriba a los lados y abajo al centro · 4 → las cuatro esquinas.
 */
export function lugaresTarjetas(n) {
  const w = 0.34;
  const h = 0.34;
  if (n <= 2)
    return [
      { x: 0.03, y: 0.3, w, h: 0.4 },
      { x: 0.63, y: 0.3, w, h: 0.4 },
    ];
  const arriba = [
    { x: 0.03, y: 0.04, w, h },
    { x: 0.63, y: 0.04, w, h },
  ];
  if (n === 3) return [...arriba, { x: 0.33, y: 0.62, w, h }];
  return [...arriba, { x: 0.03, y: 0.62, w, h }, { x: 0.63, y: 0.62, w, h }];
}

/**
 * Dirección de la mirada en coordenadas de la pantalla espejada (sin calibrar):
 * x > 0 = hacia la derecha de la pantalla, y > 0 = hacia abajo. null si faltan puntos.
 */
export function direccionDe(puntos, gestos = {}) {
  const nariz = puntos?.[1];
  const ladoA = puntos?.[234];
  const ladoB = puntos?.[454];
  const frente = puntos?.[10];
  const menton = puntos?.[152];
  if (!nariz || !ladoA || !ladoB || !frente || !menton) return null;
  const ancho = Math.abs(ladoB.x - ladoA.x);
  const alto = Math.abs(menton.y - frente.y);
  if (ancho < 0.02 || alto < 0.02) return null;
  // Cabeza: la nariz se corre en la imagen hacia el lado contrario (la imagen no está espejada).
  const giro = -(nariz.x - (ladoA.x + ladoB.x) / 2) / ancho;
  const cabeceo = (nariz.y - (frente.y + menton.y) / 2) / alto;
  const g = (k) => (Number.isFinite(gestos?.[k]) ? gestos[k] : 0);
  const haciaSuIzquierda = (g('eyeLookOutLeft') + g('eyeLookInRight')) / 2;
  const haciaSuDerecha = (g('eyeLookInLeft') + g('eyeLookOutRight')) / 2;
  const arriba = (g('eyeLookUpLeft') + g('eyeLookUpRight')) / 2;
  const abajo = (g('eyeLookDownLeft') + g('eyeLookDownRight')) / 2;
  return { x: giro + PESO_OJOS_X * (haciaSuDerecha - haciaSuIzquierda), y: cabeceo + PESO_OJOS_Y * (abajo - arriba) };
}

/** Calibración del centro: guarda direcciones durante CALIBRACION_MS y usa la mediana. */
export const crearCalibracion = () => ({ inicio: null, xs: [], ys: [], centro: null });

const mediana = (v) => {
  const o = [...v].sort((a, b) => a - b);
  return o[Math.floor(o.length / 2)];
};

/** Agrega una lectura. Devuelve { centro (o null mientras calibra), progreso 0..1 }. Modifica `cal`. */
export function calibrar(cal, dir, t, duracion = CALIBRACION_MS) {
  if (cal.centro) return { centro: cal.centro, progreso: 1 };
  if (!dir) return { centro: null, progreso: cal.inicio == null ? 0 : limitar((t - cal.inicio) / duracion, 0, 1) };
  if (cal.inicio == null) cal.inicio = t;
  cal.xs.push(dir.x);
  cal.ys.push(dir.y);
  const progreso = limitar((t - cal.inicio) / duracion, 0, 1);
  if (progreso >= 1 && cal.xs.length >= 5) cal.centro = { x: mediana(cal.xs), y: mediana(cal.ys) };
  return { centro: cal.centro, progreso };
}

/** Posición del cursor (0..1 del escenario) a partir de la dirección y el centro calibrado. */
export function cursorDe(dir, centro) {
  return {
    x: limitar(0.5 + GANANCIA_X * (dir.x - centro.x), 0.02, 0.98),
    y: limitar(0.5 + GANANCIA_Y * (dir.y - centro.y), 0.02, 0.98),
  };
}

/**
 * Tarjeta a la que se está mirando, o -1. Encima de una tarjeta (con margen) es esa; fuera de la zona
 * del centro cuenta la más cercana: basta mirar hacia su lado, no hace falta apuntar exacto.
 */
export function tarjetaBajo(cursor, lugares, margen = 0.03) {
  if (!cursor) return -1;
  const encima = lugares.findIndex((l) => cursor.x >= l.x - margen && cursor.x <= l.x + l.w + margen && cursor.y >= l.y - margen && cursor.y <= l.y + l.h + margen);
  if (encima >= 0) return encima;
  if (Math.hypot(cursor.x - 0.5, cursor.y - 0.5) < ZONA_CENTRO) return -1;
  let mejor = -1;
  let dist = Infinity;
  lugares.forEach((l, k) => {
    const d = Math.hypot(cursor.x - (l.x + l.w / 2), cursor.y - (l.y + l.h / 2));
    if (d < dist) {
      mejor = k;
      dist = d;
    }
  });
  return mejor;
}

/** Estado de la permanencia sobre las tarjetas (uno por partida). */
export const crearPermanencia = () => ({ indice: -1, desde: 0, ultimoDentro: 0, bloqueada: -1 });

/** Tras elegir (o al cambiar de ronda): hay que salir de esa tarjeta antes de poder elegir otra vez. */
export function soltarPermanencia(p, bloquear = p.indice) {
  p.bloqueada = bloquear;
  p.indice = -1;
}

/**
 * Procesa en el instante `t` la tarjeta bajo el cursor (-1 = ninguna). Modifica `p`.
 * @returns {{ indice: number, progreso: number, elegido: number }}  elegido = índice confirmado en esta lectura, o -1.
 */
export function leerPermanencia(p, bajo, t, duracion = PERMANENCIA_MS) {
  // Tarjeta bloqueada (recién elegida): no cuenta hasta que el cursor salga de ella.
  if (p.bloqueada >= 0) {
    if (bajo === p.bloqueada) return { indice: -1, progreso: 0, elegido: -1 };
    p.bloqueada = -1;
  }
  let actual = bajo;
  if (bajo === -1 && p.indice >= 0 && t - p.ultimoDentro < GRACIA_MS) actual = p.indice; // temblor corto
  if (actual !== p.indice) {
    p.indice = actual;
    p.desde = t;
  }
  if (bajo >= 0) p.ultimoDentro = t;
  if (actual < 0) return { indice: -1, progreso: 0, elegido: -1 };
  const progreso = limitar((t - p.desde) / duracion, 0, 1);
  if (progreso < 1) return { indice: actual, progreso, elegido: -1 };
  soltarPermanencia(p, actual);
  return { indice: actual, progreso: 1, elegido: actual };
}
