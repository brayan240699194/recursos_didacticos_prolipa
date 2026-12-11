import { createContext, useContext, useEffect, useMemo, useState } from 'react';

// Carga public/curriculo-data.json en tiempo de ejecución (no se compila dentro del JS),
// así el equipo editorial puede cambiar contenidos sin recompilar la aplicación.
const CurriculumContext = createContext(null);

import { cargarCurriculo, esVistaBorrador } from '../../aplicacion/contenido.js';
import { soloMateriasDelCurso, soloVisible } from '../../dominio/contenido/visibilidad.js';
import { firmaHorarios, proximoCambioHorario } from '../../dominio/contenido/horario.js';
const clave = (gradoId, materiaId) => `${gradoId}|${materiaId}`;

function indexar(data) {
  const lecciones = new Map(); // id -> { leccion, unidad, grado }
  const porMateria = new Map(); // "grado|materia" -> [{ leccion, unidad }] en orden
  const modulos = new Map(); // leccionId -> materia
  for (const grado of data.grados) {
    for (const unidad of grado.unidades) {
      for (const leccion of unidad.lecciones) {
        lecciones.set(leccion.id, { leccion, unidad, grado });
        modulos.set(leccion.id, leccion.modulo);
        const k = clave(grado.id, leccion.modulo);
        if (!porMateria.has(k)) porMateria.set(k, []);
        porMateria.get(k).push({ leccion, unidad });
      }
    }
  }
  return { lecciones, porMateria, modulos };
}

export function CurriculumProvider({ children }) {
  const [bruto, setBruto] = useState(null);
  const [error, setError] = useState(null);
  // Hora con la que se filtran las actividades programadas: cambia solo cuando algo se abre o se cierra.
  const [corte, setCorte] = useState(() => Date.now());

  useEffect(() => {
    let cancelado = false;
    cargarCurriculo()
      .then((d) => !cancelado && setBruto(d))
      .catch((e) => !cancelado && setError(e));
    return () => {
      cancelado = true;
    };
  }, []);

  // Programación del docente: a la hora exacta aparece o desaparece la actividad, sin recargar.
  // Al volver a la app (pestaña en segundo plano) se revisa también, por si el reloj se detuvo.
  useEffect(() => {
    if (!bruto || esVistaBorrador()) return undefined;
    let t;
    const revisar = () => {
      const ahora = Date.now();
      if (firmaHorarios(bruto, ahora) === firmaHorarios(bruto, corte)) return false;
      setCorte(ahora);
      return true;
    };
    const armar = () => {
      const proximo = proximoCambioHorario(bruto, Date.now());
      if (proximo == null) return;
      // setTimeout no admite esperas muy largas: se revisa como mucho cada 6 h.
      t = setTimeout(() => revisar() || armar(), Math.min(proximo - Date.now() + 250, 6 * 3600 * 1000));
    };
    armar();
    const alVolver = () => document.visibilityState === 'visible' && revisar();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [bruto, corte]);

  // El estudiante solo ve lo visible (soft-delete del admin: `visible: false`) y lo que está en horario.
  // En la vista previa del admin también se ven las lecciones ocultas o programadas que se están editando.
  const data = useMemo(() => (bruto ? (esVistaBorrador() ? bruto : soloVisible(bruto, corte)) : null), [bruto, corte]);

  const valor = useMemo(() => (data ? construirValor(data) : { data: null, error, cargando: !error }), [data, error]);

  return <CurriculumContext.Provider value={valor}>{children}</CurriculumContext.Provider>;
}

/**
 * Limita el currículo a las asignaturas que el docente asignó al curso del estudiante (panel
 * «Mis cursos»). Va dentro de CurriculumProvider; sin `materias` (null) no cambia nada.
 * En la vista previa del docente (borrador) no se filtra.
 */
export function CurriculoDelCurso({ grado, materias, children }) {
  const base = useCurriculum();
  const aplicar = Boolean(base.data && grado && materias?.length && !esVistaBorrador());
  const lista = aplicar ? materias.join(',') : '';
  const valor = useMemo(
    () => (aplicar ? construirValor(soloMateriasDelCurso(base.data, grado, lista.split(','))) : base),
    [aplicar, base, grado, lista],
  );
  return <CurriculumContext.Provider value={valor}>{children}</CurriculumContext.Provider>;
}

function construirValor(data) {
  const idx = indexar(data);
  const materias = data.materias || [];
  const getMateria = (id) => materias.find((m) => m.id === id) || { id, nombre: id, icono: '📘', color: '#6366f1' };
  const leccionesDeMateria = (gradoId, materiaId) => idx.porMateria.get(clave(gradoId, materiaId)) || [];

  /**
   * Desbloqueo secuencial DENTRO de cada asignatura y grado: la primera lección de cada
   * asignatura está abierta y las demás se abren al completar la anterior.
   * El JSON puede forzar "desbloqueada": true.
   */
  const estaDesbloqueada = (leccionId, completadas) => {
    const info = idx.lecciones.get(leccionId);
    if (!info) return false;
    if (info.leccion.desbloqueada) return true;
    const lista = leccionesDeMateria(info.grado.id, info.leccion.modulo);
    const i = lista.findIndex((x) => x.leccion.id === leccionId);
    return i <= 0 || Boolean(completadas?.[lista[i - 1].leccion.id]);
  };

  return {
    data,
    error: null,
    cargando: false,
    grados: data.grados,
    insignias: data.insignias || [],
    materias,
    getMateria,
    modulosPorLeccion: idx.modulos,
    getGrado: (id) => data.grados.find((g) => g.id === id) || data.grados[0],
    getLeccion: (id) => idx.lecciones.get(id) || null,
    leccionesDeMateria,
    /** Materias que tienen contenido en el grado, en el orden del catálogo. */
    materiasDeGrado: (gradoId) => materias.filter((m) => idx.porMateria.has(clave(gradoId, m.id))),
    estaDesbloqueada,
    /** Siguiente lección pendiente y disponible de una materia (o null si terminó). */
    siguienteDeMateria: (gradoId, materiaId, completadas) =>
      leccionesDeMateria(gradoId, materiaId).find(({ leccion }) => !completadas?.[leccion.id] && estaDesbloqueada(leccion.id, completadas))?.leccion || null,
  };
}

export function useCurriculum() {
  const ctx = useContext(CurriculumContext);
  if (!ctx) throw new Error('useCurriculum debe usarse dentro de CurriculumProvider');
  return ctx;
}
