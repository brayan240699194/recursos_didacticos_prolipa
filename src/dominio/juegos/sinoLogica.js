// «Sí o no con la cabeza» — lógica pura (sin DOM): afirmaciones de verdadero o falso y lectura de los
// gestos «asentir» (sí = verdadero) y «negar» (no = falso) con los puntos del detector de rostro.
//
// Puntos del detector BlazeFace (0..1 de la imagen sin espejar): 0 ojo derecho · 1 ojo izquierdo · 2 nariz.
// - Giro (horizontal): giroDe de cabezaLogica, en «distancias entre ojos».
// - Cabeceo (vertical): cuánto baja la nariz respecto de la línea de los ojos, en «distancias entre ojos».
// Un gesto es un vaivén: en la ventana de tiempo, el eje cambia de dirección al menos 2 veces (abajo-arriba-abajo
// o izquierda-derecha-izquierda) con amplitud suficiente y claramente más que el otro eje. Un solo giro largo
// (mirar a un lado y volver) no cuenta. Tras cada gesto hay que quedarse quieto un momento.

import { mezclar } from '../comun/utilidades.js';
import { giroDe } from './cabezaLogica.js';

export { giroDe };
export const VIDAS_SINO = 3;
export const SEGUNDOS_SINO = 12; // por afirmación
export const VENTANA_MS = 2000; // historial que se mira para reconocer un vaivén
export const QUIETO_MS = 400; // quieto tras un gesto (o al cambiar de afirmación) antes del siguiente
export const AMPLITUD_SI = 0.18; // recorrido mínimo del cabeceo para asentir (un «sí» claro, no un temblor)
export const AMPLITUD_NO = 0.28; // recorrido mínimo del giro para negar
const BANDA_SI = 0.08; // un cambio de dirección cuenta si se devuelve al menos esto (filtra el temblor)
const BANDA_NO = 0.12;
const DOMINIO = 1.6; // el eje del gesto debe moverse al menos 1,6 veces más (relativo) que el otro
const CAMBIOS = 3; // ida, vuelta, ida y vuelta: dos cabeceos (o dos negaciones) completos

/**
 * Afirmaciones listas para jugar (mezcladas). Descarta las que no tienen texto o no dicen si son verdaderas.
 * @returns {{ texto: string, verdadero: boolean, explicacion: string }[]}
 */
export function afirmacionesSino(actividad = {}, aleatorio = Math.random) {
  const lista = Array.isArray(actividad.afirmaciones) ? actividad.afirmaciones : [];
  const buenas = lista
    .filter((a) => a && typeof a.texto === 'string' && a.texto.trim() && typeof a.verdadero === 'boolean')
    .map((a) => ({ texto: a.texto.trim(), verdadero: a.verdadero, explicacion: typeof a.explicacion === 'string' ? a.explicacion.trim() : '' }));
  return mezclar(buenas, aleatorio);
}

/** Problemas de los datos (lista vacía = bien). */
export function problemasSino(actividad = {}) {
  return afirmacionesSino(actividad).length >= 2 ? [] : ['escribe al menos 2 afirmaciones (y si cada una es verdadera o falsa)'];
}

/** Cabeceo: cuánto baja la nariz respecto de los ojos (en distancias entre ojos), o null si faltan puntos. */
export function cabeceoDe(puntos) {
  const [ojoD, ojoI, nariz] = puntos || [];
  if (!ojoD || !ojoI || !nariz) return null;
  const distancia = Math.hypot(ojoI.x - ojoD.x, ojoI.y - ojoD.y);
  if (distancia < 0.01) return null;
  return (nariz.y - (ojoD.y + ojoI.y) / 2) / distancia;
}

/** Cambios de dirección (con banda muerta `banda`) y recorrido total de una serie de valores. */
export function vaivenes(valores, banda) {
  if (!valores.length) return { cambios: 0, rango: 0 };
  let min = valores[0];
  let max = valores[0];
  let dir = 0;
  let extremo = valores[0];
  let cambios = 0;
  for (const v of valores) {
    if (v < min) min = v;
    if (v > max) max = v;
    if (dir === 0) {
      if (Math.abs(v - extremo) >= banda) {
        dir = Math.sign(v - extremo);
        extremo = v;
      }
    } else if (dir > 0) {
      if (v > extremo) extremo = v;
      else if (extremo - v >= banda) {
        cambios++;
        dir = -1;
        extremo = v;
      }
    } else if (v < extremo) extremo = v;
    else if (v - extremo >= banda) {
      cambios++;
      dir = 1;
      extremo = v;
    }
  }
  return { cambios, rango: max - min };
}

/** Estado del lector de gestos (uno por partida). */
export const crearLectorGesto = () => ({ historial: [], quieto: false });

/** Al cambiar de afirmación: olvida lo anterior y pide quedarse quieto antes del siguiente gesto. */
export function pedirQuieto(lector) {
  lector.historial = [];
  lector.quieto = true;
}

const limitar01 = (x) => Math.max(0, Math.min(1, x));

/**
 * Procesa una lectura (giro y cabeceo, o null si no hay cara) en el instante `t` (ms). Modifica `lector`.
 * @returns {{ estado: 'sinCara'|'quieto'|'listo', si: number, no: number, gesto: 'si'|'no'|null }}
 *   si / no: 0..1, cuánto se parece el movimiento actual a asentir / negar (para los indicadores).
 */
export function leerGesto(lector, giro, cabeceo, t) {
  if (giro == null || cabeceo == null || !Number.isFinite(giro) || !Number.isFinite(cabeceo)) {
    lector.historial = [];
    return { estado: 'sinCara', si: 0, no: 0, gesto: null };
  }
  const h = lector.historial;
  h.push({ t, g: giro, c: cabeceo });
  while (h.length && t - h[0].t > VENTANA_MS) h.shift();

  if (lector.quieto) {
    // Quieto = en los últimos QUIETO_MS la cabeza casi no se movió (ni en giro ni en cabeceo).
    const recientes = h.filter((m) => t - m.t <= QUIETO_MS);
    const cubre = recientes.length > 1 && t - recientes[0].t >= QUIETO_MS * 0.8 && h[0].t <= t - QUIETO_MS * 0.8;
    const rg = vaivenes(recientes.map((m) => m.g), BANDA_NO).rango;
    const rc = vaivenes(recientes.map((m) => m.c), BANDA_SI).rango;
    if (cubre && rg < BANDA_NO * 1.5 && rc < BANDA_SI * 1.5) {
      lector.quieto = false;
      lector.historial = [h[h.length - 1]];
    }
    return { estado: 'quieto', si: 0, no: 0, gesto: null };
  }

  const v = vaivenes(h.map((m) => m.c), BANDA_SI);
  const hz = vaivenes(h.map((m) => m.g), BANDA_NO);
  const energiaSi = v.rango / AMPLITUD_SI;
  const energiaNo = hz.rango / AMPLITUD_NO;
  const dominaSi = energiaSi >= DOMINIO * energiaNo;
  const dominaNo = energiaNo >= DOMINIO * energiaSi;
  const si = dominaSi ? limitar01((Math.min(v.cambios, CAMBIOS) + limitar01(energiaSi)) / (CAMBIOS + 1)) : 0;
  const no = dominaNo ? limitar01((Math.min(hz.cambios, CAMBIOS) + limitar01(energiaNo)) / (CAMBIOS + 1)) : 0;

  let gesto = null;
  if (dominaSi && energiaSi >= 1 && v.cambios >= CAMBIOS) gesto = 'si';
  else if (dominaNo && energiaNo >= 1 && hz.cambios >= CAMBIOS) gesto = 'no';
  if (gesto) {
    pedirQuieto(lector);
    return { estado: 'listo', si: gesto === 'si' ? 1 : 0, no: gesto === 'no' ? 1 : 0, gesto };
  }
  return { estado: 'listo', si, no, gesto: null };
}
