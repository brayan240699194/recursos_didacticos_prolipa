// Sección «Asignaturas»: solo administra asignaturas. Tabla; al tocar una se edita en el panel lateral.
// (Ocultar una asignatura en un solo grado se hace desde «Grados».)
import { useState } from 'react';
import { Search } from 'lucide-react';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { EmojiInput } from './ui.jsx';
import { Campo, Estado, InterruptorVisible, PanelEdicion, btn, conVisible, inp, mover, norm, slug, useAcciones, useAlternarVisible } from './compartido.jsx';

const Muestra = ({ m }) => (
  <span className="grid size-8 shrink-0 place-items-center rounded-lg text-base" style={{ background: m.color }} aria-hidden="true">
    <span className="grid size-6 place-items-center rounded-md bg-[#ffffff]">{m.icono}</span>
  </span>
);

export default function PanelMaterias({ data, setData }) {
  const { pedir } = useAcciones();
  const alternarVisible = useAlternarVisible();
  const [busca, setBusca] = useState('');
  const [editar, setEditar] = useState(null);
  const [creando, setCreando] = useState(false);
  const [nueva, setNueva] = useState({ nombre: '', icono: '📘', color: '#6366f1', area: data.areas[0]?.id, descripcion: '' });
  const [areaNueva, setAreaNueva] = useState('');

  const set = (i, k, v) => setData({ ...data, materias: data.materias.map((m, j) => (j === i ? { ...m, [k]: v } : m)) });
  const usos = (id) => data.grados.reduce((n, g) => n + g.unidades.reduce((t, u) => t + u.lecciones.filter((l) => l.modulo === id).length, 0), 0);
  const unidadesEtiquetadas = (id) => data.grados.reduce((n, g) => n + g.unidades.filter((u) => u.materia === id).length, 0);
  const area = (id) => data.areas.find((a) => a.id === id)?.nombre || '—';
  const q = norm(busca);
  const lista = data.materias.map((m, i) => ({ m, i })).filter(({ m }) => !q || norm(`${m.nombre} ${area(m.area)}`).includes(q));
  const i = data.materias.findIndex((m) => m.id === editar);
  const m = i >= 0 ? data.materias[i] : null;
  const idNuevo = slug(nueva.nombre);
  const repetido = data.materias.some((x) => x.id === idNuevo);

  const crear = () => {
    if (!idNuevo || repetido) return;
    setData({ ...data, materias: [...data.materias, { id: idNuevo, ...nueva, nombre: nueva.nombre.trim() }] });
    setNueva({ ...nueva, nombre: '', descripcion: '' });
    setCreando(false);
  };
  const crearArea = () => {
    const id = slug(areaNueva);
    if (!id || data.areas.some((a) => a.id === id)) return;
    setData({ ...data, areas: [...data.areas, { id, nombre: areaNueva.trim(), descripcion: '' }] });
    setNueva({ ...nueva, area: id });
    setAreaNueva('');
  };
  const borrar = () => {
    // Integridad referencial: no se borra una asignatura que aún usan lecciones o unidades.
    if (usos(m.id) || unidadesEtiquetadas(m.id))
      return pedir({ soloAceptar: true, titulo: 'No se puede borrar', texto: `«${m.nombre}» está en uso (${usos(m.id)} lección(es), ${unidadesEtiquetadas(m.id)} unidad(es)). Cámbiales la asignatura primero, u ocúltala sin perder nada.` });
    pedir({
      titulo: '¿Borrar la asignatura?',
      texto: `Se borrará «${m.nombre}». No tiene lecciones asociadas.`,
      boton: 'Borrar',
      onSi: () => {
        setEditar(null);
        setData({
          ...data,
          materias: data.materias.filter((_, j) => j !== i),
          grados: data.grados.map((g) => (g.materiasOcultas?.includes(m.id) ? { ...g, materiasOcultas: g.materiasOcultas.filter((x) => x !== m.id) } : g)),
        });
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
          <input className={`${inp} pl-9`} type="search" placeholder="Buscar asignatura…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar asignatura" />
        </div>
        <p className="text-xs text-suave">{data.materias.filter(esVisible).length} de {data.materias.length} visibles</p>
        <button type="button" className={`${btn} ml-auto bg-marca-600 text-white hover:bg-marca-700`} onClick={() => setCreando(true)}>
          + Nueva asignatura
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta">
        <div className="hidden grid-cols-[1fr_220px_100px_110px] gap-3 border-b border-borde px-4 py-2.5 text-xs font-bold text-suave md:grid">
          <span>Asignatura</span>
          <span>Área</span>
          <span className="text-right">Lecciones</span>
          <span>Estado</span>
        </div>
        <ul className="divide-y divide-borde">
          {lista.map(({ m: x }) => (
            <li key={x.id}>
              <button type="button" onClick={() => setEditar(x.id)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-2.5 text-left text-sm transition hover:bg-marca-50/60 md:grid-cols-[1fr_220px_100px_110px]">
                <span className="flex min-w-0 items-center gap-3">
                  <Muestra m={x} />
                  <span className="min-w-0">
                    <span className={`block truncate font-bold ${esVisible(x) ? '' : 'text-suave'}`}>{x.nombre}</span>
                    <span className="block truncate text-xs text-suave md:hidden">
                      {area(x.area)} · {usos(x.id)} lecciones
                    </span>
                  </span>
                </span>
                <span className="truncate text-suave max-md:hidden">{area(x.area)}</span>
                <span className="text-right text-suave tabular-nums max-md:hidden">{usos(x.id)}</span>
                <span>{esVisible(x) ? <Estado>Visible</Estado> : <Estado tono="gris">Oculta</Estado>}</span>
              </button>
            </li>
          ))}
          {!lista.length && <li className="px-4 py-8 text-center text-sm text-suave">No hay asignaturas con ese nombre.</li>}
        </ul>
      </div>

      {m && (
        <PanelEdicion
          titulo={m.nombre || 'Asignatura'}
          subtitulo={`${usos(m.id)} lecciones en total`}
          onCerrar={() => setEditar(null)}
          pie={
            <>
              <button type="button" className={`${btn} text-rose-700 hover:bg-rose-50`} onClick={borrar}>
                Borrar asignatura
              </button>
              <button type="button" className={`${btn} ml-auto bg-marca-600 text-white`} onClick={() => setEditar(null)}>
                Listo
              </button>
            </>
          }
        >
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Campo label="Nombre">
              <input className={inp} value={m.nombre} onChange={(e) => set(i, 'nombre', e.target.value)} />
            </Campo>
            <Campo label="Ícono">
              <EmojiInput className={inp} value={m.icono} onChange={(v) => set(i, 'icono', v)} />
            </Campo>
          </div>
          <Campo label="Descripción">
            <input className={inp} value={m.descripcion || ''} onChange={(e) => set(i, 'descripcion', e.target.value)} />
          </Campo>
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Campo label="Área">
              <select className={inp} value={m.area} onChange={(e) => set(i, 'area', e.target.value)}>
                {data.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Color">
              <input className={`${inp} h-[38px] p-1`} type="color" value={m.color} onChange={(e) => set(i, 'color', e.target.value)} />
            </Campo>
          </div>
          <p className="flex items-center gap-2 text-xs text-suave">
            Así se ve:
            <span className="inline-flex items-center gap-2 rounded-2xl px-3 py-1.5 text-sm font-extrabold text-white" style={{ background: m.color }}>
              <span className="grid size-7 place-items-center rounded-lg bg-[#ffffff] text-base">{m.icono}</span>
              {m.nombre}
            </span>
          </p>
          <InterruptorVisible
            visible={esVisible(m)}
            texto="Visible para los estudiantes"
            onClick={() => alternarVisible(data, 'materia', m, (v) => setData({ ...data, materias: data.materias.map((x, j) => (j === i ? conVisible(x, v) : x)) }))}
          />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="mr-auto text-xs font-bold text-suave">Orden en la lista</span>
            <button type="button" className={`${btn} border border-borde`} disabled={i === 0} onClick={() => setData({ ...data, materias: mover(data.materias, i, -1) })}>
              Subir
            </button>
            <button type="button" className={`${btn} border border-borde`} disabled={i === data.materias.length - 1} onClick={() => setData({ ...data, materias: mover(data.materias, i, 1) })}>
              Bajar
            </button>
          </div>
        </PanelEdicion>
      )}

      {creando && (
        <PanelEdicion
          titulo="Nueva asignatura"
          subtitulo="Después agrégale lecciones en «Lecciones y actividades» para que aparezca en la app."
          onCerrar={() => setCreando(false)}
          pie={
            <>
              <button type="button" className={`${btn} bg-slate-200`} onClick={() => setCreando(false)}>
                Cancelar
              </button>
              <button type="button" className={`${btn} ml-auto bg-marca-600 text-white`} disabled={!idNuevo || repetido} onClick={crear}>
                Crear asignatura
              </button>
            </>
          }
        >
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Campo label="Nombre">
              <input className={inp} placeholder="Ej. Música" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} autoFocus />
            </Campo>
            <Campo label="Ícono">
              <EmojiInput className={inp} value={nueva.icono} onChange={(v) => setNueva({ ...nueva, icono: v })} />
            </Campo>
          </div>
          {repetido && <p className="-mt-2 text-xs text-rose-600">Ya existe una asignatura con ese nombre.</p>}
          <Campo label="Descripción">
            <input className={inp} value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} />
          </Campo>
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Campo label="Área">
              <select className={inp} value={nueva.area} onChange={(e) => setNueva({ ...nueva, area: e.target.value })}>
                {data.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo label="Color">
              <input className={`${inp} h-[38px] p-1`} type="color" value={nueva.color} onChange={(e) => setNueva({ ...nueva, color: e.target.value })} />
            </Campo>
          </div>
          <details className="rounded-xl border border-borde p-3 text-sm">
            <summary className="cursor-pointer font-bold text-suave">¿Falta un área?</summary>
            <div className="mt-3 flex items-end gap-2">
              <Campo label="Nombre del área">
                <input className={inp} placeholder="Ej. Arte y cultura" value={areaNueva} onChange={(e) => setAreaNueva(e.target.value)} />
              </Campo>
              <button type="button" className={`${btn} bg-slate-200`} disabled={!slug(areaNueva)} onClick={crearArea}>
                Crear área
              </button>
            </div>
          </details>
        </PanelEdicion>
      )}
    </div>
  );
}
