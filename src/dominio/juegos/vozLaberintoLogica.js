// Lógica pura de «Laberinto de voz» (sin React ni DOM): se prueba con node:test.
// El estudiante guía a un personaje por un laberinto DICIÉNDOLE hacia dónde ir, con las palabras que ve en pantalla:
// «izquierda», «derecha», «arriba» y «abajo». Son desde la vista del JUGADOR (como se ve la pantalla), no desde la del
// personaje: «izquierda» siempre lo mueve a la izquierda de la pantalla. El reconocimiento de voz está en la pantalla;
// aquí solo se entiende el texto y se mueve al personaje.

import { limitar } from '../comun/utilidades.js';
import { tokenizar } from '../comun/texto.js';
import { camino, generarLaberinto, TAMANOS } from './robotLaberintoLogica.js';

export const VIDAS_VOZ = 5; // choques contra la pared que se permiten en cada laberinto
export const LABERINTOS_MIN = 1;
export const LABERINTOS_MAX = 3;
export const LABERINTOS_POR_DEFECTO = 2;
export const ORDENES_MAX = 12; // tope por frase: evita que el ruido del salón dispare muchas órdenes

// Personajes que el docente puede elegir (y lo que buscan al final del laberinto).
export const PERSONAJES = {
  raton: { nombre: 'Ratón', emoji: '🐭', meta: '🧀', busca: 'el queso' },
  gato: { nombre: 'Gatito', emoji: '🐱', meta: '🐟', busca: 'el pescado' },
  perro: { nombre: 'Perrito', emoji: '🐶', meta: '🦴', busca: 'el hueso' },
  conejo: { nombre: 'Conejito', emoji: '🐰', meta: '🥕', busca: 'la zanahoria' },
};

export const NOMBRE_ORDEN = { arriba: 'Arriba', abajo: 'Abajo', izquierda: 'Izquierda', derecha: 'Derecha' };

// Solo cuentan las palabras que se muestran en los botones (ya sin tildes ni mayúsculas, como las entrega `tokenizar`).
export const PALABRAS = { arriba: 'arriba', abajo: 'abajo', izquierda: 'izquierda', derecha: 'derecha' };
const ORDEN_DE_PALABRA = new Map(Object.entries(PALABRAS).map(([orden, palabra]) => [palabra, orden]));

/** Órdenes que contiene una frase hablada, en el orden en que se dijeron: «arriba izquierda» → ['arriba', 'izquierda']. */
export function ordenesDe(texto = '') {
  const out = [];
  for (const palabra of tokenizar(texto)) {
    const orden = ORDEN_DE_PALABRA.get(palabra);
    if (orden) out.push(orden);
    if (out.length >= ORDENES_MAX) break;
  }
  return out;
}

// Direcciones en el sentido del reloj (como se ven en pantalla): 0 arriba, 1 derecha, 2 abajo, 3 izquierda.
const DELTAS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const DIR_DE_ORDEN = { arriba: 0, derecha: 1, abajo: 2, izquierda: 3 };
const ORDEN_DE_DIR = ['arriba', 'derecha', 'abajo', 'izquierda'];

/** Casilla vecina en una dirección, o -1 si hay pared (o se acaba el laberinto). */
export function vecino(lab, i, dir) {
  const x = i % lab.cols;
  const y = Math.floor(i / lab.cols);
  const [dx, dy] = DELTAS[dir];
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= lab.cols || ny >= lab.filas) return -1;
  const j = ny * lab.cols + nx;
  return lab.pasos[i].includes(j) ? j : -1;
}

/** Hacia dónde mira el personaje al empezar: hacia la primera casilla del camino a la meta. */
export function direccionInicial(lab) {
  const ruta = camino(lab, lab.inicio, lab.meta);
  if (ruta.length < 2) return 1;
  const dir = [0, 1, 2, 3].find((d) => vecino(lab, lab.inicio, d) === ruta[1]);
  return dir ?? 1;
}

/**
 * Aplica una orden: el personaje se mueve una casilla hacia ese lado de la pantalla si no hay pared.
 * Devuelve { estado: { i, dir }, resultado: 'avanza' | 'pared' | 'meta' | 'nada' }; `dir` es hacia dónde miró por última vez.
 */
export function aplicarOrden(lab, estado, orden) {
  const dir = DIR_DE_ORDEN[orden];
  if (dir == null) return { estado, resultado: 'nada' };
  const j = vecino(lab, estado.i, dir);
  if (j < 0) return { estado: { i: estado.i, dir }, resultado: 'pared' };
  return { estado: { i: j, dir }, resultado: j === lab.meta ? 'meta' : 'avanza' };
}

/** La orden que conviene decir ahora para ir por el camino más corto a la meta (la «pista»), o null si ya llegó. */
export function siguienteOrden(lab, estado) {
  const ruta = camino(lab, estado.i, lab.meta);
  if (ruta.length < 2) return null;
  const dir = [0, 1, 2, 3].find((d) => vecino(lab, estado.i, d) === ruta[1]);
  return dir == null ? null : ORDEN_DE_DIR[dir];
}

/** Configuración del docente con valores seguros: { nivel, laberintos, personaje }. */
export function configVoz(actividad = {}) {
  const nivel = Object.hasOwn(TAMANOS, actividad.nivel) ? actividad.nivel : 'facil';
  const personaje = Object.hasOwn(PERSONAJES, actividad.personaje) ? actividad.personaje : 'raton';
  const n = Number(actividad.laberintos);
  const laberintos = Number.isFinite(n) && actividad.laberintos !== '' && actividad.laberintos != null ? limitar(Math.round(n), LABERINTOS_MIN, LABERINTOS_MAX) : LABERINTOS_POR_DEFECTO;
  return { nivel, laberintos, personaje };
}

/**
 * Los laberintos de la partida: [{ lab, dir (hacia dónde mira al empezar), optimo (órdenes mínimas) }].
 * `vertical` (celular en vertical) los hace más altos que anchos, para que llenen la pantalla.
 */
export function armarPartida(actividad = {}, r = Math.random, vertical = false) {
  const { nivel, laberintos } = configVoz(actividad);
  const { cols, filas } = TAMANOS[nivel];
  return Array.from({ length: laberintos }, () => {
    const lab = vertical ? generarLaberinto(filas, cols, r) : generarLaberinto(cols, filas, r);
    return { lab, dir: direccionInicial(lab), optimo: camino(lab, lab.inicio, lab.meta).length - 1 };
  });
}

/** Puntos por llegar a la meta: 100 + hasta 100 por ir directo − 10 por cada choque (nunca menos de 50). */
export function puntosLaberinto({ ordenes, optimo, choques }) {
  const eficiencia = ordenes > 0 ? limitar(optimo / ordenes, 0, 1) : 0;
  return Math.max(50, Math.round(100 + 100 * eficiencia - 10 * choques));
}

/** Problemas de una actividad «voz-laberinto» (lista vacía = datos buenos). */
export function problemasVozLaberinto(actividad = {}) {
  const out = [];
  if (actividad.nivel != null && actividad.nivel !== '' && !Object.hasOwn(TAMANOS, actividad.nivel)) out.push('El tamaño del laberinto debe ser fácil, medio o difícil.');
  if (actividad.personaje != null && actividad.personaje !== '' && !Object.hasOwn(PERSONAJES, actividad.personaje)) out.push('El personaje debe ser ratón, gatito, perrito o conejito.');
  if (actividad.laberintos != null && actividad.laberintos !== '') {
    const n = Number(actividad.laberintos);
    if (!Number.isFinite(n) || n < LABERINTOS_MIN || n > LABERINTOS_MAX) out.push(`Los laberintos deben ser de ${LABERINTOS_MIN} a ${LABERINTOS_MAX}.`);
  }
  return out;
}
