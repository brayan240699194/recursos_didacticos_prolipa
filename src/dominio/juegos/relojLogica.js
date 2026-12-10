// Lógica pura de «El reloj» (sin React ni DOM): se prueba con node:test.
//
// Los ejercicios se generan al momento; el docente elige el modo y el nivel.
//   - leer:  se ve un reloj de manecillas → «¿qué hora es?» (opciones digitales)
//   - poner: se pide una hora → el niño mueve las manecillas con los botones hasta ponerla
// Una hora es { h: 1..12, m: 0..59 }.

import { limitar, mezclar } from '../comun/utilidades.js';

export const MODOS = { mixto: 'Un poco de todo', leer: 'Leer el reloj', poner: 'Poner la hora' };
export const NIVELES = {
  hora: { nombre: 'En punto', paso: 60 },
  media: { nombre: 'En punto y media hora', paso: 30 },
  cuartos: { nombre: 'Con cuartos (y cuarto, menos cuarto)', paso: 15 },
  cinco: { nombre: 'De 5 en 5 minutos', paso: 5 },
  minuto: { nombre: 'Minuto a minuto', paso: 1 },
};
export const RONDAS_MIN = 3;
export const RONDAS_MAX = 15;
export const RONDAS_DEFECTO = 8;
export const INTENTOS_RONDA = 2;

const entero = (v) => (v === '' || v == null ? NaN : Number(v));
const entre = (a, b, r) => a + Math.floor(r() * (b - a + 1));

export function configDe(actividad = {}) {
  const rondas = entero(actividad.rondas);
  return {
    modo: Object.hasOwn(MODOS, actividad.modo) ? actividad.modo : 'mixto',
    nivel: Object.hasOwn(NIVELES, actividad.nivel) ? actividad.nivel : 'cuartos',
    rondas: limitar(Number.isFinite(rondas) ? Math.round(rondas) : RONDAS_DEFECTO, RONDAS_MIN, RONDAS_MAX),
  };
}

export function problemasReloj(actividad = {}) {
  const out = [];
  const r = entero(actividad.rondas);
  if (Number.isFinite(r) && (r < RONDAS_MIN || r > RONDAS_MAX)) out.push(`las rondas deben estar entre ${RONDAS_MIN} y ${RONDAS_MAX}`);
  return out;
}

// ---------------------------------------------------------------- formato

export const clave = ({ h, m }) => `${h}:${String(m).padStart(2, '0')}`;
export const iguales = (a, b) => a.h === b.h && a.m === b.m;

const HORAS = ['', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];
const MINUTOS = { 5: 'cinco', 10: 'diez', 20: 'veinte', 25: 'veinticinco' };
const articulo = (h) => (h === 1 ? 'la una' : `las ${HORAS[h]}`);

/** {h:3,m:30} → «las tres y media»; {h:2,m:45} → «las tres menos cuarto». */
export function nombreHora({ h, m }) {
  if (m === 0) return `${articulo(h)} en punto`;
  if (m === 15) return `${articulo(h)} y cuarto`;
  if (m === 30) return `${articulo(h)} y media`;
  if (m > 30 && m % 5 === 0) {
    const resta = 60 - m;
    return `${articulo((h % 12) + 1)} menos ${resta === 15 ? 'cuarto' : MINUTOS[resta]}`;
  }
  return `${articulo(h)} y ${m % 5 === 0 ? MINUTOS[m] : m}`;
}

/** Ángulos (grados desde las 12, hacia la derecha) de cada manecilla. */
export const anguloMinutero = ({ m }) => m * 6;
export const anguloHorario = ({ h, m }) => (h % 12) * 30 + m * 0.5;

// ---------------------------------------------------------------- generación

/** Hora al azar que cabe en el nivel. */
export function generarHora(nivel, r = Math.random) {
  const paso = NIVELES[nivel]?.paso ?? 15;
  const h = entre(1, 12, r);
  const m = paso >= 60 ? 0 : entre(0, Math.floor(59 / paso), r) * paso;
  return { h, m };
}

/** Tres distractores creíbles (manecillas cambiadas, hora de más o de menos…) sin repetir la correcta. */
function distractores(hora, nivel, r) {
  const paso = NIVELES[nivel]?.paso ?? 15;
  const sig = (h, d) => ((h - 1 + d + 12) % 12) + 1;
  const cand = [];
  if (hora.m % 5 === 0 && hora.m !== 0) cand.push({ h: hora.m / 5, m: (hora.h * 5) % 60 }); // confunde las manecillas
  cand.push({ h: sig(hora.h, 1), m: hora.m }, { h: sig(hora.h, -1), m: hora.m });
  if (paso < 60) {
    const otro = (hora.m + (paso >= 30 ? 30 : paso)) % 60;
    const menos = (hora.m - (paso >= 30 ? 30 : paso) + 60) % 60;
    cand.push({ h: hora.h, m: otro }, { h: hora.h, m: menos });
  }
  for (let i = 0; i < 30; i++) cand.push(generarHora(nivel, r));
  const out = [];
  const vistas = new Set([clave(hora)]);
  for (const c of [...mezclar(cand.slice(0, 5), r), ...cand.slice(5)]) {
    const f = { h: c.h === 0 ? 12 : c.h, m: c.m };
    if (!vistas.has(clave(f))) {
      vistas.add(clave(f));
      out.push(f);
    }
    if (out.length >= 3) break;
  }
  return out;
}

/**
 * @returns leer: { tipo, hora, pregunta, opciones: [hora], correcta }
 *          poner: { tipo, hora, pregunta }
 */
export function generarRonda(tipo, cfg, r = Math.random, evitar = new Set()) {
  let hora = generarHora(cfg.nivel, r);
  for (let i = 0; i < 8 && evitar.has(clave(hora)); i++) hora = generarHora(cfg.nivel, r);
  if (tipo === 'poner') return { tipo, hora, pregunta: `Pon el reloj en ${clave(hora)}` };
  const opciones = mezclar([hora, ...distractores(hora, cfg.nivel, r)], r);
  return { tipo: 'leer', hora, pregunta: '¿Qué hora marca el reloj?', opciones, correcta: opciones.findIndex((o) => o === hora) };
}

export function generarPartida(cfg, r = Math.random) {
  const orden = cfg.modo === 'mixto' ? ['leer', 'poner'] : [cfg.modo];
  const rondas = [];
  const evitar = new Set();
  for (let k = 0; k < cfg.rondas; k++) {
    const ronda = generarRonda(orden[k % orden.length], cfg, r, evitar);
    rondas.push(ronda);
    evitar.add(clave(ronda.hora));
    if (evitar.size > 8) evitar.clear();
  }
  return rondas;
}

// ---------------------------------------------------------------- poner la hora

/** Pasos de cada botón: la hora siempre de 1 en 1; los minutos según el nivel (en punto: no hay botón). */
export const pasoMinutos = (nivel) => {
  const p = NIVELES[nivel]?.paso ?? 15;
  return p >= 60 ? 0 : p;
};

/** Mueve la hora (+1 / −1) con vuelta de 12 a 1. */
export const moverHora = ({ h, m }, d) => ({ h: ((h - 1 + d + 12) % 12) + 1, m });
/** Mueve los minutos de `paso` en `paso`, con vuelta (sin tocar la hora). */
export const moverMinutos = ({ h, m }, d, paso) => (paso ? { h, m: (((m + d * paso) % 60) + 60) % 60 } : { h, m });
/** Hora inicial al «poner»: nunca la pedida. */
export function horaInicial(objetivo, nivel) {
  const paso = pasoMinutos(nivel);
  const h = objetivo.h === 12 ? 6 : 12;
  return { h, m: paso && objetivo.m === 0 ? paso : 0 };
}

// ---------------------------------------------------------------- respuestas

export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'poner') return !!respuesta && iguales(respuesta, ronda.hora);
  return respuesta === ronda.correcta;
}

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'poner') {
    if (respuesta.h !== ronda.hora.h && respuesta.m !== ronda.hora.m) return 'Revisa la manecilla corta (las horas) y la larga (los minutos).';
    return respuesta.h !== ronda.hora.h ? 'Los minutos están bien; revisa la manecilla corta, la de las horas.' : 'La hora está bien; revisa la manecilla larga, la de los minutos.';
  }
  return 'La manecilla corta marca la hora y la larga los minutos: cada número vale 5 minutos.';
}

export function explicacionRonda(ronda) {
  const { hora } = ronda;
  const minuto = hora.m === 0 ? 'la larga está en el 12' : `la larga está en el ${Math.floor(hora.m / 5)}${hora.m % 5 ? ' y un poco más' : ''} (${hora.m} minutos)`;
  return `Son ${nombreHora(hora)} (${clave(hora)}): la manecilla corta señala cerca del ${hora.h} y ${minuto}.`;
}

export function puntosReloj({ intento = 1, racha = 1 }) {
  const base = intento <= 1 ? 100 : 50;
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 20;
  return { base, racha: bonoRacha, total: base + bonoRacha };
}
