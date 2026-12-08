// Panel del docente: sesión, borrador con deshacer/rehacer, publicación y pestañas.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Bot, Download, Eye, GraduationCap, History, LogOut, MoreHorizontal, Plus, Redo2, RotateCcw, Save, ShieldCheck, Tags, TriangleAlert, Undo2, Upload, Users, X } from 'lucide-react';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import {
  CLAVE_BORRADOR, adminLocalPermitido, cargarBase, cargarCurriculo, esCurriculoValido, guardarCurriculo, leerRespaldo, modoFirebase, observarSesion, restablecerCurriculo, salir,
} from '../../aplicacion/contenido.js';
import { migrarCatalogo } from '../../dominio/contenido/catalogo.js';
import { validarCurriculo } from '../../dominio/contenido/validacion.js';
import { Acciones, btn } from './compartido.jsx';
import Login from './Login.jsx';
import PanelContenido from './PanelContenido.jsx';
import PanelGrados from './PanelGrados.jsx';
import PanelIA from './PanelIA.jsx';
import PanelMaterias from './PanelMaterias.jsx';
import PanelPareja from './PanelPareja.jsx';
import PanelRespaldos from './PanelRespaldos.jsx';
import { Confirmar } from './ui.jsx';

/** Pestañas del panel con una ayuda corta para el docente. */
const PESTANAS = {
  contenido: { nombre: 'Lecciones y actividades', Icono: BookOpen, ayuda: 'Elige el grado y la asignatura; luego toca una lección para cambiar sus actividades, preguntas y juegos.' },
  pareja: { nombre: 'Juegos en pareja', Icono: Users, ayuda: 'Enciende o apaga cada juego y elige qué grados lo ven. Opcional: agrega tus propias preguntas.' },
  asignaturas: { nombre: 'Asignaturas', Icono: Tags, ayuda: 'Cambia el nombre, el ícono o el color de cada asignatura. Con el ojo la ocultas sin borrar nada.' },
  grados: { nombre: 'Grados', Icono: GraduationCap, ayuda: 'Nombres y colores de los grados. Con el ojo ocultas un grado sin borrar su contenido.' },
  ia: { nombre: 'Tutor IA', Icono: Bot, ayuda: 'Configura el asistente que da pistas y explicaciones a los estudiantes.' },
};

const INACTIVIDAD_MS = 30 * 60 * 1000; // cierre de sesión automático tras 30 min sin actividad

export default function Admin() {
  const [fase, setFase] = useState('cargando'); // cargando | login | listo | denegado | bloqueado
  const [firebaseOn, setFirebaseOn] = useState(false);
  const [usuario, setUsuario] = useState(null);
  const [data, setData] = useState(null);
  const [sucio, setSucio] = useState(false);
  const [tab, setTab] = useState('contenido');
  const [msg, setMsg] = useState('');
  const [conf, setConf] = useState(null);
  const [irA, setIrA] = useState(null);
  const [verRespaldos, setVerRespaldos] = useState(false);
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
      if (!fb) return setFase(adminLocalPermitido() ? 'listo' : 'bloqueado');
      off = await observarSesion((u) => {
        setUsuario(u);
        setFase(!u ? 'login' : u.admin ? 'listo' : 'denegado');
      });
    })();
    return () => typeof off === 'function' && off();
  }, []);

  // Cierre de sesión automático por inactividad (solo con Firebase). El borrador queda guardado.
  useEffect(() => {
    if (!firebaseOn || fase !== 'listo') return undefined;
    let t;
    const reiniciar = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        await salir();
        setMsg('Se cerró la sesión por inactividad. Tus cambios sin publicar siguen guardados como borrador.');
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
    if (fase === 'listo' && !data)
      cargarCurriculo().then((d) => {
        try {
          const b = JSON.parse(localStorage.getItem(CLAVE_BORRADOR) || 'null');
          if (b && esCurriculoValido(b)) {
            setData(d);
            setConf({
              titulo: 'Hay cambios sin publicar',
              texto: 'Encontramos cambios de tu última sesión que no se publicaron. ¿Quieres recuperarlos?',
              boton: 'Recuperar cambios',
              tono: 'normal',
              onSi: () => {
                setData(migrarCatalogo(b));
                setSucio(true);
              },
            });
            return;
          }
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
  // Si se cierra la pestaña con un guardado pendiente, se escribe ya.
  useEffect(() => {
    const f = () => sucio && dataRef.current && guardarBorrador(dataRef.current, true);
    window.addEventListener('pagehide', f);
    return () => window.removeEventListener('pagehide', f);
  }, [sucio]);
  const errores = useMemo(() => (data ? validarCurriculo(data) : []), [data]);
  const publicar = async () => {
    if (publicando || !sucio) return;
    if (errores.length) {
      setVerErrores(true);
      return setMsg(`Corrige antes de publicar: ${errores[0].texto}`);
    }
    setPublicando(true);
    setMsg('Verificando permisos y creando respaldo…');
    try {
      await guardarCurriculo(data, { autor: usuario?.email });
      clearTimeout(timerBorrador.current);
      setSucio(false);
      try {
        localStorage.removeItem(CLAVE_BORRADOR);
      } catch {
        /* ignorar */
      }
      setMsg(`${firebaseOn ? 'Publicado en Firebase ✔ (respaldo de la versión anterior guardado)' : 'Guardado en este navegador ✔ (modo local)'} · ${new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })}`);
    } catch (e) {
      setMsg(`Error al guardar: ${e.message}`);
    } finally {
      setPublicando(false);
    }
  };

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
        texto: `Se reemplazará lo que estás editando por «${f.name}» (${d.grados.length} grados, ${d.materias.length} asignaturas)${probs.length ? `. Atención: tiene ${probs.length} problema(s) que deberás corregir antes de publicar` : ''}. No se publica hasta que pulses «Publicar».`,
        boton: 'Importar como borrador',
        tono: 'normal',
        onSi: () => {
          cambiar(d);
          setMsg(`Contenido importado desde ${f.name}. Revísalo y publica.`);
        },
      });
    } catch (err) {
      setConf({ soloAceptar: true, titulo: 'No se pudo importar', texto: `El archivo no es válido: ${err.message}.` });
    }
  };
  const restaurarRespaldo = async (id) => {
    try {
      const d = await leerRespaldo(id);
      if (!esCurriculoValido(d)) throw new Error('el respaldo está dañado');
      setVerRespaldos(false);
      cambiar(d);
      setMsg('Respaldo cargado como borrador. Revísalo y pulsa «Publicar» para aplicarlo.');
    } catch (e) {
      setMsg(`No se pudo restaurar: ${e.message}`);
    }
  };
  /** Agrega al contenido actual las lecciones de ejemplo (id con «-demo-») del archivo base, sin tocar lo demás. */
  const cargarEjemplos = async () => {
    const base = await cargarBase();
    let n = 0;
    const grados = data.grados.map((g) => {
      const bg = base.grados.find((x) => x.id === g.id);
      if (!bg) return g;
      return {
        ...g,
        unidades: g.unidades.map((u) => {
          const bu = bg.unidades.find((x) => x.id === u.id);
          const nuevas = (bu?.lecciones || []).filter((l) => l.id.includes('-demo-') && !u.lecciones.some((x) => x.id === l.id));
          n += nuevas.length;
          return nuevas.length ? { ...u, lecciones: [...nuevas, ...u.lecciones] } : u;
        }),
      };
    });
    if (!n) return setMsg('Las pruebas de ejemplo ya están cargadas.');
    cambiar({ ...data, grados });
    setMsg(`Se agregaron ${n} pruebas de ejemplo. Pulsa «Publicar» para subirlas a Firebase.`);
  };
  const restablecer = async () => {
    try {
      await restablecerCurriculo({ autor: usuario?.email });
      setData(await cargarBase());
      limpiarHistorial();
      setSucio(false);
      try {
        localStorage.removeItem(CLAVE_BORRADOR);
      } catch {
        /* ignorar */
      }
      setMsg('Contenido restablecido al original (la versión anterior quedó en Respaldos).');
    } catch (e) {
      setMsg(`No se pudo restablecer: ${e.message}`);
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
    setMsg('Se descartaron los cambios sin publicar.');
    setData(null);
  };
  /** Vista previa: abre la actividad en la app. Con cambios sin publicar, muestra el borrador (no lo publica). */
  const abrirVista = (id, i) => {
    if (sucio) guardarBorrador(dataRef.current, true);
    window.open(`${window.location.pathname}#/practica/${id}/${i}${sucio ? '?borrador=1' : ''}`, '_blank', 'noopener');
  };
  /** Abre una pantalla de la app en otra pestaña (con el borrador si hay cambios sin publicar). */
  const abrirRuta = (ruta) => {
    if (sucio) guardarBorrador(dataRef.current, true);
    window.open(`${window.location.pathname}#${ruta}${sucio ? '?borrador=1' : ''}`, '_blank', 'noopener');
  };
  const acciones = {
    pedir: setConf,
    vista: abrirVista,
    ir: ({ grado, materia, leccion, tab: t }) => {
      if (t) return setTab(t);
      setIrA({ grado: grado ?? '', materia: materia ?? '', leccion, k: Date.now() });
      setTab('contenido');
    },
  };

  if (fase === 'cargando') return <p className="p-8">Cargando…</p>;
  if (fase === 'bloqueado')
    return (
      <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-6 text-center shadow-tarjeta">
        <ShieldCheck className="mx-auto size-10 text-marca-600" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-black">Panel de administración no disponible</h1>
        <p className="mt-2 text-sm text-suave">
          Por seguridad, el panel solo funciona con Firebase configurado (inicio de sesión de administradores). Configura <code>public/firebase-config.json</code>; ver README-ADMIN.md.
        </p>
        <Link to="/" className={`${btn} mt-4 bg-slate-200`}>
          Volver a la app
        </Link>
      </div>
    );
  if (fase === 'login') return <Login />;
  if (fase === 'denegado')
    return (
      <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-6 text-center shadow-tarjeta">
        <p className="font-bold">{usuario?.email} no tiene permisos de administrador.</p>
        <p className="mt-2 text-sm text-suave">
          Pide que creen el documento <code>admins/{usuario?.uid}</code> en Firestore.
        </p>
        <button className={`${btn} mt-4 bg-slate-200`} onClick={salir}>
          Salir
        </button>
      </div>
    );
  if (!data)
    return (
      <>
        <p className="p-8">Cargando contenido…</p>
        <Confirmar pedir={conf} onCerrar={() => setConf(null)} />
      </>
    );

  return (
    <Acciones.Provider value={acciones}>
      <div className="flex min-h-screen w-full flex-col gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center gap-2">
          <div className="mr-auto">
            <h1 className="text-xl font-black">Panel del docente</h1>
            <p className="text-xs font-semibold text-suave">Edita, revisa con «Ver como estudiante» y pulsa «Publicar cambios».</p>
          </div>
          {firebaseOn && (
            <span className="chip bg-emerald-50 text-xs text-emerald-700" title="El rol se vuelve a verificar en el servidor antes de cada publicación">
              <ShieldCheck className="size-4" aria-hidden="true" /> Administrador verificado
            </span>
          )}
          <BotonTema />
          <Link to="/" className={`${btn} bg-slate-200`} title="Abre la app tal como la ve un estudiante">
            <Eye className="size-4" />
            Ver como estudiante
          </Link>
          <button className={`${btn} bg-slate-200`} onClick={() => setVerRespaldos(true)} title="Recupera una versión publicada antes">
            <History className="size-4" />
            Versiones anteriores
          </button>
          <input ref={archivoRef} type="file" accept="application/json,.json" className="hidden" onChange={importarArchivo} />
          {/* Herramientas técnicas: escondidas para no confundir */}
          <details className="relative">
            <summary className={`${btn} cursor-pointer list-none bg-slate-200 [&::-webkit-details-marker]:hidden`}>
              <MoreHorizontal className="size-4" />
              Más opciones
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-72 space-y-1 rounded-xl border border-borde bg-white p-2 shadow-tarjeta" onClick={(e) => e.target.closest('button') && e.currentTarget.parentElement.removeAttribute('open')}>
              <p className="px-2 pt-1 pb-2 text-xs font-semibold text-suave">Herramientas para casos especiales.</p>
              <button type="button" className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-bold hover:bg-slate-100" onClick={descargar}>
                <Download className="size-4" /> Descargar una copia del contenido
              </button>
              <button type="button" className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-bold hover:bg-slate-100" onClick={() => archivoRef.current?.click()}>
                <Upload className="size-4" /> Cargar una copia guardada
              </button>
              <button type="button" className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-bold hover:bg-slate-100" onClick={cargarEjemplos}>
                <Plus className="size-4" /> Agregar lecciones de prueba
              </button>
              <hr className="my-1 border-borde" />
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-bold text-[#be123c] hover:bg-[#fde2e0]"
                onClick={() => setConf({ titulo: '¿Volver al contenido original?', texto: 'Todo el contenido vuelve a como venía al instalar la app. Lo publicado ahora se guarda en «Versiones anteriores» por si lo necesitas.', boton: 'Sí, volver al original', onSi: restablecer })}
              >
                <RotateCcw className="size-4" /> Volver al contenido original
              </button>
            </div>
          </details>
          {firebaseOn && (
            <button className={`${btn} bg-slate-200`} onClick={salir}>
              <LogOut className="size-4" />
              {usuario?.email}
            </button>
          )}
        </header>

        {/* Barra de guardado: resalta cuando hay cambios sin publicar */}
        <div
          className={`sticky top-0 z-20 flex flex-wrap items-center gap-3 rounded-2xl border-2 px-4 py-3 shadow-tarjeta ${sucio ? 'border-[#f59e0b] bg-[#fff4d6] text-[#5a3b00]' : 'border-borde bg-white'}`}
          role="status"
        >
          <p className="mr-auto text-sm font-extrabold">{sucio ? '⚠ Tienes cambios guardados como borrador. Los estudiantes los verán cuando pulses «Publicar cambios».' : '✔ Todo está publicado: los estudiantes ven lo último que guardaste.'}</p>
          <div className="flex items-center gap-1">
            <button type="button" className="rounded-lg p-2 hover:bg-black/5 disabled:opacity-30" onClick={deshacer} disabled={!pasado.current.length} aria-label="Deshacer" title="Deshacer (Ctrl+Z)">
              <Undo2 className="size-4" />
            </button>
            <button type="button" className="rounded-lg p-2 hover:bg-black/5 disabled:opacity-30" onClick={rehacer} disabled={!futuro.current.length} aria-label="Rehacer" title="Rehacer (Ctrl+Shift+Z)">
              <Redo2 className="size-4" />
            </button>
          </div>
          {sucio && (
            <button
              className={`${btn} border border-[#b45309] bg-transparent text-[#92400e] hover:bg-[#fde7b0]`}
              onClick={() => setConf({ titulo: '¿Descartar los cambios?', texto: 'Se perderá todo lo que editaste desde la última publicación. Esta acción no se puede deshacer.', boton: 'Descartar cambios', onSi: descartar })}
            >
              <X className="size-4" />
              Descartar cambios
            </button>
          )}
          <button className={`${btn} ${sucio ? 'bg-[#d97706] text-white shadow-lg ring-4 ring-[#f59e0b]/40 hover:bg-[#b45309]' : 'bg-marca-600 text-white'}`} disabled={!sucio || publicando} onClick={publicar} title="Publicar (Ctrl+S)">
            <Save className={`size-4 ${publicando ? 'animate-pulse' : ''}`} />
            {publicando ? 'Publicando…' : 'Publicar cambios'}
          </button>
        </div>

        {!firebaseOn && (
          <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            <TriangleAlert className="size-5 shrink-0" />
            Modo de prueba: los cambios se guardan solo en este navegador y no llegan a los estudiantes. (Para el equipo técnico: falta <code>public/firebase-config.json</code>, ver README-ADMIN.md.)
          </p>
        )}
        {msg && (
          <div
            role={tipoMsg === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-xl px-3 py-2 text-sm font-bold ${tipoMsg === 'error' ? 'bg-rose-50 text-rose-700' : tipoMsg === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-marca-50 text-marca-700'}`}
          >
            <p className="flex-1">{msg}</p>
            <button type="button" className="rounded p-0.5 hover:bg-black/5" onClick={() => setMsg('')} aria-label="Cerrar mensaje">
              <X className="size-4" />
            </button>
          </div>
        )}
        {errores.length > 0 && (
          <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            <button type="button" className="flex w-full items-center gap-2 text-left font-bold" onClick={() => setVerErrores(!verErrores)} aria-expanded={verErrores}>
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">
                {errores.length} problema(s) por corregir antes de publicar{verErrores ? '' : `: ${errores[0].texto}`}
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
        <nav className="flex flex-wrap gap-2">
          {Object.entries(PESTANAS).map(([t, p]) => (
            <button key={t} onClick={() => setTab(t)} aria-pressed={tab === t} className={`${btn} py-2.5 ${tab === t ? 'bg-marca-600 text-white' : 'bg-slate-200'}`}>
              <p.Icono className="size-4" aria-hidden="true" />
              {p.nombre}
            </button>
          ))}
        </nav>
        <p className="-mt-1 rounded-xl bg-marca-50 px-3 py-2 text-sm font-semibold text-marca-700">💡 {PESTANAS[tab]?.ayuda}</p>
        {tab === 'contenido' && <PanelContenido key={irA?.k || 0} inicial={irA} data={data} setData={cambiar} />}
        {tab === 'grados' && <PanelGrados data={data} setData={cambiar} />}
        {tab === 'ia' && <PanelIA data={data} setData={cambiar} />}
        {tab === 'asignaturas' && <PanelMaterias data={data} setData={cambiar} />}
        {tab === 'pareja' && <PanelPareja data={data} setData={cambiar} pedir={setConf} abrir={abrirRuta} />}

      </div>
      <PanelRespaldos abierto={verRespaldos} onCerrar={() => setVerRespaldos(false)} onRestaurar={restaurarRespaldo} />
      <Confirmar pedir={conf} onCerrar={() => setConf(null)} />
    </Acciones.Provider>
  );
}
