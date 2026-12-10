// Pestaña «Lecciones y actividades»: filtro Grado → Asignatura, árbol de unidades y lecciones,
// y el editor de cada lección con sus actividades.
import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, MousePointerClick, Search, Trash2 } from 'lucide-react';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { Campos, TIPOS } from './formularios.jsx';
import { EmojiInput, SelectorActividad } from './ui.jsx';
import { VistaPlantilla } from './PanelPlantillas.jsx';
import NuevaLeccion from './NuevaLeccion.jsx';
import { mostrarToast, ocultarToast } from '../../ui/componentes/Toast.jsx';
import { crearLeccionCon } from '../../dominio/contenido/plantillas.js';
import { BotonVisible, Campo, EtiquetaOculto, btn, clon, conVisible, inp, mover, norm, nuevoId, useAcciones, useAlternarVisible } from './compartido.jsx';

const CLAVE_FILTRO = 'aa:admin:filtro';

function EditorActividad({ act, onChange, onBorrar, onMover, onVista, onDuplicar, n, todas, abrir = false }) {
  const def = TIPOS[act.tipo];
  const [abierta, setAbierta] = useState(abrir);
  useEffect(() => { if (todas) setAbierta(todas.v); }, [todas]);
  const json = !def; // tipos sin formulario: se editan como texto
  const [txt, setTxt] = useState('');
  const [err, setErr] = useState('');
  const abrirJson = () => { setTxt(JSON.stringify(act, null, 2)); setErr(''); };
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
    <div className="group rounded-xl border border-borde bg-superficie p-3">
      <div className="flex items-center gap-1">
        <button type="button" aria-expanded={abierta} className="min-w-0 flex-1 truncate text-left text-sm font-black" onClick={() => { setAbierta(!abierta); if (!def && !abierta) abrirJson(); }}>
          <span className="mr-1 text-suave">{abierta ? '▾' : '▸'}</span>{n + 1}. {def?.nombre || act.tipo} <span className="font-normal text-suave">· {resumen}</span>
        </button>
        <span className="flex items-center gap-0.5 transition md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <button type="button" aria-label="Vista previa de esta actividad" title="Vista previa" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" onClick={onVista}><Eye className="size-4" /></button>
        <button type="button" aria-label="Duplicar actividad" title="Duplicar" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" onClick={onDuplicar}><Copy className="size-4" /></button>
        <button type="button" aria-label="Subir" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" onClick={() => onMover(-1)}><ArrowUp className="size-4" /></button>
        <button type="button" aria-label="Bajar" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" onClick={() => onMover(1)}><ArrowDown className="size-4" /></button>
        <button type="button" aria-label="Borrar actividad" className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" onClick={onBorrar}><Trash2 className="size-4" /></button>
        </span>
      </div>
      {abierta && (
        <div className="mt-3 space-y-3">
          {def && <p className="text-xs text-suave">{def.ayuda}</p>}
          {def && <Campos campos={def.campos} obj={act} onChange={onChange} />}
          {json && (
            <>
              <textarea className={`${inp} h-[40vh] min-h-64 font-mono text-xs`} spellCheck={false} value={txt} onChange={(e) => aplicar(e.target.value)} />
              {err && <p className="text-xs text-rose-600">JSON inválido: {err}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function EditorLeccion({ leccion, data, onChange, abrirPrimera }) {
  const set = (k, v) => onChange({ ...leccion, [k]: v });
  const { pedir, vista } = useAcciones();
  const [todas, setTodas] = useState(null);
  const [probar, setProbar] = useState(null);
  const acts = leccion.actividades || [];
  const [abrirIdx, setAbrirIdx] = useState(abrirPrimera ? 0 : -1);
  const agregar = (act) => {
    setAbrirIdx(acts.length);
    set('actividades', [...acts, act]);
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <Campo label="Nombre del tema"><input className={inp} value={leccion.titulo || ''} onChange={(e) => set('titulo', e.target.value)} /></Campo>
        <Campo label="Ícono (emoji)"><EmojiInput className={inp} value={leccion.icono || ''} onChange={(v) => set('icono', v)} /></Campo>
        <details className="text-sm sm:col-span-2">
          <summary className="cursor-pointer text-xs font-bold text-suave">Premios al terminar: {leccion.xp ?? 0} XP y {leccion.monedas ?? 0} monedas</summary>
          <div className="mt-2 grid max-w-sm grid-cols-2 gap-3">
            <Campo label="Puntos (XP)"><input className={inp} type="number" value={leccion.xp ?? 0} onChange={(e) => set('xp', +e.target.value)} /></Campo>
            <Campo label="Monedas"><input className={inp} type="number" value={leccion.monedas ?? 0} onChange={(e) => set('monedas', +e.target.value)} /></Campo>
          </div>
        </details>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-2">
        <h3 className="mr-auto text-sm font-black">Actividades ({acts.length})</h3>
        {acts.length > 1 && (
          <>
            <button type="button" className="rounded-lg px-2 py-1 text-xs font-bold text-suave hover:bg-marca-50" onClick={() => setTodas({ v: true })}>Expandir todas</button>
            <button type="button" className="rounded-lg px-2 py-1 text-xs font-bold text-suave hover:bg-marca-50" onClick={() => setTodas({ v: false })}>Contraer todas</button>
          </>
        )}
      </div>
      {acts.map((a, i) => (
        <EditorActividad
          key={`${leccion.id}-${i}-${acts.length}-${a.tipo}`}
          n={i}
          todas={todas}
          abrir={i === abrirIdx}
          onVista={() => vista(leccion.id, i)}
          act={a}
          onChange={(o) => set('actividades', acts.map((x, j) => (j === i ? o : x)))}
          onBorrar={() => pedir({ titulo: '¿Borrar esta actividad?', texto: `Se quitará la actividad ${i + 1} de esta lección. Podrás deshacerlo descartando los cambios sin guardar.`, boton: 'Borrar', onSi: () => set('actividades', acts.filter((_, j) => j !== i)) })}
          onMover={(d) => set('actividades', mover(acts, i, d))}
          onDuplicar={() => set('actividades', [...acts.slice(0, i + 1), clon(a), ...acts.slice(i + 1)])}
        />
      ))}
      <SelectorActividad tipos={TIPOS} onElegir={(id) => agregar(clon(TIPOS[id].nuevo))} onVer={setProbar} />
      {probar && <VistaPlantilla tipo={probar} data={data} onCerrar={() => setProbar(null)} onUsar={() => { agregar(clon(TIPOS[probar].nuevo)); setProbar(null); }} />}
    </div>
  );
}

// Aviso de ayuda con el orden de trabajo: se muestra una vez por sesión al abrir esta sección.
const CLAVE_AYUDA = 'aa:admin-ayuda-contenido';
function useAyudaOrden() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(CLAVE_AYUDA)) return undefined;
    } catch {
      /* sin sessionStorage: se muestra igual */
    }
    // Se espera un instante: el contenedor de avisos se monta después de esta sección.
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem(CLAVE_AYUDA, '1');
      } catch {
        /* ignorar */
      }
      mostrarToast('Para empezar: 1) elige el grado y la asignatura, 2) crea una unidad y 3) agrega lecciones con sus actividades.', { tipo: 'info' });
    }, 400);
    // Al salir de la sección, el aviso se va con ella.
    return () => {
      clearTimeout(t);
      ocultarToast();
    };
  }, []);
}

export default function PanelContenido({ data, setData, inicial }) {
  useAyudaOrden();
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
  const [nuevaEn, setNuevaEn] = useState(undefined); // índice de unidad, null = automática, undefined = cerrado
  const [recien, setRecien] = useState(null); // id de la lección recién creada (abre su primera actividad)
  const addLeccion = (u) => listo && setNuevaEn(u ?? null);
  const crearLeccion = ({ titulo, tipo }) => {
    const act = clon(TIPOS[tipo].nuevo);
    if ('titulo' in act && !act.titulo) act.titulo = titulo; // no escribir el nombre dos veces
    // Integridad: la lección nace con la asignatura filtrada (nunca con una por defecto).
    if (nuevaEn != null) {
      const un = grado.unidades[nuevaEn];
      const l = { id: nuevoId(`${un.id}-l`), titulo, icono: materia.icono || '⭐', modulo: materia.id, xp: 20, monedas: 5, actividades: [act] };
      setUnidad(nuevaEn, (x) => ({ ...x, lecciones: [...x.lecciones, l] }));
      setSel({ u: nuevaEn, l: un.lecciones.length });
      setRecien(l.id);
    } else {
      const r = crearLeccionCon(data, grado.id, materia, act, { titulo, nuevoId });
      const g = r.data.grados.find((x) => x.id === grado.id);
      const u = g.unidades.findIndex((x) => x.lecciones.some((l) => l.id === r.leccionId));
      setData(r.data);
      setSel({ u, l: g.unidades[u].lecciones.findIndex((l) => l.id === r.leccionId) });
      setRecien(r.leccionId);
    }
    setNuevaEn(undefined);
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
            + Unidad
          </button>
          <button
            type="button"
            className={`${btn} bg-marca-600 text-white`}
            disabled={!listo}
            onClick={() => addLeccion(unidadDestino)}
            title={listo ? 'Crear una lección nueva' : 'Elige grado y asignatura primero'}
          >
            + Lección
          </button>
        </div>
      </div>

      {!listo ? (
        /* ---------- Estado vacío instructivo ---------- */
        <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-borde bg-white px-6 py-14 text-center">
          <h2 className="text-lg font-black">Elige qué contenido quieres editar</h2>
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
                Todavía no hay lecciones de <strong>{materia.nombre}</strong> en <strong>{grado.nombre}</strong>. Pulsa <strong>+ Lección</strong> para crear la primera.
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
            {!sel && (
              <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-center">
                <span className="flex size-14 items-center justify-center rounded-2xl bg-marca-50 text-marca-700">
                  <MousePointerClick className="size-7" aria-hidden="true" />
                </span>
                <h2 className="font-display text-lg font-black">Elige qué quieres editar</h2>
                <p className="max-w-sm text-sm text-suave">Toca una unidad o una lección de la lista de la izquierda para cambiar sus actividades, preguntas y juegos.</p>
                <p className="max-w-sm text-xs text-suave">¿No hay nada en la lista? Crea una unidad con «+ Unidad» y luego agrega lecciones con «+ Lección».</p>
              </div>
            )}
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
                  <div className="flex flex-wrap items-center gap-1">
                    <button type="button" className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-marca-700 hover:bg-marca-50" onClick={() => vista(leccion.id, 0)}>
                      Vista previa
                    </button>
                    <button type="button" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" aria-label="Subir lección" title="Subir" onClick={() => { setUnidad(sel.u, (x) => ({ ...x, lecciones: mover(x.lecciones, sel.l, -1) })); setSel({ ...sel, l: Math.max(0, sel.l - 1) }); }}>
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" aria-label="Bajar lección" title="Bajar" onClick={() => { setUnidad(sel.u, (x) => ({ ...x, lecciones: mover(x.lecciones, sel.l, 1) })); setSel({ ...sel, l: Math.min(unidad.lecciones.length - 1, sel.l + 1) }); }}>
                      <ArrowDown className="size-4" />
                    </button>
                    <button
                      type="button"
                      className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-suave hover:bg-marca-50"
                      title="Se crea una copia justo debajo"
                      onClick={() => {
                        const copia = { ...clon(leccion), id: nuevoId(`${unidad.id}-l`), titulo: `${leccion.titulo} (copia)` };
                        setUnidad(sel.u, (x) => ({ ...x, lecciones: [...x.lecciones.slice(0, sel.l + 1), copia, ...x.lecciones.slice(sel.l + 1)] }));
                        setSel({ ...sel, l: sel.l + 1 });
                      }}
                    >
                      Duplicar
                    </button>
                    <button
                      type="button"
                      className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50"
                      onClick={() => pedir({ titulo: '¿Borrar esta lección?', texto: `Se borrará «${leccion.titulo}» con sus ${leccion.actividades?.length || 0} actividades.`, boton: 'Borrar lección', onSi: () => { setUnidad(sel.u, (x) => ({ ...x, lecciones: x.lecciones.filter((_, i) => i !== sel.l) })); setSel(null); } })}
                    >
                      Borrar
                    </button>
                  </div>
                </div>
                <EditorLeccion key={leccion.id} leccion={leccion} data={data} abrirPrimera={recien === leccion.id} onChange={(l) => setUnidad(sel.u, (x) => ({ ...x, lecciones: x.lecciones.map((y, i) => (i === sel.l ? l : y)) }))} />
              </>
            )}
          </section>
        </div>
      )}
      {nuevaEn !== undefined && listo && (
        <NuevaLeccion materia={materia} destino={nuevaEn != null ? grado.unidades[nuevaEn]?.titulo : ''} onCrear={crearLeccion} onCerrar={() => setNuevaEn(undefined)} />
      )}
    </div>
  );
}
