// Sección «Plantillas»: catálogo de tipos de actividad. El docente prueba cada una en vivo con un
// ejemplo real y, si le gusta, la agrega a una lección (existente o nueva).
import { useMemo, useState } from 'react';
import { Info, RotateCcw, Search, X } from 'lucide-react';
import ActivityRenderer, { esJuego } from '../lesson/ActivityRenderer.jsx';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import { IconoActividad } from '../../ui/componentes/Iconos.jsx';
import AjusteAPantalla from '../../ui/componentes/AjusteAPantalla.jsx';
import { agregarActividad, crearLeccionCon, ejemploDeTipo, leccionesDe, usosPorTipo } from '../../dominio/contenido/plantillas.js';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { TIPOS } from './formularios.jsx';
import { CATEGORIAS, ICONO_TIPO } from './ui.jsx';
import { Campo, btn, clon, inp, norm, nuevoId, useAcciones } from './compartido.jsx';

const CLAVE_FILTRO = 'aa:admin:filtro';
/** Color de cada categoría (ícono de la tarjeta). */
const TONO_CATEGORIA = {
  Preguntas: 'bg-marca-50 text-marca-700',
  Juegos: 'bg-amber-50 text-amber-700',
  'Lectura y voz': 'bg-emerald-50 text-emerald-700',
  Cámara: 'bg-rose-50 text-rose-700',
  Otros: 'bg-violet-50 text-violet-700',
};
const categoriaDe = (id) => CATEGORIAS.find((c) => c.tipos.includes(id))?.nombre || 'Otros';

/** Pantalla completa para probar una plantilla tal como la verá el estudiante. */
export function VistaPlantilla({ tipo, data, onCerrar, onUsar }) {
  const def = TIPOS[tipo];
  const ejemplo = useMemo(() => ejemploDeTipo(data, tipo, def?.nuevo), [data, tipo, def]);
  const [intento, setIntento] = useState(0);
  const [res, setRes] = useState(null);
  const [info, setInfo] = useState(false);
  const repetir = () => {
    setRes(null);
    setIntento((n) => n + 1);
  };
  const nota = ejemplo?.origen ? `Ejemplo tomado de «${ejemplo.origen.leccion}» (${ejemplo.origen.grado}).` : ejemplo ? 'Ejemplo con preguntas de otras lecciones.' : '';
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-fondo" role="dialog" aria-modal="true" aria-label={`Vista previa: ${def?.nombre}`}>
      <header className="relative flex items-center gap-2 border-b border-borde bg-superficie px-3 py-2 sm:px-4">
        <div className="mr-auto flex min-w-0 items-center gap-2">
          <h2 className="truncate font-display text-base font-black sm:text-lg">{def?.nombre}</h2>
          <span className="hidden shrink-0 rounded-full bg-marca-50 px-2 py-0.5 text-xs font-bold text-marca-700 sm:inline">{categoriaDe(tipo)}</span>
          <button type="button" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" onClick={() => setInfo((v) => !v)} aria-expanded={info} aria-label="Qué hace esta actividad">
            <Info className="size-5" aria-hidden="true" />
          </button>
        </div>
        <button type="button" className={`${btn} text-suave hover:bg-marca-50`} onClick={repetir} aria-label="Reiniciar">
          <RotateCcw className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Reiniciar</span>
        </button>
        {onUsar && (
          <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} onClick={onUsar}>
            Usar<span className="hidden sm:inline"> esta plantilla</span>
          </button>
        )}
        <button type="button" className="rounded-lg p-2 text-suave hover:bg-marca-50" onClick={onCerrar} aria-label="Cerrar vista previa">
          <X className="size-5" />
        </button>
        {info && (
          <div role="note" className="absolute top-full right-3 left-3 z-10 mt-1 max-w-xl rounded-2xl border border-borde bg-superficie p-3 text-sm text-suave shadow-elevada sm:left-4">
            {def?.ayuda} {nota}
          </div>
        )}
      </header>
      <div className="vista-completa relative min-h-0 flex-1 overflow-y-auto px-2 py-2 sm:px-4 sm:py-3">
        {!ejemplo ? (
          <p className="tarjeta text-center text-suave">Todavía no hay un ejemplo de esta actividad. Úsala en una lección y llénala con tu contenido.</p>
        ) : res ? (
          <div className="tarjeta mx-auto mt-6 max-w-sm text-center">
            <p className="font-display text-2xl font-black">
              {res.aciertos} de {res.total}
            </p>
            <p className="text-sm text-suave">aciertos. Así termina la actividad para el estudiante.</p>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" className={`${btn} border border-borde`} onClick={repetir}>
                Jugar otra vez
              </button>
              {onUsar && (
                <button type="button" className={`${btn} bg-marca-600 text-white`} onClick={onUsar}>
                  Usar esta plantilla
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="absolute inset-2 sm:inset-x-4 sm:inset-y-3">
            {esJuego(ejemplo.actividad.tipo) ? (
              <ActivityRenderer key={intento} actividad={ejemplo.actividad} onComplete={setRes} ajustar />
            ) : (
              <AjusteAPantalla key={intento}>
                <ActivityRenderer actividad={ejemplo.actividad} onComplete={setRes} />
              </AjusteAPantalla>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Elegir dónde agregar la plantilla: grado → asignatura → lección (o una nueva). */
function UsarPlantilla({ tipo, data, onCerrar, onListo }) {
  const def = TIPOS[tipo];
  const recordado = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(CLAVE_FILTRO) || '{}');
    } catch {
      return {};
    }
  }, []);
  const [gradoId, setGradoId] = useState(data.grados.some((g) => g.id === recordado.grado) ? recordado.grado : data.grados[0]?.id);
  const [materiaId, setMateriaId] = useState(data.materias.some((m) => m.id === recordado.materia) ? recordado.materia : data.materias[0]?.id);
  const lecciones = leccionesDe(data, gradoId, materiaId);
  const [leccionId, setLeccionId] = useState('');
  const [titulo, setTitulo] = useState('');
  const [conEjemplo, setConEjemplo] = useState(true);
  const destino = leccionId && lecciones.some((l) => l.id === leccionId) ? leccionId : '';

  const aplicar = () => {
    const ejemplo = ejemploDeTipo(data, tipo, def.nuevo);
    const act = conEjemplo && ejemplo ? ejemplo.actividad : clon(def.nuevo);
    const materia = data.materias.find((m) => m.id === materiaId);
    if (destino) return onListo(agregarActividad(data, destino, act), { grado: gradoId, materia: materiaId, leccion: destino });
    const r = crearLeccionCon(data, gradoId, materia, act, { titulo: titulo.trim() || def.nombre, nuevoId });
    onListo(r.data, { grado: gradoId, materia: materiaId, leccion: r.leccionId });
  };

  return (
    <Modal abierto onCerrar={onCerrar} titulo={`Usar «${def.nombre}»`} ancho="max-w-lg">
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Grado">
            <select className={inp} value={gradoId} onChange={(e) => (setGradoId(e.target.value), setLeccionId(''))}>
              {data.grados.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                  {esVisible(g) ? '' : ' (oculto)'}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Asignatura">
            <select className={inp} value={materiaId} onChange={(e) => (setMateriaId(e.target.value), setLeccionId(''))}>
              {data.materias.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </Campo>
        </div>
        <Campo label="Lección">
          <select className={inp} value={destino} onChange={(e) => setLeccionId(e.target.value)}>
            <option value="">Crear una lección nueva</option>
            {lecciones.map((l) => (
              <option key={l.id} value={l.id}>
                {l.titulo} · {l.unidad}
              </option>
            ))}
          </select>
        </Campo>
        {!destino && (
          <Campo label="Nombre de la lección nueva">
            <input className={inp} placeholder={def.nombre} value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </Campo>
        )}
        <fieldset className="space-y-1.5 text-sm">
          <legend className="mb-1 text-xs font-bold text-suave">Contenido</legend>
          <label className="flex items-center gap-2">
            <input type="radio" checked={conEjemplo} onChange={() => setConEjemplo(true)} /> Con el contenido del ejemplo, para cambiarlo después
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={!conEjemplo} onChange={() => setConEjemplo(false)} /> Vacía, para llenarla desde cero
          </label>
        </fieldset>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={`${btn} bg-slate-200`} onClick={onCerrar}>
            Cancelar
          </button>
          <button type="button" className={`${btn} bg-marca-600 text-white`} onClick={aplicar} disabled={!gradoId || !materiaId}>
            Agregar y abrir
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default function PanelPlantillas({ data, setData }) {
  const { ir } = useAcciones();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('todas');
  const [ver, setVer] = useState(null);
  const [usar, setUsar] = useState(null);
  const usos = useMemo(() => usosPorTipo(data), [data]);
  const ids = Object.keys(TIPOS);
  const t = norm(q);
  const lista = ids.filter((id) => (cat === 'todas' || categoriaDe(id) === cat) && (!t || norm(`${TIPOS[id].nombre} ${TIPOS[id].ayuda}`).includes(t)));
  const cats = ['todas', ...new Set(ids.map(categoriaDe))];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
          <input className={`${inp} pl-9`} type="search" placeholder="Buscar plantilla…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar plantilla" />
        </div>
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Categorías">
          {cats.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={cat === c}
              onClick={() => setCat(c)}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold transition ${cat === c ? 'bg-marca-600 text-white' : 'text-suave hover:bg-marca-50'}`}
            >
              {c === 'todas' ? 'Todas' : c}
            </button>
          ))}
        </div>
        <p className="ml-auto text-xs text-suave">{lista.length} plantilla(s)</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map((id) => (
          <article key={id} className="flex flex-col rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta transition hover:border-marca-300 hover:shadow-elevada">
            <div className="flex items-start gap-3">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${TONO_CATEGORIA[categoriaDe(id)] || TONO_CATEGORIA.Otros}`}>
                {ICONO_TIPO[id] ? <span className="text-xl leading-none" aria-hidden="true">{ICONO_TIPO[id]}</span> : <IconoActividad tipo={id} className="size-5" />}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-black tracking-wider text-suave uppercase">{categoriaDe(id)}</p>
                <h3 className="font-black">{TIPOS[id].nombre}</h3>
              </div>
            </div>
            <p className="mt-2 line-clamp-2 flex-1 text-sm text-suave">{TIPOS[id].ayuda}</p>
            <div className="mt-3 flex items-center gap-2 border-t border-borde pt-3">
              <span className={`mr-auto text-xs ${usos[id] ? 'font-bold text-emerald-700' : 'text-suave'}`}>{usos[id] ? `Usada ${usos[id]} ${usos[id] === 1 ? 'vez' : 'veces'}` : 'Sin usar'}</span>
              <button type="button" className={`${btn} border border-borde hover:bg-marca-50`} onClick={() => setVer(id)}>
                Ver
              </button>
              <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} onClick={() => setUsar(id)}>
                Usar
              </button>
            </div>
          </article>
        ))}
      </div>
      {!lista.length && <p className="rounded-2xl border border-dashed border-borde p-8 text-center text-sm text-suave">No hay plantillas con ese nombre.</p>}

      {ver && <VistaPlantilla tipo={ver} data={data} onCerrar={() => setVer(null)} onUsar={() => (setUsar(ver), setVer(null))} />}
      {usar && (
        <UsarPlantilla
          tipo={usar}
          data={data}
          onCerrar={() => setUsar(null)}
          onListo={(d, destino) => {
            setUsar(null);
            setData(d);
            ir(destino);
          }}
        />
      )}
    </div>
  );
}
