// Reglas puras del reporte de juegos (sin base de datos): validar lo que envía la app y dar forma a lo que ve el docente.
export const MAX_SEGUNDOS = 6 * 60 * 60;
const MARGEN_FUTURO_MS = 10 * 60 * 1000; // un reloj adelantado más de 10 min no se acepta
const MAX_ANTIGUEDAD_MS = 7 * 24 * 60 * 60 * 1000; // un envío pendiente no puede ser de hace más de una semana
export const LIMITE_FILAS = 500;

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const entero = (v, max) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};
const decimal = (v, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 10) / 10)) : min;
};
const IDENTIFICADOR = /^[\w.:-]{1,64}$/;

/** Lee el cuerpo del POST. Devuelve `{ error }` o `{ fila }` lista para insertar (sin usuario ni curso). */
export function validarIntento(cuerpo, ahora = Date.now()) {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return { error: 'El resultado no tiene el formato esperado.' };
  const idCliente = texto(cuerpo.idCliente, 40);
  if (!/^[\w-]{6,40}$/.test(idCliente)) return { error: 'Falta el identificador del resultado.' };
  const leccionId = texto(cuerpo.leccionId, 64);
  if (!IDENTIFICADOR.test(leccionId)) return { error: 'Falta el tema del juego.' };
  const inicio = new Date(cuerpo.inicio);
  const fin = new Date(cuerpo.fin);
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime()) || fin < inicio) return { error: 'Las horas del juego no son válidas.' };
  if (fin.getTime() > ahora + MARGEN_FUTURO_MS || fin.getTime() < ahora - MAX_ANTIGUEDAD_MS) return { error: 'La fecha del juego no es válida.' };
  const segundos = Math.min(MAX_SEGUNDOS, Math.round((fin - inicio) / 1000));
  const puntajeMax = decimal(cuerpo.puntajeMax, 1, 10);
  const total = entero(cuerpo.total, 1000);
  return {
    fila: {
      idCliente,
      leccionId,
      leccionTitulo: texto(cuerpo.leccionTitulo, 160),
      actividadIndice: entero(cuerpo.actividadIndice, 1000),
      actividadTipo: texto(cuerpo.actividadTipo, 40),
      actividadTitulo: texto(cuerpo.actividadTitulo, 160),
      materiaId: texto(cuerpo.materiaId, 32),
      materiaNombre: texto(cuerpo.materiaNombre, 100),
      gradoId: texto(cuerpo.gradoId, 8),
      inicio,
      fin,
      segundos,
      aciertos: Math.min(entero(cuerpo.aciertos, 1000), total || 1000),
      total,
      puntajeMax,
      // Nunca más que el máximo del juego, sin importar lo que mande el cliente.
      puntaje: Math.min(puntajeMax, decimal(cuerpo.puntaje, 0, 10)),
      practica: cuerpo.practica ? 1 : 0,
    },
  };
}

/** Filtros del GET: institución, grado, curso, estudiante, asignatura y rango de fechas (AAAA-MM-DD). */
export function leerFiltros(consulta = {}) {
  const fecha = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime()) ? String(v) : null);
  const curso = Number(consulta.curso);
  const materia = texto(consulta.materia, 32);
  const id = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
  const grado = texto(consulta.grado, 8);
  return {
    institucion: id(consulta.institucion),
    grado: /^[\w-]{1,8}$/.test(grado) ? grado : null,
    estudiante: id(consulta.estudiante),
    curso: Number.isInteger(curso) && curso > 0 ? curso : null,
    materia: /^[\w-]{1,32}$/.test(materia) ? materia : null,
    desde: fecha(consulta.desde),
    hasta: fecha(consulta.hasta),
  };
}

const aISO = (v) => (v ? new Date(v).toISOString() : null);

/** Fila de la base → lo que recibe el panel. */
export function filaDeReporte(f) {
  return {
    id: Number(f.id),
    estudianteId: f.usuario_id,
    estudiante: [f.nombres, f.apellidos].filter(Boolean).join(' ').trim() || f.usuario,
    usuario: f.usuario,
    cursoId: f.curso_id ?? null,
    institucion: f.institucion || '',
    grado: f.grado_nombre || '',
    paralelo: f.paralelo || '',
    materia: f.materia_nombre || f.materia_id || '',
    materiaId: f.materia_id || '',
    leccion: f.leccion_titulo || '',
    juego: f.actividad_titulo || f.actividad_tipo || '',
    tipo: f.actividad_tipo || '',
    inicio: aISO(f.inicio),
    fin: aISO(f.fin),
    segundos: Number(f.segundos) || 0,
    aciertos: Number(f.aciertos) || 0,
    total: Number(f.total) || 0,
    puntajeMax: Number(f.puntaje_max) || 0,
    puntaje: Number(f.puntaje) || 0,
    practica: Number(f.practica) === 1,
  };
}
