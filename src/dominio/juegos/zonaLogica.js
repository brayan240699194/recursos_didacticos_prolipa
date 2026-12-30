// Zona segura — lógica pura, sin DOM (fácil de probar).
// Mapa cuadrado visto desde arriba. Coordenadas en unidades del viewBox (0..LADO).
// Los refugios están en las 4 esquinas; la tormenta es todo lo que queda FUERA de un círculo
// centrado en el mapa cuyo radio se reduce de forma constante.

import { limitar, mezclar } from '../comun/utilidades.js';

export const LADO = 360;
export const CENTRO = { x: LADO / 2, y: LADO / 2 };
export const REFUGIO = { tam: 112, margen: 8 };
export const RADIO_JUGADOR = 14;
export const VELOCIDAD = 105; // unidades por segundo (velocidad máxima del personaje)
export const DURACION_TORMENTA = 17; // s hasta que la tormenta llega a las puertas de los refugios

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Esquinas: 0 arriba-izquierda · 1 arriba-derecha · 2 abajo-derecha · 3 abajo-izquierda. */
export const NOMBRE_ESQUINA = ['arriba a la izquierda', 'arriba a la derecha', 'abajo a la derecha', 'abajo a la izquierda'];

/** Rectángulos de los 4 refugios: { x, y, w, h, esquina, arriba, izquierda, interior } (interior = punto más cercano al centro). */
export function refugios(lado = LADO, { tam, margen } = REFUGIO) {
  return [0, 1, 2, 3].map((esquina) => {
    const izquierda = esquina === 0 || esquina === 3;
    const arriba = esquina < 2;
    const x = izquierda ? margen : lado - margen - tam;
    const y = arriba ? margen : lado - margen - tam;
    return { x, y, w: tam, h: tam, esquina, arriba, izquierda, interior: { x: izquierda ? x + tam : x, y: arriba ? y + tam : y } };
  });
}

/** Distancia del centro a la puerta (esquina interior) de un refugio. */
export const RADIO_PUERTAS = dist(CENTRO, refugios()[0].interior);
/** Radio de la tormenta al acabarse el tiempo: el justo para alcanzar a quien espera en una puerta. */
export const RADIO_LIMITE = Math.round(RADIO_PUERTAS + 16);
/** Radio inicial: la tormenta asoma justo por las esquinas del mapa. */
export const RADIO_INICIO = Math.hypot(LADO / 2, LADO / 2) - 6;

/**
 * Reparte las opciones en esquinas al azar. Devuelve un arreglo de 4: índice de la opción o null
 * (esquina sin refugio). Con 2-3 opciones solo esas esquinas tienen refugio.
 */
export function asignarEsquinas(nOpciones, aleatorio = Math.random) {
  const n = limitar(nOpciones, 1, 4);
  const esquinas = mezclar([0, 1, 2, 3], aleatorio).slice(0, n);
  const opciones = mezclar(Array.from({ length: n }, (_, k) => k), aleatorio);
  const res = [null, null, null, null];
  esquinas.forEach((e, k) => (res[e] = opciones[k]));
  return res;
}

/** Radio seguro de la tormenta tras `t` segundos (se cierra de forma constante; no baja de 0). */
export function radioTormenta(t, duracion = DURACION_TORMENTA, inicio = RADIO_INICIO, limite = RADIO_LIMITE) {
  const vel = (inicio - limite) / duracion;
  return Math.max(0, inicio - vel * Math.max(0, t));
}

/** Segundos que faltan para que la tormenta cubra las puertas (nunca negativo). */
export const tiempoRestante = (t, duracion = DURACION_TORMENTA) => Math.max(0, duracion - t);

/** ¿La tormenta alcanzó al personaje? (basta con que la mitad de su cuerpo quede fuera). */
export function alcanzado(pos, radio, centro = CENTRO, r = RADIO_JUGADOR) {
  return dist(pos, centro) + r * 0.5 > radio;
}

/** ¿Está `pos` dentro del refugio? (con un pequeño margen para que entre el cuerpo). */
export function dentroDe(pos, rect, holgura = 6) {
  return pos.x > rect.x + holgura && pos.x < rect.x + rect.w - holgura && pos.y > rect.y + holgura && pos.y < rect.y + rect.h - holgura;
}

/** Índice de la esquina cuyo refugio contiene `pos` (solo esquinas con opción y no cerradas) o -1. */
export function refugioEn(pos, asignacion, cerrados = [], rects = refugios()) {
  return rects.findIndex((r, k) => asignacion[k] != null && !cerrados.includes(k) && dentroDe(pos, r));
}

/** Centro de un refugio: a donde camina el personaje cuando se toca el refugio. */
export const centroRefugio = (rect) => ({ x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 });

/**
 * Refugio (con opción y sin cerrar) que se tocó en `punto`, con un margen de tolerancia alrededor
 * para quien apunta con poca precisión. -1 si el toque cayó en otro lugar.
 */
export function refugioTocado(punto, asignacion, cerrados = [], rects = refugios(), margen = 14) {
  return rects.findIndex(
    (r, k) =>
      asignacion[k] != null &&
      !cerrados.includes(k) &&
      punto.x >= r.x - margen &&
      punto.x <= r.x + r.w + margen &&
      punto.y >= r.y - margen &&
      punto.y <= r.y + r.h + margen,
  );
}

/** Empuja `pos` fuera de un rectángulo (por el lado más cercano). Para refugios cerrados. */
export function sacarDe(pos, rect, r = RADIO_JUGADOR * 0.6) {
  const x0 = rect.x - r;
  const x1 = rect.x + rect.w + r;
  const y0 = rect.y - r;
  const y1 = rect.y + rect.h + r;
  if (pos.x <= x0 || pos.x >= x1 || pos.y <= y0 || pos.y >= y1) return pos;
  const opciones = [
    { d: pos.x - x0, p: { x: x0, y: pos.y } },
    { d: x1 - pos.x, p: { x: x1, y: pos.y } },
    { d: pos.y - y0, p: { x: pos.x, y: y0 } },
    { d: y1 - pos.y, p: { x: pos.x, y: y1 } },
  ];
  return opciones.sort((a, b) => a.d - b.d)[0].p;
}

/** Mantiene al personaje dentro del mapa. */
export function dentroDelMapa(pos, lado = LADO, r = RADIO_JUGADOR) {
  return { x: limitar(pos.x, r, lado - r), y: limitar(pos.y, r, lado - r) };
}

/** Avanza hacia `objetivo` sin superar la velocidad máxima (no se pasa del objetivo). */
export function moverHacia(pos, objetivo, dt, vel = VELOCIDAD) {
  const dx = objetivo.x - pos.x;
  const dy = objetivo.y - pos.y;
  const d = Math.hypot(dx, dy);
  const paso = vel * dt;
  if (d <= paso || d === 0) return { x: objetivo.x, y: objetivo.y };
  return { x: pos.x + (dx / d) * paso, y: pos.y + (dy / d) * paso };
}

/** Avanza en una dirección (teclado/botones); la diagonal no es más rápida. */
export function moverDireccion(pos, dir, dt, vel = VELOCIDAD) {
  const d = Math.hypot(dir.x, dir.y);
  if (!d) return { ...pos };
  return { x: pos.x + (dir.x / d) * vel * dt, y: pos.y + (dir.y / d) * vel * dt };
}

/** Punto al que sale expulsado el personaje desde un refugio equivocado (hacia el centro). */
export function puntoExpulsion(rect, centro = CENTRO, fraccion = 0.45) {
  const p = rect.interior;
  return { x: centro.x + (p.x - centro.x) * fraccion, y: centro.y + (p.y - centro.y) * fraccion };
}

/** Tiempo medio (s, con un decimal) de una lista de tiempos; 0 si está vacía. */
export function tiempoMedio(tiempos) {
  if (!tiempos.length) return 0;
  return Math.round((tiempos.reduce((a, b) => a + b, 0) / tiempos.length) * 10) / 10;
}

/** Normaliza los datos de la actividad (acepta `preguntas` como alias y descarta rondas inválidas). */
export function normalizarRondas(actividad = {}) {
  const lista = actividad.rondas || actividad.preguntas || [];
  return lista
    .filter((r) => r && Array.isArray(r.opciones) && r.opciones.length >= 2)
    .map((r) => {
      const opciones = r.opciones.slice(0, 4).map(String);
      const correcta = Number.isInteger(r.correcta) && r.correcta >= 0 && r.correcta < opciones.length ? r.correcta : 0;
      return { pregunta: String(r.pregunta ?? ''), opciones, correcta, explicacion: r.explicacion };
    });
}
