// Visibilidad (soft-delete): el admin puede ocultar grados, asignaturas, unidades o lecciones
// con `visible: false` sin borrar nada. Los registros siguen en Firebase y el progreso de los
// estudiantes se conserva; si se vuelven a mostrar, todo reaparece tal cual.
//
// La ocultación es EN CASCADA: un grado oculto oculta sus unidades y lecciones; una asignatura
// oculta oculta todas sus lecciones en todos los grados; una unidad oculta, sus lecciones.
// Además, un grado puede ocultar asignaturas solo para él con `materiasOcultas: [id, …]`.
// Con `ahora` (ms) también se quitan las actividades programadas fuera de su horario (`horario.js`).
import { leccionEnHorario } from './horario.js';

export const esVisible = (x) => x?.visible !== false;

/** Devuelve una copia del currículo solo con lo que el estudiante debe ver. No modifica `data`. */
export function soloVisible(data, ahora = null) {
  if (!data) return data;
  const materias = (data.materias || []).filter(esVisible);
  const materiasOk = new Set(materias.map((m) => m.id));
  // Una lección sin asignatura en el catálogo se conserva (el validador del admin la reporta).
  const catalogo = new Set((data.materias || []).map((m) => m.id));
  const leccionVisible = (l) => esVisible(l) && (materiasOk.has(l.modulo) || !catalogo.has(l.modulo));
  const grados = (data.grados || []).filter(esVisible).map((g) => {
    const ocultasAqui = new Set(g.materiasOcultas || []);
    const visibleAqui = (l) => leccionVisible(l) && !ocultasAqui.has(l.modulo);
    const lecciones = (u) => {
      // Un tema sin juegos todavía no se muestra a los estudiantes.
      const vis = (u.lecciones || []).filter((l) => visibleAqui(l) && !(Array.isArray(l.actividades) && !l.actividades.length));
      return ahora == null ? vis : vis.map((l) => leccionEnHorario(l, ahora)).filter(Boolean);
    };
    return { ...g, unidades: (g.unidades || []).filter(esVisible).map((u) => ({ ...u, lecciones: lecciones(u) })) };
  });
  return { ...data, materias, grados };
}

/**
 * Asignaturas del curso (panel «Mis cursos» del docente): en el grado `gradoId` deja solo las
 * lecciones de `materias`. Sin lista (null/undefined) no cambia nada; los demás grados quedan igual.
 * Una lista vacía no se aplica: significa que el docente aún no eligió (el curso ve todas).
 */
export function soloMateriasDelCurso(data, gradoId, materias) {
  if (!data || !gradoId || !Array.isArray(materias) || !materias.length) return data;
  const permitidas = new Set(materias);
  return {
    ...data,
    grados: (data.grados || []).map((g) =>
      g.id !== gradoId ? g : { ...g, unidades: (g.unidades || []).map((u) => ({ ...u, lecciones: (u.lecciones || []).filter((l) => permitidas.has(l.modulo)) })) },
    ),
  };
}

/** Cuenta lo que quedaría oculto en cascada al ocultar un elemento (para avisar al admin). */
export function impactoOcultar(data, tipo, id) {
  let unidades = 0;
  let lecciones = 0;
  for (const g of data.grados || []) {
    for (const u of g.unidades || []) {
      if (tipo === 'grado' && g.id === id) {
        unidades++;
        lecciones += u.lecciones.length;
      } else if (tipo === 'unidad' && u.id === id) {
        lecciones += u.lecciones.length;
      } else if (tipo === 'materia-grado' && g.id === id.grado) {
        lecciones += u.lecciones.filter((l) => l.modulo === id.materia).length;
      } else if (tipo === 'materia') {
        lecciones += u.lecciones.filter((l) => l.modulo === id).length;
      }
    }
  }
  return { unidades, lecciones };
}
