// Sección «Plantillas»: catálogo de tipos de actividad. El docente prueba cada una en vivo con un
// ejemplo real y, si le gusta, la agrega a una lección (existente o nueva).
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, RotateCcw, Search, X } from 'lucide-react';
import ActivityRenderer, { esJuego } from '../lesson/ActivityRenderer.jsx';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import { IconoActividad } from '../../ui/componentes/Iconos.jsx';
import { Distintivo } from '../../ui/componentes/Iconos.jsx';
import AjusteAPantalla from '../../ui/componentes/AjusteAPantalla.jsx';
import { agregarActividad, crearLeccionCon, ejemploDeTipo, leccionesDe, usosPorTipo } from '../../dominio/contenido/plantillas.js';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { paginar } from '../../dominio/comun/utilidades.js';
import { TIPOS } from './formularios.jsx';
import { CATEGORIAS, ICONO_TIPO } from './ui.jsx';
import { Campo, btn, clon, inp, norm, nuevoId, useAcciones } from './compartido.jsx';

const CLAVE_FILTRO = 'aa:admin:filtro';
const OTRA = { id: 'otros', nombre: 'Otros', tono: 'bg-violet-50 text-violet-700' };
/** Categoría de un tipo (con su nombre y el color de su ícono). */
const categoriaDe = (id) => CATEGORIAS.find((c) => c.tipos.includes(id)) || OTRA;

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
  // La vista cubre toda la pantalla: la página de atrás no debe mostrar ni mover su propio scroll.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);
  const nota = ejemplo?.origen ? `Ejemplo tomado de «${ejemplo.origen.leccion}» (${ejemplo.origen.grado}).` : ejemplo ? 'Ejemplo con preguntas de otras lecciones.' : '';
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-fondo" role="dialog" aria-modal="true" aria-label={`Vista previa: ${def?.nombre}`}>
      <header className="relative flex h-11 shrink-0 items-center [@media(max-height:520px)]:h-9 gap-1.5 border-b border-borde bg-superficie px-2 sm:px-3">
        <div className="mr-auto flex min-w-0 items-center gap-2.5">
          <Distintivo className="size-8 shrink-0" />
          <span className="hidden h-5 w-px shrink-0 bg-borde sm:block" aria-hidden="true" />
          <h2 className="truncate font-display text-sm font-black sm:text-base">{def?.nombre}</h2>
          <span className="hidden shrink-0 rounded-full bg-marca-50 px-2 py-0.5 text-xs font-bold text-marca-700 lg:inline">{categoriaDe(tipo).nombre}</span>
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
      <div className="vista-completa relative min-h-0 flex-1 overflow-y-auto">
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
          <div className="absolute inset-0">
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
      <footer className="flex h-8 shrink-0 [@media(max-height:520px)]:h-6 items-center justify-center border-t border-borde bg-superficie px-3 text-[11px] text-suave">
        <span className="truncate">© {new Date().getFullYear()} Prolipa · Vanguardia en educación. Todos los derechos reservados.</span>
      </footer>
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
  // Si la plantilla tiene dificultad («nivel»), se elige aquí mismo: no hace falta abrir el editor para cambiarla.
  const campoNivel = def.campos?.find((c) => c.k === 'sel' && c.n === 'nivel');
  const [nivel, setNivel] = useState(def.nuevo?.nivel ?? campoNivel?.o?.[0]?.[0] ?? '');
  const destino = leccionId && lecciones.some((l) => l.id === leccionId) ? leccionId : '';

  const aplicar = (guardar = false) => {
    const ejemplo = ejemploDeTipo(data, tipo, def.nuevo);
    const act = conEjemplo && ejemplo ? ejemplo.actividad : clon(def.nuevo);
    if (campoNivel && def.nuevo && 'nivel' in def.nuevo && nivel) act.nivel = nivel;
    const materia = data.materias.find((m) => m.id === materiaId);
    if (destino) return onListo(agregarActividad(data, destino, act), { grado: gradoId, materia: materiaId, leccion: destino }, guardar);
    const r = crearLeccionCon(data, gradoId, materia, act, { titulo: titulo.trim() || def.nombre, nuevoId });
    onListo(r.data, { grado: gradoId, materia: materiaId, leccion: r.leccionId }, guardar);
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
        {campoNivel && def.nuevo && 'nivel' in def.nuevo && (
          <Campo label="Dificultad">
            <select className={inp} value={nivel} onChange={(e) => setNivel(e.target.value)}>
              {campoNivel.o.map(([valor, nombre]) => (
                <option key={valor} value={valor}>
                  {nombre}
                </option>
              ))}
            </select>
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
          <button type="button" className={`${btn} border border-borde hover:bg-marca-50`} onClick={() => aplicar(false)} disabled={!gradoId || !materiaId}>
            Agregar y abrir
          </button>
          <button type="button" className={`${btn} bg-marca-600 text-white shadow-azul hover:bg-marca-700`} onClick={() => aplicar(true)} disabled={!gradoId || !materiaId}>
            Agregar y guardar
          </button>
        </div>
      </div>
    </Modal>
  );
}


const POR_PAGINA = 12;

export default function PanelPlantillas({ data, setData }) {
  const { ir, guardar } = useAcciones();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('todas');
  const [materia, setMateria] = useState('');
  const [pagina, setPagina] = useState(1);
  const [ver, setVer] = useState(null);
  const [usar, setUsar] = useState(null);
  const usos = useMemo(() => usosPorTipo(data), [data]);
  // En el orden de las categorías, para que «Todas» no salga mezclado.
  const orden = (id) => CATEGORIAS.findIndex((c) => c.id === categoriaDe(id).id);
  const ids = useMemo(() => Object.keys(TIPOS).sort((x, y) => orden(x) - orden(y)), []);
  // Sugerencias por asignatura: los tipos que ya se usan en sus temas, los más usados primero.
  const usosMateria = useMemo(() => {
    const m = new Map();
    if (!materia) return m;
    for (const g of data.grados || [])
      for (const u of g.unidades || [])
        for (const l of u.lecciones || [])
          if (l.modulo === materia) for (const a of l.actividades || []) m.set(a.tipo, (m.get(a.tipo) || 0) + 1);
    return m;
  }, [data, materia]);
  const nombreMateria = data.materias.find((x) => x.id === materia)?.nombre;
  const t = norm(q);
  const lista = ids.filter((id) => (!materia || usosMateria.has(id)) && (cat === 'todas' || categoriaDe(id).id === cat) && (!t || norm(`${TIPOS[id].nombre} ${TIPOS[id].ayuda}`).includes(t)));
  if (materia) lista.sort((x, y) => usosMateria.get(y) - usosMateria.get(x));
  const pag = paginar(lista, pagina, POR_PAGINA);
  // Cada cambio de búsqueda o categoría vuelve a la primera página.
  const cambiarCat = (c) => (setCat(c), setPagina(1));
  const cambiarMateria = (m) => (setMateria(m), setPagina(1));
  const irA = (n) => {
    setPagina(n);
    document.getElementById('lista-plantillas')?.scrollIntoView({ block: 'start' });
  };
  // Cuántas plantillas tiene cada categoría (solo se muestran las que tienen).
  const cuenta = ids.reduce((m, id) => m.set(categoriaDe(id).id, (m.get(categoriaDe(id).id) || 0) + 1), new Map());

  return (
    <div className="space-y-4">
      {/* Una sola barra: búsqueda + categoría (en celular, una debajo de la otra) */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
          <input className={`${inp} pl-9`} type="search" placeholder="Buscar plantilla…" value={q} onChange={(e) => (setQ(e.target.value), setPagina(1))} aria-label="Buscar plantilla" />
        </div>
        <select className={`${inp} w-full sm:w-56`} value={materia} onChange={(e) => cambiarMateria(e.target.value)} aria-label="Asignatura">
          <option value="">Todas las asignaturas</option>
          {data.materias.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nombre}
            </option>
          ))}
        </select>
        <select className={`${inp} w-full sm:w-64`} value={cat} onChange={(e) => cambiarCat(e.target.value)} aria-label="Categoría">
          <option value="todas">Todas las categorías ({ids.length})</option>
          {CATEGORIAS.filter((c) => cuenta.get(c.id)).map((c) => (
            <option key={c.id} value={c.id}>
              {c.icono} {c.nombre} ({cuenta.get(c.id)})
            </option>
          ))}
        </select>
      </div>

      <div id="lista-plantillas" className="grid scroll-mt-4 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {pag.items.map((id) => (
          <article key={id} className="flex flex-col rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta transition hover:border-marca-300 hover:shadow-elevada">
            <div className="flex items-start gap-3">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${categoriaDe(id).tono}`}>
                {ICONO_TIPO[id] ? <span className="text-xl leading-none" aria-hidden="true">{ICONO_TIPO[id]}</span> : <IconoActividad tipo={id} className="size-5" />}
              </span>
              <div className="min-w-0">
                <h3 className="leading-tight font-black">{TIPOS[id].nombre}</h3>
              </div>
            </div>
            <p className="mt-2 line-clamp-2 flex-1 text-sm text-suave">{TIPOS[id].ayuda}</p>
            <div className="mt-3 flex items-center gap-2 border-t border-borde pt-3">
              <span className={`mr-auto text-xs ${usos[id] ? 'font-bold text-emerald-700' : 'text-suave'}`}>{materia ? `Usada ${usosMateria.get(id)} ${usosMateria.get(id) === 1 ? 'vez' : 'veces'} en ${nombreMateria}` : usos[id] ? `Usada ${usos[id]} ${usos[id] === 1 ? 'vez' : 'veces'}` : 'Sin usar'}</span>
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
      {pag.paginas > 1 && (
        <nav className="flex items-center justify-center gap-1.5 pt-1 max-sm:justify-between" aria-label="Páginas de plantillas">
          <button type="button" className={`${btn} flex items-center gap-1 border border-borde hover:bg-marca-50 disabled:opacity-40`} disabled={pag.pagina === 1} onClick={() => irA(pag.pagina - 1)}>
            <ChevronLeft className="size-4" aria-hidden="true" /> <span className="max-sm:sr-only">Anterior</span>
          </button>
          <span className="px-3 text-sm font-bold sm:hidden">
            Página {pag.pagina} de {pag.paginas}
          </span>
          {Array.from({ length: pag.paginas }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => irA(n)}
              aria-current={n === pag.pagina ? 'page' : undefined}
              aria-label={`Página ${n}`}
              className={`hidden size-9 rounded-lg text-sm font-bold transition sm:block ${n === pag.pagina ? 'bg-marca-600 text-white' : 'border border-borde text-tinta/80 hover:bg-marca-50'}`}
            >
              {n}
            </button>
          ))}
          <button type="button" className={`${btn} flex items-center gap-1 border border-borde hover:bg-marca-50 disabled:opacity-40`} disabled={pag.pagina === pag.paginas} onClick={() => irA(pag.pagina + 1)}>
            <span className="max-sm:sr-only">Siguiente</span> <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </nav>
      )}
      {!lista.length && <p className="rounded-2xl border border-dashed border-borde p-8 text-center text-sm text-suave">{materia ? `Aún no hay juegos en ${nombreMateria} con esos filtros.` : 'No hay plantillas con ese nombre.'}</p>}

      {ver && <VistaPlantilla tipo={ver} data={data} onCerrar={() => setVer(null)} onUsar={() => (setUsar(ver), setVer(null))} />}
      {usar && (
        <UsarPlantilla
          tipo={usar}
          data={data}
          onCerrar={() => setUsar(null)}
          onListo={(d, destino, guardarYa) => {
            setUsar(null);
            if (guardarYa) return guardar(d); // se queda en Plantillas: el aviso confirma que quedó guardado
            setData(d);
            ir(destino);
          }}
        />
      )}
    </div>
  );
}
