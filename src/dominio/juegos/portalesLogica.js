// Lógica pura de «Laberinto de portales» (sin React ni DOM): se prueba con node:test.
// El estudiante lleva a un personaje por un laberinto con UN solo camino a la puerta (los demás son callejones) moviendo
// el dedo frente a la cámara: el personaje camina hacia donde está el dedo, sin atravesar paredes.
// Hay llaves 🔑 (cada una pide responder una pregunta) y la puerta 🚪 solo abre con todas. Además hay portales 🌀 por
// parejas: al pisar uno, el personaje aparece en el otro, en otro camino (puede ser un atajo o llevarlo lejos).

import { limitar, mezclar } from '../comun/utilidades.js';
import { camino, generarLaberinto, preguntasPropias } from './robotLaberintoLogica.js';
import { aplicarOrden, colocarLlaves, direccionInicial, imagenValida, personajeDe, PERSONAJES, repartirPreguntas, vecino } from './vozLaberintoLogica.js';

// Tamaño en casillas (ancho × alto en pantalla horizontal; en celular vertical se gira). El dedo necesita casillas grandes.
export const NIVELES_PORTALES = {
  facil: { cols: 7, filas: 5, nombre: 'Fácil' },
  medio: { cols: 9, filas: 6, nombre: 'Medio' },
  dificil: { cols: 12, filas: 8, nombre: 'Difícil' },
};

export const VIDAS_PORTALES = 3; // respuestas equivocadas que se permiten en cada laberinto
export const LABERINTOS_MIN = 1;
export const LABERINTOS_MAX = 5;
export const LABERINTOS_POR_DEFECTO = 2;
export const LLAVES_MIN = 0; // 0 = la puerta ya está abierta
export const LLAVES_MAX = 5;
export const LLAVES_POR_DEFECTO = 2;
export const PORTALES_MIN = 0; // parejas de portales por laberinto
export const PORTALES_MAX = 3;
export const PORTALES_POR_DEFECTO = 1;
export const PUNTOS_LLAVE = 50;
export const PUNTOS_LABERINTO = 100;
export const PASO_MS = 230; // un paso cada tanto mientras el dedo siga lejos del personaje
export const PORTAL_ESPERA_MS = 700; // al salir de un portal no se camina antes de esto (y hasta abrir la mano)
export const COLORES_PORTAL = ['#7c3aed', '#0891b2', '#ea580c'];

export { PERSONAJES, imagenValida, personajeDe };

/** Configuración del docente con valores seguros. */
export function configPortales(actividad = {}) {
  const nivel = Object.hasOwn(NIVELES_PORTALES, actividad.nivel) ? actividad.nivel : 'facil';
  const personaje = Object.hasOwn(PERSONAJES, actividad.personaje) ? actividad.personaje : 'raton';
  const entero = (valor, min, max, defecto) => {
    const n = Number(valor);
    return Number.isFinite(n) && valor !== '' && valor != null ? limitar(Math.round(n), min, max) : defecto;
  };
  return {
    nivel,
    personaje,
    personajeImagen: imagenValida(actividad.personajeImagen) ? actividad.personajeImagen : '',
    laberintos: entero(actividad.laberintos, LABERINTOS_MIN, LABERINTOS_MAX, LABERINTOS_POR_DEFECTO),
    llaves: entero(actividad.llaves, LLAVES_MIN, LLAVES_MAX, LLAVES_POR_DEFECTO),
    portales: entero(actividad.portales, PORTALES_MIN, PORTALES_MAX, PORTALES_POR_DEFECTO),
  };
}

/** Preguntas que hacen falta en toda la partida: una por llave de cada laberinto. */
export const preguntasNecesarias = (actividad = {}) => {
  const { laberintos, llaves } = configPortales(actividad);
  return laberintos * llaves;
};

/**
 * Parejas de portales [[a, b], …]: casillas libres (ni salida, ni puerta, ni llaves), separadas por un trayecto largo
 * para que cada portal quede en otro camino, y sin repetir casillas. Puede devolver menos parejas si no caben.
 */
export function colocarPortales(lab, pares, ocupadas = [], r = Math.random) {
  const usadas = new Set([lab.inicio, lab.meta, ...ocupadas]);
  const libres = [];
  for (let i = 0; i < lab.cols * lab.filas; i++) if (!usadas.has(i)) libres.push(i);
  const minimo = Math.max(4, Math.floor((lab.cols + lab.filas) / 2));
  const salida = [];
  for (let k = 0; k < pares; k++) {
    const disponibles = libres.filter((i) => !usadas.has(i));
    if (disponibles.length < 2) break;
    // se prueba con varias casillas de partida hasta encontrar una con pareja lejana
    const orden = mezclar(disponibles, r);
    let hecho = false;
    for (const a of orden) {
      const lejanas = disponibles.filter((b) => b !== a && camino(lab, a, b).length - 1 >= minimo);
      if (!lejanas.length) continue;
      const b = lejanas[Math.floor(r() * lejanas.length)];
      salida.push([a, b]);
      usadas.add(a);
      usadas.add(b);
      hecho = true;
      break;
    }
    if (!hecho) break;
  }
  return salida;
}

/** Portal de una casilla: { pareja, destino } o null. */
export function portalEn(portales, casilla) {
  for (let k = 0; k < portales.length; k++) {
    const [a, b] = portales[k];
    if (casilla === a) return { pareja: k, destino: b };
    if (casilla === b) return { pareja: k, destino: a };
  }
  return null;
}

/** Direcciones por donde se puede salir de una casilla (sin pared): subconjunto de ['arriba', 'derecha', 'abajo', 'izquierda']. */
export function salidasDe(lab, i) {
  return ['arriba', 'derecha', 'abajo', 'izquierda'].filter((_, d) => vecino(lab, i, d) >= 0);
}

/**
 * Un paso con portales: igual que `aplicarOrden`, pero si la casilla a la que llega es un portal el personaje aparece en el
 * otro. Devuelve { estado, resultado, portal? } con resultado 'avanza' | 'pared' | 'cerrada' | 'meta' | 'portal'.
 * Al aparecer no se vuelve a activar el portal de salida (solo se activa al pisarlo caminando).
 */
export function pasoConPortales(lab, estado, orden, portales = [], puertaAbierta = true) {
  const r = aplicarOrden(lab, estado, orden, puertaAbierta);
  if (r.resultado !== 'avanza') return r;
  const p = portalEn(portales, r.estado.i);
  if (!p) return r;
  return { estado: { i: p.destino, dir: r.estado.dir }, resultado: 'portal', portal: { desde: r.estado.i, hasta: p.destino, pareja: p.pareja, salidas: salidasDe(lab, p.destino) } };
}

/**
 * Hacia dónde dar el siguiente paso para acercarse al dedo. `px` y `py` están en casillas (0 = borde izquierdo/superior del
 * laberinto, `cols` = borde derecho). Prueba primero el eje en el que el dedo está más lejos y, si hay pared, el otro.
 * Devuelve 'arriba' | 'abajo' | 'izquierda' | 'derecha', o null si el dedo está sobre el personaje o no hay paso libre.
 */
export function ordenHacia(lab, i, px, py, zonaMuerta = 0.4) {
  const dx = px - ((i % lab.cols) + 0.5);
  const dy = py - (Math.floor(i / lab.cols) + 0.5);
  const horizontal = dx > 0 ? 'derecha' : 'izquierda';
  const vertical = dy > 0 ? 'abajo' : 'arriba';
  const candidatos = [];
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (Math.abs(dx) > zonaMuerta) candidatos.push(horizontal);
    if (Math.abs(dy) > zonaMuerta) candidatos.push(vertical);
  } else {
    if (Math.abs(dy) > zonaMuerta) candidatos.push(vertical);
    if (Math.abs(dx) > zonaMuerta) candidatos.push(horizontal);
  }
  const DIR = { arriba: 0, derecha: 1, abajo: 2, izquierda: 3 };
  return candidatos.find((o) => vecino(lab, i, DIR[o]) >= 0) ?? null;
}

/**
 * Los laberintos de la partida: [{ lab, dir, llaves (casillas), preguntas (una por llave), portales ([[a, b], …]) }].
 * `vertical` (celular en vertical) los hace más altos que anchos.
 */
export function armarPartidaPortales(actividad = {}, r = Math.random, vertical = false) {
  const { nivel, laberintos, llaves: cuantas, portales: pares } = configPortales(actividad);
  const { cols, filas } = NIVELES_PORTALES[nivel];
  const reparto = repartirPreguntas(preguntasPropias(actividad), laberintos * cuantas, r);
  return Array.from({ length: laberintos }, (_, n) => {
    const lab = vertical ? generarLaberinto(filas, cols, r) : generarLaberinto(cols, filas, r);
    const preguntas = reparto.slice(n * cuantas, (n + 1) * cuantas);
    const llaves = colocarLlaves(lab, preguntas.length, r);
    return { lab, dir: direccionInicial(lab), llaves, preguntas, portales: colocarPortales(lab, pares, llaves, r) };
  });
}

/** Puntos por salir por la puerta: 100 menos 10 por cada respuesta equivocada (nunca menos de 50). */
export const puntosLaberintoPortales = (fallos) => Math.max(50, PUNTOS_LABERINTO - 10 * fallos);

/** Problemas de una actividad «camara-portales» (lista vacía = datos buenos). */
export function problemasPortales(actividad = {}) {
  const out = [];
  if (actividad.nivel != null && actividad.nivel !== '' && !Object.hasOwn(NIVELES_PORTALES, actividad.nivel)) out.push('La dificultad del laberinto debe ser fácil, medio o difícil.');
  if (actividad.personaje != null && actividad.personaje !== '' && !Object.hasOwn(PERSONAJES, actividad.personaje)) out.push('El personaje debe ser ratón, gatito, perrito o conejito.');
  const fuera = (valor, min, max) => valor != null && valor !== '' && (!Number.isFinite(Number(valor)) || Number(valor) < min || Number(valor) > max);
  if (fuera(actividad.laberintos, LABERINTOS_MIN, LABERINTOS_MAX)) out.push(`Los laberintos deben ser de ${LABERINTOS_MIN} a ${LABERINTOS_MAX}.`);
  if (fuera(actividad.llaves, LLAVES_MIN, LLAVES_MAX)) out.push(`Las llaves deben ser de ${LLAVES_MIN} a ${LLAVES_MAX}.`);
  if (fuera(actividad.portales, PORTALES_MIN, PORTALES_MAX)) out.push(`Las parejas de portales deben ser de ${PORTALES_MIN} a ${PORTALES_MAX}.`);
  if (actividad.personajeImagen && !imagenValida(actividad.personajeImagen)) out.push('La imagen del personaje no se puede usar: sube otra más pequeña (PNG, JPG o WEBP).');
  const cfg = configPortales(actividad);
  const propias = preguntasPropias(actividad);
  const escritas = (Array.isArray(actividad.preguntas) ? actividad.preguntas : Array.isArray(actividad.rondas) ? actividad.rondas : []).filter((p) => String(p?.pregunta ?? '').trim());
  if (escritas.length > propias.length) out.push('Revisa tus preguntas: cada una necesita de 2 a 4 respuestas distintas y una marcada como correcta.');
  const hacen = preguntasNecesarias(actividad);
  if (hacen > 0 && propias.length < hacen) {
    const faltan = hacen - propias.length;
    out.push(`Faltan ${faltan} ${faltan === 1 ? 'pregunta' : 'preguntas'}: con ${cfg.laberintos} ${cfg.laberintos === 1 ? 'laberinto' : 'laberintos'} y ${cfg.llaves} ${cfg.llaves === 1 ? 'llave' : 'llaves'} en cada uno necesitas ${hacen} y tienes ${propias.length}.`);
  }
  return out;
}
