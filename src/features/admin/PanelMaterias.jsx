// Sección «Asignaturas»: solo administra asignaturas. Tabla; al tocar una se edita en el panel lateral.
// Cada asignatura se crea en los grados que elija el docente (una unidad vacía por grado).
// (Ocultar una asignatura en un solo grado se hace desde «Grados».)
import { useState } from 'react';
import { Check, Pencil, Search } from 'lucide-react';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { agregarMateriaAGrados, gradosDeMateria, leccionesEnGrado, quitarMateriaDeGrado } from '../../dominio/contenido/asignaturas.js';
import { EmojiInput } from './ui.jsx';
import { Campo, Estado, InterruptorVisible, PanelEdicion, btn, conVisible, inp, mover, norm, nuevoId, slug, useAcciones, useAlternarVisible } from './compartido.jsx';

const Muestra = ({ m }) => (
  <span className="grid size-8 shrink-0 place-items-center rounded-lg text-base" style={{ background: m.color }} aria-hidden="true">
    <span className="grid size-6 place-items-center rounded-md bg-[#ffffff]">{m.icono}</span>
  </span>
);

const corto = (g) => g.corto || (g.numero ? `${g.numero}.º` : g.nombre);

/** Botones de grados agrupados por nivel; cada uno se marca o desmarca con un toque. */
function SelectorGrados({ grados, elegidos, onAlternar, onTodos, ayuda }) {
  const niveles = [...new Set(grados.map((g) => g.nivel || 'Educación General Básica'))];
  const todos = grados.length > 0 && grados.every((g) => elegidos.includes(g.id));
  return (
    <fieldset className="space-y-2">
      <legend className="flex w-full items-center gap-2 text-xs font-bold text-suave">
        <span className="mr-auto">¿En qué grados va?</span>
        {onTodos && (
          <button type="button" className="font-bold text-marca-700 hover:underline" onClick={() => onTodos(!todos)}>
            {todos ? 'Quitar todos' : 'Elegir todos'}
          </button>
        )}
      </legend>
      {niveles.map((nivel) => (
        <div key={nivel}>
          {niveles.length > 1 && <p className="mb-1 text-[11px] font-bold text-suave">{nivel}</p>}
          <div className="flex flex-wrap gap-1.5">
            {grados
              .filter((g) => (g.nivel || 'Educación General Básica') === nivel)
              .map((g) => {
                const si = elegidos.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onAlternar(g)}
                    aria-pressed={si}
                    title={g.nombre}
                    className={`inline-flex min-w-12 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-bold transition ${
                      si ? 'bg-marca-600 text-white' : 'bg-superficie text-tinta ring-1 ring-borde hover:ring-marca-400'
                    }`}
                  >
                    {si && <Check className="size-3.5" aria-hidden="true" />}
                    {corto(g)}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      {ayuda && <p className="text-xs text-suave">{ayuda}</p>}
    </fieldset>
  );
}

export default function PanelMaterias({ data, setData }) {
  const { pedir } = useAcciones();
  const alternarVisible = useAlternarVisible();
  const [busca, setBusca] = useState('');
  const [editar, setEditar] = useState(null);
  const [creando, setCreando] = useState(false);
  const [nueva, setNueva] = useState({ nombre: '', icono: '📘', color: '#6366f1', descripcion: '' });
  const [gradosNueva, setGradosNueva] = useState([]);

  const set = (i, k, v) => setData({ ...data, materias: data.materias.map((m, j) => (j === i ? { ...m, [k]: v } : m)) });
  const usos = (id) => data.grados.reduce((n, g) => n + g.unidades.reduce((t, u) => t + u.lecciones.filter((l) => l.modulo === id).length, 0), 0);
  const unidadesEtiquetadas = (id) => data.grados.reduce((n, g) => n + g.unidades.filter((u) => u.materia === id).length, 0);
  const q = norm(busca);
  const lista = data.materias.map((m, i) => ({ m, i })).filter(({ m }) => !q || norm(m.nombre).includes(q));
  const i = data.materias.findIndex((m) => m.id === editar);
  const m = i >= 0 ? data.materias[i] : null;
  const idNuevo = slug(nueva.nombre);
  const repetido = data.materias.some((x) => x.id === idNuevo);

  const crear = () => {
    if (!idNuevo || repetido || !gradosNueva.length) return;
    const materia = { id: idNuevo, ...nueva, nombre: nueva.nombre.trim() };
    setData(agregarMateriaAGrados({ ...data, materias: [...data.materias, materia] }, materia, gradosNueva, nuevoId));
    setNueva({ ...nueva, nombre: '', descripcion: '' });
    setGradosNueva([]);
    setCreando(false);
  };
  const alternarGradoNueva = (g) => setGradosNueva((xs) => (xs.includes(g.id) ? xs.filter((x) => x !== g.id) : [...xs, g.id]));

  // Grados de la asignatura abierta: agregar crea su unidad vacía; quitar solo si no tiene lecciones ahí.
  const alternarGrado = (g) => {
    if (!gradosDeMateria(data, m.id).includes(g.id)) return setData(agregarMateriaAGrados(data, m, [g.id], nuevoId));
    const sin = quitarMateriaDeGrado(data, m.id, g.id);
    if (sin) return setData(sin);
    const n = leccionesEnGrado(data, m.id, g.id);
    pedir({
      soloAceptar: true,
      titulo: 'No se puede quitar',
      texto: `«${m.nombre}» tiene ${n} ${n === 1 ? 'lección' : 'lecciones'} en ${g.nombre}. Si no quieres que los estudiantes la vean, ocúltala en «Grados» → ${g.nombre}; así no se pierde nada.`,
    });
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
        <div className="hidden grid-cols-[1fr_minmax(0,220px)_90px_110px_32px] gap-3 border-b border-borde px-4 py-2.5 text-xs font-bold text-suave md:grid">
          <span>Asignatura</span>
          <span>Grados</span>
          <span className="text-right">Lecciones</span>
          <span>Estado</span>
          <span className="sr-only">Editar</span>
        </div>
        <ul className="divide-y divide-borde">
          {lista.map(({ m: x }) => {
            const gs = gradosDeMateria(data, x.id);
            const textoGrados = gs.length ? gs.map((id) => corto(data.grados.find((g) => g.id === id))).join(', ') : 'Sin grado';
            return (
            <li key={x.id}>
              <button type="button" onClick={() => setEditar(x.id)} aria-label={`Editar ${x.nombre}`} className="group grid w-full grid-cols-[1fr_auto_auto] items-center gap-x-3 px-4 py-2.5 text-left text-sm transition hover:bg-marca-50/60 md:grid-cols-[1fr_minmax(0,220px)_90px_110px_32px]">
                <span className="flex min-w-0 items-center gap-3">
                  <Muestra m={x} />
                  <span className="min-w-0">
                    <span className={`block truncate font-bold ${esVisible(x) ? '' : 'text-suave'}`}>{x.nombre}</span>
                    <span className="block truncate text-xs text-suave md:hidden">
                      {gs.length ? `${gs.length} ${gs.length === 1 ? 'grado' : 'grados'}` : 'Sin grado'} · {usos(x.id)} lecciones
                    </span>
                  </span>
                </span>
                <span className={`truncate max-md:hidden ${gs.length ? 'text-suave' : 'font-bold text-amber-700'}`} title={textoGrados}>
                  {textoGrados}
                </span>
                <span className="text-right text-suave tabular-nums max-md:hidden">{usos(x.id)}</span>
                <span>{esVisible(x) ? <Estado>Visible</Estado> : <Estado tono="gris">Oculta</Estado>}</span>
                <span className="flex size-8 items-center justify-center rounded-lg border border-borde text-suave transition group-hover:border-marca-300 group-hover:bg-marca-50 group-hover:text-marca-700" aria-hidden="true">
                  <Pencil className="size-4" />
                </span>
              </button>
            </li>
            );
          })}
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
          <SelectorGrados
            grados={data.grados}
            elegidos={gradosDeMateria(data, m.id)}
            onAlternar={alternarGrado}
            ayuda="Al agregar un grado se crea su unidad vacía. Para quitarlo, el grado no debe tener lecciones de esta asignatura."
          />
          <Campo label="Descripción">
            <input className={inp} value={m.descripcion || ''} onChange={(e) => set(i, 'descripcion', e.target.value)} />
          </Campo>
          <Campo label="Color">
            <input className="h-[38px] w-24 rounded-lg border border-borde bg-white p-1" type="color" value={m.color} onChange={(e) => set(i, 'color', e.target.value)} />
          </Campo>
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
            <span className="mr-auto text-xs font-bold text-suave">Orden en el inicio del estudiante</span>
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
          subtitulo="1. Ponle nombre · 2. Elige sus grados · 3. Agrégale temas en «Crear juegos»."
          onCerrar={() => setCreando(false)}
          pie={
            <>
              <button type="button" className={`${btn} bg-slate-200`} onClick={() => setCreando(false)}>
                Cancelar
              </button>
              {idNuevo && !repetido && !gradosNueva.length && <span className="text-xs font-bold text-amber-700">Elige al menos un grado</span>}
              <button type="button" className={`${btn} ml-auto bg-marca-600 text-white`} disabled={!idNuevo || repetido || !gradosNueva.length} onClick={crear}>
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
          <SelectorGrados
            grados={data.grados}
            elegidos={gradosNueva}
            onAlternar={alternarGradoNueva}
            onTodos={(si) => setGradosNueva(si ? data.grados.map((g) => g.id) : [])}
            ayuda="En cada grado elegido se crea una unidad vacía de la asignatura. Los estudiantes la verán cuando tenga temas."
          />
          <Campo label="Descripción">
            <input className={inp} value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} />
          </Campo>
          <Campo label="Color">
            <input className="h-[38px] w-24 rounded-lg border border-borde bg-white p-1" type="color" value={nueva.color} onChange={(e) => setNueva({ ...nueva, color: e.target.value })} />
          </Campo>
        </PanelEdicion>
      )}
    </div>
  );
}
