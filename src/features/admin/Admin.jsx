import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, BookOpen, Bot, ChevronsDownUp, ChevronsUpDown, Copy, Download, Eye, EyeOff, GraduationCap, History, ListFilter, LogOut, MoreHorizontal, Plus, Tags, Users, Redo2, RotateCcw, Save, Search, ShieldCheck, Trash2, TriangleAlert, Undo2, Upload, X } from 'lucide-react';
import { Campos, TIPOS, inp as inpF } from './formularios.jsx';
import PanelIA from './PanelIA.jsx';
import PanelPareja from './PanelPareja.jsx';
import { problemasPareja } from '../../dominio/pareja/configPareja.js';
import { Confirmar, EmojiInput, ICONO_TIPO, SelectorActividad } from './ui.jsx';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import {
  CLAVE_BORRADOR, adminLocalPermitido, cargarBase, cargarCurriculo, entrar, esCurriculoValido, guardarCurriculo, leerRespaldo, listarRespaldos, modoFirebase, observarSesion, restablecerCurriculo, salir,
} from '../../aplicacion/contenido.js';
import { migrarCatalogo } from '../../dominio/contenido/catalogo.js';
import { esVisible, impactoOcultar } from '../../dominio/contenido/visibilidad.js';
import { Modal } from '../../ui/componentes/Comunes.jsx';

// Confirmaciones (modal) y vista previa compartidas por todos los paneles
const Acciones = createContext({ pedir: () => {}, vista: () => {}, ir: () => {} });
const useAcciones = () => useContext(Acciones);

const nuevoId = (p) => `${p}-${Math.random().toString(36).slice(2, 7)}`;
const mover = (arr, i, d) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const c = [...arr];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
};
const clon = (o) => JSON.parse(JSON.stringify(o));
const CLAVE_FILTRO = 'aa:admin:filtro';

const inp = 'w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm';
const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition disabled:opacity-40';
const Campo = ({ label, children }) => (
  <label className="block text-xs font-bold text-suave">
    {label}
    <div className="mt-1 font-normal">{children}</div>
  </label>
);

function Login() {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [err, setErr] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    try {
      await entrar(email, clave);
    } catch {
      setErr('Correo o contraseña incorrectos.');
    }
  };
  return (
    <form onSubmit={enviar} className="mx-auto mt-16 max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-tarjeta">
      <div className="flex items-center justify-between"><h1 className="text-xl font-black">Administración · Prolipa</h1><BotonTema /></div>
      <input className={inp} type="email" placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className={inp} type="password" placeholder="Contraseña" value={clave} onChange={(e) => setClave(e.target.value)} required />
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className={`${btn} w-full justify-center bg-marca-600 text-white`}>Entrar</button>
    </form>
  );
}

function EditorActividad({ act, onChange, onBorrar, onMover, onVista, onDuplicar, n, todas }) {
  const def = TIPOS[act.tipo];
  const [abierta, setAbierta] = useState(false);
  useEffect(() => { if (todas) setAbierta(todas.v); }, [todas]);
  const [json, setJson] = useState(!def);
  const [txt, setTxt] = useState('');
  const [err, setErr] = useState('');
  const abrirJson = () => { setTxt(JSON.stringify(act, null, 2)); setErr(''); setJson(true); };
  const aplicar = (v) => {
    setTxt(v);
    try {
      const o = JSON.parse(v);
      if (!o.tipo) throw new Error('falta "tipo"');
      setErr('');
      onChange(o);
    } catch (e) {
      setErr(e.message);
    }
  };
  const resumen = act.titulo || act.instruccion || act.frase || '';
  return (
    <div className="rounded-xl border border-borde bg-slate-50 p-3">
      <div className="flex items-center gap-2">
        <button type="button" aria-expanded={abierta} className="min-w-0 flex-1 truncate text-left text-sm font-black" onClick={() => { setAbierta(!abierta); if (!def && !abierta) abrirJson(); }}>
          {abierta ? '▾' : '▸'} {n + 1}. {ICONO_TIPO[act.tipo] || '🧩'} {def?.nombre || act.tipo} <span className="font-normal text-suave">· {resumen}</span>
        </button>
        <button type="button" aria-label="Vista previa de esta actividad" title="Vista previa" className="rounded-lg p-1.5 text-marca-700 hover:bg-marca-100" onClick={onVista}><Eye className="size-4" /></button>
        <button type="button" aria-label="Duplicar actividad" title="Duplicar" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={onDuplicar}><Copy className="size-4" /></button>
        <button type="button" aria-label="Subir" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => onMover(-1)}><ArrowUp className="size-4" /></button>
        <button type="button" aria-label="Bajar" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => onMover(1)}><ArrowDown className="size-4" /></button>
        <span className="mx-1 h-5 w-px bg-borde" aria-hidden="true" />
        <button type="button" aria-label="Borrar actividad" className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" onClick={onBorrar}><Trash2 className="size-4" /></button>
      </div>
      {abierta && (
        <div className="mt-3 space-y-3">
          {def && <p className="text-xs text-suave">{def.ayuda}</p>}
          {def && !json && <Campos campos={def.campos} obj={act} onChange={onChange} />}
          {json && (
            <>
              <textarea className={`${inpF} h-[40vh] min-h-64 font-mono text-xs`} spellCheck={false} value={txt} onChange={(e) => aplicar(e.target.value)} />
              {err && <p className="text-xs text-rose-600">JSON inválido: {err}</p>}
            </>
          )}
          {def && (
            <button type="button" className="text-xs font-bold text-suave underline" onClick={() => (json ? setJson(false) : abrirJson())}>
              {json ? '← Volver al formulario' : 'Modo avanzado (JSON, solo para expertos)'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function EditorLeccion({ leccion, materias, onChange }) {
  const set = (k, v) => onChange({ ...leccion, [k]: v });
  const { pedir, vista } = useAcciones();
  const [todas, setTodas] = useState(null);
  const acts = leccion.actividades || [];
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo label="Nombre de la lección"><input className={inp} value={leccion.titulo || ''} onChange={(e) => set('titulo', e.target.value)} /></Campo>
        <Campo label="Ícono (emoji)"><EmojiInput className={inp} value={leccion.icono || ''} onChange={(v) => set('icono', v)} /></Campo>
        <Campo label="Asignatura">
          <select className={inp} value={leccion.modulo} onChange={(e) => set('modulo', e.target.value)}>
            {materias.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Puntos (XP) al terminar"><input className={inp} type="number" value={leccion.xp ?? 0} onChange={(e) => set('xp', +e.target.value)} /></Campo>
          <Campo label="Monedas al terminar"><input className={inp} type="number" value={leccion.monedas ?? 0} onChange={(e) => set('monedas', +e.target.value)} /></Campo>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-2">
        <h3 className="mr-auto text-sm font-black">Actividades ({acts.length})</h3>
        {acts.length > 1 && (
          <>
            <button type="button" className="inline-flex items-center gap-1 rounded-lg bg-slate-200 px-2.5 py-1.5 text-xs font-bold" onClick={() => setTodas({ v: true })}><ChevronsUpDown className="size-3.5" />Expandir todas</button>
            <button type="button" className="inline-flex items-center gap-1 rounded-lg bg-slate-200 px-2.5 py-1.5 text-xs font-bold" onClick={() => setTodas({ v: false })}><ChevronsDownUp className="size-3.5" />Contraer todas</button>
          </>
        )}
      </div>
      {acts.map((a, i) => (
        <EditorActividad
          key={`${leccion.id}-${i}-${acts.length}-${a.tipo}`}
          n={i}
          todas={todas}
          onVista={() => vista(leccion.id, i)}
          act={a}
          onChange={(o) => set('actividades', acts.map((x, j) => (j === i ? o : x)))}
          onBorrar={() => pedir({ titulo: '¿Borrar esta actividad?', texto: `Se quitará la actividad ${i + 1} de esta lección. Podrás deshacerlo descartando los cambios sin publicar.`, boton: 'Borrar', onSi: () => set('actividades', acts.filter((_, j) => j !== i)) })}
          onMover={(d) => set('actividades', mover(acts, i, d))}
          onDuplicar={() => set('actividades', [...acts.slice(0, i + 1), clon(a), ...acts.slice(i + 1)])}
        />
      ))}
      <SelectorActividad tipos={TIPOS} onElegir={(id) => set('actividades', [...acts, clon(TIPOS[id].nuevo)])} />
    </div>
  );
}

/** Botón de visibilidad (soft-delete): ojo abierto = visible, ojo tachado = oculto. */
function BotonVisible({ visible, onClick, nombre }) {
  const Icono = visible ? Eye : EyeOff;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!visible}
      aria-label={visible ? `Ocultar ${nombre} a los estudiantes` : `Mostrar ${nombre} a los estudiantes`}
      title={visible ? 'Visible para estudiantes · clic para ocultar' : 'Oculto · clic para mostrar'}
      className={`rounded-lg p-1.5 transition ${visible ? 'text-emerald-700 hover:bg-emerald-50' : 'bg-slate-200 text-suave hover:bg-slate-300'}`}
    >
      <Icono className="size-4" />
    </button>
  );
}

const EtiquetaOculto = () => <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black tracking-wide text-suave uppercase">Oculto</span>;

/**
 * Alterna `visible` con confirmación al ocultar (indica el impacto en cascada).
 * No borra nada: el registro y el progreso de los estudiantes se conservan.
 */
function useAlternarVisible() {
  const { pedir } = useAcciones();
  return (data, tipo, obj, aplicar) => {
    if (!esVisible(obj)) return aplicar(true);
    const { unidades, lecciones } = impactoOcultar(data, tipo, obj.id);
    const nombre = obj.nombre || obj.titulo || obj.id;
    const detalle = [unidades && `${unidades} unidad(es)`, lecciones && `${lecciones} lección(es)`].filter(Boolean).join(' y ');
    pedir({
      titulo: `¿Ocultar «${nombre}»?`,
      texto: `Los estudiantes dejarán de verlo${detalle ? `, junto con ${detalle}` : ''}. No se borra nada: el progreso se conserva y puedes volver a mostrarlo cuando quieras (recuerda publicar).`,
      boton: 'Ocultar',
      tono: 'normal',
      onSi: () => aplicar(false),
    });
  };
}
/** Devuelve una copia con `visible: false`, o sin la propiedad si vuelve a ser visible. */
const conVisible = (obj, v) => {
  const copia = { ...obj };
  if (v) delete copia.visible;
  else copia.visible = false;
  return copia;
};

function PanelContenido({ data, setData, inicial }) {
  const { pedir, vista } = useAcciones();
  const alternarVisible = useAlternarVisible();
  // Filtro jerárquico obligatorio: Grado → Asignatura. Sin ambos, el árbol queda oculto.
  // Recuerda el último grado y asignatura elegidos (si no llega un destino explícito).
  const recordado = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(CLAVE_FILTRO) || '{}');
    } catch {
      return {};
    }
  }, []);
  const [gradoId, setGradoId] = useState(() => {
    const g = inicial ? inicial.grado : recordado.grado;
    return data.grados.some((x) => x.id === g) ? g : '';
  });
  const [materiaId, setMateriaId] = useState(() => {
    const m = inicial ? inicial.materia : recordado.materia;
    return data.materias.some((x) => x.id === m) ? m : '';
  });
  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_FILTRO, JSON.stringify({ grado: gradoId, materia: materiaId }));
    } catch {
      /* ignorar */
    }
  }, [gradoId, materiaId]);
  const [busca, setBusca] = useState('');
  // { u, l } con índices reales dentro del grado. Si llega una lección (p. ej. desde un error), se abre.
  const [sel, setSel] = useState(() => {
    if (!inicial?.leccion) return null;
    const g = data.grados.find((x) => x.id === inicial.grado);
    for (const [u, un] of (g?.unidades || []).entries()) {
      const l = un.lecciones.findIndex((x) => x.id === inicial.leccion);
      if (l >= 0) return { u, l };
    }
    return null;
  });
  const gi = data.grados.findIndex((g) => g.id === gradoId);
  const grado = gi >= 0 ? data.grados[gi] : null;
  const materia = data.materias.find((m) => m.id === materiaId) || null;
  const listo = Boolean(grado && materia);

  const actualizarGrado = (f) => setData({ ...data, grados: data.grados.map((g, i) => (i === gi ? f(g) : g)) });
  const setUnidad = (u, f) => actualizarGrado((g) => ({ ...g, unidades: g.unidades.map((x, i) => (i === u ? f(x) : x)) }));
  const unidad = listo && sel ? grado.unidades[sel.u] : null;
  const leccion = sel?.l != null ? unidad?.lecciones[sel.l] : null;
  const cuenta = (mid) => (grado ? grado.unidades.reduce((n, u) => n + u.lecciones.filter((l) => l.modulo === mid).length, 0) : 0);

  // Unidades de la asignatura: las que tienen lecciones suyas, las etiquetadas con ella o las vacías sin etiqueta.
  const q = norm(busca);
  const arbol = listo
    ? grado.unidades
        .map((u, ui) => ({ u, ui, lecs: u.lecciones.map((l, li) => ({ l, li })).filter(({ l }) => l.modulo === materiaId) }))
        .filter(({ u, lecs }) => lecs.length || u.materia === materiaId || (!u.materia && !u.lecciones.length))
    : [];
  const ordenFiltrado = arbol.map((x) => x.ui);

  const moverUnidad = (ui, d) => {
    const pos = ordenFiltrado.indexOf(ui);
    const destino = ordenFiltrado[pos + d];
    if (destino == null) return;
    actualizarGrado((g) => {
      const c = [...g.unidades];
      [c[ui], c[destino]] = [c[destino], c[ui]];
      return { ...g, unidades: c };
    });
    if (sel?.u === ui) setSel({ ...sel, u: destino });
  };

  const addUnidad = () => {
    if (!listo) return;
    const nueva = { id: nuevoId(`${grado.id}-u`), titulo: `Nueva unidad de ${materia.nombre}`, descripcion: '', icono: materia.icono || '📘', materia: materia.id, lecciones: [] };
    actualizarGrado((g) => ({ ...g, unidades: [...g.unidades, nueva] }));
    setSel({ u: grado.unidades.length, l: null });
  };
  const addLeccion = (u) => {
    if (!listo || u == null) return;
    const un = grado.unidades[u];
    // Integridad: la lección nace con la asignatura filtrada (nunca con una por defecto).
    const l = { id: nuevoId(`${un.id}-l`), titulo: 'Nueva lección', icono: '⭐', modulo: materia.id, xp: 20, monedas: 5, actividades: [clon(TIPOS['opcion-multiple'].nuevo)] };
    setUnidad(u, (x) => ({ ...x, lecciones: [...x.lecciones, l] }));
    setSel({ u, l: un.lecciones.length });
  };
  const unidadDestino = sel?.u != null && ordenFiltrado.includes(sel.u) ? sel.u : ordenFiltrado.at(-1);

  return (
    <div className="space-y-4">
      {/* ---------- Filtros en cascada ---------- */}
      <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-tarjeta md:grid-cols-[1fr_1fr_auto] md:items-end">
        <Campo label="1. Grado *">
          <select className={inp} value={gradoId} onChange={(e) => { setGradoId(e.target.value); setSel(null); }} required aria-required="true">
            <option value="">Elige un grado…</option>
            {data.grados.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
                {esVisible(g) ? '' : ' (oculto)'}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="2. Asignatura *">
          <select className={inp} value={materiaId} onChange={(e) => { setMateriaId(e.target.value); setSel(null); }} disabled={!grado} required aria-required="true">
            <option value="">{grado ? 'Elige una asignatura…' : 'Primero elige el grado'}</option>
            {data.materias.map((m) => (
              <option key={m.id} value={m.id}>
                {m.icono} {m.nombre} · {cuenta(m.id)} lecc.{esVisible(m) ? '' : ' (oculta)'}
              </option>
            ))}
          </select>
        </Campo>
        <div className="flex gap-2">
          <button type="button" className={`${btn} bg-slate-200`} disabled={!listo} onClick={addUnidad} title={listo ? 'Agregar unidad' : 'Elige grado y asignatura primero'}>
            <Plus className="size-4" />Unidad
          </button>
          <button
            type="button"
            className={`${btn} bg-marca-600 text-white`}
            disabled={!listo || unidadDestino == null}
            onClick={() => addLeccion(unidadDestino)}
            title={!listo ? 'Elige grado y asignatura primero' : unidadDestino == null ? 'Crea una unidad primero' : 'Agregar lección a la unidad seleccionada'}
          >
            <Plus className="size-4" />Lección
          </button>
        </div>
      </div>

      {!listo ? (
        /* ---------- Estado vacío instructivo ---------- */
        <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-borde bg-white px-6 py-14 text-center">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-marca-50 text-marca-600">
            <ListFilter className="size-8" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-black">Elige qué contenido quieres editar</h2>
          <ol className="mt-3 space-y-1.5 text-sm font-semibold text-suave">
            <li className={grado ? 'text-emerald-700' : ''}>
              {grado ? '✔' : '1.'} Selecciona el <strong>grado</strong>
              {grado ? `: ${grado.nombre}` : ''}
            </li>
            <li>
              2. Selecciona la <strong>asignatura</strong>
            </li>
          </ol>
          <p className="mt-3 max-w-md text-xs text-suave">Así solo ves las unidades y lecciones de esa combinación y evitas editar por error otro grado.</p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr] lg:items-start">
          <aside className="space-y-3 lg:sticky lg:top-24 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto lg:pr-1">
            {(!esVisible(grado) || !esVisible(materia)) && (
              <p className="flex gap-2 rounded-xl bg-slate-100 p-3 text-xs font-bold text-suave">
                <EyeOff className="size-4 shrink-0" aria-hidden="true" />
                {!esVisible(grado) ? `El grado «${grado.nombre}» está oculto` : `La asignatura «${materia.nombre}» está oculta`}: los estudiantes no ven este contenido.
              </p>
            )}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" />
              <input className={`${inp} pl-9`} type="search" placeholder="Buscar lección…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar lecciones" />
            </div>
            {!arbol.length && (
              <p className="rounded-xl bg-white p-4 text-sm text-suave shadow-tarjeta">
                No hay unidades de <strong>{materia.nombre}</strong> en <strong>{grado.nombre}</strong>. Pulsa <strong>+ Unidad</strong> para crear la primera.
              </p>
            )}
            {arbol.map(({ u, ui, lecs }) => {
              const visibles = lecs.filter(({ l }) => !q || norm(`${l.titulo} ${l.id}`).includes(q));
              if (q && !visibles.length && !norm(u.titulo).includes(q)) return null;
              const oculta = !esVisible(u);
              return (
                <div key={u.id} className={`rounded-xl bg-white p-3 shadow-tarjeta ${sel?.u === ui && sel.l == null ? 'ring-2 ring-marca-400' : ''}`}>
                  <div className="flex items-center gap-1">
                    <button type="button" className={`min-w-0 flex-1 truncate text-left text-sm font-black ${oculta ? 'text-suave line-through decoration-2' : ''}`} onClick={() => setSel({ u: ui, l: null })}>
                      {u.icono} {u.titulo}
                    </button>
                    {oculta && <EtiquetaOculto />}
                    <BotonVisible visible={!oculta} nombre={`la unidad ${u.titulo}`} onClick={() => alternarVisible(data, 'unidad', u, (v) => setUnidad(ui, (x) => conVisible(x, v)))} />
                    <button type="button" aria-label="Subir unidad" className="rounded-lg p-1 hover:bg-slate-100" onClick={() => moverUnidad(ui, -1)}>
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" aria-label="Bajar unidad" className="rounded-lg p-1 hover:bg-slate-100" onClick={() => moverUnidad(ui, 1)}>
                      <ArrowDown className="size-4" />
                    </button>
                  </div>
                  <ul className={`mt-2 space-y-1 ${oculta ? 'opacity-60' : ''}`}>
                    {visibles.map(({ l, li }) => (
                      <li key={l.id}>
                        <button type="button" onClick={() => setSel({ u: ui, l: li })} className={`w-full rounded-lg px-2 py-1.5 text-left text-xs ${sel?.u === ui && sel?.l === li ? 'bg-marca-100 font-black' : 'hover:bg-slate-100'}`}>
                          {l.icono} {l.titulo}
                        </button>
                      </li>
                    ))}
                    {!lecs.length && <li className="px-2 text-xs text-suave">Sin lecciones todavía.</li>}
                  </ul>
                  <button type="button" className="mt-2 text-xs font-bold text-marca-700" onClick={() => addLeccion(ui)}>
                    + Lección
                  </button>
                </div>
              );
            })}
          </aside>
          <section className="min-h-[60vh] rounded-2xl bg-white p-5 shadow-tarjeta lg:p-6">
            {!sel && <p className="text-suave">Elige una unidad o lección de la izquierda.</p>}
            {sel && sel.l == null && unidad && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <h2 className="mr-auto font-black">Unidad</h2>
                  {!esVisible(unidad) && <EtiquetaOculto />}
                  <BotonVisible visible={esVisible(unidad)} nombre={`la unidad ${unidad.titulo}`} onClick={() => alternarVisible(data, 'unidad', unidad, (v) => setUnidad(sel.u, (x) => conVisible(x, v)))} />
                </div>
                <Campo label="Título">
                  <input className={inp} value={unidad.titulo} onChange={(e) => setUnidad(sel.u, (x) => ({ ...x, titulo: e.target.value }))} />
                </Campo>
                <Campo label="Descripción">
                  <input className={inp} value={unidad.descripcion || ''} onChange={(e) => setUnidad(sel.u, (x) => ({ ...x, descripcion: e.target.value }))} />
                </Campo>
                <Campo label="Ícono">
                  <EmojiInput className={inp} value={unidad.icono || ''} onChange={(v) => setUnidad(sel.u, (x) => ({ ...x, icono: v }))} />
                </Campo>
                {unidad.lecciones.some((l) => l.modulo !== materiaId) && (
                  <p className="rounded-lg bg-amber-50 p-2.5 text-xs font-semibold text-amber-800">
                    Esta unidad también tiene {unidad.lecciones.filter((l) => l.modulo !== materiaId).length} lección(es) de otras asignaturas. Ocultarla o borrarla también las afecta.
                  </p>
                )}
                <div className="border-t border-borde pt-3">
                  <button
                    type="button"
                    className={`${btn} text-rose-700 hover:bg-rose-50`}
                    onClick={() =>
                      pedir({
                        titulo: '¿Borrar la unidad?',
                        texto: `Se borrará la unidad y sus ${unidad.lecciones.length} lecciones (de todas las asignaturas). El progreso de estudiantes en ellas se pierde. Si solo quieres que no se vea, usa el ojo para ocultarla.`,
                        boton: 'Borrar unidad',
                        onSi: () => {
                          actualizarGrado((g) => ({ ...g, unidades: g.unidades.filter((_, i) => i !== sel.u) }));
                          setSel(null);
                        },
                      })
                    }
                  >
                    <Trash2 className="size-4" />
                    Borrar unidad
                  </button>
                </div>
              </div>
            )}
            {leccion && (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-black">
                    <span title={`Código interno: ${leccion.id}`}>Lección</span>
                  </h2>
                  <div className="flex items-center gap-2">
                    <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-marca-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-marca-700" onClick={() => vista(leccion.id, 0)}>
                      <Eye className="size-4" />
                      Vista previa
                    </button>
                    <button type="button" aria-label="Subir" onClick={() => { setUnidad(sel.u, (x) => ({ ...x, lecciones: mover(x.lecciones, sel.l, -1) })); setSel({ ...sel, l: Math.max(0, sel.l - 1) }); }}>
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" aria-label="Bajar" onClick={() => { setUnidad(sel.u, (x) => ({ ...x, lecciones: mover(x.lecciones, sel.l, 1) })); setSel({ ...sel, l: Math.min(unidad.lecciones.length - 1, sel.l + 1) }); }}>
                      <ArrowDown className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Duplicar lección"
                      title="Duplicar lección (se crea una copia justo debajo)"
                      onClick={() => {
                        const copia = { ...clon(leccion), id: nuevoId(`${unidad.id}-l`), titulo: `${leccion.titulo} (copia)` };
                        setUnidad(sel.u, (x) => ({ ...x, lecciones: [...x.lecciones.slice(0, sel.l + 1), copia, ...x.lecciones.slice(sel.l + 1)] }));
                        setSel({ ...sel, l: sel.l + 1 });
                      }}
                    >
                      <Copy className="size-4" />
                    </button>
                    <span className="mx-1 h-5 w-px bg-borde" aria-hidden="true" />
                    <button
                      type="button"
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      aria-label="Borrar lección"
                      onClick={() => pedir({ titulo: '¿Borrar esta lección?', texto: `Se borrará «${leccion.titulo}» con sus ${leccion.actividades?.length || 0} actividades.`, boton: 'Borrar lección', onSi: () => { setUnidad(sel.u, (x) => ({ ...x, lecciones: x.lecciones.filter((_, i) => i !== sel.l) })); setSel(null); } })}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
                <EditorLeccion key={leccion.id} leccion={leccion} materias={data.materias} onChange={(l) => setUnidad(sel.u, (x) => ({ ...x, lecciones: x.lecciones.map((y, i) => (i === sel.l ? l : y)) }))} />
                {leccion.modulo !== materiaId && (
                  <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-xs font-semibold text-amber-800">
                    Cambiaste la asignatura de esta lección: dejará de aparecer en este filtro y la encontrarás en «{data.materias.find((m) => m.id === leccion.modulo)?.nombre}».
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function PanelMaterias({ data, setData }) {
  const { pedir, ir } = useAcciones();
  const alternarVisible = useAlternarVisible();
  const set = (i, k, v) => setData({ ...data, materias: data.materias.map((m, j) => (j === i ? { ...m, [k]: v } : m)) });
  const usos = (id) => data.grados.reduce((n, g) => n + g.unidades.reduce((m, u) => m + u.lecciones.filter((l) => l.modulo === id).length, 0), 0);
  const unidadesEtiquetadas = (id) => data.grados.reduce((n, g) => n + g.unidades.filter((u) => u.materia === id).length, 0);
  // ---- Filtro por grado ----
  const [filtroGrado, setFiltroGrado] = useState('');
  const [verTodas, setVerTodas] = useState(false);
  const gradoF = data.grados.find((g) => g.id === filtroGrado);
  const usosEn = (id, g) => g.unidades.reduce((m, u) => m + u.lecciones.filter((l) => l.modulo === id).length, 0);
  const enGrado = (id, g) => usosEn(id, g) > 0 || g.unidades.some((u) => u.materia === id);
  const lista = data.materias.map((m, i) => ({ m, i })).filter(({ m }) => !gradoF || verTodas || enGrado(m.id, gradoF));
  const ocultaEnGrado = (id) => (gradoF?.materiasOcultas || []).includes(id);
  const alternarEnGrado = (m) => {
    const ocultar = !ocultaEnGrado(m.id);
    const aplicar = () =>
      setData({
        ...data,
        grados: data.grados.map((g) => {
          if (g.id !== gradoF.id) return g;
          const resto = (g.materiasOcultas || []).filter((x) => x !== m.id);
          const { materiasOcultas: _, ...sin } = g;
          return ocultar ? { ...g, materiasOcultas: [...resto, m.id] } : resto.length ? { ...g, materiasOcultas: resto } : sin;
        }),
      });
    if (!ocultar) return aplicar();
    const { lecciones } = impactoOcultar(data, 'materia-grado', { grado: gradoF.id, materia: m.id });
    pedir({ tono: 'normal', titulo: `¿Ocultar en ${gradoF.nombre}?`, texto: `Los estudiantes de ${gradoF.nombre} dejarán de ver «${m.nombre}» (${lecciones} lección(es)). En los demás grados sigue igual y no se borra nada.`, boton: 'Ocultar en este grado', onSi: aplicar });
  };
  const [nueva, setNueva] = useState({ nombre: '', icono: '📘', color: '#6366f1', area: data.areas[0]?.id, descripcion: '' });
  const [areaNueva, setAreaNueva] = useState('');
  const idNuevo = slug(nueva.nombre);
  const repetido = data.materias.some((m) => m.id === idNuevo);
  const crear = () => {
    if (!idNuevo || repetido) return;
    setData({ ...data, materias: [...data.materias, { id: idNuevo, ...nueva, nombre: nueva.nombre.trim() }] });
    setNueva({ ...nueva, nombre: '', descripcion: '' });
  };
  const borrar = (i) => {
    const m = data.materias[i];
    // Integridad referencial: no se borra una asignatura que aún usan lecciones o unidades.
    if (usos(m.id) || unidadesEtiquetadas(m.id))
      return pedir({
        soloAceptar: true,
        titulo: 'No se puede borrar',
        texto: `«${m.nombre}» está en uso (${usos(m.id)} lección(es), ${unidadesEtiquetadas(m.id)} unidad(es)). Cámbiales la asignatura primero, o usa el ojo para ocultarla sin perder nada.`,
      });
    pedir({ titulo: '¿Borrar la asignatura?', texto: `Se borrará «${m.nombre}». No tiene lecciones asociadas.`, boton: 'Borrar', onSi: () => setData({
        ...data,
        materias: data.materias.filter((_, j) => j !== i),
        grados: data.grados.map((g) => (g.materiasOcultas?.includes(m.id) ? { ...g, materiasOcultas: g.materiasOcultas.filter((x) => x !== m.id) } : g)),
      }) });
  };
  const crearArea = () => {
    const id = slug(areaNueva);
    if (!id || data.areas.some((a) => a.id === id)) return;
    setData({ ...data, areas: [...data.areas, { id, nombre: areaNueva.trim(), descripcion: '' }] });
    setAreaNueva('');
  };
  return (
    <div className="space-y-3">
      <details className="group rounded-xl border-2 border-dashed border-marca-300 bg-white">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-black text-marca-700 [&::-webkit-details-marker]:hidden">
          <Plus className="size-4" /> Crear una asignatura nueva
          <span className="ml-auto text-xs font-semibold text-suave group-open:hidden">Toca para abrir</span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
        <div className="grid items-end gap-2 sm:grid-cols-[96px_1fr_2fr_90px_180px_auto]">
          <Campo label="Ícono"><EmojiInput className={inp} value={nueva.icono} onChange={(v) => setNueva({ ...nueva, icono: v })} /></Campo>
          <Campo label="Nombre"><input className={inp} placeholder="Ej. Música" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></Campo>
          <Campo label="Descripción"><input className={inp} value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} /></Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={nueva.color} onChange={(e) => setNueva({ ...nueva, color: e.target.value })} /></Campo>
          <Campo label="Área">
            <select className={inp} value={nueva.area} onChange={(e) => setNueva({ ...nueva, area: e.target.value })}>
              {data.areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </Campo>
          <button type="button" className={`${btn} bg-marca-600 text-white`} disabled={!idNuevo || repetido} onClick={crear}><Plus className="size-4" />Crear</button>
        </div>
        {repetido && <p className="text-xs text-rose-600">Ya existe una asignatura con ese nombre.</p>}
        <div className="flex items-end gap-2 border-t border-borde pt-3">
          <Campo label="¿Falta un área? Créala aquí"><input className={inp} placeholder="Ej. Arte y cultura" value={areaNueva} onChange={(e) => setAreaNueva(e.target.value)} /></Campo>
          <button type="button" className={`${btn} bg-slate-200`} disabled={!slug(areaNueva)} onClick={crearArea}><Plus className="size-4" />Área</button>
        </div>
        <p className="text-xs text-suave">Después de crearla, ve a «Lecciones y actividades» y agrega lecciones a esta asignatura para que aparezca en la app.</p>
        </div>
      </details>
      <div className="flex flex-wrap items-end gap-3 rounded-xl bg-white p-3 shadow-tarjeta">
        <ListFilter className="mb-2.5 size-5 text-marca-600" aria-hidden="true" />
        <Campo label="Filtrar por grado">
          <select className={`${inp} min-w-56`} value={filtroGrado} onChange={(e) => { setFiltroGrado(e.target.value); setVerTodas(false); }}>
            <option value="">Todos los grados ({data.materias.length} asignaturas)</option>
            {data.grados.map((g) => (
              <option key={g.id} value={g.id}>{g.nombre} ({data.materias.filter((m) => enGrado(m.id, g)).length}){esVisible(g) ? '' : ' · oculto'}</option>
            ))}
          </select>
        </Campo>
        {gradoF && (
          <label className="mb-2 flex items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={verTodas} onChange={(e) => setVerTodas(e.target.checked)} />
            Mostrar también las que no tienen lecciones en este grado
          </label>
        )}
        <p className="mb-2 ml-auto text-xs text-suave">{gradoF ? `${lista.length} asignatura(s) en ${gradoF.nombre}` : 'Elige un grado para ver y ocultar sus asignaturas.'}</p>
      </div>
      {gradoF && !lista.length && (
        <p className="rounded-xl border-2 border-dashed border-borde bg-white p-6 text-center text-sm font-bold text-suave">{gradoF.nombre} todavía no tiene lecciones de ninguna asignatura.</p>
      )}
      {lista.map(({ m, i }) => (
        <div key={m.id} className={`grid items-end gap-2 rounded-xl bg-white p-3 shadow-tarjeta sm:grid-cols-[96px_1fr_2fr_90px_180px_auto] ${esVisible(m) ? '' : 'opacity-70 ring-2 ring-slate-300'}`}>
          <Campo label="Ícono"><EmojiInput className={inp} value={m.icono} onChange={(v) => set(i, 'icono', v)} /></Campo>
          <Campo label={<>Nombre · <button type="button" className="font-extrabold text-marca-700 underline" onClick={() => ir(gradoF ? { grado: gradoF.id, materia: m.id } : { materia: m.id })} title="Ver y editar sus lecciones">{gradoF ? `${usosEn(m.id, gradoF)} lecc. aquí · ${usos(m.id)} en total` : `${usos(m.id)} lecc.`}</button>{!esVisible(m) && <> · <EtiquetaOculto /></>}{gradoF && ocultaEnGrado(m.id) && <> · <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">Oculta en {gradoF.nombre}</span></>}</>}><input className={inp} value={m.nombre} onChange={(e) => set(i, 'nombre', e.target.value)} /></Campo>
          <Campo label="Descripción"><input className={inp} value={m.descripcion || ''} onChange={(e) => set(i, 'descripcion', e.target.value)} /></Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={m.color} onChange={(e) => set(i, 'color', e.target.value)} /></Campo>
          <Campo label="Área">
            <select className={inp} value={m.area} onChange={(e) => set(i, 'area', e.target.value)}>
              {data.areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </Campo>
          <div className="flex items-center gap-1 pb-1">
            {!gradoF && <>
              <button type="button" aria-label="Subir" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, materias: mover(data.materias, i, -1) })}><ArrowUp className="size-4" /></button>
              <button type="button" aria-label="Bajar" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, materias: mover(data.materias, i, 1) })}><ArrowDown className="size-4" /></button>
            </>}
            {gradoF && (
              <button
                type="button"
                onClick={() => alternarEnGrado(m)}
                aria-pressed={ocultaEnGrado(m.id)}
                title={ocultaEnGrado(m.id) ? `Oculta solo en ${gradoF.nombre} · clic para mostrar` : `Ocultar solo en ${gradoF.nombre}`}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-extrabold transition ${ocultaEnGrado(m.id) ? 'bg-amber-100 text-amber-800 hover:bg-amber-200' : 'text-suave hover:bg-slate-100'}`}
              >
                {ocultaEnGrado(m.id) ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                <span className="hidden lg:inline">{ocultaEnGrado(m.id) ? 'Oculta aquí' : 'En este grado'}</span>
              </button>
            )}
            <BotonVisible visible={esVisible(m)} nombre={`la asignatura ${m.nombre} (en todos los grados)`} onClick={() => alternarVisible(data, 'materia', m, (v) => setData({ ...data, materias: data.materias.map((x, j) => (j === i ? conVisible(x, v) : x)) }))} />
            <span className="mx-2 h-6 w-px bg-borde" aria-hidden="true" />
            {/* Acción secundaria: borrar (con confirmación). Para retirar contenido sin perder nada, usar el ojo. */}
            <button type="button" aria-label="Borrar asignatura" title="Borrar asignatura (definitivo)" className="rounded-lg p-1.5 text-[#b42318] hover:bg-[#fde2e0]" onClick={() => borrar(i)}><Trash2 className="size-4" /></button>
          </div>
          <div className="sm:col-span-full" aria-hidden="true">
            <span className="etiqueta mr-2">Así se ve:</span>
            <span className="inline-flex items-center gap-2 rounded-2xl px-3 py-1.5 text-sm font-extrabold text-white" style={{ background: m.color }}>
              <span className="grid size-7 place-items-center rounded-lg bg-[#ffffff] text-base">{m.icono}</span>{m.nombre}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function PanelGrados({ data, setData }) {
  const { pedir, ir } = useAcciones();
  const alternarVisible = useAlternarVisible();
  const niveles = [...new Set(data.grados.map((g) => g.nivel).filter(Boolean))];
  const set = (i, k, v) => setData({ ...data, grados: data.grados.map((g, j) => (j === i ? { ...g, [k]: v } : g)) });
  const [n, setN] = useState({ nombre: '', corto: '', nivel: niveles[0] || 'Educación General Básica', color: '#6366f1', copiarDe: '' });
  const id = slug(n.nombre);
  const repetido = data.grados.some((g) => g.id === id);
  const crear = () => {
    if (!id || repetido) return;
    const origen = data.grados.find((g) => g.id === n.copiarDe);
    // Al copiar contenido, cada unidad y lección recibe ids nuevos (los ids deben ser únicos).
    const unidades = origen ? clon(origen.unidades).map((u) => ({ ...u, id: nuevoId(`${id}-u`), lecciones: u.lecciones.map((l) => ({ ...l, id: nuevoId(`${id}-l`) })) })) : [];
    const nuevo = { id, numero: Math.max(0, ...data.grados.map((g) => g.numero || 0)) + 1, nombre: n.nombre.trim(), corto: n.corto.trim() || n.nombre.trim(), nivel: n.nivel, color: n.color, unidades };
    setData({ ...data, grados: [...data.grados, nuevo] });
    setN({ ...n, nombre: '', corto: '', copiarDe: '' });
  };
  const borrar = (i) => {
    const g = data.grados[i];
    const lec = g.unidades.reduce((t, u) => t + u.lecciones.length, 0);
    if (data.grados.length <= 1) return pedir({ soloAceptar: true, titulo: 'No se puede borrar', texto: 'Debe quedar al menos un grado.' });
    pedir({ titulo: '¿Borrar el grado?', texto: `Se borrará «${g.nombre}» con ${g.unidades.length} unidades y ${lec} lecciones. Se elimina de Firebase al publicar (queda un respaldo automático). Si solo quieres que no se vea, usa el ojo para ocultarlo.`, boton: 'Borrar grado', onSi: () => setData({ ...data, grados: data.grados.filter((_, j) => j !== i) }) });
  };
  return (
    <div className="space-y-3">
      <details className="group rounded-xl border-2 border-dashed border-marca-300 bg-white">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-black text-marca-700 [&::-webkit-details-marker]:hidden">
          <Plus className="size-4" /> Crear un grado nuevo
          <span className="ml-auto text-xs font-semibold text-suave group-open:hidden">Toca para abrir</span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
        <div className="grid items-end gap-2 sm:grid-cols-[1fr_120px_1fr_90px_1fr_auto]">
          <Campo label="Nombre"><input className={inp} placeholder="Ej. 4.º de Bachillerato" value={n.nombre} onChange={(e) => setN({ ...n, nombre: e.target.value })} /></Campo>
          <Campo label="Etiqueta corta"><input className={inp} placeholder="4.º BGU" value={n.corto} onChange={(e) => setN({ ...n, corto: e.target.value })} /></Campo>
          <Campo label="Nivel">
            <input className={inp} list="niveles" value={n.nivel} onChange={(e) => setN({ ...n, nivel: e.target.value })} />
            <datalist id="niveles">{niveles.map((v) => <option key={v} value={v} />)}</datalist>
          </Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={n.color} onChange={(e) => setN({ ...n, color: e.target.value })} /></Campo>
          <Campo label="Copiar contenido de">
            <select className={inp} value={n.copiarDe} onChange={(e) => setN({ ...n, copiarDe: e.target.value })}>
              <option value="">(vacío)</option>
              {data.grados.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
            </select>
          </Campo>
          <button type="button" className={`${btn} bg-marca-600 text-white`} disabled={!id || repetido} onClick={crear}><Plus className="size-4" />Crear</button>
        </div>
        {repetido && <p className="text-xs text-rose-600">Ya existe un grado con ese nombre.</p>}
        </div>
      </details>
      {data.grados.map((g, i) => (
        <div key={g.id} className={`grid items-end gap-2 rounded-xl bg-white p-3 shadow-tarjeta sm:grid-cols-[1fr_120px_1fr_90px_auto] ${esVisible(g) ? '' : 'opacity-70 ring-2 ring-slate-300'}`}>
          <Campo label={<>Nombre · {g.unidades.length} unid. · <button type="button" className="font-extrabold text-marca-700 underline" onClick={() => ir({ grado: g.id })} title="Ver y editar sus lecciones">{g.unidades.reduce((t, u) => t + u.lecciones.length, 0)} lecc.</button>{!esVisible(g) && <> · <EtiquetaOculto /></>}</>}><input className={inp} value={g.nombre} onChange={(e) => set(i, 'nombre', e.target.value)} /></Campo>
          <Campo label="Etiqueta corta"><input className={inp} value={g.corto || ''} onChange={(e) => set(i, 'corto', e.target.value)} /></Campo>
          <Campo label="Nivel">
            <input className={inp} list="niveles" value={g.nivel || ''} onChange={(e) => set(i, 'nivel', e.target.value)} />
          </Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={g.color || '#6366f1'} onChange={(e) => set(i, 'color', e.target.value)} /></Campo>
          <div className="flex items-center gap-1 pb-1">
            <button type="button" aria-label="Subir" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, grados: mover(data.grados, i, -1) })}><ArrowUp className="size-4" /></button>
            <button type="button" aria-label="Bajar" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, grados: mover(data.grados, i, 1) })}><ArrowDown className="size-4" /></button>
            <BotonVisible
              visible={esVisible(g)}
              nombre={`el grado ${g.nombre}`}
              onClick={() => {
                // Integridad: siempre debe quedar al menos un grado visible para los estudiantes.
                if (esVisible(g) && data.grados.filter(esVisible).length <= 1) return pedir({ soloAceptar: true, titulo: 'No se puede ocultar', texto: 'Debe quedar al menos un grado visible para los estudiantes.' });
                alternarVisible(data, 'grado', g, (v) => setData({ ...data, grados: data.grados.map((x, j) => (j === i ? conVisible(x, v) : x)) }));
              }}
            />
            <span className="mx-2 h-6 w-px bg-borde" aria-hidden="true" />
            {/* Acción secundaria: borrar (con confirmación). */}
            <button type="button" aria-label="Borrar grado" title="Borrar grado (definitivo)" className="rounded-lg p-1.5 text-[#b42318] hover:bg-[#fde2e0]" onClick={() => borrar(i)}><Trash2 className="size-4" /></button>
          </div>
          <div className="sm:col-span-full" aria-hidden="true">
            <span className="etiqueta mr-2">Así se ve:</span>
            <span className="inline-flex rounded-full px-3 py-1 text-sm font-extrabold text-white" style={{ background: g.color || '#6366f1' }}>{g.corto || g.nombre}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Validación de integridad antes de publicar. Devuelve una lista de problemas (vacía = OK).
 * Cada problema trae { texto, donde? } para poder saltar directo a corregirlo.
 */
function validar(data) {
  const errs = [];
  const ids = new Set();
  const mods = new Set(data.materias.map((m) => m.id));
  const add = (texto, donde) => errs.push({ texto, donde });
  const repetido = (tipo, id, donde) => {
    const k = `${tipo}:${id}`;
    if (ids.has(k)) add(`id de ${tipo} repetido: ${id}`, donde);
    ids.add(k);
  };
  data.materias.forEach((m) => repetido('asignatura', m.id));
  if (!data.grados.some(esVisible)) add('debe haber al menos un grado visible');
  data.grados.forEach((g) => {
    repetido('grado', g.id);
    g.unidades.forEach((u) => {
      repetido('unidad', u.id);
      if (u.materia && !mods.has(u.materia)) add(`${u.titulo}: la unidad apunta a una asignatura inexistente`);
      u.lecciones.forEach((l) => {
        const donde = mods.has(l.modulo) ? { grado: g.id, materia: l.modulo, leccion: l.id } : undefined;
        repetido('lección', l.id, donde);
        if (!mods.has(l.modulo)) add(`${l.titulo}: asignatura inexistente`);
        if (!String(l.titulo || '').trim()) add(`lección ${l.id}: sin título`, donde);
        if (!l.actividades?.length) add(`${l.titulo}: sin actividades`, donde);
        l.actividades?.forEach((a, i) => {
          // Preguntas (opción múltiple…) y rondas (juegos): la respuesta correcta debe existir.
          for (const [lista, nombre] of [[a.preguntas, 'pregunta'], [a.rondas, 'ronda']]) {
            if (!Array.isArray(lista)) continue;
            lista.forEach((p, k) => {
              if (!p || !Array.isArray(p.opciones)) return;
              if (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= p.opciones.length) add(`${l.titulo} › act. ${i + 1} › ${nombre} ${k + 1}: "correcta" fuera de rango`, donde);
              else if (p.opciones.some((o) => typeof o === 'string' && !o.trim())) add(`${l.titulo} › act. ${i + 1} › ${nombre} ${k + 1}: hay una opción vacía`, donde);
            });
          }
        });
      });
    });
  });
  problemasPareja(data).forEach((t) => add(t, { tab: 'pareja' }));
  return errs;
}

/** Lista de respaldos automáticos (se crean antes de cada publicación). Restaurar = cargar como borrador. */
function PanelRespaldos({ abierto, onCerrar, onRestaurar }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!abierto) return;
    setLista(null);
    setError('');
    listarRespaldos()
      .then(setLista)
      .catch((e) => setError(e.message));
  }, [abierto]);
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Respaldos automáticos" ancho="max-w-lg">
      <p className="mb-3 text-sm text-suave">Antes de cada publicación se guarda una copia de la versión anterior. Al restaurar, se carga como borrador: revísala y pulsa «Publicar» para aplicarla.</p>
      {error && <p className="text-sm text-rose-600">No se pudieron cargar: {error}</p>}
      {!lista && !error && <p className="text-sm text-suave">Cargando…</p>}
      {lista && !lista.length && <p className="rounded-xl bg-slate-100 p-3 text-sm text-suave">Aún no hay respaldos. Se creará uno la próxima vez que publiques.</p>}
      <ul className="space-y-2">
        {lista?.map((r) => (
          <li key={r.id} className="flex items-center gap-3 rounded-xl border border-borde p-3">
            <History className="size-5 shrink-0 text-marca-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{new Date(r.fecha).toLocaleString('es-EC')}</p>
              {r.autor && <p className="truncate text-xs text-suave">Publicado por {r.autor}</p>}
            </div>
            <button type="button" className={`${btn} bg-slate-200`} onClick={() => onRestaurar(r.id)}>
              <RotateCcw className="size-4" />
              Restaurar
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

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
  }, [sucio]); // eslint-disable-line react-hooks/exhaustive-deps
  const errores = useMemo(() => (data ? validar(data) : []), [data]);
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
      const probs = validar(d);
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
