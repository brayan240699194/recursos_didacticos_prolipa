import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { local, historial } from '../../adaptadores/local/almacenamiento.js';
import {
  calcularRecompensa, evaluarInsignias, progresoInicial, sumarXp, hoy,
} from '../../dominio/progreso/gamificacion.js';
import { setSonidoHabilitado } from '../../ui/sonido.js';

// Estado del estudiante. Soporta VARIOS perfiles por dispositivo
// (computadoras compartidas en el laboratorio escolar).
//
// localStorage:
//   aa:perfiles          [{ id, nombre, avatar, grado, creado }]
//   aa:perfil-activo     id
//   aa:progreso:<id>     { xp, monedas, racha, xpHoy, lecciones, insignias, inventario, ajustes }
// IndexedDB: historial de intentos y respuestas (ver adaptadores/local/almacenamiento.js)

const ProgressContext = createContext(null);
const claveProgreso = (id) => `progreso:${id}`;

export function ProgressProvider({ children }) {
  const [perfiles, setPerfiles] = useState(() => local.get('perfiles', []));
  const [perfilId, setPerfilId] = useState(() => local.get('perfil-activo', null));
  const [progreso, setProgreso] = useState(() => (perfilId ? local.get(claveProgreso(perfilId), progresoInicial()) : null));

  const perfil = perfiles.find((p) => p.id === perfilId) || null;

  // Persistencia automática
  useEffect(() => local.set('perfiles', perfiles), [perfiles]);
  useEffect(() => (perfilId ? local.set('perfil-activo', perfilId) : local.remove('perfil-activo')), [perfilId]);
  useEffect(() => {
    if (perfilId && progreso) local.set(claveProgreso(perfilId), progreso);
  }, [perfilId, progreso]);

  // Ajustes que afectan a toda la app
  useEffect(() => {
    setSonidoHabilitado(progreso?.ajustes?.sonido ?? true);
    document.documentElement.classList.toggle('letra-grande', Boolean(progreso?.ajustes?.letraGrande));
  }, [progreso?.ajustes]);

  const seleccionarPerfil = useCallback((id) => {
    setPerfilId(id);
    setProgreso(id ? local.get(claveProgreso(id), progresoInicial()) : null);
  }, []);

  const crearPerfil = useCallback(
    ({ nombre, avatar, grado, emoji }) => {
      const nuevo = { id: `p${Date.now().toString(36)}`, nombre: nombre.trim(), avatar, grado, ...(emoji ? { emoji } : {}), creado: new Date().toISOString() };
      setPerfiles((ps) => [...ps, nuevo]);
      local.set(claveProgreso(nuevo.id), progresoInicial());
      seleccionarPerfil(nuevo.id);
      return nuevo;
    },
    [seleccionarPerfil],
  );

  const actualizarPerfil = useCallback(
    (cambios) => setPerfiles((ps) => ps.map((p) => (p.id === perfilId ? { ...p, ...cambios } : p))),
    [perfilId],
  );

  const eliminarPerfil = useCallback(
    async (id) => {
      setPerfiles((ps) => ps.filter((p) => p.id !== id));
      local.remove(claveProgreso(id));
      await historial.borrarPerfil(id);
      if (id === perfilId) seleccionarPerfil(null);
    },
    [perfilId, seleccionarPerfil],
  );

  /** Registra el resultado de una actividad en IndexedDB (historial detallado de respuestas). */
  const registrarIntento = useCallback(
    (datos) => perfilId && historial.registrar({ perfilId, ...datos }),
    [perfilId],
  );

  /**
   * Completa una lección: calcula recompensas, actualiza racha, evalúa insignias.
   * Devuelve { xp, monedas, nuevasInsignias, racha } para la pantalla de celebración.
   */
  const completarLeccion = useCallback(
    (leccion, estrellas, catalogoInsignias, modulosPorLeccion) => {
      const p = progreso;
      const previo = p.lecciones[leccion.id];
      const recompensa = calcularRecompensa(leccion, previo, estrellas);
      let nuevo = sumarXp(p, recompensa.xp);
      nuevo = {
        ...nuevo,
        monedas: nuevo.monedas + recompensa.monedas,
        lecciones: {
          ...nuevo.lecciones,
          [leccion.id]: {
            estrellas: Math.max(estrellas, previo?.estrellas || 0),
            veces: (previo?.veces || 0) + 1,
            fecha: hoy(),
          },
        },
      };
      const nuevasInsignias = evaluarInsignias(catalogoInsignias, nuevo, modulosPorLeccion);
      if (nuevasInsignias.length) {
        nuevo = {
          ...nuevo,
          insignias: { ...nuevo.insignias, ...Object.fromEntries(nuevasInsignias.map((id) => [id, hoy()])) },
        };
      }
      setProgreso(nuevo);
      return {
        ...recompensa,
        nuevasInsignias,
        racha: nuevo.racha.actual,
        primerDiaHoy: p.racha?.ultimoDia !== hoy(),
      };
    },
    [progreso],
  );

  /** XP de práctica libre (módulo Explorar). */
  const ganarXp = useCallback((xp) => setProgreso((p) => sumarXp(p, xp)), []);

  const actualizarAjustes = useCallback(
    (cambios) => setProgreso((p) => ({ ...p, ajustes: { ...p.ajustes, ...cambios } })),
    [],
  );

  /** Exporta perfil + progreso + historial a un objeto JSON (respaldo o cambio de dispositivo). */
  const exportar = useCallback(async () => {
    const intentos = await historial.dePerfil(perfilId);
    return { app: 'aula-aventura', version: 1, exportado: new Date().toISOString(), perfil, progreso, intentos };
  }, [perfil, perfilId, progreso]);

  const importar = useCallback(
    async (datos) => {
      if (datos?.app !== 'aula-aventura' || !datos.perfil || !datos.progreso) throw new Error('Archivo no válido');
      const id = `p${Date.now().toString(36)}`;
      setPerfiles((ps) => [...ps, { ...datos.perfil, id }]);
      local.set(claveProgreso(id), { ...progresoInicial(), ...datos.progreso });
      if (Array.isArray(datos.intentos)) await historial.importar(datos.intentos, id);
      seleccionarPerfil(id);
    },
    [seleccionarPerfil],
  );

  const valor = useMemo(
    () => ({
      perfiles, perfil, progreso,
      seleccionarPerfil, crearPerfil, actualizarPerfil, eliminarPerfil,
      registrarIntento, completarLeccion, ganarXp, actualizarAjustes, exportar, importar,
    }),
    [perfiles, perfil, progreso, seleccionarPerfil, crearPerfil, actualizarPerfil, eliminarPerfil,
      registrarIntento, completarLeccion, ganarXp, actualizarAjustes, exportar, importar],
  );

  return <ProgressContext.Provider value={valor}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress debe usarse dentro de ProgressProvider');
  return ctx;
}
