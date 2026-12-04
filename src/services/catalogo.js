// Catálogo de áreas: agrupa las asignaturas como en el currículo nacional (MinEduc),
// para que cada materia aparezca bajo la asignatura básica a la que pertenece.
//
// El contenido publicado desde el admin (Firestore) puede ser anterior a esta organización.
// `migrarCatalogo` lo actualiza al cargarlo una sola vez por versión: al volver a publicar
// queda guardado con `catalogo: CATALOGO_VERSION` y desde entonces se respetan los cambios
// que haga el equipo editorial.

export const CATALOGO_VERSION = 2;

export const AREAS = [
  { id: 'lengua', nombre: 'Lengua y Literatura', descripcion: 'Lectura, escritura y ortografía en español.' },
  { id: 'matematica', nombre: 'Matemática', descripcion: 'Números, operaciones, lógica y problemas.' },
  { id: 'ciencias', nombre: 'Ciencias Naturales', descripcion: 'Seres vivos, cuerpo, materia, energía y ambiente.' },
  { id: 'sociales', nombre: 'Ciencias Sociales', descripcion: 'Historia, geografía y ciudadanía.' },
  { id: 'extranjera', nombre: 'Lengua Extranjera', descripcion: 'Inglés para comunicarte con el mundo.' },
  { id: 'tecnologia', nombre: 'Tecnología y programación', descripcion: 'Programar, robots, IA y seguridad en internet.' },
  { id: 'inclusion', nombre: 'Inclusión', descripcion: 'Lengua de señas para comunicarnos con todos.' },
  { id: 'vida', nombre: 'Habilidades para la vida', descripcion: 'Emociones, dinero y emprendimiento.' },
  { id: 'proyectos', nombre: 'Proyectos integrados', descripcion: 'Aventuras que combinan varias asignaturas.' },
];

/** Área de cada asignatura del catálogo base. */
export const AREA_DE_MATERIA = {
  comunicacion: 'lengua',
  ortografia: 'lengua',
  matematica: 'matematica',
  pensamiento: 'matematica',
  ciencia: 'ciencias',
  fisica: 'ciencias',
  quimica: 'ciencias',
  biologia: 'ciencias',
  ecologia: 'ciencias',
  sociales: 'sociales',
  historia: 'sociales',
  civica: 'sociales',
  filosofia: 'sociales',
  ingles: 'extranjera',
  programacion: 'tecnologia',
  robotica: 'tecnologia',
  ia: 'tecnologia',
  ciudadania: 'tecnologia',
  senas: 'inclusion',
  emocional: 'vida',
  finanzas: 'vida',
  emprendimiento: 'vida',
  mixta: 'proyectos',
};

/** Lecciones que estaban en una asignatura que no les correspondía. */
export const LECCIONES_REUBICADAS = {
  'g2-u1-l4': 'matematica', // Mitades y cuartos (fracciones) estaba en Ciencias Naturales
  'g5-u1-l4': 'matematica', // Fracciones en la cocina estaba en Ciencias Naturales
  'g2-u2-l3': 'ingles', // Memoria de animales (vocabulario en inglés) estaba en Desarrollo del pensamiento
};

// Áreas de la organización anterior (se reemplazan; las que creó el admin se conservan).
const AREAS_ANTIGUAS = new Set(['lenguaje', 'stem', 'sociedad', 'vida', 'proyectos']);

/** Devuelve el currículo con la organización vigente (no modifica el original). */
export function migrarCatalogo(d) {
  if (!d || (d.catalogo || 1) >= CATALOGO_VERSION) return d;
  const propias = (d.areas || []).filter((a) => !AREAS_ANTIGUAS.has(a.id) && !AREAS.some((x) => x.id === a.id));
  const materias = (d.materias || []).map((m) => (AREA_DE_MATERIA[m.id] && (!m.area || AREAS_ANTIGUAS.has(m.area)) ? { ...m, area: AREA_DE_MATERIA[m.id] } : m));
  const grados = (d.grados || []).map((g) => ({
    ...g,
    unidades: (g.unidades || []).map((u) => ({
      ...u,
      lecciones: (u.lecciones || []).map((l) => (LECCIONES_REUBICADAS[l.id] && materias.some((m) => m.id === LECCIONES_REUBICADAS[l.id]) ? { ...l, modulo: LECCIONES_REUBICADAS[l.id] } : l)),
    })),
  }));
  return { ...d, catalogo: CATALOGO_VERSION, areas: [...AREAS, ...propias], materias, grados };
}
