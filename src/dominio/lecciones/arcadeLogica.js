// Lógica pura compartida por las actividades clásicas en «modo arcade» (opción múltiple, clasificar,
// ordenar palabras, completar la letra, dictado y escucha). Sin React ni DOM: se prueba con node:test.
import { limitar } from '../comun/utilidades.js';

export const VIDAS_ARCADE = 3;
/** Tiempo (ms) en el que todavía se gana algo de bonus por rapidez. Nunca penaliza: solo suma. */
export const OBJETIVO_RAPIDEZ = 12000;

/** Fracción de bonus por rapidez: 1 si respondió al instante, 0 si tardó `objetivo` ms o más. */
export function fraccionRapidez(ms, objetivo = OBJETIVO_RAPIDEZ) {
  if (!Number.isFinite(ms) || ms < 0 || !(objetivo > 0)) return 0;
  return limitar(1 - ms / objetivo);
}

/**
 * Puntos de un acierto: base (100 al primer intento, 50 si ya falló) + rapidez (hasta 50)
 * + racha (15 por acierto seguido a partir del segundo, máx. 75).
 */
export function puntosAcierto({ ms = Infinity, objetivo = OBJETIVO_RAPIDEZ, racha = 1, primerIntento = true } = {}) {
  const base = primerIntento ? 100 : 50;
  const rapidez = Math.round(fraccionRapidez(ms, objetivo) * 50);
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 15;
  return base + rapidez + bonoRacha;
}

/** Tecla → posición de opción: números 1-9 o letras A-I. Devuelve -1 si no corresponde. */
export function teclaAOpcion(tecla = '', n = 4) {
  const t = String(tecla).toLowerCase();
  let k = -1;
  if (/^[1-9]$/.test(t)) k = Number(t) - 1;
  else if (/^[a-i]$/.test(t)) k = t.charCodeAt(0) - 97;
  return k >= 0 && k < n ? k : -1;
}

/** Letra de la opción k (A, B, C…). */
export const letraOpcion = (k) => String.fromCharCode(65 + k);

/** Media en segundos (1 decimal) de una lista de milisegundos; 0 si está vacía. */
export function mediaSegundos(ms = []) {
  if (!ms.length) return 0;
  return Math.round(ms.reduce((a, b) => a + b, 0) / ms.length / 100) / 10;
}

/**
 * Posición donde insertar una ficha arrastrada dentro de una línea de fichas que puede tener
 * varias filas. `cajas` son los rectángulos ({ left, right, top, bottom }) de las fichas en orden.
 * Se inserta antes de la primera ficha que esté «después» del puntero (fila más abajo, o misma
 * fila y el puntero a la izquierda de su centro).
 */
export function indiceInsercion(cajas = [], x = 0, y = 0) {
  for (let k = 0; k < cajas.length; k++) {
    const c = cajas[k];
    if (y < c.top) return k; // el puntero está en una fila anterior
    if (y <= c.bottom && x < (c.left + c.right) / 2) return k;
  }
  return cajas.length;
}

/** Mueve el elemento de la posición `de` a la posición `a` (ya sin el elemento). Devuelve un arreglo nuevo. */
export function moverEn(lista = [], de, a) {
  const copia = lista.slice();
  const [x] = copia.splice(de, 1);
  copia.splice(Math.max(0, Math.min(a, copia.length)), 0, x);
  return copia;
}

/** Inserta `valor` en la posición `a` (o al final). Devuelve un arreglo nuevo. */
export function insertarEn(lista = [], valor, a = lista.length) {
  const copia = lista.slice();
  copia.splice(Math.max(0, Math.min(a, copia.length)), 0, valor);
  return copia;
}

/**
 * Qué palabras están en su lugar comparando con la frase correcta (sin distinguir mayúsculas,
 * tildes ni signos, con la misma función de normalización que la comprobación).
 */
export function palabrasEnSuLugar(palabras = [], frase = '', normalizar = (s) => s) {
  const correctas = String(frase).split(/\s+/).filter(Boolean);
  return palabras.map((p, k) => k < correctas.length && normalizar(p) === normalizar(correctas[k]));
}

/** Medalla de un ítem con dos intentos: 'oro' (primer intento), 'plata' (segundo) o 'nada'. */
export function medallaDe(correcto, intentos) {
  if (!correcto) return 'nada';
  return intentos <= 1 ? 'oro' : 'plata';
}

/** Vidas configurables por actividad: `vidas` entero 1-9, o false/0 para jugar sin vidas. Por defecto 3. */
/** Vidas de un juego: `actividad.vidas` (entero de 1 a 9, lo fija quien arma el recurso) o, si no hay, `defecto`. */
export function vidasJuego(actividad = {}, defecto = VIDAS_ARCADE) {
  const v = Number(actividad?.vidas);
  return Number.isInteger(v) && v >= 1 && v <= 9 ? v : defecto;
}

export function vidasDe(actividad = {}) {
  const v = actividad?.vidas;
  if (v === false || v === 0) return null;
  return Number.isInteger(v) && v > 0 && v <= 9 ? v : VIDAS_ARCADE;
}
