// Puntaje de una actividad y reporte para el docente (reglas puras).
// Cada juego vale como máximo 10 puntos; el docente que lo crea puede bajar ese máximo (`puntajeMax`).
// El puntaje que obtiene el estudiante es proporcional a sus aciertos.

export const PUNTAJE_MAXIMO = 10;
export const PUNTAJE_MINIMO = 1;
/** Un intento no puede durar más que esto (se descarta lo que pase de ahí: pestaña olvidada abierta). */
export const MAX_SEGUNDOS_INTENTO = 6 * 60 * 60;

const redondear = (n) => Math.round(n * 10) / 10;

/** Puntaje máximo de la actividad: lo que puso el docente, entre 1 y 10 (sin dato = 10). */
export function puntajeMaxDe(actividad) {
  const v = Number(actividad?.puntajeMax);
  if (actividad?.puntajeMax === undefined || actividad?.puntajeMax === null || actividad?.puntajeMax === '' || !Number.isFinite(v)) return PUNTAJE_MAXIMO;
  return Math.min(PUNTAJE_MAXIMO, Math.max(PUNTAJE_MINIMO, redondear(v)));
}

/** Puntaje que obtuvo el estudiante: aciertos/total × máximo, con un decimal. */
export function puntajeObtenido({ aciertos, total }, max = PUNTAJE_MAXIMO) {
  const t = Number(total);
  const razon = t > 0 ? Math.min(1, Math.max(0, Number(aciertos) / t)) : 1;
  return redondear(razon * max);
}

/** Textos con lo que está mal en el puntaje de la actividad (vacío = bien). Lo usa la validación al guardar. */
export function problemasPuntaje(actividad) {
  if (actividad?.puntajeMax === undefined || actividad?.puntajeMax === null || actividad?.puntajeMax === '') return [];
  const v = Number(actividad.puntajeMax);
  if (!Number.isFinite(v) || v < PUNTAJE_MINIMO || v > PUNTAJE_MAXIMO) {
    return [`el puntaje máximo debe estar entre ${PUNTAJE_MINIMO} y ${PUNTAJE_MAXIMO} (tiene ${actividad.puntajeMax})`];
  }
  return [];
}

/**
 * Datos del intento para el reporte. `inicio` y `fin` son fechas (Date o ms).
 * Devuelve null si las fechas no sirven.
 */
export function armarIntento({ idCliente, leccion, actividad, indice, materia, gradoId, inicio, fin, resultado, practica = false }) {
  const ini = new Date(inicio).getTime();
  const fi = new Date(fin).getTime();
  if (!Number.isFinite(ini) || !Number.isFinite(fi) || fi < ini) return null;
  const puntajeMax = puntajeMaxDe(actividad);
  return {
    idCliente,
    leccionId: leccion?.id || '',
    leccionTitulo: leccion?.titulo || '',
    actividadIndice: indice,
    actividadTipo: actividad?.tipo || '',
    actividadTitulo: actividad?.titulo || actividad?.instruccion || '',
    materiaId: materia?.id || leccion?.modulo || '',
    materiaNombre: materia?.nombre || '',
    gradoId: gradoId || '',
    inicio: new Date(ini).toISOString(),
    fin: new Date(fi).toISOString(),
    segundos: Math.min(MAX_SEGUNDOS_INTENTO, Math.round((fi - ini) / 1000)),
    aciertos: Math.max(0, Number(resultado?.aciertos) || 0),
    total: Math.max(0, Number(resultado?.total) || 0),
    puntajeMax,
    puntaje: puntajeObtenido(resultado || {}, puntajeMax),
    practica: Boolean(practica),
  };
}

/** Segundos → «45 s», «3 min 5 s», «1 h 02 min». */
export function duracionTexto(segundos) {
  const s = Math.max(0, Math.round(Number(segundos) || 0));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${s % 60} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

const numero = (n) => String(redondear(Number(n) || 0)).replace('.', ',');

/** Resumen de una lista de intentos: cantidad, estudiantes distintos, promedio sobre 10 y tiempo promedio. */
export function resumirReporte(filas) {
  const lista = Array.isArray(filas) ? filas : [];
  if (!lista.length) return { intentos: 0, estudiantes: 0, promedio: 0, segundos: 0, aprobados: 0 };
  const sobre10 = (f) => (f.puntajeMax > 0 ? (f.puntaje / f.puntajeMax) * 10 : 0);
  const suma = lista.reduce((s, f) => s + sobre10(f), 0);
  return {
    intentos: lista.length,
    estudiantes: new Set(lista.map((f) => f.estudianteId ?? f.estudiante)).size,
    promedio: redondear(suma / lista.length),
    segundos: Math.round(lista.reduce((s, f) => s + (Number(f.segundos) || 0), 0) / lista.length),
    aprobados: lista.filter((f) => sobre10(f) >= 7).length,
  };
}

const COLUMNAS_CSV = [
  ['Estudiante', (f) => f.estudiante],
  ['Usuario', (f) => f.usuario],
  ['Institución', (f) => f.institucion],
  ['Grado', (f) => f.grado],
  ['Paralelo', (f) => f.paralelo],
  ['Asignatura', (f) => f.materia],
  ['Tema', (f) => f.leccion],
  ['Juego', (f) => f.juego],
  ['Fecha', (f) => (f.inicio ? new Date(f.inicio).toLocaleDateString('es-EC') : '')],
  ['Hora de inicio', (f) => (f.inicio ? new Date(f.inicio).toLocaleTimeString('es-EC') : '')],
  ['Hora de fin', (f) => (f.fin ? new Date(f.fin).toLocaleTimeString('es-EC') : '')],
  ['Tiempo (segundos)', (f) => f.segundos],
  ['Tiempo', (f) => duracionTexto(f.segundos)],
  ['Aciertos', (f) => f.aciertos],
  ['Total de preguntas', (f) => f.total],
  ['Puntaje obtenido', (f) => numero(f.puntaje)],
  ['Puntaje máximo', (f) => numero(f.puntajeMax)],
  ['Tipo', (f) => (f.practica ? 'Práctica' : 'Lección')],
];

const celda = (v) => {
  const t = String(v ?? '');
  // Una celda que empieza con = + - @ se tomaría como fórmula en Excel: se le antepone una comilla.
  const seguro = /^[=+\-@]/.test(t) ? `'${t}` : t;
  return /[";\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
};

/** CSV con `;` (Excel en español) y BOM, para que se abra bien con tildes. */
export function reporteACsv(filas) {
  const cabecera = COLUMNAS_CSV.map(([n]) => celda(n)).join(';');
  const cuerpo = (filas || []).map((f) => COLUMNAS_CSV.map(([, v]) => celda(v(f))).join(';'));
  return `﻿${[cabecera, ...cuerpo].join('\r\n')}\r\n`;
}
