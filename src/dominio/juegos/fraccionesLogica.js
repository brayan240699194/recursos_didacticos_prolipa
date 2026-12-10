// Lógica pura de «Fracciones» (sin React ni DOM): se prueba con node:test.
//
// Los ejercicios se generan al momento (como en «Cálculo rápido»): el docente solo elige el modo, la figura
// y hasta qué denominador llegar. Una fracción es { num, den } propia (0 < num < den).
//   - leer:    se ve una figura con partes pintadas → «¿qué fracción es?» (opciones)
//   - pintar:  se pide una fracción → el niño pinta esas partes de la figura
//   - comparar: dos figuras → ¿cuál es mayor?, o «son iguales»

import { limitar, mezclar } from '../comun/utilidades.js';

export const MODOS = { mixto: 'Un poco de todo', leer: 'Leer fracciones', pintar: 'Pintar fracciones', comparar: 'Comparar fracciones' };
export const FIGURAS = { mixta: 'Pizza y barra', pizza: 'Pizza', barra: 'Barra' };
export const DEN_MIN = 3; // denominador máximo permitido más bajo (con 3 hay 1/2, 1/3 y 2/3)
export const DEN_MAX = 12;
export const DEN_DEFECTO = 8;
export const RONDAS_MIN = 3;
export const RONDAS_MAX = 15;
export const RONDAS_DEFECTO = 8;
export const INTENTOS_RONDA = 2;

const entre = (a, b, r) => a + Math.floor(r() * (b - a + 1));
const entero = (v) => (v === '' || v == null ? NaN : Number(v));

export const clave = (f) => `${f.num}/${f.den}`;
/** Dos fracciones valen lo mismo (1/2 y 2/4). */
export const iguales = (a, b) => a.num * b.den === b.num * a.den;
/** 1 si `a` es mayor, −1 si es menor, 0 si valen lo mismo. */
export const comparar = (a, b) => Math.sign(a.num * b.den - b.num * a.den);

/** «3/4» → { num: 3, den: 4 }; null si no es una fracción propia de denominador 2 a 12. */
export function parsearFraccion(texto) {
  const m = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*$/.exec(String(texto ?? ''));
  if (!m) return null;
  const num = Number(m[1]);
  const den = Number(m[2]);
  return num >= 1 && den >= 2 && den <= DEN_MAX && num < den ? { num, den } : null;
}

/** Fracciones que escribió el docente (sin repetir ni inválidas). */
export function fraccionesDe(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const t of Array.isArray(actividad.fracciones) ? actividad.fracciones : []) {
    const f = parsearFraccion(t);
    if (f && !vistas.has(clave(f))) {
      vistas.add(clave(f));
      out.push(f);
    }
  }
  return out;
}

/** Ajustes de la actividad, con valores por defecto y dentro de los límites. */
export function configDe(actividad = {}) {
  const den = entero(actividad.maxDenominador);
  const rondas = entero(actividad.rondas);
  return {
    modo: Object.hasOwn(MODOS, actividad.modo) ? actividad.modo : 'mixto',
    figura: Object.hasOwn(FIGURAS, actividad.figura) ? actividad.figura : 'mixta',
    maxDen: limitar(Number.isFinite(den) ? Math.round(den) : DEN_DEFECTO, DEN_MIN, DEN_MAX),
    rondas: limitar(Number.isFinite(rondas) ? Math.round(rondas) : RONDAS_DEFECTO, RONDAS_MIN, RONDAS_MAX),
    fracciones: fraccionesDe(actividad),
  };
}

/** Problemas de la actividad en lenguaje sencillo para el docente (lista vacía = OK). */
export function problemasFracciones(actividad = {}) {
  const out = [];
  for (const t of Array.isArray(actividad.fracciones) ? actividad.fracciones : []) {
    if (String(t ?? '').trim() && !parsearFraccion(t)) out.push(`«${String(t).trim()}» no es una fracción válida (escribe, por ejemplo, 3/4: el número de arriba menor que el de abajo, y de abajo hasta ${DEN_MAX})`);
  }
  const den = entero(actividad.maxDenominador);
  if (Number.isFinite(den) && (den < DEN_MIN || den > DEN_MAX)) out.push(`el denominador más grande debe estar entre ${DEN_MIN} y ${DEN_MAX}`);
  const r = entero(actividad.rondas);
  if (Number.isFinite(r) && (r < RONDAS_MIN || r > RONDAS_MAX)) out.push(`las rondas deben estar entre ${RONDAS_MIN} y ${RONDAS_MAX}`);
  return out;
}

// ---------------------------------------------------------------- nombres

const NOMBRE_DEN = { 2: ['medio', 'medios'], 3: ['tercio', 'tercios'], 4: ['cuarto', 'cuartos'], 5: ['quinto', 'quintos'], 6: ['sexto', 'sextos'], 7: ['séptimo', 'séptimos'], 8: ['octavo', 'octavos'], 9: ['noveno', 'novenos'], 10: ['décimo', 'décimos'], 11: ['onceavo', 'onceavos'], 12: ['doceavo', 'doceavos'] };
const NOMBRE_NUM = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once'];

/** Nombre de las partes en plural: 4 → «cuartos». */
export const nombrePartes = (den) => (NOMBRE_DEN[den] || [0, `partes de ${den}`])[1];

/** «3/4» → «tres cuartos» (para leerla en voz alta y para enseñar el nombre). */
export function nombreFraccion({ num, den }) {
  const [uno, varios] = NOMBRE_DEN[den] || [`parte de ${den}`, `partes de ${den}`];
  return `${NOMBRE_NUM[num] || num} ${num === 1 ? uno : varios}`;
}

// ---------------------------------------------------------------- generación

const todas = (maxDen) => {
  const out = [];
  for (let den = 2; den <= maxDen; den++) for (let num = 1; num < den; num++) out.push({ num, den });
  return out;
};

function elegirObjetivo(cfg, r, evitar) {
  const lista = cfg.fracciones.length ? cfg.fracciones : todas(cfg.maxDen);
  const sinRepetir = lista.filter((f) => !evitar.has(clave(f)));
  const base = sinRepetir.length ? sinRepetir : lista;
  return base[Math.floor(r() * base.length)];
}

/** Opciones de «leer»: la correcta y distractores que NO valen lo mismo (así no hay dos respuestas buenas). */
function opcionesLeer(objetivo, cfg, r) {
  const universo = cfg.fracciones.length >= 3 ? cfg.fracciones : todas(cfg.maxDen);
  const distintas = universo.filter((f) => !iguales(f, objetivo));
  const mismaDen = mezclar(distintas.filter((f) => f.den === objetivo.den), r);
  const mismoNum = mezclar(distintas.filter((f) => f.num === objetivo.num && f.den !== objetivo.den), r);
  const resto = mezclar(distintas, r);
  const elegidas = [];
  for (const f of [...mismaDen.slice(0, 2), ...mismoNum.slice(0, 1), ...resto]) {
    if (elegidas.length >= 3) break;
    if (!elegidas.some((e) => iguales(e, f))) elegidas.push(f);
  }
  const opciones = mezclar([objetivo, ...elegidas], r);
  return { opciones, correcta: opciones.findIndex((f) => f === objetivo) };
}

/** Pareja para comparar: mismo denominador, mismo numerador, equivalentes (a veces) o cualquiera. */
function parejaComparar(cfg, r, evitar) {
  if (cfg.fracciones.length >= 2) {
    const [a, b] = mezclar(cfg.fracciones, r);
    return [a, b];
  }
  const f = () => elegirObjetivo(cfg, r, evitar);
  const t = r();
  if (t < 0.12 && cfg.maxDen >= 4) {
    const base = mezclar(todas(Math.floor(cfg.maxDen / 2)), r)[0];
    const k = entre(2, Math.floor(cfg.maxDen / base.den), r);
    return [base, { num: base.num * k, den: base.den * k }];
  }
  if (t < 0.5) {
    const den = entre(3, cfg.maxDen, r);
    const a = entre(1, den - 1, r);
    let b = entre(1, den - 1, r);
    if (b === a) b = a === 1 ? 2 : a - 1;
    return [{ num: a, den }, { num: b, den }];
  }
  if (t < 0.75) {
    const a = f();
    const dens = Array.from({ length: cfg.maxDen - a.num }, (_, i) => a.num + 1 + i).filter((d) => d !== a.den); // num < den
    if (dens.length) return [a, { num: a.num, den: dens[Math.floor(r() * dens.length)] }];
  }
  let a = f();
  let b = f();
  for (let i = 0; i < 8 && clave(a) === clave(b); i++) b = f();
  return clave(a) === clave(b) ? [a, { num: a.num === 1 ? 1 : a.num - 1, den: a.den === 2 ? 3 : a.den }] : [a, b];
}

/**
 * Una ronda del tipo dado.
 * @returns leer: { tipo, figura, num, den, pregunta, opciones: [{num,den}], correcta }
 *          pintar: { tipo, figura, num, den, pregunta }
 *          comparar: { tipo, figura, a, b, pregunta, correcta: 0 (a) | 1 (b) | 2 (iguales) }
 */
export function generarRonda(tipo, cfg, r = Math.random, evitar = new Set()) {
  const figura = cfg.figura === 'mixta' ? (r() < 0.5 ? 'pizza' : 'barra') : cfg.figura;
  if (tipo === 'comparar') {
    let [a, b] = parejaComparar(cfg, r, evitar);
    if (r() < 0.5) [a, b] = [b, a];
    const c = comparar(a, b);
    return { tipo, figura, a, b, pregunta: '¿Cuál es la fracción más grande?', correcta: c > 0 ? 0 : c < 0 ? 1 : 2 };
  }
  const { num, den } = elegirObjetivo(cfg, r, evitar);
  if (tipo === 'pintar') return { tipo, figura, num, den, pregunta: `Pinta ${num}/${den}` };
  return { tipo: 'leer', figura, num, den, pregunta: '¿Qué fracción está pintada?', ...opcionesLeer({ num, den }, cfg, r) };
}

/** Todas las rondas de una partida; en «mixto» se turnan los tres modos y no se repite la misma fracción seguida. */
export function generarPartida(cfg, r = Math.random) {
  const orden = cfg.modo === 'mixto' ? ['leer', 'pintar', 'comparar'] : [cfg.modo];
  const rondas = [];
  const evitar = new Set();
  let turno = cfg.modo === 'mixto' ? mezclar(orden, r) : orden;
  for (let k = 0; k < cfg.rondas; k++) {
    if (!turno.length || (cfg.modo === 'mixto' && k > 0 && k % 3 === 0)) turno = cfg.modo === 'mixto' ? mezclar(orden, r) : orden;
    const ronda = generarRonda(turno[k % turno.length], cfg, r, evitar);
    rondas.push(ronda);
    for (const f of ronda.a ? [ronda.a, ronda.b] : [ronda]) evitar.add(clave(f));
    if (evitar.size > 12) evitar.clear();
  }
  return rondas;
}

// ---------------------------------------------------------------- respuestas

/** ¿Cuántas partes pintó? (`seleccion` = lista de true/false, una por parte). */
export const partesPintadas = (seleccion = []) => seleccion.filter(Boolean).length;

/** Evalúa una respuesta: un índice de opción (leer, comparar) o la lista de partes pintadas (pintar). */
export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'pintar') return partesPintadas(respuesta) === ronda.num;
  return respuesta === ronda.correcta;
}

/** Pista tras el primer error (no da la respuesta). */
export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'pintar') {
    const k = partesPintadas(respuesta);
    return k < ronda.num ? `Pintaste ${k} y necesitas ${ronda.num}: te ${ronda.num - k === 1 ? 'falta 1' : `faltan ${ronda.num - k}`}.` : `Pintaste ${k} y necesitas ${ronda.num}: te ${k - ronda.num === 1 ? 'sobra 1' : `sobran ${k - ronda.num}`}.`;
  }
  if (ronda.tipo === 'comparar') return 'Mira cuánto está pintado en cada figura.';
  return 'Cuenta todas las partes iguales (abajo) y las partes pintadas (arriba).';
}

/** Explicación que se muestra al terminar la ronda. */
export function explicacionRonda(ronda) {
  if (ronda.tipo === 'pintar') return `Para pintar ${ronda.num}/${ronda.den} (${nombreFraccion(ronda)}) se pintan ${ronda.num} de las ${ronda.den} partes iguales.`;
  if (ronda.tipo === 'comparar') {
    const { a, b } = ronda;
    if (ronda.correcta === 2) return `${clave(a)} y ${clave(b)} valen lo mismo: las dos figuras tienen pintada la misma cantidad.`;
    const [mayor, menor] = ronda.correcta === 0 ? [a, b] : [b, a];
    if (a.den === b.den) return `Las partes son del mismo tamaño, así que gana la que tiene más pintadas: ${clave(mayor)} es mayor que ${clave(menor)}.`;
    if (a.num === b.num) return `Hay la misma cantidad de partes pintadas, pero los ${nombrePartes(mayor.den)} son más grandes que los ${nombrePartes(menor.den)}: ${clave(mayor)} es mayor que ${clave(menor)}.`;
    return `Se ve que ${clave(mayor)} tiene pintada más cantidad: ${clave(mayor)} es mayor que ${clave(menor)}.`;
  }
  return `Hay ${ronda.den} partes iguales y ${ronda.num} están pintadas: ${ronda.num}/${ronda.den} (${nombreFraccion(ronda)}).`;
}

/** Puntos de una ronda ganada: 100 al primer intento, 50 al segundo, más bonus por racha. */
export function puntosFraccion({ intento = 1, racha = 1 }) {
  const base = intento <= 1 ? 100 : 50;
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 20;
  return { base, racha: bonoRacha, total: base + bonoRacha };
}
