// Catálogo de plantillas (tipos de actividad): ejemplos reales para la vista previa y
// reglas para agregar una actividad a una lección. Reglas puras.

import { PROBLEMAS_POR_TIPO } from '../juegos/validadores.js';

const clon = (o) => JSON.parse(JSON.stringify(o));
const todasLasActividades = function* (data) {
  for (const g of data?.grados || [])
    for (const u of g.unidades || [])
      for (const l of u.lecciones || [])
        for (const a of l.actividades || []) yield { g, u, l, a };
};
const preguntaValida = (p) => p?.pregunta?.trim() && Array.isArray(p.opciones) && p.opciones.length >= 2 && Number.isInteger(p.correcta) && p.correcta >= 0 && p.correcta < p.opciones.length;

/** Cuántas veces se usa cada tipo de actividad en el contenido. */
export function usosPorTipo(data) {
  const n = {};
  for (const { a } of todasLasActividades(data)) n[a.tipo] = (n[a.tipo] || 0) + 1;
  return n;
}

/**
 * Ejemplo para ver cómo se juega un tipo: la primera actividad real de ese tipo en el contenido.
 * Si no hay ninguna y la plantilla usa preguntas, se rellena con preguntas reales de otras actividades.
 * @returns {{ actividad: object, origen: { leccion: string, grado: string } | null } | null}
 */
export function ejemploDeTipo(data, tipo, plantilla) {
  for (const { g, l, a } of todasLasActividades(data)) if (a.tipo === tipo) return { actividad: clon(a), origen: { leccion: l.titulo, grado: g.nombre } };
  if (Array.isArray(plantilla?.afirmaciones)) {
    // Verdadero o falso (p. ej. «camara-sino»): afirmaciones reales de otras actividades.
    const afirmaciones = [];
    for (const { a } of todasLasActividades(data)) {
      for (const x of a.afirmaciones || []) if (x?.texto?.trim() && typeof x.verdadero === 'boolean') afirmaciones.push(clon(x));
      if (afirmaciones.length >= 6) break;
    }
    if (!afirmaciones.length) return null;
    return { actividad: { ...clon(plantilla), titulo: plantilla.titulo || 'Ejemplo', afirmaciones: afirmaciones.slice(0, 6) }, origen: null };
  }
  const clave = Array.isArray(plantilla?.preguntas) ? 'preguntas' : Array.isArray(plantilla?.rondas) ? 'rondas' : null;
  if (!clave) {
    // Tipos con datos propios (p. ej. «trazar-letras»): la plantilla ya trae un ejemplo jugable.
    if (Array.isArray(plantilla?.letras) && plantilla.letras.some((x) => typeof x === 'string' && x.trim())) return { actividad: { ...clon(plantilla), titulo: plantilla.titulo || 'Ejemplo' }, origen: null };
    // «fracciones» y «reloj» generan sus ejercicios al momento: la plantilla basta para jugarlo.
    if (Object.hasOwn(PROBLEMAS_POR_TIPO, plantilla?.tipo)) return { actividad: { ...clon(plantilla), titulo: plantilla.titulo || 'Ejemplo' }, origen: null };
    return null;
  }
  const preguntas = [];
  for (const { a } of todasLasActividades(data)) {
    for (const p of [...(a.preguntas || []), ...(a.rondas || [])]) if (preguntaValida(p) && p.opciones.length <= 4) preguntas.push(clon(p));
    if (preguntas.length >= 4) break;
  }
  if (!preguntas.length) return null;
  return { actividad: { ...clon(plantilla), titulo: plantilla.titulo || 'Ejemplo', [clave]: preguntas.slice(0, 4) }, origen: null };
}

/** Lecciones de una asignatura en un grado, en orden: [{ id, titulo, unidad }]. */
export function leccionesDe(data, gradoId, materiaId) {
  const g = (data?.grados || []).find((x) => x.id === gradoId);
  return (g?.unidades || []).flatMap((u) => (u.lecciones || []).filter((l) => l.modulo === materiaId).map((l) => ({ id: l.id, titulo: l.titulo, unidad: u.titulo })));
}

/** Copia del currículo con `actividad` agregada al final de la lección `leccionId`. */
export function agregarActividad(data, leccionId, actividad) {
  return {
    ...data,
    grados: data.grados.map((g) => ({
      ...g,
      unidades: g.unidades.map((u) => (u.lecciones.some((l) => l.id === leccionId) ? { ...u, lecciones: u.lecciones.map((l) => (l.id === leccionId ? { ...l, actividades: [...(l.actividades || []), clon(actividad)] } : l)) } : u)),
    })),
  };
}

/**
 * Crea una lección nueva con `actividad` en el grado y la asignatura dados. Va a la última unidad
 * que ya tenga lecciones (o etiqueta) de esa asignatura; si no hay, crea una unidad.
 * `nuevoId(prefijo)` genera ids únicos. Devuelve { data, leccionId }.
 */
export function crearLeccionCon(data, gradoId, materia, actividad, { titulo = 'Nueva lección', nuevoId }) {
  const leccion = { id: '', titulo, icono: materia.icono || '⭐', modulo: materia.id, xp: 20, monedas: 5, actividades: [clon(actividad)] };
  const grados = data.grados.map((g) => {
    if (g.id !== gradoId) return g;
    const idx = g.unidades.findLastIndex((u) => u.materia === materia.id || u.lecciones.some((l) => l.modulo === materia.id));
    if (idx >= 0) {
      leccion.id = nuevoId(`${g.unidades[idx].id}-l`);
      return { ...g, unidades: g.unidades.map((u, i) => (i === idx ? { ...u, lecciones: [...u.lecciones, leccion] } : u)) };
    }
    const unidad = { id: nuevoId(`${g.id}-u`), titulo: `Unidad de ${materia.nombre}`, descripcion: '', icono: materia.icono || '📘', materia: materia.id, lecciones: [] };
    leccion.id = nuevoId(`${unidad.id}-l`);
    return { ...g, unidades: [...g.unidades, { ...unidad, lecciones: [leccion] }] };
  });
  return { data: { ...data, grados }, leccionId: leccion.id };
}
