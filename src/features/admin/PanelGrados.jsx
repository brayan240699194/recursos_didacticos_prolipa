// Sección «Grados»: solo administra grados. Tabla; al tocar uno se edita en el panel lateral:
// nombre, color, orden, visibilidad y qué asignaturas se muestran en ese grado.
import { useState } from 'react';
import { Pencil, Search } from 'lucide-react';
import { esVisible, impactoOcultar } from '../../dominio/contenido/visibilidad.js';
import { Campo, Estado, Interruptor, InterruptorVisible, PanelEdicion, btn, clon, conVisible, inp, mover, norm, nuevoId, slug, useAcciones, useAlternarVisible } from './compartido.jsx';

const leccionesDe = (g) => g.unidades.reduce((t, u) => t + u.lecciones.length, 0);

export default function PanelGrados({ data, setData }) {
  const { pedir } = useAcciones();
  const alternarVisible = useAlternarVisible();
  const niveles = [...new Set(data.grados.map((g) => g.nivel).filter(Boolean))];
  const [busca, setBusca] = useState('');
  const [editar, setEditar] = useState(null); // id del grado abierto
  const [creando, setCreando] = useState(false);
  const [n, setN] = useState({ nombre: '', corto: '', nivel: niveles[0] || 'Educación General Básica', color: '#6366f1', copiarDe: '' });

  const set = (i, k, v) => setData({ ...data, grados: data.grados.map((g, j) => (j === i ? { ...g, [k]: v } : g)) });
  const id = slug(n.nombre);
  const repetido = data.grados.some((g) => g.id === id);
  const q = norm(busca);
  const lista = data.grados.map((g, i) => ({ g, i })).filter(({ g }) => !q || norm(`${g.nombre} ${g.corto} ${g.nivel}`).includes(q));
  const i = data.grados.findIndex((g) => g.id === editar);
  const g = i >= 0 ? data.grados[i] : null;

  const crear = () => {
    if (!id || repetido) return;
    const origen = data.grados.find((x) => x.id === n.copiarDe);
    // Al copiar contenido, cada unidad y lección recibe ids nuevos (los ids deben ser únicos).
    const unidades = origen ? clon(origen.unidades).map((u) => ({ ...u, id: nuevoId(`${id}-u`), lecciones: u.lecciones.map((l) => ({ ...l, id: nuevoId(`${id}-l`) })) })) : [];
    const nuevo = { id, numero: Math.max(0, ...data.grados.map((x) => x.numero || 0)) + 1, nombre: n.nombre.trim(), corto: n.corto.trim() || n.nombre.trim(), nivel: n.nivel, color: n.color, unidades };
    setData({ ...data, grados: [...data.grados, nuevo] });
    setN({ ...n, nombre: '', corto: '', copiarDe: '' });
    setCreando(false);
  };
  const borrar = () => {
    if (data.grados.length <= 1) return pedir({ soloAceptar: true, titulo: 'No se puede borrar', texto: 'Debe quedar al menos un grado.' });
    pedir({
      titulo: '¿Borrar el grado?',
      texto: `Se borrará «${g.nombre}» con ${g.unidades.length} unidades y ${leccionesDe(g)} lecciones. Al guardar queda una copia automática. Si solo quieres que no se vea, ocúltalo.`,
      boton: 'Borrar grado',
      onSi: () => {
        setEditar(null);
        setData({ ...data, grados: data.grados.filter((_, j) => j !== i) });
      },
    });
  };
  const alternar = () => {
    // Integridad: siempre debe quedar al menos un grado visible para los estudiantes.
    if (esVisible(g) && data.grados.filter(esVisible).length <= 1) return pedir({ soloAceptar: true, titulo: 'No se puede ocultar', texto: 'Debe quedar al menos un grado visible para los estudiantes.' });
    alternarVisible(data, 'grado', g, (v) => setData({ ...data, grados: data.grados.map((x, j) => (j === i ? conVisible(x, v) : x)) }));
  };

  // Asignaturas con contenido en el grado abierto; se pueden ocultar solo aquí (materiasOcultas).
  const materiasDelGrado = g ? data.materias.filter((m) => g.unidades.some((u) => u.materia === m.id || u.lecciones.some((l) => l.modulo === m.id))) : [];
  const ocultaAqui = (mid) => (g?.materiasOcultas || []).includes(mid);
  const alternarMateria = (m) => {
    const ocultar = !ocultaAqui(m.id);
    const aplicar = () =>
      setData({
        ...data,
        grados: data.grados.map((x) => {
          if (x.id !== g.id) return x;
          const resto = (x.materiasOcultas || []).filter((y) => y !== m.id);
          const { materiasOcultas: _, ...sin } = x;
          return ocultar ? { ...x, materiasOcultas: [...resto, m.id] } : resto.length ? { ...x, materiasOcultas: resto } : sin;
        }),
      });
    if (!ocultar) return aplicar();
    const { lecciones } = impactoOcultar(data, 'materia-grado', { grado: g.id, materia: m.id });
    pedir({ tono: 'normal', titulo: `¿Ocultar «${m.nombre}» en ${g.nombre}?`, texto: `Los estudiantes de ${g.nombre} dejarán de ver sus ${lecciones} lección(es). En los demás grados sigue igual y no se borra nada.`, boton: 'Ocultar en este grado', onSi: aplicar });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
          <input className={`${inp} pl-9`} type="search" placeholder="Buscar grado…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar grado" />
        </div>
        <p className="text-xs text-suave">{data.grados.filter(esVisible).length} de {data.grados.length} visibles</p>
        <button type="button" className={`${btn} ml-auto bg-marca-600 text-white hover:bg-marca-700`} onClick={() => setCreando(true)}>
          + Nuevo grado
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta">
        <div className="hidden grid-cols-[1fr_200px_90px_90px_110px_32px] gap-3 border-b border-borde px-4 py-2.5 text-xs font-bold text-suave md:grid">
          <span>Grado</span>
          <span>Nivel</span>
          <span className="text-right">Unidades</span>
          <span className="text-right">Lecciones</span>
          <span>Estado</span>
          <span className="sr-only">Editar</span>
        </div>
        <ul className="divide-y divide-borde">
          {lista.map(({ g: x }) => (
            <li key={x.id}>
              <button type="button" onClick={() => setEditar(x.id)} aria-label={`Editar ${x.nombre}`} className="group grid w-full grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left text-sm transition hover:bg-marca-50/60 md:grid-cols-[1fr_200px_90px_90px_110px_32px]">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: x.color || '#6366f1' }} aria-hidden="true" />
                  <span className={`truncate font-bold ${esVisible(x) ? '' : 'text-suave'}`}>{x.nombre}</span>
                </span>
                <span className="truncate text-suave max-md:hidden">{x.nivel}</span>
                <span className="text-right text-suave tabular-nums max-md:hidden">{x.unidades.length}</span>
                <span className="text-right text-suave tabular-nums max-md:col-start-1 max-md:row-start-2 max-md:text-left max-md:text-xs">
                  {leccionesDe(x)}
                  <span className="md:hidden"> lecciones</span>
                </span>
                <span className="max-md:col-start-2 max-md:row-span-2 max-md:row-start-1">{esVisible(x) ? <Estado>Visible</Estado> : <Estado tono="gris">Oculto</Estado>}</span>
                <span className="flex size-8 items-center justify-center rounded-lg border border-borde text-suave transition group-hover:border-marca-300 group-hover:bg-marca-50 group-hover:text-marca-700 max-md:col-start-3 max-md:row-span-2 max-md:row-start-1" aria-hidden="true">
                  <Pencil className="size-4" />
                </span>
              </button>
            </li>
          ))}
          {!lista.length && <li className="px-4 py-8 text-center text-sm text-suave">No hay grados con ese nombre.</li>}
        </ul>
      </div>

      {g && (
        <PanelEdicion
          titulo={g.nombre || 'Grado'}
          subtitulo={`${g.unidades.length} unidades · ${leccionesDe(g)} lecciones`}
          onCerrar={() => setEditar(null)}
          pie={
            <>
              <button type="button" className={`${btn} text-rose-700 hover:bg-rose-50`} onClick={borrar}>
                Borrar grado
              </button>
              <button type="button" className={`${btn} ml-auto bg-marca-600 text-white`} onClick={() => setEditar(null)}>
                Listo
              </button>
            </>
          }
        >
          <Campo label="Nombre">
            <input className={inp} value={g.nombre} onChange={(e) => set(i, 'nombre', e.target.value)} />
          </Campo>
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Campo label="Etiqueta corta">
              <input className={inp} value={g.corto || ''} onChange={(e) => set(i, 'corto', e.target.value)} />
            </Campo>
            <Campo label="Color">
              <input className={`${inp} h-[38px] p-1`} type="color" value={g.color || '#6366f1'} onChange={(e) => set(i, 'color', e.target.value)} />
            </Campo>
          </div>
          <Campo label="Nivel">
            <input className={inp} list="niveles" value={g.nivel || ''} onChange={(e) => set(i, 'nivel', e.target.value)} />
          </Campo>
          <p className="text-xs text-suave">
            Así se ve: <span className="ml-1 inline-flex rounded-full px-3 py-1 text-sm font-extrabold text-white" style={{ background: g.color || '#6366f1' }}>{g.corto || g.nombre}</span>
          </p>
          <InterruptorVisible visible={esVisible(g)} onClick={alternar} />
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="mr-auto text-xs font-bold text-suave">Orden en la lista</span>
            <button type="button" className={`${btn} border border-borde`} disabled={i === 0} onClick={() => setData({ ...data, grados: mover(data.grados, i, -1) })}>
              Subir
            </button>
            <button type="button" className={`${btn} border border-borde`} disabled={i === data.grados.length - 1} onClick={() => setData({ ...data, grados: mover(data.grados, i, 1) })}>
              Bajar
            </button>
          </div>
          {materiasDelGrado.length > 0 && (
            <section className="space-y-1">
              <h3 className="text-sm font-black">Asignaturas en este grado</h3>
              <p className="text-xs text-suave">Apaga una para ocultarla solo en {g.corto || g.nombre}.</p>
              <ul className="divide-y divide-borde rounded-xl border border-borde">
                {materiasDelGrado.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className={`flex-1 font-semibold ${ocultaAqui(m.id) || !esVisible(m) ? 'text-suave' : ''}`}>
                      {m.nombre}
                      {!esVisible(m) && <span className="block text-xs font-normal">Oculta en todos los grados (desde Asignaturas)</span>}
                    </span>
                    <Interruptor activo={!ocultaAqui(m.id)} etiqueta={`${m.nombre} en ${g.nombre}`} onClick={() => alternarMateria(m)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </PanelEdicion>
      )}

      {creando && (
        <PanelEdicion
          titulo="Nuevo grado"
          onCerrar={() => setCreando(false)}
          pie={
            <>
              <button type="button" className={`${btn} bg-slate-200`} onClick={() => setCreando(false)}>
                Cancelar
              </button>
              <button type="button" className={`${btn} ml-auto bg-marca-600 text-white`} disabled={!id || repetido} onClick={crear}>
                Crear grado
              </button>
            </>
          }
        >
          <Campo label="Nombre">
            <input className={inp} placeholder="Ej. 4.º de Bachillerato" value={n.nombre} onChange={(e) => setN({ ...n, nombre: e.target.value })} autoFocus />
          </Campo>
          {repetido && <p className="-mt-2 text-xs text-rose-600">Ya existe un grado con ese nombre.</p>}
          <div className="grid grid-cols-[1fr_96px] gap-3">
            <Campo label="Etiqueta corta">
              <input className={inp} placeholder="4.º BGU" value={n.corto} onChange={(e) => setN({ ...n, corto: e.target.value })} />
            </Campo>
            <Campo label="Color">
              <input className={`${inp} h-[38px] p-1`} type="color" value={n.color} onChange={(e) => setN({ ...n, color: e.target.value })} />
            </Campo>
          </div>
          <Campo label="Nivel">
            <input className={inp} list="niveles" value={n.nivel} onChange={(e) => setN({ ...n, nivel: e.target.value })} />
          </Campo>
          <Campo label="Copiar el contenido de otro grado (opcional)">
            <select className={inp} value={n.copiarDe} onChange={(e) => setN({ ...n, copiarDe: e.target.value })}>
              <option value="">Empezar vacío</option>
              {data.grados.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nombre}
                </option>
              ))}
            </select>
          </Campo>
        </PanelEdicion>
      )}
      <datalist id="niveles">
        {niveles.map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
    </div>
  );
}
