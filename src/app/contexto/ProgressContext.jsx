import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { local, historial } from '../../aplicacion/almacenamiento.js';
import {
  borrarToken, entrar, esCuentaDePanel, esSesionVencida, esSinConexion, guardarToken, leerToken, subirProgreso, traerMiCurso, traerProgreso,
} from '../../aplicacion/cuentas.js';
import { enviarResultado, vaciarCola } from '../../aplicacion/reportes.js';
import {
  conMateriasCurso, datosCuenta, elegirProgreso, gradoAlEntrar, marcarActualizado, perfilDeCuenta, perfilDesdeCuenta, progresoDesdeRemoto,
} from '../../dominio/cuentas/cuentas.js';
import {
  calcularRecompensa, evaluarInsignias, progresoInicial, sumarXp, hoy,
} from '../../dominio/progreso/gamificacion.js';
import { setSonidoHabilitado } from '../../ui/sonido.js';

// Estado del estudiante. Soporta VARIOS perfiles por dispositivo
// (computadoras compartidas en el laboratorio escolar).
//
// localStorage:
//   aa:perfiles          [{ id, nombre, avatar, grado, creado, cuenta?: { id, usuario, rol }, materiasCurso?: [id…] }]
//   aa:perfil-activo     id
//   aa:progreso:<id>     { xp, monedas, racha, xpHoy, lecciones, insignias, inventario, ajustes, actualizado }
//   aa:token:<id>        token de la cuenta Prolipa (solo perfiles con cuenta; no va en el respaldo)
// IndexedDB: historial de intentos y respuestas (ver adaptadores/local/almacenamiento.js)
//
// Perfiles con cuenta Prolipa: al elegirlos se trae el progreso de la nube y se queda el más
// reciente (por `actualizado`); cada cambio se sube a los 3 s y al volver la conexión. Si algo
// falla, queda pendiente y se reintenta; nunca se borra el progreso local.

const ProgressContext = createContext(null);
const claveProgreso = (id) => `progreso:${id}`;
const nuevoId = () => `p${Date.now().toString(36)}`;
const ESPERA_SUBIR_MS = 3000;

export function ProgressProvider({ children }) {
  const [perfiles, setPerfiles] = useState(() => local.get('perfiles', []));
  const [perfilId, setPerfilId] = useState(() => local.get('perfil-activo', null));
  const [progreso, setProgreso] = useState(() => (perfilId ? local.get(claveProgreso(perfilId), progresoInicial()) : null));
  // Estado de la nube del perfil activo:
  //   null (sin cuenta) | 'subiendo' | 'nube' | 'pendiente' | 'sinConexion' | 'vencida' (401) | 'sinSesion' (sin token)
  const [sync, setSync] = useState(null);
  const [versionSesion, setVersionSesion] = useState(0);

  const perfil = perfiles.find((p) => p.id === perfilId) || null;
  const cuentaId = perfil?.cuenta?.id ?? null;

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

  // ---------- Sincronización con la cuenta Prolipa ----------
  const perfilIdRef = useRef(perfilId);
  const perfilesRef = useRef(perfiles);
  const progresoRef = useRef(progreso);
  const confirmado = useRef(null); // `actualizado` que la nube ya tiene (perfil activo)
  const ocupado = useRef(false);
  const repetir = useRef(false);
  useEffect(() => {
    perfilIdRef.current = perfilId;
    perfilesRef.current = perfiles;
    progresoRef.current = progreso;
  }, [perfilId, perfiles, progreso]);

  /** Sube el progreso local si cambió; con `traer`, antes lo compara con el de la nube. */
  const sincronizar = useCallback(async (traer = false) => {
    const id = perfilIdRef.current;
    if (!id || !perfilesRef.current.find((p) => p.id === id)?.cuenta) return;
    const token = leerToken(id);
    if (!token) return setSync('sinSesion');
    if (ocupado.current) {
      repetir.current = true;
      return;
    }
    ocupado.current = true;
    const activo = () => id === perfilIdRef.current;
    const adoptar = (remoto) => {
      const datos = progresoDesdeRemoto(progresoInicial(), remoto);
      if (activo()) {
        confirmado.current = datos.actualizado;
        progresoRef.current = datos;
        setProgreso(datos);
      } else local.set(claveProgreso(id), datos);
    };
    try {
      setSync('subiendo');
      const actual = progresoRef.current;
      let decision = actual?.actualizado && actual.actualizado !== confirmado.current ? 'local' : 'igual';
      let remoto = null;
      if (traer) {
        remoto = await traerProgreso(token);
        decision = elegirProgreso(actual, remoto);
      }
      if (decision === 'remoto') adoptar(remoto);
      else if (decision === 'local') {
        const r = await subirProgreso(token, actual, actual.actualizado);
        if (r.conflicto && r.datos) adoptar(r);
        else if (activo()) confirmado.current = actual.actualizado;
      } else if (traer && activo()) confirmado.current = actual?.actualizado || null;
      if (activo()) {
        const pendiente = progresoRef.current?.actualizado && progresoRef.current.actualizado !== confirmado.current;
        setSync(pendiente ? 'pendiente' : 'nube');
      }
    } catch (e) {
      if (esSesionVencida(e)) borrarToken(id);
      if (activo()) setSync(esSesionVencida(e) ? 'vencida' : esSinConexion(e) ? 'sinConexion' : 'pendiente');
    } finally {
      ocupado.current = false;
      if (repetir.current) {
        repetir.current = false;
        sincronizar(true);
      }
    }
  }, []);

  // Al elegir un perfil con cuenta (o al volver a entrar): comparar con la nube.
  useEffect(() => {
    confirmado.current = null;
    if (cuentaId == null) {
      setSync(null);
      return;
    }
    sincronizar(true);
  }, [perfilId, cuentaId, versionSesion, sincronizar]);

  // Asignaturas que el docente asignó al curso (panel «Mis cursos»): se refrescan al entrar y al
  // volver la conexión. Sin conexión se conserva la última lista guardada en el perfil.
  useEffect(() => {
    if (cuentaId == null) return undefined;
    const id = perfilId;
    let cancelado = false;
    const refrescar = async () => {
      const token = leerToken(id);
      if (!token) return;
      try {
        const { materias } = await traerMiCurso(token);
        if (cancelado) return;
        setPerfiles((ps) => {
          const nuevos = ps.map((p) => (p.id === id ? conMateriasCurso(p, materias) : p));
          return nuevos.some((p, i) => p !== ps[i]) ? nuevos : ps;
        });
      } catch {
        /* sin conexión o sesión vencida (lo informa la sincronización del progreso) */
      }
    };
    refrescar();
    window.addEventListener('online', refrescar);
    return () => {
      cancelado = true;
      window.removeEventListener('online', refrescar);
    };
  }, [perfilId, cuentaId, versionSesion]);

  // Cada cambio del progreso se sube a los 3 s (los cambios seguidos se juntan).
  const actualizado = progreso?.actualizado;
  useEffect(() => {
    if (cuentaId == null || !actualizado || actualizado === confirmado.current || !leerToken(perfilId)) return;
    if (!ocupado.current) setSync('pendiente');
    const t = setTimeout(() => sincronizar(false), ESPERA_SUBIR_MS);
    return () => clearTimeout(t);
  }, [actualizado, cuentaId, perfilId, sincronizar]);

  // Al volver la conexión, reintentar (también los resultados de juegos que quedaron sin enviar al docente).
  useEffect(() => {
    if (cuentaId == null) return;
    const alVolver = () => {
      sincronizar(true);
      vaciarCola();
    };
    vaciarCola();
    window.addEventListener('online', alVolver);
    return () => window.removeEventListener('online', alVolver);
  }, [cuentaId, sincronizar]);

  const seleccionarPerfil = useCallback((id) => {
    setPerfilId(id);
    setProgreso(id ? local.get(claveProgreso(id), progresoInicial()) : null);
  }, []);

  const crearPerfil = useCallback(
    ({ nombre, avatar, grado, emoji }) => {
      const nuevo = { id: nuevoId(), nombre: nombre.trim(), avatar, grado, ...(emoji ? { emoji } : {}), creado: new Date().toISOString() };
      setPerfiles((ps) => [...ps, nuevo]);
      local.set(claveProgreso(nuevo.id), progresoInicial());
      seleccionarPerfil(nuevo.id);
      return nuevo;
    },
    [seleccionarPerfil],
  );

  /**
   * Inicia sesión con una cuenta Prolipa. Reutiliza el perfil local de esa cuenta o crea uno.
   * Si la cuenta no trae un grado del currículo, devuelve { faltaGrado: true, completar(grado) }.
   * Lanza Error con un mensaje para el usuario.
   */
  const entrarConCuenta = useCallback(
    async (usuario, clave, gradosValidos = []) => {
      const { token, usuario: datos } = await entrar(usuario, clave);
      // Docentes y administradores no crean perfil de estudiante: van al panel (inicio de sesión único).
      if (esCuentaDePanel(datos)) return { panel: { token, usuario: datos } };
      const existente = perfilDeCuenta(perfilesRef.current, datos);
      if (existente) {
        guardarToken(existente.id, token);
        setPerfiles((ps) => ps.map((p) => (p.id === existente.id
          ? conMateriasCurso({ ...p, cuenta: datosCuenta(datos), grado: gradoAlEntrar(p, datos, gradosValidos) }, datos.materias)
          : p)));
        if (existente.id === perfilIdRef.current) setVersionSesion((v) => v + 1);
        else seleccionarPerfil(existente.id);
        return { perfil: existente };
      }
      const nuevo = perfilDesdeCuenta(datos, { gradosValidos, id: nuevoId() });
      const completar = (grado) => {
        const p = { ...nuevo, grado: grado || nuevo.grado || gradosValidos[0] };
        guardarToken(p.id, token);
        setPerfiles((ps) => [...ps, p]);
        local.set(claveProgreso(p.id), progresoInicial());
        seleccionarPerfil(p.id);
        return p;
      };
      if (!nuevo.grado) return { faltaGrado: true, nombre: nuevo.nombre, completar };
      return { perfil: completar() };
    },
    [seleccionarPerfil],
  );

  /** Quita el token de la cuenta del perfil activo; el perfil y su progreso se quedan en el equipo. */
  const cerrarSesionCuenta = useCallback(() => {
    if (!perfilIdRef.current) return;
    borrarToken(perfilIdRef.current);
    setVersionSesion((v) => v + 1);
  }, []);

  const actualizarPerfil = useCallback(
    (cambios) => setPerfiles((ps) => ps.map((p) => (p.id === perfilId ? { ...p, ...cambios } : p))),
    [perfilId],
  );

  const eliminarPerfil = useCallback(
    async (id) => {
      setPerfiles((ps) => ps.filter((p) => p.id !== id));
      local.remove(claveProgreso(id));
      borrarToken(id);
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

  /** Envía al servidor el resultado de un juego para el reporte del docente (solo cuentas Prolipa; sin conexión queda en cola). */
  const reportarIntento = useCallback(
    (intento) => (cuentaId != null && perfilId ? enviarResultado(perfilId, intento) : undefined),
    [perfilId, cuentaId],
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
      setProgreso(marcarActualizado(nuevo));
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
  const ganarXp = useCallback((xp) => setProgreso((p) => marcarActualizado(sumarXp(p, xp))), []);

  const actualizarAjustes = useCallback(
    (cambios) => setProgreso((p) => marcarActualizado({ ...p, ajustes: { ...p.ajustes, ...cambios } })),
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
      const id = nuevoId();
      // El respaldo entra como perfil local: el enlace a la cuenta se hace volviendo a entrar.
      const { cuenta: _cuenta, ...perfilImportado } = datos.perfil;
      setPerfiles((ps) => [...ps, { ...perfilImportado, id }]);
      local.set(claveProgreso(id), { ...progresoInicial(), ...datos.progreso });
      if (Array.isArray(datos.intentos)) await historial.importar(datos.intentos, id);
      seleccionarPerfil(id);
    },
    [seleccionarPerfil],
  );

  const valor = useMemo(
    () => ({
      perfiles, perfil, progreso, sync,
      seleccionarPerfil, crearPerfil, actualizarPerfil, eliminarPerfil,
      entrarConCuenta, cerrarSesionCuenta, sincronizar,
      registrarIntento, reportarIntento, completarLeccion, ganarXp, actualizarAjustes, exportar, importar,
    }),
    [perfiles, perfil, progreso, sync, seleccionarPerfil, crearPerfil, actualizarPerfil, eliminarPerfil,
      entrarConCuenta, cerrarSesionCuenta, sincronizar,
      registrarIntento, reportarIntento, completarLeccion, ganarXp, actualizarAjustes, exportar, importar],
  );

  return <ProgressContext.Provider value={valor}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress debe usarse dentro de ProgressProvider');
  return ctx;
}
