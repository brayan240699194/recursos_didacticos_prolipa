// Novedades del estudiante: lecciones que el docente agregó a su grado desde la última vez que
// abrió la campanita. Se compara la lista actual con los ids que el estudiante ya vio.

/**
 * Lecciones visibles de un grado, en el orden en que aparecen.
 * @param {object} grado  grado del currículo (ya filtrado con `soloVisible`)
 * @param {string[]} [materias]  ids de las asignaturas que ve el grado (sin ellas, todas)
 * @returns {{ id: string, titulo: string, modulo: string }[]}
 */
export function leccionesDelGrado(grado, materias) {
  const permitidas = Array.isArray(materias) ? new Set(materias) : null;
  const out = [];
  for (const u of grado?.unidades || []) {
    for (const l of u?.lecciones || []) {
      if (!l?.id || (permitidas && !permitidas.has(l.modulo))) continue;
      out.push({ id: l.id, titulo: l.titulo || 'Lección nueva', modulo: l.modulo });
    }
  }
  return out;
}

/**
 * Lecciones nuevas: las que no están entre las vistas. Si el estudiante nunca abrió la campanita
 * (`vistas` sin definir), no hay novedades: todo lo que ya existía cuenta como visto.
 * Las más recientes (al final del currículo) van primero.
 */
export function novedadesDe(lecciones, vistas) {
  if (!Array.isArray(vistas)) return [];
  const vistasSet = new Set(vistas);
  return lecciones.filter((l) => !vistasSet.has(l.id)).reverse();
}

/** Ids que se guardan como vistos: los actuales (los de lecciones borradas se descartan). */
export const idsVistos = (lecciones) => lecciones.map((l) => l.id);
