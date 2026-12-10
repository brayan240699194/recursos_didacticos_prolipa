// Piezas puras que comparten los juegos «de rondas» (dinero, medidas, calendario…), que usan MarcoRondas.jsx.
// Cada ronda da INTENTOS_RONDA intentos: 100 puntos al primero, 50 al segundo, más bono por racha.

import { limitar, mezclar } from '../comun/utilidades.js';

export const INTENTOS_RONDA = 2;
export const RONDAS_MIN = 3;
export const RONDAS_MAX = 15;
export const RONDAS_DEFECTO = 8;

export const entero = (v) => (v === '' || v == null ? NaN : Number(v));
/** Entero al azar entre a y b (incluidos). */
export const entre = (a, b, r = Math.random) => a + Math.floor(r() * (b - a + 1));
export const elegir = (lista, r = Math.random) => lista[Math.floor(r() * lista.length)];

/** Rondas pedidas, dentro de límites (con valor por defecto si el campo está vacío). */
export function rondasDe(actividad = {}) {
  const n = entero(actividad.rondas);
  return limitar(Number.isFinite(n) ? Math.round(n) : RONDAS_DEFECTO, RONDAS_MIN, RONDAS_MAX);
}

/** Un valor de lista (modo, nivel…) o el valor por defecto si no es válido. */
export const opcionDe = (valor, permitidos, defecto) => (Object.hasOwn(permitidos, valor) ? valor : defecto);

/** Problemas de rondas fuera de rango (lista vacía = OK). */
export function problemasRondas(actividad = {}) {
  const r = entero(actividad.rondas);
  return Number.isFinite(r) && (r < RONDAS_MIN || r > RONDAS_MAX) ? [`las rondas deben estar entre ${RONDAS_MIN} y ${RONDAS_MAX}`] : [];
}

/** Problemas de una lista de textos escrita por el docente: `{ min }` = cuántos se necesitan como mínimo. */
export function problemasLista(lista, { nombre, min = 0, valido = (t) => String(t ?? '').trim().length > 0 } = {}) {
  const usables = (Array.isArray(lista) ? lista : []).filter((t) => valido(t)).length;
  return usables < min ? [`escribe al menos ${min} ${nombre}`] : [];
}

export function puntosRonda({ intento = 1, racha = 1 }) {
  const base = intento <= 1 ? 100 : 50;
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 20;
  return { base, racha: bonoRacha, total: base + bonoRacha };
}

/**
 * Mezcla la respuesta correcta con distractores únicos (por `clave`) y devuelve { opciones, correcta }.
 * `candidatos` pueden traer repetidos o la propia correcta: se descartan.
 */
export function conDistractores(correcta, candidatos, cantidad = 3, clave = String, r = Math.random) {
  const vistas = new Set([clave(correcta)]);
  const extra = [];
  for (const c of mezclar(candidatos, r)) {
    if (extra.length >= cantidad) break;
    const k = clave(c);
    if (!vistas.has(k)) {
      vistas.add(k);
      extra.push(c);
    }
  }
  const opciones = mezclar([correcta, ...extra], r);
  return { opciones, correcta: opciones.findIndex((o) => clave(o) === clave(correcta)) };
}

/** Rondas que alternan los modos dados (en «mixto», todos por turno). */
export function partidaAlternada(modos, cantidad, crear, r = Math.random) {
  const rondas = [];
  const recientes = [];
  for (let k = 0; k < cantidad; k++) {
    let ronda = crear(modos[k % modos.length], r);
    for (let i = 0; i < 6 && recientes.includes(ronda.id); i++) ronda = crear(modos[k % modos.length], r);
    rondas.push(ronda);
    recientes.push(ronda.id);
    if (recientes.length > 4) recientes.shift();
  }
  return rondas;
}
