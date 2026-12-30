// Lógica pura de «Laberinto» (sin React ni DOM): se prueba con node:test.
// Une «Laberinto de voz» y «Laberinto de portales»: el estudiante guía a un personaje por un laberinto con llaves-pregunta,
// una puerta y, si el docente quiere, portales por parejas. Elige el MANDO: voz, gesto (mano frente a la cámara) o táctil.
// Regla de este laberinto: NO se pierde ninguna vida por chocar con una pared (ni por una orden que no se puede ejecutar,
// como entrar a la puerta cerrada): las vidas solo se pierden al elegir una respuesta incorrecta en la pregunta de una llave.

import { limitar } from '../comun/utilidades.js';
import { preguntasPropias } from './robotLaberintoLogica.js';
import {
  ESTILOS_RESPUESTA, LABERINTOS_MAX, LABERINTOS_MIN, LLAVES_MAX, LLAVES_MIN, NIVELES_VOZ, PERSONAJES, armarPartida, configVoz, imagenValida, preguntasNecesarias as preguntasVoz,
} from './vozLaberintoLogica.js';
import { NIVELES_PORTALES, PORTALES_MAX, PORTALES_MIN, armarPartidaPortales, colocarPortales } from './portalesLogica.js';

export const VIDAS_LABERINTO = 3; // respuestas equivocadas que se permiten en cada laberinto

// Los tres mandos. `voz` y `tactil` comparten pantalla (cruceta de flechas); `gesto` usa la cámara.
export const MANDOS = {
  voz: { nombre: 'Voz' },
  gesto: { nombre: 'Gesto' },
  tactil: { nombre: 'Táctil' },
};

// Los ids antiguos siguen funcionando como alias del mismo componente, con su mando inicial sugerido.
export const ALIAS_LABERINTO = { 'voz-laberinto': 'voz', 'camara-portales': 'gesto' };
export const TIPO_LABERINTO = 'laberinto';
export const esTipoLaberinto = (tipo) => tipo === TIPO_LABERINTO || Object.hasOwn(ALIAS_LABERINTO, tipo);

/** El mando que se sugiere al empezar: el campo `mando` del docente o, si viene de un id antiguo, el suyo; si no, ninguno. */
export function mandoSugerido(actividad = {}) {
  if (Object.hasOwn(MANDOS, actividad.mando)) return actividad.mando;
  return Object.hasOwn(ALIAS_LABERINTO, actividad.tipo) ? ALIAS_LABERINTO[actividad.tipo] : null;
}

/**
 * Configuración con valores seguros: { nivel, personaje, personajeImagen, laberintos, llaves, respuestas, portales, mando }.
 * `portales` (parejas por laberinto, 0–3): 1 por defecto, salvo en actividades antiguas «voz-laberinto» (0, como eran).
 */
export function configLaberinto(actividad = {}) {
  const base = configVoz(actividad);
  const n = Number(actividad.portales);
  const defecto = actividad.tipo === 'voz-laberinto' ? 0 : 1;
  const portales = Number.isFinite(n) && actividad.portales !== '' && actividad.portales != null ? limitar(Math.round(n), PORTALES_MIN, PORTALES_MAX) : defecto;
  return { ...base, portales, mando: mandoSugerido(actividad) };
}

/** Preguntas que hacen falta en toda la partida: una por llave de cada laberinto. */
export const preguntasNecesarias = (actividad = {}) => preguntasVoz(actividad);

/** Tamaño del laberinto (casillas) según el mando: con la mano hacen falta casillas más grandes (sin «experto»). */
export function tamanoLaberinto(nivel, mando) {
  if (mando === 'gesto') return NIVELES_PORTALES[nivel] || NIVELES_PORTALES.dificil;
  return NIVELES_VOZ[nivel] || NIVELES_VOZ.facil;
}

/**
 * Vidas que quedan tras algo que pasó. Solo una respuesta incorrecta quita una vida: chocar con una pared, una puerta
 * cerrada, una orden que no se entiende o pisar un portal no cuestan nada.
 */
export function vidasTras(vidas, evento) {
  return evento === 'respuesta-mala' ? Math.max(0, vidas - 1) : vidas;
}

/**
 * Los laberintos de la partida para un mando: [{ lab, dir, llaves, preguntas, portales }].
 * `vertical` (celular en vertical) los hace más altos que anchos.
 */
export function armarPartidaLaberinto(actividad = {}, mando = 'tactil', r = Math.random, vertical = false) {
  const cfg = configLaberinto(actividad);
  if (mando === 'gesto') {
    return armarPartidaPortales({ ...actividad, nivel: Object.hasOwn(NIVELES_PORTALES, cfg.nivel) ? cfg.nivel : 'dificil', portales: cfg.portales }, r, vertical);
  }
  return armarPartida(actividad, r, vertical).map((p) => ({ ...p, portales: colocarPortales(p.lab, cfg.portales, p.llaves, r) }));
}

/** Problemas de una actividad «laberinto» (o de sus alias; lista vacía = datos buenos). */
export function problemasLaberinto(actividad = {}) {
  const out = [];
  if (actividad.nivel != null && actividad.nivel !== '' && !Object.hasOwn(NIVELES_VOZ, actividad.nivel)) out.push('La dificultad del laberinto debe ser fácil, medio, difícil o experto.');
  if (actividad.personaje != null && actividad.personaje !== '' && !Object.hasOwn(PERSONAJES, actividad.personaje)) out.push('El personaje debe ser ratón, gatito, perrito o conejito.');
  const fuera = (valor, min, max) => valor != null && valor !== '' && (!Number.isFinite(Number(valor)) || Number(valor) < min || Number(valor) > max);
  if (fuera(actividad.laberintos, LABERINTOS_MIN, LABERINTOS_MAX)) out.push(`Los laberintos deben ser de ${LABERINTOS_MIN} a ${LABERINTOS_MAX}.`);
  if (fuera(actividad.llaves, LLAVES_MIN, LLAVES_MAX)) out.push(`Las llaves deben ser de ${LLAVES_MIN} a ${LLAVES_MAX}.`);
  if (fuera(actividad.portales, PORTALES_MIN, PORTALES_MAX)) out.push(`Las parejas de portales deben ser de ${PORTALES_MIN} a ${PORTALES_MAX}.`);
  if (actividad.mando != null && actividad.mando !== '' && !Object.hasOwn(MANDOS, actividad.mando)) out.push('El mando debe ser voz, gesto o táctil.');
  if (actividad.respuestas != null && actividad.respuestas !== '' && !Object.hasOwn(ESTILOS_RESPUESTA, actividad.respuestas)) out.push('Las respuestas se nombran con números, letras u «opción 1».');
  if (actividad.personajeImagen && !imagenValida(actividad.personajeImagen)) out.push('La imagen del personaje no se puede usar: sube otra más pequeña (PNG, JPG o WEBP).');
  const cfg = configLaberinto(actividad);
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
