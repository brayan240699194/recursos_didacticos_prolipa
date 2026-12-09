// Organización del catálogo de asignaturas.
//
// El contenido publicado desde el admin (Firestore) puede ser anterior a la organización vigente.
// `migrarCatalogo` lo actualiza al cargarlo una sola vez por versión: al volver a publicar
// queda guardado con `catalogo: CATALOGO_VERSION` y desde entonces se respetan los cambios
// que haga el equipo editorial.
//   v2: lecciones reubicadas en la asignatura que les corresponde.
//   v3: ya no hay áreas: el inicio muestra directamente las asignaturas (se quitan `areas` y `materia.area`).

export const CATALOGO_VERSION = 3;

/** Lecciones que estaban en una asignatura que no les correspondía (migración v2). */
export const LECCIONES_REUBICADAS = {
  'g2-u1-l4': 'matematica', // Mitades y cuartos (fracciones) estaba en Ciencias Naturales
  'g5-u1-l4': 'matematica', // Fracciones en la cocina estaba en Ciencias Naturales
  'g2-u2-l3': 'ingles', // Memoria de animales (vocabulario en inglés) estaba en Desarrollo del pensamiento
};

const reubicar = (d, materias) =>
  (d.grados || []).map((g) => ({
    ...g,
    unidades: (g.unidades || []).map((u) => ({
      ...u,
      lecciones: (u.lecciones || []).map((l) => (LECCIONES_REUBICADAS[l.id] && materias.some((m) => m.id === LECCIONES_REUBICADAS[l.id]) ? { ...l, modulo: LECCIONES_REUBICADAS[l.id] } : l)),
    })),
  }));

// Orden de las antiguas áreas: al quitarlas (v3), las asignaturas conservan el orden en que se veían.
const ORDEN_AREAS = ['lengua', 'lenguaje', 'matematica', 'stem', 'ciencias', 'sociales', 'sociedad', 'extranjera', 'tecnologia', 'inclusion', 'vida', 'proyectos'];
const posicionArea = (m) => {
  const i = ORDEN_AREAS.indexOf(m.area);
  return i < 0 ? ORDEN_AREAS.length : i;
};

/** Devuelve el currículo con la organización vigente (no modifica el original). */
export function migrarCatalogo(d) {
  const version = d?.catalogo || 1;
  if (!d || version >= CATALOGO_VERSION) return d;
  const { areas: _areas, ...resto } = d;
  const materias = [...(d.materias || [])].sort((a, b) => posicionArea(a) - posicionArea(b)).map(({ area: _area, ...m }) => m);
  // La reubicación solo se aplica una vez: después de la v2 se respetan los cambios del docente.
  const grados = version < 2 ? reubicar(d, materias) : d.grados;
  return { ...resto, catalogo: CATALOGO_VERSION, materias, grados };
}
