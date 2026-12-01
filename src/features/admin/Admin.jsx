import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronsDownUp, ChevronsUpDown, Download, Eye, LogOut, Plus, RotateCcw, Save, Search, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { Campos, TIPOS, inp as inpF } from './formularios.jsx';
import PanelIA from './PanelIA.jsx';
import { Confirmar, EmojiInput, ICONO_TIPO, SelectorActividad } from './ui.jsx';
import BotonTema from '../../components/ui/BotonTema.jsx';
import { cargarBase, cargarCurriculo, entrar, guardarCurriculo, modoFirebase, observarSesion, restablecerCurriculo, salir } from '../../services/contenido.js';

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

function EditorActividad({ act, onChange, onBorrar, onMover, onVista, n, todas }) {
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
        <Campo label="Título"><input className={inp} value={leccion.titulo || ''} onChange={(e) => set('titulo', e.target.value)} /></Campo>
        <Campo label="Ícono (emoji)"><EmojiInput className={inp} value={leccion.icono || ''} onChange={(v) => set('icono', v)} /></Campo>
        <Campo label="Asignatura">
          <select className={inp} value={leccion.modulo} onChange={(e) => set('modulo', e.target.value)}>
            {materias.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="XP"><input className={inp} type="number" value={leccion.xp ?? 0} onChange={(e) => set('xp', +e.target.value)} /></Campo>
          <Campo label="Monedas"><input className={inp} type="number" value={leccion.monedas ?? 0} onChange={(e) => set('monedas', +e.target.value)} /></Campo>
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
        />
      ))}
      <SelectorActividad tipos={TIPOS} onElegir={(id) => set('actividades', [...acts, clon(TIPOS[id].nuevo)])} />
    </div>
  );
}

function PanelContenido({ data, setData, inicial }) {
  const { pedir, vista } = useAcciones();
  const [gi, setGi] = useState(inicial?.gi ?? 0);
  const [busca, setBusca] = useState(inicial?.q ?? '');
  const [sel, setSel] = useState(null); // { u, l }
  const grado = data.grados[Math.min(gi, data.grados.length - 1)];
  const actualizarGrado = (f) => setData({ ...data, grados: data.grados.map((g, i) => (i === gi ? f(g) : g)) });
  const unidad = sel && grado.unidades[sel.u];
  const leccion = unidad?.lecciones[sel.l];
  const setUnidad = (u, f) => actualizarGrado((g) => ({ ...g, unidades: g.unidades.map((x, i) => (i === u ? f(x) : x)) }));

  const addLeccion = (u) => {
    const un = grado.unidades[u];
    const l = { id: nuevoId(`${un.id}-l`), titulo: 'Nueva lección', icono: '⭐', modulo: data.materias[0].id, xp: 20, monedas: 5, actividades: [clon(TIPOS['opcion-multiple'].nuevo)] };
    setUnidad(u, (x) => ({ ...x, lecciones: [...x.lecciones, l] }));
    setSel({ u, l: un.lecciones.length });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr] lg:items-start">
      <aside className="space-y-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto lg:pr-1">
        <select className={inp} value={gi} onChange={(e) => { setGi(+e.target.value); setSel(null); }}>
          {data.grados.map((g, i) => <option key={g.id} value={i}>{g.nombre}</option>)}
        </select>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" />
          <input className={`${inp} pl-9`} type="search" placeholder="Buscar lección o asignatura…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar lecciones" />
        </div>
        <Campo label="Nombre del grado"><input className={inp} value={grado.nombre} onChange={(e) => actualizarGrado((g) => ({ ...g, nombre: e.target.value }))} /></Campo>
        {grado.unidades.map((u, ui) => {
          const q = norm(busca);
          const visibles = u.lecciones.map((l, li) => ({ l, li })).filter(({ l }) => !q || norm(`${l.titulo} ${l.modulo} ${l.id}`).includes(q));
          if (q && !visibles.length && !norm(u.titulo).includes(q)) return null;
          return (
          <div key={u.id} className="rounded-xl bg-white p-3 shadow-tarjeta">
            <div className="flex items-center gap-1">
              <button type="button" className="flex-1 text-left text-sm font-black" onClick={() => setSel({ u: ui, l: null })}>{u.icono} {u.titulo}</button>
              <button type="button" aria-label="Subir" onClick={() => actualizarGrado((g) => ({ ...g, unidades: mover(g.unidades, ui, -1) }))}><ArrowUp className="size-4" /></button>
              <button type="button" aria-label="Bajar" onClick={() => actualizarGrado((g) => ({ ...g, unidades: mover(g.unidades, ui, 1) }))}><ArrowDown className="size-4" /></button>
            </div>
            <ul className="mt-2 space-y-1">
              {visibles.map(({ l, li }) => (
                <li key={l.id}>
                  <button type="button" onClick={() => setSel({ u: ui, l: li })} className={`w-full rounded-lg px-2 py-1.5 text-left text-xs ${sel?.u === ui && sel?.l === li ? 'bg-marca-100 font-black' : 'hover:bg-slate-100'}`}>
                    {l.icono} {l.titulo} <span className="text-suave">· {l.modulo}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="mt-2 text-xs font-bold text-marca-700" onClick={() => addLeccion(ui)}>+ Lección</button>
          </div>
          );
        })}
        <button type="button" className={`${btn} bg-slate-200`} onClick={() => actualizarGrado((g) => ({ ...g, unidades: [...g.unidades, { id: nuevoId(`${g.id}-u`), titulo: 'Nueva unidad', descripcion: '', icono: '📘', lecciones: [] }] }))}><Plus className="size-4" />Unidad</button>
      </aside>
      <section className="min-h-[60vh] rounded-2xl bg-white p-5 shadow-tarjeta lg:p-6">
        {!sel && <p className="text-suave">Elige una unidad o lección de la izquierda.</p>}
        {sel && sel.l == null && unidad && (
          <div className="space-y-3">
            <h2 className="font-black">Unidad</h2>
            <Campo label="Título"><input className={inp} value={unidad.titulo} onChange={(e) => setUnidad(sel.u, (x) => ({ ...x, titulo: e.target.value }))} /></Campo>
            <Campo label="Descripción"><input className={inp} value={unidad.descripcion || ''} onChange={(e) => setUnidad(sel.u, (x) => ({ ...x, descripcion: e.target.value }))} /></Campo>
            <Campo label="Ícono"><EmojiInput className={inp} value={unidad.icono || ''} onChange={(v) => setUnidad(sel.u, (x) => ({ ...x, icono: v }))} /></Campo>
            <button type="button" className={`${btn} bg-rose-100 text-rose-700`} onClick={() => pedir({ titulo: '¿Borrar la unidad?', texto: `Se borrará la unidad y sus ${unidad.lecciones.length} lecciones. El progreso de estudiantes en ellas se pierde.`, boton: 'Borrar unidad', onSi: () => { actualizarGrado((g) => ({ ...g, unidades: g.unidades.filter((_, i) => i !== sel.u) })); setSel(null); } })}><Trash2 className="size-4" />Borrar unidad</button>
          </div>
        )}
        {leccion && (
          <>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-black">Lección <span className="font-mono text-xs font-normal text-suave">{leccion.id}</span></h2>
              <div className="flex items-center gap-2">
                <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-marca-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-marca-700" onClick={() => vista(leccion.id, 0)}><Eye className="size-4" />Vista previa</button>
                <button type="button" aria-label="Subir" onClick={() => { setUnidad(sel.u, (x) => ({ ...x, lecciones: mover(x.lecciones, sel.l, -1) })); setSel({ ...sel, l: Math.max(0, sel.l - 1) }); }}><ArrowUp className="size-4" /></button>
                <button type="button" aria-label="Bajar" onClick={() => { setUnidad(sel.u, (x) => ({ ...x, lecciones: mover(x.lecciones, sel.l, 1) })); setSel({ ...sel, l: Math.min(unidad.lecciones.length - 1, sel.l + 1) }); }}><ArrowDown className="size-4" /></button>
                <span className="mx-1 h-5 w-px bg-borde" aria-hidden="true" />
                <button type="button" className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" aria-label="Borrar lección" onClick={() => pedir({ titulo: '¿Borrar esta lección?', texto: `Se borrará «${leccion.titulo}» con sus ${leccion.actividades?.length || 0} actividades.`, boton: 'Borrar lección', onSi: () => { setUnidad(sel.u, (x) => ({ ...x, lecciones: x.lecciones.filter((_, i) => i !== sel.l) })); setSel(null); } })}><Trash2 className="size-4" /></button>
              </div>
            </div>
            <EditorLeccion key={leccion.id} leccion={leccion} materias={data.materias} onChange={(l) => setUnidad(sel.u, (x) => ({ ...x, lecciones: x.lecciones.map((y, i) => (i === sel.l ? l : y)) }))} />
          </>
        )}
      </section>
    </div>
  );
}

const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function PanelMaterias({ data, setData }) {
  const { pedir, ir } = useAcciones();
  const set = (i, k, v) => setData({ ...data, materias: data.materias.map((m, j) => (j === i ? { ...m, [k]: v } : m)) });
  const usos = (id) => data.grados.reduce((n, g) => n + g.unidades.reduce((m, u) => m + u.lecciones.filter((l) => l.modulo === id).length, 0), 0);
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
    if (usos(m.id)) return alert(`No se puede borrar: ${usos(m.id)} lección(es) usan "${m.nombre}". Cámbiales la asignatura primero.`);
    pedir({ titulo: '¿Borrar la asignatura?', texto: `Se borrará «${m.nombre}». No tiene lecciones asociadas.`, boton: 'Borrar', onSi: () => setData({ ...data, materias: data.materias.filter((_, j) => j !== i) }) });
  };
  const crearArea = () => {
    const id = slug(areaNueva);
    if (!id || data.areas.some((a) => a.id === id)) return;
    setData({ ...data, areas: [...data.areas, { id, nombre: areaNueva.trim(), descripcion: '' }] });
    setAreaNueva('');
  };
  return (
    <div className="space-y-3">
      <div className="space-y-3 rounded-xl border-2 border-dashed border-marca-300 bg-white p-4">
        <h2 className="text-sm font-black">Nueva asignatura</h2>
        <div className="grid items-end gap-2 sm:grid-cols-[60px_1fr_2fr_90px_180px_auto]">
          <Campo label="Ícono"><EmojiInput className={inp} value={nueva.icono} onChange={(v) => setNueva({ ...nueva, icono: v })} /></Campo>
          <Campo label={`Nombre${idNuevo ? ` (id: ${idNuevo})` : ''}`}><input className={inp} placeholder="Ej. Música" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></Campo>
          <Campo label="Descripción"><input className={inp} value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} /></Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={nueva.color} onChange={(e) => setNueva({ ...nueva, color: e.target.value })} /></Campo>
          <Campo label="Área">
            <select className={inp} value={nueva.area} onChange={(e) => setNueva({ ...nueva, area: e.target.value })}>
              {data.areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </Campo>
          <button type="button" className={`${btn} bg-marca-600 text-white`} disabled={!idNuevo || repetido} onClick={crear}><Plus className="size-4" />Crear</button>
        </div>
        {repetido && <p className="text-xs text-rose-600">Ya existe una asignatura con ese id.</p>}
        <div className="flex items-end gap-2 border-t border-borde pt-3">
          <Campo label="¿Falta un área? Créala aquí"><input className={inp} placeholder="Ej. Arte y cultura" value={areaNueva} onChange={(e) => setAreaNueva(e.target.value)} /></Campo>
          <button type="button" className={`${btn} bg-slate-200`} disabled={!slug(areaNueva)} onClick={crearArea}><Plus className="size-4" />Área</button>
        </div>
        <p className="text-xs text-suave">Después de crearla, ve a "Unidades y lecciones" y asigna lecciones a esta asignatura para que aparezca en la app.</p>
      </div>
      {data.materias.map((m, i) => (
        <div key={m.id} className="grid items-end gap-2 rounded-xl bg-white p-3 shadow-tarjeta sm:grid-cols-[96px_1fr_2fr_90px_180px_auto]">
          <Campo label="Ícono"><EmojiInput className={inp} value={m.icono} onChange={(v) => set(i, 'icono', v)} /></Campo>
          <Campo label={<>Nombre ({m.id}) · <button type="button" className="font-extrabold text-marca-700 underline" onClick={() => ir({ q: m.id })} title="Ver y editar sus lecciones">{usos(m.id)} lecc.</button></>}><input className={inp} value={m.nombre} onChange={(e) => set(i, 'nombre', e.target.value)} /></Campo>
          <Campo label="Descripción"><input className={inp} value={m.descripcion || ''} onChange={(e) => set(i, 'descripcion', e.target.value)} /></Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={m.color} onChange={(e) => set(i, 'color', e.target.value)} /></Campo>
          <Campo label="Área">
            <select className={inp} value={m.area} onChange={(e) => set(i, 'area', e.target.value)}>
              {data.areas.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
            </select>
          </Campo>
          <div className="flex items-center gap-1 pb-1">
            <button type="button" aria-label="Subir" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, materias: mover(data.materias, i, -1) })}><ArrowUp className="size-4" /></button>
            <button type="button" aria-label="Bajar" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, materias: mover(data.materias, i, 1) })}><ArrowDown className="size-4" /></button>
            <span className="mx-2 h-6 w-px bg-borde" aria-hidden="true" />
            <button type="button" aria-label="Borrar asignatura" title="Borrar asignatura" className="rounded-lg bg-[#fde2e0] p-1.5 text-[#b42318] hover:bg-[#fbc9c5]" onClick={() => borrar(i)}><Trash2 className="size-4" /></button>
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
    if (data.grados.length <= 1) return alert('Debe quedar al menos un grado.');
    pedir({ titulo: '¿Borrar el grado?', texto: `Se borrará «${g.nombre}» con ${g.unidades.length} unidades y ${lec} lecciones. Se elimina de Firebase al publicar.`, boton: 'Borrar grado', onSi: () => setData({ ...data, grados: data.grados.filter((_, j) => j !== i) }) });
  };
  return (
    <div className="space-y-3">
      <div className="space-y-3 rounded-xl border-2 border-dashed border-marca-300 bg-white p-4">
        <h2 className="text-sm font-black">Nuevo grado</h2>
        <div className="grid items-end gap-2 sm:grid-cols-[1fr_120px_1fr_90px_1fr_auto]">
          <Campo label={`Nombre${id ? ` (id: ${id})` : ''}`}><input className={inp} placeholder="Ej. 4.º de Bachillerato" value={n.nombre} onChange={(e) => setN({ ...n, nombre: e.target.value })} /></Campo>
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
        {repetido && <p className="text-xs text-rose-600">Ya existe un grado con ese id.</p>}
      </div>
      {data.grados.map((g, i) => (
        <div key={g.id} className="grid items-end gap-2 rounded-xl bg-white p-3 shadow-tarjeta sm:grid-cols-[1fr_120px_1fr_90px_auto]">
          <Campo label={<>Nombre ({g.id}) · {g.unidades.length} unid. · <button type="button" className="font-extrabold text-marca-700 underline" onClick={() => ir({ gi: i })} title="Ver y editar sus lecciones">{g.unidades.reduce((t, u) => t + u.lecciones.length, 0)} lecc.</button></>}><input className={inp} value={g.nombre} onChange={(e) => set(i, 'nombre', e.target.value)} /></Campo>
          <Campo label="Etiqueta corta"><input className={inp} value={g.corto || ''} onChange={(e) => set(i, 'corto', e.target.value)} /></Campo>
          <Campo label="Nivel">
            <input className={inp} list="niveles" value={g.nivel || ''} onChange={(e) => set(i, 'nivel', e.target.value)} />
          </Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={g.color || '#6366f1'} onChange={(e) => set(i, 'color', e.target.value)} /></Campo>
          <div className="flex items-center gap-1 pb-1">
            <button type="button" aria-label="Subir" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, grados: mover(data.grados, i, -1) })}><ArrowUp className="size-4" /></button>
            <button type="button" aria-label="Bajar" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, grados: mover(data.grados, i, 1) })}><ArrowDown className="size-4" /></button>
            <span className="mx-2 h-6 w-px bg-borde" aria-hidden="true" />
            <button type="button" aria-label="Borrar grado" title="Borrar grado" className="rounded-lg bg-[#fde2e0] p-1.5 text-[#b42318] hover:bg-[#fbc9c5]" onClick={() => borrar(i)}><Trash2 className="size-4" /></button>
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

function validar(data) {
  const errs = [];
  const ids = new Set();
  const mods = new Set(data.materias.map((m) => m.id));
  data.grados.forEach((g) => g.unidades.forEach((u) => u.lecciones.forEach((l) => {
    if (ids.has(l.id)) errs.push(`id repetido: ${l.id}`);
    ids.add(l.id);
    if (!mods.has(l.modulo)) errs.push(`${l.titulo}: asignatura inexistente`);
    if (!l.actividades?.length) errs.push(`${l.titulo}: sin actividades`);
    l.actividades?.forEach((a, i) => a.preguntas?.forEach((p, k) => {
      if (Array.isArray(p.opciones) && (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= p.opciones.length)) errs.push(`${l.titulo} › act. ${i + 1} › pregunta ${k + 1}: "correcta" fuera de rango`);
    }));
  })));
  return errs;
}

export default function Admin() {
  const [fase, setFase] = useState('cargando'); // cargando | login | listo | denegado
  const [firebaseOn, setFirebaseOn] = useState(false);
  const [usuario, setUsuario] = useState(null);
  const [data, setData] = useState(null);
  const [sucio, setSucio] = useState(false);
  const [tab, setTab] = useState('contenido');
  const [msg, setMsg] = useState('');
  const [conf, setConf] = useState(null);
  const [irA, setIrA] = useState(null);

  useEffect(() => {
    let off;
    (async () => {
      const fb = await modoFirebase();
      setFirebaseOn(fb);
      if (!fb) return setFase('listo');
      off = await observarSesion((u) => {
        setUsuario(u);
        setFase(!u ? 'login' : u.admin ? 'listo' : 'denegado');
      });
    })();
    return () => typeof off === 'function' && off();
  }, []);
  useEffect(() => {
    if (fase === 'listo' && !data)
      cargarCurriculo().then((d) => {
        try {
          const b = JSON.parse(localStorage.getItem('aa:admin:borrador') || 'null');
          if (b && confirm('Hay cambios sin publicar de tu última sesión. ¿Recuperarlos?')) { setData(b); setSucio(true); return; }
          localStorage.removeItem('aa:admin:borrador');
        } catch { /* sin almacenamiento */ }
        setData(d);
      });
  }, [fase, data]);
  useEffect(() => {
    const f = (e) => sucio && e.preventDefault();
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, [sucio]);

  const cambiar = (d) => {
    setData(d);
    setSucio(true);
    try { localStorage.setItem('aa:admin:borrador', JSON.stringify(d)); } catch { /* ignorar */ }
  };
  const errores = useMemo(() => (data ? validar(data) : []), [data]);
  const publicar = async () => {
    if (errores.length) return setMsg(`Corrige antes de publicar: ${errores[0]}`);
    setMsg('Guardando…');
    try {
      await guardarCurriculo(data);
      setSucio(false);
      try { localStorage.removeItem('aa:admin:borrador'); } catch { /* ignorar */ }
      setMsg(firebaseOn ? 'Publicado en Firebase ✔' : 'Guardado en este navegador ✔ (modo local)');
    } catch (e) {
      setMsg(`Error al guardar: ${e.message}`);
    }
  };
  const descargar = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = 'curriculo-data.json';
    a.click();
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
    await restablecerCurriculo();
    setData(await cargarBase());
    setSucio(false);
    try { localStorage.removeItem('aa:admin:borrador'); } catch { /* ignorar */ }
    setMsg('Contenido restablecido al original');
  };
  /** Descarta lo editado sin publicar y vuelve a cargar lo último publicado. */
  const descartar = () => {
    try { localStorage.removeItem('aa:admin:borrador'); } catch { /* ignorar */ }
    setSucio(false);
    setMsg('Se descartaron los cambios sin publicar.');
    setData(null);
  };
  /** Vista previa: abre la actividad en la app (usa lo ya publicado/guardado). */
  const abrirVista = (id, i) => {
    const url = `${window.location.pathname}#/practica/${id}/${i}`;
    if (!sucio) return window.open(url, '_blank');
    setConf({
      titulo: 'Vista previa de lo publicado',
      texto: 'Tienes cambios sin publicar: la vista previa mostrará la última versión publicada, sin tus cambios recientes (y una lección nueva aún no existirá). Publica primero para verla tal cual.',
      boton: 'Abrir igual',
      onSi: () => window.open(url, '_blank'),
    });
  };
  const acciones = {
    pedir: setConf,
    vista: abrirVista,
    ir: ({ gi, q }) => { setIrA({ gi: gi ?? 0, q: q ?? '', k: Date.now() }); setTab('contenido'); },
  };

  if (fase === 'cargando') return <p className="p-8">Cargando…</p>;
  if (fase === 'login') return <Login />;
  if (fase === 'denegado')
    return (
      <div className="mx-auto mt-16 max-w-md rounded-2xl bg-white p-6 text-center shadow-tarjeta">
        <p className="font-bold">{usuario?.email} no tiene permisos de administrador.</p>
        <p className="mt-2 text-sm text-suave">Pide que creen el documento <code>admins/{usuario?.uid}</code> en Firestore.</p>
        <button className={`${btn} mt-4 bg-slate-200`} onClick={salir}>Salir</button>
      </div>
    );
  if (!data) return <p className="p-8">Cargando contenido…</p>;

  return (
    <Acciones.Provider value={acciones}>
      <div className="flex min-h-screen w-full flex-col gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="mr-auto text-xl font-black">Administración de contenido</h1>
          <BotonTema />
          <Link to="/" className={`${btn} bg-slate-200`}>Ver app</Link>
          <button className={`${btn} bg-slate-200`} onClick={descargar}><Download className="size-4" />JSON</button>
          <button className={`${btn} bg-slate-200`} onClick={cargarEjemplos}><Plus className="size-4" />Pruebas de ejemplo</button>
          {firebaseOn && <button className={`${btn} bg-slate-200`} onClick={salir}><LogOut className="size-4" />{usuario?.email}</button>}
        </header>

        {/* Barra de guardado: resalta cuando hay cambios sin publicar */}
        <div
          className={`sticky top-0 z-20 flex flex-wrap items-center gap-3 rounded-2xl border-2 px-4 py-3 shadow-tarjeta ${sucio ? 'border-[#f59e0b] bg-[#fff4d6] text-[#5a3b00]' : 'border-borde bg-white'}`}
          role="status"
        >
          <p className="mr-auto text-sm font-extrabold">
            {sucio ? '⚠ Tienes cambios sin publicar: los estudiantes aún no los ven.' : '✔ Todo publicado. No hay cambios pendientes.'}
          </p>
          {sucio && (
            <button
              className={`${btn} border border-[#b45309] bg-transparent text-[#92400e] hover:bg-[#fde7b0]`}
              onClick={() => setConf({ titulo: '¿Descartar los cambios?', texto: 'Se perderá todo lo que editaste desde la última publicación. Esta acción no se puede deshacer.', boton: 'Descartar cambios', onSi: descartar })}
            >
              <Undo2 className="size-4" />Descartar cambios
            </button>
          )}
          <button className={`${btn} ${sucio ? 'bg-[#d97706] text-white shadow-lg ring-4 ring-[#f59e0b]/40 hover:bg-[#b45309]' : 'bg-marca-600 text-white'}`} disabled={!sucio} onClick={publicar}>
            <Save className="size-4" />Publicar cambios
          </button>
        </div>

        {!firebaseOn && (
          <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            <TriangleAlert className="size-5 shrink-0" />
            Modo local: Firebase no está configurado (falta <code>public/firebase-config.json</code>). Los cambios se guardan solo en este navegador. Ver README-ADMIN.md.
          </p>
        )}
        {msg && <p className="text-sm font-bold text-marca-700">{msg}</p>}
        {errores.length > 0 && <p className="text-sm text-rose-600">⚠ {errores.length} problema(s): {errores.slice(0, 3).join(' · ')}</p>}
        <nav className="flex flex-wrap gap-2">
          {['contenido', 'grados', 'asignaturas', 'ia'].map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`${btn} ${tab === t ? 'bg-marca-600 text-white' : 'bg-slate-200'}`}>{{ contenido: 'Unidades y lecciones', grados: 'Grados', asignaturas: 'Asignaturas', ia: 'Tutor IA' }[t]}</button>
          ))}
        </nav>
        {tab === 'contenido' && <PanelContenido key={irA?.k || 0} inicial={irA} data={data} setData={cambiar} />}
        {tab === 'grados' && <PanelGrados data={data} setData={cambiar} />}
        {tab === 'ia' && <PanelIA data={data} setData={cambiar} />}
        {tab === 'asignaturas' && <PanelMaterias data={data} setData={cambiar} />}

        {/* Zona de riesgo, lejos del botón Publicar */}
        <section className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-[#e11d48]/60 p-4">
          <div className="mr-auto">
            <h2 className="text-sm font-black text-[#be123c]">Zona de riesgo</h2>
            <p className="text-xs text-suave">Vuelve todo el contenido al archivo original. Se pierden los cambios publicados.</p>
          </div>
          <button
            className={`${btn} border border-[#e11d48]/60 text-[#be123c] hover:bg-[#fde2e0]`}
            onClick={() => setConf({ titulo: '¿Restablecer todo el contenido?', texto: 'Se volverá al contenido original del archivo base y se pierden los cambios publicados. No se puede deshacer.', boton: 'Sí, restablecer', onSi: restablecer })}
          >
            <RotateCcw className="size-4" />Restablecer al original
          </button>
        </section>
      </div>
      <Confirmar pedir={conf} onCerrar={() => setConf(null)} />
    </Acciones.Provider>
  );
}
