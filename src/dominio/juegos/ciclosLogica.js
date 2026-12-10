// Lógica pura de «Ciclos y procesos» (el ciclo del agua, de la mariposa, de una planta…).
//   - ordenar:   las etapas desordenadas → tocarlas en el orden correcto
//   - siguiente: una etapa → ¿qué pasa después?
// Con procesos ya preparados, o con uno que escriba el docente (sus etapas en orden).

import { mezclar } from '../comun/utilidades.js';
import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Ordenar y «¿qué sigue?»', ordenar: 'Ordenar las etapas', siguiente: '¿Qué pasa después?' };
export const MIN_ETAPAS = 3;
export const MAX_ETAPAS = 7;

/** Procesos preparados: etapas en orden, cada una con su emoji. */
export const PROCESOS = {
  agua: { nombre: 'El ciclo del agua', etapas: [['☀️', 'El sol calienta el agua'], ['💨', 'El agua se evapora y sube'], ['☁️', 'El vapor forma nubes'], ['🌧️', 'Cae la lluvia'], ['🏞️', 'El agua vuelve a los ríos y al mar']] },
  mariposa: { nombre: 'El ciclo de la mariposa', etapas: [['🥚', 'La mariposa pone un huevo'], ['🐛', 'Nace la oruga'], ['💤', 'La oruga descansa dentro de la crisálida'], ['🦋', 'Sale la mariposa adulta']] },
  planta: { nombre: 'El ciclo de una planta', etapas: [['🌰', 'Se siembra una semilla'], ['💧', 'La semilla absorbe agua'], ['🌱', 'Brota el tallo con hojas'], ['🌳', 'La planta crece'], ['🌸', 'Aparecen las flores'], ['🍎', 'Salen los frutos con nuevas semillas']] },
  rana: { nombre: 'El ciclo de la rana', etapas: [['🥚', 'La rana pone huevos en el agua'], ['🐟', 'Nace el renacuajo, que nada con su cola'], ['🦵', 'Le salen las patas'], ['🐸', 'Es una rana adulta']] },
  dia: { nombre: 'Las partes del día', etapas: [['🌅', 'Amanece'], ['☀️', 'Es mediodía y el sol está en lo alto'], ['🌇', 'Atardece'], ['🌙', 'Anochece']] },
  pan: { nombre: 'Cómo se hace el pan', etapas: [['🌾', 'Se cosecha el trigo'], ['🥣', 'Se muele y se hace la masa'], ['🔥', 'Se hornea'], ['🍞', 'Sale el pan']] },
  reciclaje: { nombre: 'El camino del reciclaje', etapas: [['🗑️', 'Separamos la basura'], ['🚛', 'Se recoge y se lleva a la planta'], ['♻️', 'Se transforma en material nuevo'], ['🧴', 'Se fabrican productos nuevos']] },
};
export const NOMBRES_PROCESO = { todos: 'Todos los procesos', ...Object.fromEntries(Object.entries(PROCESOS).map(([id, p]) => [id, p.nombre])) };

/** Etapas que escribió el docente, en orden (sin vacías ni repetidas). */
export function etapasPropias(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const t of Array.isArray(actividad.pasos) ? actividad.pasos : []) {
    const x = String(t ?? '').trim();
    if (x && !vistas.has(x.toLowerCase())) { vistas.add(x.toLowerCase()); out.push(['🔸', x]); }
  }
  return out;
}

export function configDe(actividad = {}) {
  const propias = etapasPropias(actividad);
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), proceso: opcionDe(actividad.proceso, NOMBRES_PROCESO, 'todos'), rondas: rondasDe(actividad), propias, nombrePropio: String(actividad.nombreProceso || '').trim() || 'Mi proceso' };
}

export function problemasCiclos(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const escritas = (Array.isArray(actividad.pasos) ? actividad.pasos : []).filter((t) => String(t ?? '').trim());
  if (escritas.length) {
    const n = etapasPropias(actividad).length;
    if (n < MIN_ETAPAS) out.push(`escribe al menos ${MIN_ETAPAS} etapas distintas (en orden, de la primera a la última)`);
    if (n > MAX_ETAPAS) out.push(`el máximo es ${MAX_ETAPAS} etapas`);
  }
  return out;
}

const procesosElegibles = (cfg) => (cfg.proceso === 'todos' ? Object.values(PROCESOS) : [PROCESOS[cfg.proceso]]);

/** Proceso de una ronda: el del docente (si lo escribió) o uno preparado. */
function elegirProceso(cfg, r) {
  if (cfg.propias.length >= MIN_ETAPAS) return { nombre: cfg.nombrePropio, etapas: cfg.propias.slice(0, MAX_ETAPAS) };
  return elegir(procesosElegibles(cfg), r);
}

/** Orden desordenado distinto del correcto. */
export function desordenar(n, r = Math.random) {
  const base = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < 12; i++) {
    const m = mezclar(base, r);
    if (m.some((x, k) => x !== k)) return m;
  }
  return [...base].reverse();
}

export function generarRonda(modo, cfg, r = Math.random) {
  const proceso = elegirProceso(cfg, r);
  const { etapas } = proceso;
  if (modo === 'ordenar') return { id: `o${proceso.nombre}`, tipo: 'ordenar', proceso: proceso.nombre, etapas, orden: desordenar(etapas.length, r), pregunta: `Ordena: ${proceso.nombre}` };
  const i = Math.floor(r() * (etapas.length - 1));
  const correcta = etapas[i + 1];
  const resto = etapas.filter((_, k) => k !== i && k !== i + 1);
  return { id: `s${proceso.nombre}${i}`, tipo: 'siguiente', proceso: proceso.nombre, etapas, actual: i, pregunta: `¿Qué pasa después? ${proceso.nombre}`, ...conDistractores(correcta, resto, 3, (e) => e[1], r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['ordenar', 'siguiente'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: lista de números de etapa en el orden que tocó el niño (ordenar) o índice (siguiente). */
export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'siguiente') return respuesta === ronda.correcta;
  return Array.isArray(respuesta) && respuesta.length === ronda.etapas.length && respuesta.every((e, i) => e === i);
}

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'siguiente') return 'Piensa en qué ocurre justo después de esa etapa.';
  const k = (respuesta || []).findIndex((e, i) => e !== i);
  const bien = k === -1 ? (respuesta || []).length : k;
  return bien === 0 ? '¿Con qué etapa empieza todo?' : `Las primeras ${bien} etapa${bien > 1 ? 's' : ''} van bien. ¿Qué sigue después?`;
}

export function explicacionRonda(ronda) {
  if (ronda.tipo === 'siguiente') return `Después de «${ronda.etapas[ronda.actual][1].toLowerCase()}» sigue: ${ronda.etapas[ronda.actual + 1][1].toLowerCase()}.`;
  return `El orden es: ${ronda.etapas.map((e, i) => `${i + 1}) ${e[1].toLowerCase()}`).join('; ')}.`;
}
