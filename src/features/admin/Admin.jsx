// Panel del docente: sesión, borrador con deshacer/rehacer, publicación y pestañas.
// Dos formas de entrar al panel completo: administrador con su correo de Firebase, o docente con su
// cuenta Prolipa (el servidor le firma un token de Firebase: /api/panel-firebase). Si el servidor no
// tiene la cuenta de servicio, el docente queda en la fase 'docente': solo «Mis cursos».
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { BookOpen, Bot, ChartColumn, Download, Upload, CircleCheck, GraduationCap, House, LayoutDashboard, LayoutTemplate, Redo2, Save, School, Settings, Tags, TriangleAlert, Undo2, Users, X } from 'lucide-react';
import {
  CLAVE_BORRADOR, adminLocalPermitido, cargarCurriculo, esCurriculoValido, guardarCurriculo, modoFirebase, observarSesion, salir,
} from '../../aplicacion/contenido.js';
import { abrirPanelCompleto, borrarSesionPanel, cursosDocente, esSesionVencida, leerSesionPanel } from '../../aplicacion/cuentas.js';
import { validarCurriculo } from '../../dominio/contenido/validacion.js';
import { Acciones, btn } from './compartido.jsx';
import MarcoAdmin, { Herramienta } from './MarcoAdmin.jsx';
import PanelContenido from './PanelContenido.jsx';
import PanelCursos from './PanelCursos.jsx';
import PanelGrados from './PanelGrados.jsx';
import PanelIA from './PanelIA.jsx';
import PanelMaterias from './PanelMaterias.jsx';
import PanelPareja from './PanelPareja.jsx';
import PanelPlantillas from './PanelPlantillas.jsx';
import PanelReportes from './PanelReportes.jsx';
import PanelResumen from './PanelResumen.jsx';
import { Confirmar } from './ui.jsx';

/** Secciones del menú lateral, agrupadas, con una ayuda corta para el docente. */
const SECCIONES = {
  resumen: { grupo: 'General', nombre: 'Resumen', Icono: LayoutDashboard, ayuda: 'Así está tu contenido hoy. Toca una cifra o un grado para ir a editarlo.' },
  contenido: { grupo: 'Contenido', nombre: 'Crear juegos', Icono: BookOpen, ayuda: '' },
  plantillas: { grupo: 'Contenido', nombre: 'Plantillas', Icono: LayoutTemplate, ayuda: '' },
  pareja: { grupo: 'Contenido', nombre: 'Juegos en pareja', Icono: Users, ayuda: 'Enciende o apaga cada juego y elige qué grados lo ven. Opcional: agrega tus propias preguntas.' },
  cursos: { grupo: 'Organización', nombre: 'Mis cursos', Icono: School, ayuda: 'Toca un curso para elegir qué asignaturas ven sus estudiantes.' },
  reportes: { grupo: 'Organización', nombre: 'Reportes', Icono: ChartColumn, ayuda: 'Mira qué juegos terminaron tus estudiantes: quién, a qué hora, cuánto tardó y qué puntaje sacó.' },
  asignaturas: { grupo: 'Organización', nombre: 'Asignaturas', Icono: Tags, ayuda: 'Toca una asignatura para cambiar su nombre, ícono o color, u ocultarla sin borrar nada. Para ocultarla solo en un grado, hazlo desde Grados.' },
  grados: { grupo: 'Organización', nombre: 'Grados', Icono: GraduationCap, ayuda: 'Toca un grado para cambiar su nombre, color u orden, u ocultarlo sin borrar su contenido.' },
  ia: { grupo: 'Organización', nombre: 'Tutor IA', Icono: Bot, ayuda: 'Configura el asistente que da pistas y explicaciones a los estudiantes.' },
};

/** Áreas de la barra de iconos; cada sección pertenece a una por su `grupo`. */
const GRUPOS = [
  { id: 'General', nombre: 'Inicio', Icono: House },
  { id: 'Contenido', nombre: 'Contenido', Icono: BookOpen },
  { id: 'Organización', nombre: 'Organización', Icono: Settings },
];

/** Panel del docente con cuenta Prolipa: solo sus cursos. */
const SECCIONES_DOCENTE = {
  cursos: { grupo: 'Cursos', nombre: 'Mis cursos', Icono: School, ayuda: 'Toca un curso para elegir qué asignaturas ven sus estudiantes. Se guarda al pulsar «Guardar asignaturas».' },
  reportes: { grupo: 'Cursos', nombre: 'Reportes', Icono: ChartColumn, ayuda: 'Mira qué juegos terminaron tus estudiantes: quién, a qué hora, cuánto tardó y qué puntaje sacó.' },
};
const GRUPOS_DOCENTE = [{ id: 'Cursos', nombre: 'Mis cursos', Icono: School }];
const ROL_TEXTO = { docente: 'Docente', admin: 'Administrador' };

const INACTIVIDAD_MS = 30 * 60 * 1000; // cierre de sesión automático tras 30 min sin actividad

export default function Admin() {
  const [fase, setFase] = useState('cargando'); // cargando | login | listo | denegado | docente
  const [sesionPanel, setSesionPanel] = useState(leerSesionPanel); // cuenta Prolipa del docente
  const [firebaseOn, setFirebaseOn] = useState(false);
  const [usuario, setUsuario] = useState(null);
  // Nombre y rol para el encabezado cuando entra un docente con su cuenta Prolipa.
  const usuarioPanel = sesionPanel?.usuario
    ? { nombre: sesionPanel.usuario.nombres?.split(' ')[0] || sesionPanel.usuario.usuario, rolTexto: ROL_TEXTO[sesionPanel.usuario.rol] || 'Docente' }
    : { nombre: 'Docente', rolTexto: 'Docente' };
  const [data, setData] = useState(null);
  const [sucio, setSucio] = useState(false);
  const [tab, setTab] = useState('resumen');
  const [tabDocente, setTabDocente] = useState('cursos');
  const [msg, setMsg] = useState('');
  const [conf, setConf] = useState(null);
  const [irA, setIrA] = useState(null);
  const [destinoPlantillas, setDestinoPlantillas] = useState(null); // tema al que «Agregar juego» quiere llevar el juego elegido
  const cambiarTab = (t) => {
    setDestinoPlantillas(null);
    setTab(t);
  };
  const [publicando, setPublicando] = useState(false);
  const [verErrores, setVerErrores] = useState(false);
  const archivoRef = useRef(null);
  // Deshacer / rehacer: pilas de versiones anteriores y posteriores del borrador.
  const pasado = useRef([]);
  const futuro = useRef([]);
  const ultimoCambio = useRef(0);
  const [, setVersionHist] = useState(0);
  const timerBorrador = useRef(null);
  const dataRef = useRef(null);
  dataRef.current = data;

  // Los mensajes de éxito/información se ocultan solos; los errores quedan hasta cerrarlos.
  const tipoMsg = /^(Error|No se pudo|Corrige)/.test(msg) ? 'error' : msg.includes('✔') ? 'ok' : 'info';
  useEffect(() => {
    if (!msg || tipoMsg === 'error') return undefined;
    const t = setTimeout(() => setMsg(''), 9000);
    return () => clearTimeout(t);
  }, [msg, tipoMsg]);

  // Confidencialidad: el panel exige sesión de administrador (Firebase) o un entorno local permitido.
  useEffect(() => {
    let off;
    (async () => {
      const fb = await modoFirebase();
      setFirebaseOn(fb);
      // Sin Firebase (y fuera de un entorno local permitido) solo pueden entrar los docentes.
      if (!fb) return setFase(adminLocalPermitido() ? 'listo' : leerSesionPanel() ? 'docente' : 'login');
      let reintentado = false;
      off = await observarSesion(async (u) => {
        setUsuario(u);
        const sp = leerSesionPanel();
        if (!u) {
          // Docente con cuenta Prolipa guardada pero sin sesión de Firebase: intenta abrir el panel completo una vez.
          if (sp && !reintentado) {
            reintentado = true;
            try {
              if (await abrirPanelCompleto(sp)) return; // observarSesion se vuelve a llamar con el usuario
            } catch {
              borrarSesionPanel();
              setSesionPanel(null);
              return setFase('login');
            }
          }
          return setFase(sp ? 'docente' : 'login');
        }
        if (u.prolipa) {
          // La cuenta Prolipa debe seguir activa y ser de docente (se revisa en la base al abrir el panel).
          try {
            if (!sp) throw Object.assign(new Error('sin sesión'), { estado: 401 });
            await cursosDocente(sp.token);
          } catch (e) {
            if (esSesionVencida(e) || e?.estado === 403) {
              borrarSesionPanel();
              setSesionPanel(null);
              await salir();
              return undefined;
            }
          }
        }
        setFase(u.admin ? 'listo' : 'denegado');
      });
    })();
    return () => typeof off === 'function' && off();
  }, []);

  /** Cierra todo: la cuenta Prolipa guardada y la sesión de Firebase. */
  const salirTodo = async () => {
    borrarSesionPanel();
    setSesionPanel(null);
    if (fase === 'docente') setFase('login');
    if (firebaseOn) await salir();
  };

  /**
   * Sesión del docente con cuenta Prolipa: al entrar, al vencer (null) o al salir.
   * Al entrar desde la pantalla de inicio se abre el panel completo (Firebase); si el servidor no lo
   * permite, solo «Mis cursos». Dentro del panel de un administrador con correo solo guarda la cuenta.
   */
  const cambiarSesionPanel = async (s) => {
    setSesionPanel(s);
    if (!s) {
      if (usuario?.prolipa) return salirTodo();
      borrarSesionPanel();
      if (fase === 'docente') setFase('login');
      return undefined;
    }
    if (fase !== 'login' && fase !== 'docente') return undefined;
    try {
      if (await abrirPanelCompleto(s)) return undefined; // observarSesion pasa a 'listo'
    } catch {
      return salirTodo();
    }
    if (fase === 'login') setFase('docente');
    return undefined;
  };

  // Cierre de sesión automático por inactividad (Firebase o cuenta del docente). El borrador queda guardado.
  useEffect(() => {
    const docente = fase === 'docente';
    if (!docente && (!firebaseOn || fase !== 'listo')) return undefined;
    let t;
    const reiniciar = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        if (docente) {
          borrarSesionPanel();
          setSesionPanel(null);
          setFase('login');
          return;
        }
        borrarSesionPanel();
        setSesionPanel(null);
        await salir();
        setMsg('Se cerró la sesión por inactividad. Tus cambios sin guardar se conservan en este navegador.');
      }, INACTIVIDAD_MS);
    };
    const eventos = ['pointerdown', 'keydown', 'scroll'];
    eventos.forEach((e) => window.addEventListener(e, reiniciar, { passive: true }));
    reiniciar();
    return () => {
      clearTimeout(t);
      eventos.forEach((e) => window.removeEventListener(e, reiniciar));
    };
  }, [firebaseOn, fase]);

  useEffect(() => {
    if (fase === 'docente' && !data) cargarCurriculo().then(setData);
    if (fase === 'listo' && !data)
      cargarCurriculo().then((d) => {
        // Ya no se ofrece «recuperar cambios»: lo que no se guardó con «Guardar» no se conserva. Se limpia cualquier borrador viejo.
        try {
          localStorage.removeItem(CLAVE_BORRADOR);
        } catch {
          /* sin almacenamiento */
        }
        setData(d);
      });
  }, [fase, data]);
  useEffect(() => {
    const f = (e) => sucio && e.preventDefault();
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [sucio]);

  /** Guarda el borrador en este navegador (diferido: no bloquea mientras se escribe). */
  const guardarBorrador = (d, inmediato = false) => {
    clearTimeout(timerBorrador.current);
    const escribir = () => {
      try {
        localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(d));
      } catch {
        /* sin espacio o sin almacenamiento */
      }
    };
    if (inmediato) escribir();
    else timerBorrador.current = setTimeout(escribir, 400);
  };
  const cambiar = (d) => {
    // Agrupa en un solo paso de «deshacer» lo que se escribe seguido (menos de 0,8 s entre cambios).
    const ahora = Date.now();
    if (dataRef.current && ahora - ultimoCambio.current > 800) {
      pasado.current = [...pasado.current.slice(-49), dataRef.current];
      futuro.current = [];
      setVersionHist((v) => v + 1);
    }
    ultimoCambio.current = ahora;
    setData(d);
    setSucio(true);
    guardarBorrador(d);
  };
  const deshacer = () => {
    const prev = pasado.current.at(-1);
    if (!prev) return;
    pasado.current = pasado.current.slice(0, -1);
    futuro.current = [...futuro.current, dataRef.current];
    ultimoCambio.current = 0;
    setVersionHist((v) => v + 1);
    setData(prev);
    setSucio(true);
    guardarBorrador(prev);
  };
  const rehacer = () => {
    const sig = futuro.current.at(-1);
    if (!sig) return;
    futuro.current = futuro.current.slice(0, -1);
    pasado.current = [...pasado.current, dataRef.current];
    ultimoCambio.current = 0;
    setVersionHist((v) => v + 1);
    setData(sig);
    setSucio(true);
    guardarBorrador(sig);
  };
  const limpiarHistorial = () => {
    pasado.current = [];
    futuro.current = [];
    setVersionHist((v) => v + 1);
  };
  const errores = useMemo(() => (data ? validarCurriculo(data) : []), [data]);
  // `datos`: guardar justo lo que se acaba de cambiar (el estado aún no se actualizó); `forzar`: aunque no haya marca de «sin guardar».
  const publicar = async (datos = data, forzar = false) => {
    if (publicando || (!sucio && !forzar)) return;
    const problemas = datos === data ? errores : validarCurriculo(datos);
    if (problemas.length) {
      setVerErrores(true);
      return setMsg(`Corrige antes de guardar: ${problemas[0].texto}`);
    }
    setPublicando(true);
    setMsg('Verificando permisos y creando respaldo…');
    try {
      await guardarCurriculo(datos, { autor: usuario?.email || (usuarioPanel?.nombre ? `${usuarioPanel.nombre} (cuenta Prolipa)` : '') });
      clearTimeout(timerBorrador.current);
      // Ya está guardado: no queda nada que deshacer, descartar ni volver a guardar (la barra de acciones se oculta).
      pasado.current = [];
      futuro.current = [];
      setVersionHist((v) => v + 1);
      setSucio(false);
      try {
        localStorage.removeItem(CLAVE_BORRADOR);
      } catch {
        /* ignorar */
      }
      setMsg(`${firebaseOn ? 'Guardado ✔ Los estudiantes ya ven los cambios' : 'Guardado en este navegador ✔ (modo de prueba)'} · ${new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}`);
    } catch (e) {
      setMsg(`Error al guardar: ${e.message}`);
    } finally {
      setPublicando(false);
    }
  };
  // Guardado automático: cualquier cambio se publica solo poco después de hacerlo (si no hay problemas por corregir).
  useEffect(() => {
    if (!sucio || publicando || !data || errores.length) return undefined;
    const t = setTimeout(() => publicar(), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, sucio, publicando, errores]);

  // Atajos: Ctrl/Cmd+S publica; Ctrl/Cmd+Z deshace y Ctrl/Cmd+Shift+Z (o Ctrl+Y) rehace fuera de los campos de texto.
  const atajos = useRef({});
  atajos.current = { publicar, deshacer, rehacer };
  useEffect(() => {
    if (fase !== 'listo') return undefined;
    const f = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        atajos.current.publicar();
        return;
      }
      const enCampo = e.target.closest?.('input, textarea, select, [contenteditable="true"]');
      if (enCampo || document.querySelector('[role="dialog"]')) return;
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        atajos.current.deshacer();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        atajos.current.rehacer();
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [fase]);
  const descargar = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `curriculo-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  /** Importa un JSON (p. ej. un respaldo descargado) como borrador, tras validar su estructura. */
  const importarArchivo = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      if (f.size > 8 * 1024 * 1024) throw new Error('el archivo es demasiado grande');
      const d = JSON.parse(await f.text());
      if (!esCurriculoValido(d)) throw new Error('no tiene la estructura de un currículo (grados → unidades → lecciones)');
      const probs = validarCurriculo(d);
      setConf({
        titulo: 'Importar contenido',
        texto: `Se reemplazará lo que estás editando por «${f.name}» (${d.grados.length} grados, ${d.materias.length} asignaturas)${probs.length ? `. Atención: tiene ${probs.length} problema(s) que deberás corregir antes de guardar` : ''}. Los estudiantes no lo verán hasta que pulses «Guardar».`,
        boton: 'Cargar copia',
        tono: 'normal',
        onSi: () => {
          cambiar(d);
          setMsg(`Contenido cargado desde ${f.name}. Se guardará solo en unos segundos.`);
        },
      });
    } catch (err) {
      setConf({ soloAceptar: true, titulo: 'No se pudo importar', texto: `El archivo no es válido: ${err.message}.` });
    }
  };
  /** Descarta lo editado sin publicar y vuelve a cargar lo último publicado. */
  const descartar = () => {
    try {
      localStorage.removeItem(CLAVE_BORRADOR);
    } catch {
      /* ignorar */
    }
    clearTimeout(timerBorrador.current);
    limpiarHistorial();
    setSucio(false);
    setMsg('Se descartaron los cambios sin guardar.');
    setData(null);
  };
  /**
   * Vista previa: abre la actividad en la app. Con cambios sin publicar, muestra el borrador (no lo publica).
   * Siempre en modo vista previa (`borrador=1`): así se prueba también una actividad programada fuera de horario.
   */
  const abrirVista = (id, i) => {
    if (sucio) guardarBorrador(dataRef.current, true);
    window.open(`${window.location.pathname}#/practica/${id}/${i}?borrador=1`, '_blank', 'noopener');
  };
  /** Abre una pantalla de la app en otra pestaña (con el borrador si hay cambios sin publicar). */
  const abrirRuta = (ruta) => {
    if (sucio) guardarBorrador(dataRef.current, true);
    window.open(`${window.location.pathname}#${ruta}${sucio ? '?borrador=1' : ''}`, '_blank', 'noopener');
  };
  const acciones = {
    // Agrega el cambio al borrador y lo guarda de una vez (desde Plantillas).
    guardar: (d) => {
      cambiar(d);
      return publicar(d, true);
    },
    pedir: setConf,
    vista: abrirVista,
    ir: ({ grado, materia, leccion, tab: t, abrir, destino }) => {
      if (t === 'plantillas' && destino) {
        setDestinoPlantillas(destino);
        return setTab('plantillas');
      }
      if (t) return cambiarTab(t);
      setDestinoPlantillas(null);
      setIrA({ grado: grado ?? '', materia: materia ?? '', leccion, abrir: Boolean(abrir), k: Date.now() });
      setTab('contenido');
    },
  };

  if (fase === 'cargando') return <p className="p-8">Cargando…</p>;
  // Inicio de sesión único: sin sesión se vuelve a la pantalla de inicio de la app.
  if (fase === 'login') return <Navigate to="/" replace />;
  if (fase === 'denegado')
    return (
      <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-6 text-center shadow-tarjeta">
        <p className="font-bold">{usuario?.email} no tiene permisos de administrador.</p>
        <p className="mt-2 text-sm text-suave">
          Pide que creen el documento <code>admins/{usuario?.uid}</code> en Firestore.
        </p>
        <button className={`${btn} mt-4 bg-slate-200`} onClick={salirTodo}>
          Salir
        </button>
      </div>
    );
  if (fase === 'docente')
    return data ? (
      <MarcoAdmin
        secciones={SECCIONES_DOCENTE}
        grupos={GRUPOS_DOCENTE}
        tab={tabDocente}
        setTab={setTabDocente}
        usuario={usuarioPanel}
        firebaseOn
        mostrarEstado={false}
        onSalir={() => cambiarSesionPanel(null)}
      >
        {tabDocente === 'reportes' ? <PanelReportes data={data} sesion={sesionPanel} onSesion={cambiarSesionPanel} /> : <PanelCursos data={data} sesion={sesionPanel} onSesion={cambiarSesionPanel} />}
      </MarcoAdmin>
    ) : (
      <p className="p-8">Cargando…</p>
    );
  if (!data)
    return (
      <>
        <p className="p-8">Cargando contenido…</p>
        <Confirmar pedir={conf} onCerrar={() => setConf(null)} />
      </>
    );

  const accionesTitulo = (
    <div className="flex items-center gap-1.5">
      <button type="button" className="max-sm:hidden rounded-lg p-2 text-suave hover:bg-marca-50 disabled:opacity-30" onClick={deshacer} disabled={!pasado.current.length} aria-label="Deshacer" title="Deshacer (Ctrl+Z)">
        <Undo2 className="size-4" />
      </button>
      <button type="button" className="max-sm:hidden rounded-lg p-2 text-suave hover:bg-marca-50 disabled:opacity-30" onClick={rehacer} disabled={!futuro.current.length} aria-label="Rehacer" title="Rehacer (Ctrl+Shift+Z)">
        <Redo2 className="size-4" />
      </button>
      {sucio && !publicando && (
        <button
          type="button"
          className="max-sm:hidden rounded-lg px-2 py-2 text-xs font-bold text-suave hover:bg-rose-50 hover:text-rose-700"
          title="Quitar lo que editaste desde la última vez que guardaste"
          onClick={() => setConf({ titulo: '¿Descartar los cambios?', texto: 'Se perderá todo lo que editaste desde la última vez que guardaste. Esta acción no se puede deshacer.', boton: 'Descartar cambios', onSi: descartar })}
        >
          Descartar
        </button>
      )}
      <button
        className={`${btn} ${sucio ? 'bg-marca-600 text-white shadow-azul hover:bg-marca-700' : 'bg-transparent text-suave'}`}
        disabled={!sucio || publicando}
        onClick={() => publicar()}
        title="Guardar (Ctrl+S)"
      >
        {sucio ? <Save className={`size-4 ${publicando ? 'animate-pulse' : ''}`} /> : <CircleCheck className="size-4 text-emerald-600" />}
        {publicando ? 'Guardando…' : sucio ? 'Guardar' : 'Guardado'}
      </button>
    </div>
  );

  const avisos = (
    <>
      {!firebaseOn && tab === 'resumen' && (
        <p className="flex gap-2 rounded-xl border border-borde bg-superficie px-3 py-2 text-sm text-suave">
          <TriangleAlert className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
          Modo de prueba: los cambios se guardan solo en este navegador y no llegan a los estudiantes.
        </p>
      )}
      {errores.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <button type="button" className="flex w-full items-center gap-2 text-left font-bold" onClick={() => setVerErrores(!verErrores)} aria-expanded={verErrores}>
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">
              {errores.length} problema(s) por corregir antes de guardar{verErrores ? '' : `: ${errores[0].texto}`}
            </span>
            <span className="text-xs underline">{verErrores ? 'Ocultar' : 'Ver todos'}</span>
          </button>
          {verErrores && (
            <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">
              {errores.slice(0, 50).map((e, k) => (
                <li key={k} className="flex items-center gap-2 rounded-lg bg-white/70 px-2 py-1">
                  <span className="flex-1">{e.texto}</span>
                  {e.donde && (
                    <button type="button" className="shrink-0 rounded-md bg-rose-600 px-2 py-0.5 text-xs font-bold text-white hover:bg-rose-700" onClick={() => acciones.ir(e.donde)}>
                      Ir a corregir
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );

  const herramientas = (
    <>
      <Herramienta onClick={descargar}>
        <Download className="size-4 shrink-0" aria-hidden="true" /> Descargar una copia
      </Herramienta>
      <Herramienta onClick={() => archivoRef.current?.click()}>
        <Upload className="size-4 shrink-0" aria-hidden="true" /> Cargar una copia
      </Herramienta>
    </>
  );

  return (
    <Acciones.Provider value={acciones}>
      <MarcoAdmin
        secciones={SECCIONES}
        grupos={GRUPOS}
        tab={tab}
        setTab={cambiarTab}
        usuario={usuario?.prolipa ? usuarioPanel : usuario}
        firebaseOn={firebaseOn}
        sucio={sucio}
        herramientas={herramientas}
        onSalir={firebaseOn ? salirTodo : null}
        acciones={null}
        mostrarEstado={false}
        avisos={avisos}
      >
        {tab === 'resumen' && <PanelResumen data={data} sucio={sucio} errores={errores} setTab={setTab} />}
        {tab === 'plantillas' && <PanelPlantillas data={data} setData={cambiar} destino={destinoPlantillas} />}
        {tab === 'contenido' && <PanelContenido key={irA?.k || 0} inicial={irA} data={data} setData={cambiar} />}
        {tab === 'grados' && <PanelGrados data={data} setData={cambiar} />}
        {tab === 'cursos' && <PanelCursos data={data} sesion={sesionPanel} onSesion={cambiarSesionPanel} />}
        {tab === 'reportes' && <PanelReportes data={data} sesion={sesionPanel} onSesion={cambiarSesionPanel} />}
        {tab === 'ia' && <PanelIA data={data} setData={cambiar} />}
        {tab === 'asignaturas' && <PanelMaterias data={data} setData={cambiar} />}
        {tab === 'pareja' && <PanelPareja data={data} setData={cambiar} pedir={setConf} abrir={abrirRuta} />}
      </MarcoAdmin>
      <input ref={archivoRef} type="file" accept="application/json,.json" className="hidden" onChange={importarArchivo} />
      {msg && (
        <div
          role={tipoMsg === 'error' ? 'alert' : 'status'}
          className={`fixed right-3 bottom-3 left-3 z-50 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm font-bold shadow-elevada sm:left-auto sm:max-w-md ${
            tipoMsg === 'error' ? 'bg-[#be123c] text-white' : tipoMsg === 'ok' ? 'bg-[#047857] text-white' : 'bg-[#0b3f8e] text-white'
          }`}
        >
          <p className="flex-1">{msg}</p>
          <button type="button" className="rounded p-0.5 hover:bg-white/15" onClick={() => setMsg('')} aria-label="Cerrar mensaje">
            <X className="size-4" />
          </button>
        </div>
      )}
      <Confirmar pedir={conf} onCerrar={() => setConf(null)} />
    </Acciones.Provider>
  );
}
