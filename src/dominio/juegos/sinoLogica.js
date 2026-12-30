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
export const CALIBRAR_MS = 1000; // al empezar, mirando al frente este tiempo (con `crearLectorGesto(CALIBRAR_MS)`)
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

/**
 * Estado del lector de gestos (uno por partida). Con `calibrarMs` > 0 empieza pidiendo quedarse quieto (mirando al
 * frente) ese tiempo antes de leer el primer gesto; sin él, lee gestos desde el primer cuadro.
 */
export const crearLectorGesto = (calibrarMs = 0) => ({ historial: [], quieto: calibrarMs > 0, espera: calibrarMs > 0 ? calibrarMs : QUIETO_MS });

/** Al cambiar de afirmación: olvida lo anterior y pide quedarse quieto antes del siguiente gesto. */
export function pedirQuieto(lector) {
  lector.historial = [];
  lector.quieto = true;
  lector.espera = QUIETO_MS;
}

const limitar01 = (x) => Math.max(0, Math.min(1, x));

/**
 * Procesa una lectura (giro y cabeceo, o null si no hay cara) en el instante `t` (ms). Modifica `lector`.
 * @returns {{ estado: 'sinCara'|'quieto'|'listo', si: number, no: number, gesto: 'si'|'no'|null, pasos: number, progreso: number }}
 *   si / no: 0..1, cuánto se parece el movimiento actual a asentir / negar (para los indicadores).
 *   pasos: 0..2, cabeceos (o negaciones) ya hechos del gesto que domina (los dos puntos del contador).
 *   progreso: 0..1 mientras estado = 'quieto', cuánto falta para poder responder (el anillo de calibración).
 */
export function leerGesto(lector, giro, cabeceo, t) {
  if (giro == null || cabeceo == null || !Number.isFinite(giro) || !Number.isFinite(cabeceo)) {
    lector.historial = [];
    return { estado: 'sinCara', si: 0, no: 0, gesto: null, pasos: 0, progreso: 0 };
  }
  const h = lector.historial;
  h.push({ t, g: giro, c: cabeceo });
  while (h.length && t - h[0].t > VENTANA_MS) h.shift();

  if (lector.quieto) {
    // Quieto = hacia atrás desde ahora, cuánto tiempo la cabeza casi no se movió (ni en giro ni en cabeceo).
    const espera = lector.espera || QUIETO_MS;
    let gMin = giro;
    let gMax = giro;
    let cMin = cabeceo;
    let cMax = cabeceo;
    let desde = t;
    for (let k = h.length - 2; k >= 0; k--) {
      const m = h[k];
      gMin = Math.min(gMin, m.g);
      gMax = Math.max(gMax, m.g);
      cMin = Math.min(cMin, m.c);
      cMax = Math.max(cMax, m.c);
      if (gMax - gMin >= BANDA_NO * 1.5 || cMax - cMin >= BANDA_SI * 1.5) break;
      desde = m.t;
    }
    const quietoMs = t - desde;
    const cubre = h.length > 1 && h[0].t <= t - espera * 0.8;
    const progreso = limitar01(quietoMs / (espera * 0.8));
    if (cubre && progreso >= 1) {
      lector.quieto = false;
      lector.espera = QUIETO_MS;
      lector.historial = [h[h.length - 1]];
      return { estado: 'quieto', si: 0, no: 0, gesto: null, pasos: 0, progreso: 1 };
    }
    return { estado: 'quieto', si: 0, no: 0, gesto: null, pasos: 0, progreso };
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
    return { estado: 'listo', si: gesto === 'si' ? 1 : 0, no: gesto === 'no' ? 1 : 0, gesto, pasos: 2, progreso: 0 };
  }
  // Un movimiento ya claro cuenta pasos: 1 cambio de dirección = 1, 2 = 2, 3 (gesto completo) = 2 cabeceos.
  const dom = dominaSi && energiaSi >= 0.4 ? v : dominaNo && energiaNo >= 0.4 ? hz : null;
  const pasos = dom ? Math.min(2, Math.ceil((dom.cambios * 2) / CAMBIOS)) : 0;
  return { estado: 'listo', si, no, gesto: null, pasos, progreso: 0 };
}
