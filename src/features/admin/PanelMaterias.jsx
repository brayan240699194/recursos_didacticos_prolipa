// Pestaña «Asignaturas»: nombre, ícono, color y área de cada asignatura; crear y ocultar.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, ListFilter, Plus, Trash2 } from 'lucide-react';
import { esVisible, impactoOcultar } from '../../dominio/contenido/visibilidad.js';
import { EmojiInput } from './ui.jsx';
import { BotonVisible, Campo, EtiquetaOculto, btn, conVisible, inp, mover, slug, useAcciones, useAlternarVisible } from './compartido.jsx';

export default function PanelMaterias({ data, setData }) {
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
