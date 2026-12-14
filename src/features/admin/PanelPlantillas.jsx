// Sección «Plantillas»: catálogo de tipos de actividad. El docente prueba cada una en vivo con un
// ejemplo real y, si le gusta, la agrega a una lección (existente o nueva).
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, RotateCcw, Search, X } from 'lucide-react';
import ActivityRenderer, { esJuegoDe } from '../lesson/ActivityRenderer.jsx';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import { IconoActividad } from '../../ui/componentes/Iconos.jsx';
import { Distintivo } from '../../ui/componentes/Iconos.jsx';
import AjusteAPantalla from '../../ui/componentes/AjusteAPantalla.jsx';
import { PUNTAJE_MAXIMO } from '../../dominio/progreso/puntaje.js';
import { agregarActividad, crearLeccionCon, ejemploDeTipo, leccionesDe, usosPorTipo } from '../../dominio/contenido/plantillas.js';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { paginar } from '../../dominio/comun/utilidades.js';
import { TIPOS } from './formularios.jsx';
import { CATEGORIAS, ICONO_TIPO } from './ui.jsx';
import { BuscadorBarra, Campo, btn, clon, inp, norm, nuevoId, useAcciones } from './compartido.jsx';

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
      <header className="relative flex h-14 shrink-0 sm:h-16 items-center [@media(max-height:520px)]:h-12 gap-1.5 border-b-4 border-marca-600 bg-superficie px-2 sm:px-3">
        <div className="mr-auto flex min-w-0 items-center gap-2.5">
          <Distintivo className="size-10 shrink-0 shadow-md sm:size-12 ring-2 ring-marca-500 [@media(max-height:520px)]:size-9" />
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
            {esJuegoDe(ejemplo.actividad) ? (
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

const POR_PAGINA = 12;

export default function PanelPlantillas({ data, setData, destino }) {
  const { ir } = useAcciones();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('todas');
  const [materia, setMateria] = useState('');
  const [pagina, setPagina] = useState(1);
  const [ver, setVer] = useState(null);
  /** «Usar»: crea el tema con el juego (con ejemplo, 10 puntos) y abre «Crear juegos» para configurarlo todo allí. */
  const usarDirecto = (id) => {
    const def = TIPOS[id];
    if (destino) {
      // Viene de «Agregar juego» dentro de un tema: el juego se agrega a ese tema y se vuelve a él.
      const ejemplo = ejemploDeTipo(data, id, def.nuevo);
      const act = ejemplo ? ejemplo.actividad : clon(def.nuevo);
      act.puntajeMax = PUNTAJE_MAXIMO;
      setData(agregarActividad(data, destino.leccion, act));
      return ir({ grado: destino.grado, materia: destino.materia, leccion: destino.leccion });
    }
    let recordado = {};
    try {
      recordado = JSON.parse(localStorage.getItem(CLAVE_FILTRO) || '{}');
    } catch {
      /* sin filtro recordado */
    }
    const m = data.materias.find((x) => x.id === (materia || recordado.materia)) || data.materias[0];
    const g = data.grados.find((x) => x.id === recordado.grado) || data.grados[0];
    if (!m || !g) return;
    const ejemplo = ejemploDeTipo(data, id, def.nuevo);
    const act = ejemplo ? ejemplo.actividad : clon(def.nuevo);
    act.puntajeMax = PUNTAJE_MAXIMO;
    const r = crearLeccionCon(data, g.id, m, act, { titulo: def.nombre, nuevoId });
    setData(r.data);
    ir({ grado: g.id, materia: m.id, leccion: r.leccionId, abrir: true });
  };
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
      {destino && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-marca-200 bg-marca-50 p-3 text-sm">
          <p className="mr-auto min-w-0 flex-1 basis-60 font-bold text-marca-700">
            Elige el juego que quieres agregar a <span className="font-black">{destino.ruta}</span>. Toca «Usar» en el que prefieras.
          </p>
          <button type="button" className={`${btn} border border-marca-300 bg-white text-marca-700 hover:bg-marca-100`} onClick={() => ir({ grado: destino.grado, materia: destino.materia, leccion: destino.leccion })}>
            Cancelar y volver
          </button>
        </div>
      )}
      {/* Una sola barra: búsqueda + categoría (en celular, una debajo de la otra) */}
      <div className="flex flex-wrap items-center gap-2">
        <BuscadorBarra valor={q} onChange={(v) => (setQ(v), setPagina(1))} placeholder="Buscar plantilla…" />
        <select className={`${inp} w-full sm:w-64`} value={materia} onChange={(e) => cambiarMateria(e.target.value)} aria-label="Asignatura">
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
              <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} onClick={() => usarDirecto(id)}>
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

      {ver && <VistaPlantilla tipo={ver} data={data} onCerrar={() => setVer(null)} onUsar={() => (usarDirecto(ver), setVer(null))} />}
    </div>
  );
}
