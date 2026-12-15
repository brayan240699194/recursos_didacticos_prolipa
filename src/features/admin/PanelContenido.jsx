// Pestaña «Crear juegos»: filtro Grado → Asignatura, árbol de unidades y lecciones,
// y el editor de cada lección con sus actividades.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, ArrowDown, ArrowLeft, ArrowUp, CalendarClock, ChevronRight, Copy, EyeOff, Pencil, Play, Plus, Search, Star, Trash2 } from 'lucide-react';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { estadoHorario, problemasHorario, tieneHorario } from '../../dominio/contenido/horario.js';
import { Campos, TIPOS } from './formularios.jsx';
import { CATEGORIAS, ICONO_TIPO } from './ui.jsx';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import NuevaLeccion from './NuevaLeccion.jsx';
import NuevaUnidad from './NuevaUnidad.jsx';
import PortadaUnidad from '../../ui/componentes/PortadaUnidad.jsx';
import MenuEngrane from '../../ui/componentes/MenuEngrane.jsx';
import PuntajeActividad from './PuntajeActividad.jsx';
import { mostrarToast, ocultarToast } from '../../ui/componentes/Toast.jsx';
import { puntajeMaxDe } from '../../dominio/progreso/puntaje.js';
import { Campo, EtiquetaOculto, btn, clon, inp, mover, norm, nuevoId, useAcciones } from './compartido.jsx';


// ---- Programar cuándo se juega una actividad (desde / hasta) ----
const dos = (n) => String(n).padStart(2, '0');
/** Fecha → texto de <input type="datetime-local"> en la hora de este equipo ("2026-12-10T08:00"). */
const aLocal = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`;
const fechaCorta = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString('es-EC', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** Etiqueta del estado de la programación (en la tarjeta de la actividad). */
function ChipHorario({ act }) {
  if (!tieneHorario(act)) return null;
  const estado = estadoHorario(act, Date.now());
  const [texto, tono] =
    estado === 'pronto'
      ? [`Se abre ${fechaCorta(act.desde)}`, 'bg-amber-100 text-amber-800']
      : estado === 'cerrada'
        ? ['Cerrada (ya pasó la fecha)', 'bg-slate-200 text-slate-700']
        : [act.hasta ? `Abierta hasta ${fechaCorta(act.hasta)}` : 'Abierta', 'bg-emerald-100 text-emerald-800'];
  return (
    <span className={`mt-0.5 inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-bold ${tono}`}>
      <CalendarClock className="size-3 shrink-0" aria-hidden="true" /> {texto}
    </span>
  );
}

const finDelDia = (d) => {
  const f = new Date(d);
  f.setHours(23, 59, 0, 0);
  return f;
};
/** Opciones rápidas: un toque y listo. «Elegir fechas» muestra los campos de fecha y hora. */
const OPCIONES_HORARIO = [
  { id: 'siempre', nombre: 'Siempre' },
  { id: 'hoy', nombre: 'Solo hoy', fechas: () => [new Date(), finDelDia(new Date())] },
  {
    id: 'manana',
    nombre: 'Mañana',
    fechas: () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0, 0, 0);
      return [d, finDelDia(d)];
    },
  },
  { id: 'semana', nombre: '7 días', fechas: () => [new Date(), finDelDia(Date.now() + 6 * 864e5)] },
  { id: 'elegir', nombre: 'Elegir fechas' },
];

/** Un campo «Desde» o «Hasta»: fecha y hora por separado (más fácil en el celular). */
function FechaHora({ etiqueta, valor, horaPorDefecto, onChange }) {
  const [fecha = '', hora = ''] = (valor || '').split('T');
  const poner = (f, h) => onChange(f ? `${f}T${h || horaPorDefecto}` : '');
  return (
    <div>
      <span className="text-xs font-bold text-suave">{etiqueta}</span>
      <div className="mt-1 grid max-w-md grid-cols-2 gap-1.5">
        <input type="date" aria-label={`${etiqueta}: fecha`} className={inp} value={fecha} onChange={(e) => poner(e.target.value, hora)} />
        <input type="time" aria-label={`${etiqueta}: hora`} className={inp} value={hora} onChange={(e) => poner(fecha || aLocal(new Date()).slice(0, 10), e.target.value)} />
      </div>
    </div>
  );
}

/** Cuándo pueden jugarlo: «Siempre» por defecto, opciones rápidas o fechas a elección. */
function ProgramarActividad({ act, onChange }) {
  const [modo, setModo] = useState(tieneHorario(act) ? 'elegir' : 'siempre');
  const poner = (desde, hasta) => {
    const o = { ...act, desde, hasta };
    for (const k of ['desde', 'hasta']) if (!o[k]) delete o[k];
    onChange(o);
  };
  const elegir = (op) => {
    setModo(op.id);
    if (op.id === 'siempre') poner('', '');
    else if (op.fechas) {
      const [d, h] = op.fechas();
      poner(aLocal(d), aLocal(h));
    }
  };
  const problemas = problemasHorario(act);
  const resumen = !tieneHorario(act)
    ? 'Los estudiantes lo ven siempre'
    : `Lo verán ${act.desde ? `desde el ${fechaCorta(act.desde)}` : 'desde ya'}${act.hasta ? ` hasta el ${fechaCorta(act.hasta)}` : ', sin fecha de cierre'}`;
  return (
    <div className="rounded-xl border border-borde p-3">
      <p className="flex items-center gap-1.5 text-sm font-bold">
        <CalendarClock className="size-4 text-marca-600" aria-hidden="true" /> ¿Cuándo pueden jugarlo?
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cuándo pueden jugarlo">
        {OPCIONES_HORARIO.map((op) => (
          <button
            key={op.id}
            type="button"
            role="radio"
            aria-checked={modo === op.id}
            onClick={() => elegir(op)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${modo === op.id ? 'bg-marca-600 text-white' : 'border border-borde text-suave hover:bg-marca-50'}`}
          >
            {op.nombre}
          </button>
        ))}
      </div>
      {modo === 'elegir' && (
        <div className="mt-3 space-y-2">
          <FechaHora etiqueta="Desde" valor={act.desde} horaPorDefecto="00:00" onChange={(v) => poner(v, act.hasta)} />
          <FechaHora etiqueta="Hasta" valor={act.hasta} horaPorDefecto="23:59" onChange={(v) => poner(act.desde, v)} />
        </div>
      )}
      <p className={`mt-2 text-xs ${problemas.length ? 'font-bold text-rose-600' : 'text-suave'}`}>
        {problemas.length ? `Revisa: ${problemas.join('; ')}.` : resumen}
      </p>
    </div>
  );
}

function EditorActividad({ act, onChange, onBorrar, onMover, onVista, onDuplicar, n, todas, abrir = false }) {
  const def = TIPOS[act.tipo];
  const [abierta, setAbierta] = useState(abrir);
  const [pestana, setPestana] = useState('contenido');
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
  const puntos = puntajeMaxDe(act);
  const pestanas = [
    { id: 'contenido', nombre: 'Contenido', Icono: Pencil },
    { id: 'puntos', nombre: 'Nota', Icono: Star, nota: String(puntos).replace('.', ',') },
    { id: 'horario', nombre: 'Horario', Icono: CalendarClock, nota: tieneHorario(act) ? 'programado' : '' },
  ];
  return (
    <div className="group rounded-xl border border-borde bg-superficie p-3">
      <div className="flex flex-wrap items-center gap-1">
        <button type="button" aria-expanded={abierta} className="flex min-w-0 flex-1 items-center gap-2.5 text-left max-sm:basis-full" onClick={() => { setAbierta(!abierta); if (!def && !abierta) abrirJson(); }}>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-marca-50 text-lg" aria-hidden="true">{ICONO_TIPO[act.tipo] || '🎮'}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-black">{n + 1}. {def?.nombre || act.tipo}</span>
            <span className="block truncate text-xs text-suave">{resumen || 'Sin título todavía'}</span>
            <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
              ★ Nota máxima: {String(puntos).replace('.', ',')}
            </span>
            <ChipHorario act={act} />
          </span>
        </button>
        <button type="button" className="shrink-0 rounded-lg bg-marca-50 px-2.5 py-1.5 text-xs font-bold text-marca-700 hover:bg-marca-100" onClick={() => { setAbierta(!abierta); if (!def && !abierta) abrirJson(); }}>{abierta ? 'Cerrar' : 'Editar'}</button>
        <button type="button" aria-label="Probar este juego como estudiante" className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-suave hover:bg-marca-50" onClick={onVista}><Play className="size-3.5 fill-current" aria-hidden="true" /><span className="max-sm:sr-only">Probar</span></button>
        <span className="flex items-center gap-0.5 transition max-sm:ml-auto md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
        <button type="button" aria-label="Duplicar actividad" title="Duplicar" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" onClick={onDuplicar}><Copy className="size-4" /></button>
        <button type="button" aria-label="Subir" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" onClick={() => onMover(-1)}><ArrowUp className="size-4" /></button>
        <button type="button" aria-label="Bajar" className="rounded-lg p-1.5 text-suave hover:bg-marca-50" onClick={() => onMover(1)}><ArrowDown className="size-4" /></button>
        <button type="button" aria-label="Borrar actividad" className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50" onClick={onBorrar}><Trash2 className="size-4" /></button>
        </span>
      </div>
      {abierta && (
        <div className="mt-3 border-t border-borde pt-3">
          <div role="tablist" aria-label="Ajustes del juego" className="mb-3 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
            {pestanas.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={pestana === p.id}
                onClick={() => setPestana(p.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold whitespace-nowrap transition ${pestana === p.id ? 'bg-white text-marca-700 shadow-sm' : 'text-suave hover:text-tinta'}`}
              >
                <p.Icono className="size-3.5" aria-hidden="true" />
                {p.nombre}
                {p.nota && <span className="rounded-full bg-marca-50 px-1.5 text-[10px] text-marca-700">{p.nota}</span>}
              </button>
            ))}
          </div>
          {pestana === 'contenido' && (
            <div className="space-y-3">
              {def?.ayuda && (
                <details className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-suave">
                  <summary className="cursor-pointer font-bold">¿Cómo funciona este juego?</summary>
                  <p className="mt-1.5">{def.ayuda}</p>
                </details>
              )}
              {def && <Campos campos={def.campos} obj={act} onChange={onChange} />}
              {json && (
                <>
                  <textarea className={`${inp} h-[40vh] min-h-64 font-mono text-xs`} spellCheck={false} value={txt} onChange={(e) => aplicar(e.target.value)} />
                  {err && <p className="text-xs text-rose-600">JSON inválido: {err}</p>}
                </>
              )}
            </div>
          )}
          {pestana === 'puntos' && <PuntajeActividad act={act} onChange={onChange} />}
          {pestana === 'horario' && <ProgramarActividad act={act} onChange={onChange} />}
        </div>
      )}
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

/** Engrane de una tarjeta (unidad, tema o juego): «Editar», las `extras` y «Eliminar», con el componente común. */
function MenuUnidad({ nombre, editando, onEditar, onEliminar, de = 'la unidad', extras = [] }) {
  return (
    <MenuEngrane
      etiqueta={`Opciones de ${de} ${nombre}`}
      activo={editando}
      opciones={[
        { texto: 'Editar', Icono: Pencil, onClick: onEditar },
        ...extras,
        { texto: 'Eliminar', Icono: Trash2, onClick: onEliminar, peligro: true },
      ]}
    />
  );
}

/** Un paso de la ruta superior: enlace que lleva a ese nivel; el último (donde estás) va en negrita y no es enlace. */
function Miga({ icono, texto, actual = false, onClick }) {
  if (actual) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 px-1 py-1 text-sm font-black text-tinta" aria-current="page">
        <span aria-hidden="true">{icono}</span><span className="truncate">{texto}</span>
      </span>
    );
  }
  return (
    <button type="button" className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-1 py-1 text-sm font-semibold text-suave transition hover:bg-marca-50 hover:text-marca-700" onClick={onClick} title={`Ir a ${texto}`}>
      <span aria-hidden="true">{icono}</span><span className="truncate">{texto}</span>
    </button>
  );
}

// Color de la cabecera de cada tarjeta de recurso, según su categoría.
const DEGRADADO_CATEGORIA = {
  preguntas: ['#2563eb', '#1e3a8a'], ejercicios: ['#10b981', '#065f46'], explorar: ['#f59e0b', '#b45309'], voz: ['#14b8a6', '#115e59'],
  accion: ['#f97316', '#9a3412'], apps: ['#6366f1', '#3730a3'], sensores: ['#06b6d4', '#155e75'], camara: ['#f43f5e', '#9f1239'], robot: ['#8b5cf6', '#5b21b6'],
};
const categoriaDe = (tipo) => CATEGORIAS.find((c) => c.tipos.includes(tipo)) || { id: 'otros', nombre: 'Otros', icono: '🎲' };

/** Tarjeta de un recurso (juego o actividad) de un tema. */
function TarjetaRecurso({ act, n, menu, onJugar, onEditar }) {
  const cat = categoriaDe(act.tipo);
  const [c1, c2] = DEGRADADO_CATEGORIA[cat.id] || ['#64748b', '#334155'];
  const def = TIPOS[act.tipo];
  return (
    <article className="relative rounded-2xl border border-borde bg-white shadow-tarjeta" role="listitem">
      <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-t-2xl" style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }} aria-hidden="true">
        <span className="absolute -top-6 -left-6 size-24 rounded-full bg-white/15" />
        <span className="absolute -right-4 -bottom-8 size-32 rounded-full bg-white/10" />
        <span className="relative text-5xl drop-shadow-md">{ICONO_TIPO[act.tipo] || cat.icono}</span>
      </div>
      {/* Menú de opciones (⋮), flotando sobre la ilustración */}
      <div className="absolute top-2 right-2">{menu}</div>
      <div className="p-2.5">
        <p className="text-[10px] font-black tracking-wide text-suave uppercase">{cat.nombre}</p>
        <h4 className="mt-1 line-clamp-2 min-h-9 font-display text-sm leading-tight font-black">{n}. {act.titulo || act.instruccion || def?.nombre || act.tipo}</h4>
        <p className="mt-1 min-w-0 truncate text-[11px] font-bold text-suave">{def?.nombre || act.tipo} · nota {String(puntajeMaxDe(act)).replace('.', ',')}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-marca-200 bg-marca-50 px-2 text-sm font-bold text-marca-700 transition hover:bg-marca-100" onClick={onEditar} title="Editar este juego">
            <Pencil className="size-3.5" aria-hidden="true" />Editar
          </button>
          <button type="button" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-borde bg-slate-50 px-2 text-sm font-bold text-tinta transition hover:bg-slate-100" onClick={onJugar} title="Jugar este juego como estudiante">
            <Play className="size-3.5" aria-hidden="true" />Jugar
          </button>
        </div>
      </div>
    </article>
  );
}

// Color de la tarjeta de cada grado, según su etapa: elemental, media, superior y bachillerato.
const ETAPAS = ['Elemental', 'Media', 'Superior', 'BGU'];
const etapaDe = (g) => (g.numero <= 4 ? 0 : g.numero <= 7 ? 1 : g.numero <= 10 ? 2 : 3);
const COLOR_ETAPA = [['#2563eb', '#1e3a8a'], ['#10b981', '#065f46'], ['#f59e0b', '#b45309'], ['#8b5cf6', '#5b21b6']];

export default function PanelContenido({ data, setData, inicial }) {
  useAyudaOrden();
  const { pedir, vista, ir } = useAcciones();
  // Filtro jerárquico obligatorio: Grado → Asignatura. Empieza vacío (solo se rellena si llega un destino, p. ej. desde «Usar»).
  const [gradoId, setGradoId] = useState(() => (data.grados.some((x) => x.id === inicial?.grado) ? inicial.grado : ''));
  const [materiaId, setMateriaId] = useState(() => (data.materias.some((x) => x.id === inicial?.materia) ? inicial.materia : ''));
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
  const [uAbierta, setUAbierta] = useState(sel?.u ?? null); // unidad cuyo detalle (temas y juegos) se ve debajo de las tarjetas
  const [slotBuscador, setSlotBuscador] = useState(null); // hueco del buscador en la barra superior del panel
  const [slotFiltros, setSlotFiltros] = useState(null);
  const [slotAccion, setSlotAccion] = useState(null);
  const [slotRuta, setSlotRuta] = useState(null);
  useEffect(() => {
    setSlotBuscador(document.getElementById('slot-buscador'));
    setSlotFiltros(document.getElementById('slot-filtros'));
    setSlotAccion(document.getElementById('slot-accion'));
    setSlotRuta(document.getElementById('slot-ruta'));
  }, []);
  const [rutaMovil, setRutaMovil] = useState(false); // desplegable con la ruta completa (celular)
  const [etapa, setEtapa] = useState(-1); // filtro de grados por etapa: -1 todos, 0 elemental, 1 media, 2 superior, 3 bachillerato
  const [filtroRec, setFiltroRec] = useState('todos'); // categoría de recursos del tema abierto
  const [editA, setEditA] = useState(null); // índice del recurso que se edita en su ventana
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
  const guardarUnidad = (ui, { titulo, portada, descripcion, icono }) => {
    setUnidad(ui, (x) => {
      const o = { ...x, titulo, descripcion, icono };
      if (portada) o.portada = portada;
      else delete o.portada;
      return o;
    });
    setEditU(null);
  };
  const guardarTema = ({ u, l }, { titulo, portada, icono, xp, monedas }) => {
    setUnidad(u, (x) => ({
      ...x,
      lecciones: x.lecciones.map((y, i) => {
        if (i !== l) return y;
        const o = { ...y, titulo, icono: icono || y.icono, xp, monedas };
        if (portada) o.portada = portada;
        else delete o.portada;
        return o;
      }),
    }));
    setEditL(null);
  };
  const borrarTema = (u, ui, l, li) =>
    pedir({
      titulo: '¿Eliminar este tema?',
      texto: `Se borrará «${l.titulo}» con sus ${l.actividades?.length || 0} juegos.`,
      boton: 'Eliminar tema',
      onSi: () => {
        setUnidad(ui, (x) => ({ ...x, lecciones: x.lecciones.filter((_, i) => i !== li) }));
        setSel(null);
      },
    });
  const borrarUnidad = (u, ui) =>
    pedir({
      titulo: '¿Eliminar la unidad?',
      texto: `Se borrará «${u.titulo}» y sus ${u.lecciones.length} temas (de todas las asignaturas). El progreso de estudiantes en ellos se pierde. Si solo quieres que no se vea, usa el ojo para ocultarla.`,
      boton: 'Eliminar unidad',
      onSi: () => {
        actualizarGrado((g) => ({ ...g, unidades: g.unidades.filter((_, i) => i !== ui) }));
        setSel(null);
      },
    });
  const [nuevaUnidad, setNuevaUnidad] = useState(false); // ventana «Nueva unidad»
  const [editU, setEditU] = useState(null); // índice de la unidad que se edita en su ventana
  const [editL, setEditL] = useState(null); // { u, l } del tema que se edita en su ventana
  const addUnidad = () => setNuevaUnidad(true);
  const crearUnidad = ({ titulo, portada, gradoId: gid, materiaId: mid }) => {
    const m = data.materias.find((x) => x.id === mid);
    const nueva = { id: nuevoId(`${gid}-u`), titulo, descripcion: '', icono: m?.icono || '📘', materia: mid, ...(portada ? { portada } : {}), lecciones: [] };
    setData({ ...data, grados: data.grados.map((g) => (g.id === gid ? { ...g, unidades: [...g.unidades, nueva] } : g)) });
    // Se muestra el grado y la asignatura donde quedó la unidad.
    setGradoId(gid);
    setMateriaId(mid);
    setSel(null);
    setUAbierta(null);
    setNuevaUnidad(false);
  };
  const [nuevaEn, setNuevaEn] = useState(undefined); // índice de unidad, null = automática, undefined = cerrado
  const addLeccion = (u) => listo && setNuevaEn(u ?? null);
  const crearLeccion = ({ titulo, portada }) => {
    if (nuevaEn == null) return setNuevaEn(undefined);
    // Integridad: el tema nace con la asignatura filtrada (nunca con una por defecto). Los juegos se agregan dentro del tema.
    const un = grado.unidades[nuevaEn];
    const l = { id: nuevoId(`${un.id}-l`), titulo, icono: materia.icono || '⭐', modulo: materia.id, xp: 20, monedas: 5, ...(portada ? { portada } : {}), actividades: [] };
    setUnidad(nuevaEn, (x) => ({ ...x, lecciones: [...x.lecciones, l] }));
    setUAbierta(nuevaEn);
    setSel({ u: nuevaEn, l: un.lecciones.length });
    setNuevaEn(undefined);
  };
  const unidadAct = listo && uAbierta != null ? grado.unidades[uAbierta] : null;
  // 0 grados · 1 asignaturas · 2 unidades · 3 temas · 4 recursos
  const nivel = !grado ? 0 : !materia ? 1 : unidadAct && leccion && sel?.u === uAbierta ? 4 : unidadAct ? 3 : 2;
  const irUnidades = () => { setUAbierta(null); setSel(null); setBusca(''); };
  const irTemas = (ui) => { setUAbierta(ui); setSel(null); setBusca(''); setFiltroRec('todos'); };
  const irRecursos = (ui, li) => { setUAbierta(ui); setSel({ u: ui, l: li }); setBusca(''); setFiltroRec('todos'); };
  const acts = leccion?.actividades || [];
  const setActs = (nuevas) => setUnidad(sel.u, (x) => ({ ...x, lecciones: x.lecciones.map((y, i) => (i === sel.l ? { ...y, actividades: nuevas } : y)) }));
  // «Agregar juego» lleva a Plantillas con el libro, la unidad y el tema de origen.
  const agregarJuego = () => ir({ tab: 'plantillas', destino: { grado: gradoId, materia: materiaId, leccion: leccion.id, ruta: `${grado.nombre} · ${materia.nombre} · ${unidadAct.titulo} · ${leccion.titulo}` } });
  const borrarRecurso = (i) =>
    pedir({ titulo: '¿Eliminar este juego?', texto: 'Se quitará del tema. Podrás deshacerlo con «Descartar» si aún no has guardado.', boton: 'Eliminar juego', onSi: () => { setActs(acts.filter((_, j) => j !== i)); setEditA(null); } });
  const conCat = acts.map((a, i) => ({ a, i, cat: categoriaDe(a.tipo) }));
  const catsPresentes = CATEGORIAS.filter((c) => conCat.some((x) => x.cat.id === c.id));
  const recursos = conCat.filter((x) => (filtroRec === 'todos' || x.cat.id === filtroRec) && (!q || norm(`${x.a.titulo || ''} ${x.a.instruccion || ''} ${TIPOS[x.a.tipo]?.nombre || x.a.tipo}`).includes(q)));
  const pill = (activo) => `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-bold transition ${activo ? 'bg-marca-600 text-white' : 'bg-slate-100 text-tinta hover:bg-slate-200'}`;
  const botonDerecha = nivel < 2 ? null : nivel === 2 ? { texto: 'Agregar unidad', fn: addUnidad } : nivel === 3 ? { texto: 'Agregar tema', fn: () => addLeccion(uAbierta) } : { texto: 'Agregar juego', fn: agregarJuego };
  const placeholder = ['Buscar grado…', 'Buscar asignatura…', 'Buscar unidad…', 'Buscar tema…', 'Buscar juego…'][nivel];
  const volver = () => (nivel === 4 ? irTemas(uAbierta) : nivel === 3 ? irUnidades() : nivel === 2 ? (setMateriaId(''), irUnidades()) : (setGradoId(''), irUnidades()));
  const pillsEtapa = (
    <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Filtrar grados por etapa">
      {[{ i: -1, n: 'Todos' }, ...ETAPAS.map((n, i) => ({ i, n }))].map(({ i, n }) => (
        <button key={n} type="button" role="tab" aria-selected={etapa === i} onClick={() => setEtapa(i)} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold whitespace-nowrap transition ${etapa === i ? 'border-marca-600 bg-marca-600 text-white' : 'border-slate-200 bg-slate-50 text-tinta hover:bg-slate-100'}`}>
          {i >= 0 && <span className="size-2 rounded-full" style={{ background: COLOR_ETAPA[i][0] }} aria-hidden="true" />}
          {n}
        </button>
      ))}
    </div>
  );
  const buscador = (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
      <input className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 py-1 pr-3 pl-9 text-sm text-tinta outline-none placeholder:text-suave focus:border-marca-400 focus:bg-white focus:ring-2 focus:ring-marca-200" type="search" placeholder={placeholder} value={busca} onChange={(e) => setBusca(e.target.value)} aria-label={placeholder} />
    </div>
  );
  return (
    <div className="space-y-4">
      {slotBuscador && createPortal(buscador, slotBuscador)}
      {slotFiltros && nivel === 0 && createPortal(pillsEtapa, slotFiltros)}
      {slotAccion && botonDerecha && createPortal(
        <div className="flex items-center gap-2">
          <button type="button" title={botonDerecha.texto} aria-label={botonDerecha.texto} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-marca-600 px-4 text-sm font-bold whitespace-nowrap text-white hover:bg-marca-700 max-sm:w-9 max-sm:px-0" onClick={botonDerecha.fn}>
            <Plus className="size-4" aria-hidden="true" /><span className="max-sm:sr-only">{botonDerecha.texto}</span>
          </button>
        </div>,
        slotAccion,
      )}
      {/* ---------- Barra de navegación: ruta con desplegables (Grado › Asignatura › Unidad › Tema) ---------- */}
      {nivel > 0 && slotRuta && createPortal(
        <nav className="flex min-w-0 items-center gap-x-0.5 overflow-hidden" aria-label="Ruta">
          <span className="mr-2 hidden h-5 w-px shrink-0 bg-borde sm:block" aria-hidden="true" />
          <button type="button" className="mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-suave transition hover:bg-marca-50 hover:text-marca-700" aria-label={['', 'Volver a grados', 'Volver a asignaturas', 'Volver a unidades', 'Volver a temas'][nivel]} title={['', 'Volver a grados', 'Volver a asignaturas', 'Volver a unidades', 'Volver a temas'][nivel]} onClick={volver}>
            <ArrowLeft className="size-4" aria-hidden="true" />
          </button>
          <div className="hidden min-w-0 items-center gap-x-0.5 sm:flex">
            <Miga icono="🎓" texto={grado.nombre} actual={nivel === 1} onClick={() => { setMateriaId(''); irUnidades(); }} />
            {materia && (
              <>
                <ChevronRight className="size-4 shrink-0 text-suave/60" aria-hidden="true" />
                <Miga icono={materia.icono} texto={materia.nombre} actual={nivel === 2} onClick={irUnidades} />
              </>
            )}
            {nivel >= 3 && (
              <>
                <ChevronRight className="size-4 shrink-0 text-suave/60" aria-hidden="true" />
                <Miga icono="📁" texto={unidadAct.titulo} actual={nivel === 3} onClick={() => irTemas(uAbierta)} />
              </>
            )}
            {nivel === 4 && (
              <>
                <ChevronRight className="size-4 shrink-0 text-suave/60" aria-hidden="true" />
                <Miga icono={leccion.icono || '📄'} texto={leccion.titulo} actual />
              </>
            )}
          </div>
          <div className="relative min-w-0 sm:hidden">
            <button type="button" className="flex min-w-0 max-w-full items-center gap-1 rounded-md px-1 py-1 text-sm font-black text-tinta" aria-expanded={rutaMovil} onClick={() => setRutaMovil(!rutaMovil)}>
              <span className="min-w-0 truncate">{[grado.nombre, materia?.nombre, unidadAct?.titulo, leccion?.titulo][nivel - 1]}</span>
              <ChevronRight className={`size-4 shrink-0 text-suave transition ${rutaMovil ? '-rotate-90' : 'rotate-90'}`} aria-hidden="true" />
            </button>
            {rutaMovil && (
              <>
                <button type="button" className="fixed inset-0 z-40 cursor-default" aria-label="Cerrar" tabIndex={-1} onClick={() => setRutaMovil(false)} />
                <div className="fixed top-14 right-3 left-3 z-50 space-y-0.5 rounded-xl border border-borde bg-superficie p-2 shadow-elevada">
                  <p className="px-2 pb-1 text-[11px] font-black tracking-wider text-suave uppercase">Ir a</p>
                  {[
                    { t: `🎓 ${grado.nombre}`, ok: true, f: () => { setMateriaId(''); irUnidades(); } },
                    { t: materia && `${materia.icono} ${materia.nombre}`, ok: nivel >= 2, f: irUnidades },
                    { t: unidadAct && `📁 ${unidadAct.titulo}`, ok: nivel >= 3, f: () => irTemas(uAbierta) },
                    { t: leccion && `${leccion.icono || '📄'} ${leccion.titulo}`, ok: nivel >= 4, f: () => {} },
                  ].filter((x) => x.t && x.ok).map((x, i, arr) => (
                    <button key={x.t} type="button" disabled={i === arr.length - 1} className="block w-full truncate rounded-lg px-3 py-2.5 text-left text-sm font-bold hover:bg-marca-50 disabled:bg-marca-50 disabled:text-marca-700" onClick={() => { setRutaMovil(false); x.f(); }}>
                      {x.t}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </nav>,
        slotRuta,
      )}

      {(
        <div className="space-y-4">
          {nivel === 2 && (!esVisible(grado) || !esVisible(materia)) && (
            <p className="flex gap-2 rounded-xl bg-slate-100 p-3 text-xs font-bold text-suave">
              <EyeOff className="size-4 shrink-0" aria-hidden="true" />
              {!esVisible(grado) ? `El grado «${grado.nombre}» está oculto` : `La asignatura «${materia.nombre}» está oculta`}: los estudiantes no ven este contenido.
            </p>
          )}
          {/* Herramientas: volver, filtros por tipo (nivel 3) y buscador */}
          {nivel === 4 && (
              <div className="flex flex-nowrap gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Tipo de juego">
                <button type="button" role="tab" aria-selected={filtroRec === 'todos'} className={pill(filtroRec === 'todos')} onClick={() => setFiltroRec('todos')}>Todos ({acts.length})</button>
                {catsPresentes.map((c) => (
                  <button key={c.id} type="button" role="tab" aria-selected={filtroRec === c.id} className={pill(filtroRec === c.id)} onClick={() => setFiltroRec(c.id)}>
                    <span aria-hidden="true">{c.icono}</span>{c.nombre} ({conCat.filter((x) => x.cat.id === c.id).length})
                  </button>
                ))}
              </div>
          )}

          {nivel === 0 && <div className="md:hidden">{pillsEtapa}</div>}
          {/* ---------- Nivel 0: grados ---------- */}
          {nivel === 0 && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5" role="list" aria-label="Grados">
              {data.grados.filter((g) => (etapa < 0 || etapaDe(g) === etapa) && (!q || norm(g.nombre).includes(q))).map((g) => {
                const temas = g.unidades.reduce((n, u) => n + u.lecciones.length, 0);
                const [c1, c2] = COLOR_ETAPA[etapaDe(g)];
                return (
                  <article key={g.id} role="listitem" className="relative rounded-2xl border border-borde bg-white shadow-tarjeta transition hover:border-marca-300">
                    <button type="button" aria-label={`Abrir ${g.nombre}`} className={`relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-t-2xl ${esVisible(g) ? '' : 'opacity-50'}`} style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }} onClick={() => { setGradoId(g.id); setMateriaId(''); irUnidades(); }}>
                      <span className="absolute -top-6 -left-6 size-24 rounded-full bg-white/15" aria-hidden="true" />
                      <span className="absolute -right-4 -bottom-8 size-32 rounded-full bg-white/10" aria-hidden="true" />
                      <span className="relative font-display text-5xl font-black text-white drop-shadow-md">{g.numero <= 10 ? g.numero : `BGU ${g.numero - 10}`}<span className="text-2xl">{g.numero <= 10 ? '.º' : ''}</span></span>
                    </button>
                    <div className="space-y-1 p-2.5">
                      <h3 className="font-display text-sm leading-tight font-black">{g.nombre}</h3>
                      <p className="text-[11px] font-bold text-suave">{g.unidades.length} {g.unidades.length === 1 ? 'unidad' : 'unidades'} · {temas} {temas === 1 ? 'tema' : 'temas'}{esVisible(g) ? '' : ' · oculto'}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* ---------- Nivel 1: asignaturas del grado ---------- */}
          {nivel === 1 && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5" role="list" aria-label="Asignaturas">
              {data.materias.filter((m) => !q || norm(m.nombre).includes(q)).map((m) => (
                <article key={m.id} role="listitem" className="relative rounded-2xl border border-borde bg-white shadow-tarjeta transition hover:border-marca-300">
                  <button type="button" aria-label={`Abrir ${m.nombre}`} className={`block w-full overflow-hidden rounded-t-2xl text-left ${esVisible(m) ? '' : 'opacity-50'}`} onClick={() => { setMateriaId(m.id); irUnidades(); }}>
                    <PortadaUnidad unidad={{ icono: m.icono }} materia={m} />
                  </button>
                  <div className="space-y-1 p-2.5">
                    <h3 className="line-clamp-2 min-h-9 font-display text-sm leading-tight font-black">{m.nombre}</h3>
                    <p className="text-[11px] font-bold text-suave">{cuenta(m.id)} {cuenta(m.id) === 1 ? 'tema' : 'temas'}{esVisible(m) ? '' : ' · oculta'}</p>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* ---------- Nivel 2: unidades ---------- */}
          {nivel === 2 && !arbol.length && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-borde bg-white px-6 py-12 text-center">
              <h2 className="font-display text-lg font-black">Todavía no hay unidades de {materia.nombre} en {grado.nombre}</h2>
              <p className="max-w-md text-sm text-suave">Una unidad agrupa temas, y cada tema reúne juegos. Empieza creando la primera unidad.</p>
              <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} onClick={addUnidad}>
                <Plus className="size-4" aria-hidden="true" />Agregar unidad
              </button>
            </div>
          )}
          {nivel === 2 && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5" role="list" aria-label="Unidades">
              {arbol.map(({ u, ui, lecs }) => {
                if (q && !norm(u.titulo).includes(q) && !lecs.some(({ l }) => norm(`${l.titulo} ${l.id}`).includes(q))) return null;
                const oculta = !esVisible(u);
                const juegos = lecs.reduce((n, { l }) => n + (l.actividades?.length || 0), 0);
                return (
                  <article key={u.id} role="listitem" className="relative rounded-2xl border border-borde bg-white shadow-tarjeta transition hover:border-marca-300">
                    <button type="button" aria-label={`Abrir ${u.titulo}`} className={`relative block w-full overflow-hidden rounded-t-2xl text-left ${oculta ? 'opacity-50' : ''}`} onClick={() => irTemas(ui)}>
                      <PortadaUnidad unidad={u} materia={materia} />
                      {oculta && <span className="absolute top-2 left-2"><EtiquetaOculto /></span>}
                    </button>
                    <div className="space-y-1.5 p-2.5">
                      <h3 className={`line-clamp-2 min-h-9 font-display text-sm leading-tight font-black ${oculta ? 'text-suave' : ''}`}>
                        {!/^unidad\s/i.test(u.titulo) && <span className="mr-1.5 text-[10px] font-black tracking-wide text-suave uppercase">Unidad</span>}{u.titulo}
                      </h3>
                      <div className="flex items-center gap-1">
                        <span className="mr-auto text-[11px] font-bold text-suave">{lecs.length} {lecs.length === 1 ? 'tema' : 'temas'} · {juegos} {juegos === 1 ? 'juego' : 'juegos'}</span>
                        <MenuUnidad nombre={u.titulo} editando={editU === ui} onEditar={() => setEditU(ui)} onEliminar={() => borrarUnidad(u, ui)} />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* ---------- Nivel 2: temas de la unidad ---------- */}
          {nivel === 3 && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5" role="list" aria-label="Temas">
              {arbol.find((x) => x.ui === uAbierta)?.lecs
                .filter(({ l }) => !q || norm(`${l.titulo} ${l.id}`).includes(q))
                .map(({ l, li }) => {
                  const nJuegos = l.actividades?.length || 0;
                  return (
                    <article key={l.id} role="listitem" className="relative rounded-2xl border border-borde bg-white shadow-tarjeta transition hover:border-marca-300">
                      <button type="button" aria-label={`Abrir ${l.titulo}`} className="relative block w-full overflow-hidden rounded-t-2xl text-left" onClick={() => irRecursos(uAbierta, li)}>
                        <PortadaUnidad unidad={l} materia={materia} />
                      </button>
                      <div className="space-y-1.5 p-2.5">
                        <h4 className="line-clamp-2 min-h-9 font-display text-sm leading-tight font-black">
                          {!/^tema\s/i.test(l.titulo) && <span className="mr-1.5 text-[10px] font-black tracking-wide text-suave uppercase">Tema</span>}{l.titulo}
                        </h4>
                        <div className="flex items-center gap-1">
                          <span className="mr-auto text-[11px] font-bold text-suave">{nJuegos} {nJuegos === 1 ? 'juego' : 'juegos'}</span>
                          <MenuUnidad
                            de="el tema"
                            nombre={l.titulo}
                            editando={editL?.u === uAbierta && editL?.l === li}
                            onEditar={() => setEditL({ u: uAbierta, l: li })}
                            onEliminar={() => borrarTema(unidadAct, uAbierta, l, li)}
                            extras={[
                              { texto: 'Duplicar', Icono: Copy, onClick: () => setUnidad(uAbierta, (x) => ({ ...x, lecciones: [...x.lecciones.slice(0, li + 1), { ...clon(l), id: nuevoId(`${unidadAct.id}-l`), titulo: `${l.titulo} (copia)` }, ...x.lecciones.slice(li + 1)] })) },
                            ]}
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              {!unidadAct.lecciones.some((l) => l.modulo === materiaId) && (
                <button type="button" className="flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-marca-300 p-3 text-sm font-bold text-marca-700 hover:bg-marca-50" onClick={() => addLeccion(uAbierta)}>
                  <Plus className="size-6" aria-hidden="true" />Agregar tema
                </button>
              )}
            </div>
          )}

          {/* ---------- Nivel 3: recursos del tema ---------- */}
          {nivel === 4 && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5" role="list" aria-label="Juegos">
              {recursos.map(({ a, i }) => (
                <TarjetaRecurso
                  key={`${leccion.id}-${i}`}
                  act={a}
                  n={i + 1}
                  onEditar={() => setEditA(i)}
                  onJugar={() => vista(leccion.id, i)}
                  menu={
                    <MenuEngrane
                      etiqueta={`Más opciones de ${a.titulo || TIPOS[a.tipo]?.nombre || a.tipo}`}
                      Icono={MoreVertical}
                      sobreImagen
                      ancho={160}
                      opciones={[
                        { texto: 'Duplicar', Icono: Copy, onClick: () => setActs([...acts.slice(0, i + 1), clon(a), ...acts.slice(i + 1)]) },
                        { texto: 'Eliminar', Icono: Trash2, onClick: () => borrarRecurso(i), peligro: true },
                      ]}
                    />
                  }
                />
              ))}
              {!acts.length && (
                <button type="button" className="flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-marca-300 p-3 text-sm font-bold text-marca-700 hover:bg-marca-50" onClick={agregarJuego}>
                  <Plus className="size-6" aria-hidden="true" />Agregar juego
                </button>
              )}
            </div>
          )}
          {nivel === 4 && acts.length > 0 && !recursos.length && <p className="text-center text-sm text-suave">No hay juegos con ese filtro o búsqueda.</p>}
          {nivel === 4 && acts.length > 0 && <p className="text-xs text-suave">Edita o juega cada juego con sus botones; en ⋮ puedes duplicarlo o eliminarlo. Los cambios se guardan solos.</p>}
        </div>
      )}

      {nivel === 4 && editA != null && acts[editA] && (
        <Modal abierto onCerrar={() => setEditA(null)} titulo="Editar juego" ancho="max-w-3xl">
          <EditorActividad
            key={`${leccion.id}-${editA}`}
            n={editA}
            abrir
            act={acts[editA]}
            onVista={() => vista(leccion.id, editA)}
            onChange={(o) => setActs(acts.map((x, j) => (j === editA ? o : x)))}
            onBorrar={() => borrarRecurso(editA)}
            onMover={(d) => { setActs(mover(acts, editA, d)); setEditA(null); }}
            onDuplicar={() => { setActs([...acts.slice(0, editA + 1), clon(acts[editA]), ...acts.slice(editA + 1)]); setEditA(null); }}
          />
        </Modal>
      )}
      {editU != null && grado?.unidades[editU] && <NuevaUnidad data={data} gradoId={gradoId} materiaId={materiaId} unidad={grado.unidades[editU]} onCrear={(v) => guardarUnidad(editU, v)} onCerrar={() => setEditU(null)} />}
      {editL && listo && grado.unidades[editL.u]?.lecciones[editL.l] && <NuevaLeccion materia={materia} destino={grado.unidades[editL.u].titulo} leccion={grado.unidades[editL.u].lecciones[editL.l]} onCrear={(v) => guardarTema(editL, v)} onCerrar={() => setEditL(null)} />}
      {nuevaUnidad && <NuevaUnidad data={data} gradoId={gradoId} materiaId={materiaId} onCrear={crearUnidad} onCerrar={() => setNuevaUnidad(false)} />}
      {nuevaEn !== undefined && listo && (
        <NuevaLeccion materia={materia} destino={nuevaEn != null ? grado.unidades[nuevaEn]?.titulo : ''} siguiente={nuevaEn != null ? grado.unidades[nuevaEn].lecciones.filter((l) => l.modulo === materia.id).length + 1 : 1} onCrear={crearLeccion} onCerrar={() => setNuevaEn(undefined)} />
      )}
    </div>
  );
}
