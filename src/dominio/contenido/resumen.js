// Cifras para la pantalla «Resumen» del panel del docente. Reglas puras: solo cuentan.
import { ORDEN_JUEGOS, configJuego, parejaActiva } from '../pareja/configPareja.js';
import { esVisible, soloVisible } from './visibilidad.js';

const leccionesDe = (g) => (g.unidades || []).flatMap((u) => u.lecciones || []);
const actividadesDe = (lecciones) => lecciones.reduce((n, l) => n + (l.actividades?.length || 0), 0);

/** Etapa escolar de un grado según su número (1–13): elemental, media, superior o bachillerato. */
export function etapaDe(numero) {
  const n = Number(numero) || 0;
  if (n >= 11) return 'Bachillerato';
  if (n >= 8) return 'Básica superior';
  if (n >= 5) return 'Básica media';
  return 'Básica elemental';
}

/** Cuántas preguntas y parejas propias agregó el docente a los juegos en pareja (todos los grados). */
function propiasPareja(data) {
  let n = 0;
  for (const id of ORDEN_JUEGOS) {
    const c = configJuego(data, id);
    for (const lista of [...Object.values(c.preguntas), ...Object.values(c.pares)]) if (Array.isArray(lista)) n += lista.length;
  }
  return n;
}

/**
 * Resumen del contenido. Lo «visible» es lo que reciben los estudiantes (con la ocultación en cascada).
 * @returns {{ grados, materias, lecciones, actividades, pareja, porGrado }}
 */
export function resumenCurriculo(data) {
  const grados = data?.grados || [];
  const materias = data?.materias || [];
  const visible = soloVisible(data || { grados: [], materias: [] });
  const leccionesVisibles = (visible.grados || []).flatMap(leccionesDe);
  const todas = grados.flatMap(leccionesDe);
  const activa = parejaActiva(data);
  const juegosActivos = activa ? ORDEN_JUEGOS.filter((id) => configJuego(data, id).visible).length : 0;
  return {
    grados: { total: grados.length, visibles: grados.filter(esVisible).length },
    materias: { total: materias.length, visibles: materias.filter(esVisible).length },
    lecciones: { total: todas.length, visibles: leccionesVisibles.length },
    actividades: { total: actividadesDe(todas), visibles: actividadesDe(leccionesVisibles) },
    pareja: { activa, total: ORDEN_JUEGOS.length, activos: juegosActivos, propias: propiasPareja(data) },
    porGrado: grados.map((g) => {
      const vg = (visible.grados || []).find((x) => x.id === g.id);
      const lecciones = vg ? leccionesDe(vg) : [];
      return { id: g.id, nombre: g.nombre || g.id, etapa: etapaDe(g.numero), visible: esVisible(g), lecciones: lecciones.length, actividades: actividadesDe(lecciones) };
    }),
  };
}
