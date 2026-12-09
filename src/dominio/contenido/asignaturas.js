// En qué grados está cada asignatura (reglas puras del panel «Asignaturas»).
// Una asignatura «está» en un grado si ese grado tiene una unidad de la asignatura
// (`unidad.materia`) o alguna lección suya (`leccion.modulo`). Al crear una asignatura se elige
// en qué grados va y en cada uno se crea su unidad vacía, lista para agregarle temas.

const tieneMateria = (g, materiaId) =>
  (g.unidades || []).some((u) => u.materia === materiaId || (u.lecciones || []).some((l) => l.modulo === materiaId));

/** Ids de los grados donde está la asignatura, en el orden de `data.grados`. */
export const gradosDeMateria = (data, materiaId) => (data?.grados || []).filter((g) => tieneMateria(g, materiaId)).map((g) => g.id);

/** Lecciones de la asignatura en un grado. */
export const leccionesEnGrado = (data, materiaId, gradoId) =>
  (data?.grados || [])
    .filter((g) => g.id === gradoId)
    .reduce((n, g) => n + (g.unidades || []).reduce((t, u) => t + (u.lecciones || []).filter((l) => l.modulo === materiaId).length, 0), 0);

/**
 * Agrega la asignatura a los grados indicados: en cada grado que aún no la tenga crea una unidad
 * vacía con el nombre de la asignatura. Los grados que ya la tienen no cambian.
 * `nuevoId(prefijo)` genera ids únicos (se inyecta para que las pruebas sean repetibles).
 */
export function agregarMateriaAGrados(data, materia, gradoIds, nuevoId) {
  const elegidos = new Set(gradoIds);
  return {
    ...data,
    grados: data.grados.map((g) => {
      if (!elegidos.has(g.id) || tieneMateria(g, materia.id)) return g;
      const unidad = { id: nuevoId(`${g.id}-u`), titulo: materia.nombre, descripcion: '', icono: materia.icono || '📘', materia: materia.id, lecciones: [] };
      return { ...g, unidades: [...g.unidades, unidad] };
    }),
  };
}

/**
 * Quita la asignatura de un grado borrando sus unidades VACÍAS. Si el grado tiene lecciones de la
 * asignatura devuelve null (no se borra contenido: el docente debe ocultarla desde «Grados»).
 */
export function quitarMateriaDeGrado(data, materiaId, gradoId) {
  if (leccionesEnGrado(data, materiaId, gradoId) > 0) return null;
  return {
    ...data,
    grados: data.grados.map((g) =>
      g.id !== gradoId ? g : { ...g, unidades: g.unidades.filter((u) => !(u.materia === materiaId && !(u.lecciones || []).length)) },
    ),
  };
}
