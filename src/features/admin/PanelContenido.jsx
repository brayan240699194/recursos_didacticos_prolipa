// Pestaña «Crear juegos»: filtro Grado → Asignatura, árbol de unidades y lecciones,
// y el editor de cada lección con sus actividades.
import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, ChevronDown, ChevronRight, Copy, EyeOff, Pencil, Play, Plus, Search, Star, Trash2 } from 'lucide-react';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { estadoHorario, problemasHorario, tieneHorario } from '../../dominio/contenido/horario.js';
import { Campos, TIPOS } from './formularios.jsx';
import { EmojiInput, ICONO_TIPO, SelectorActividad } from './ui.jsx';
import { VistaPlantilla } from './PanelPlantillas.jsx';
import NuevaLeccion from './NuevaLeccion.jsx';
import PuntajeActividad from './PuntajeActividad.jsx';
import { mostrarToast, ocultarToast } from '../../ui/componentes/Toast.jsx';
import { puntajeMaxDe } from '../../dominio/progreso/puntaje.js';
import { crearLeccionCon } from '../../dominio/contenido/plantillas.js';
import { BotonVisible, Campo, EtiquetaOculto, btn, clon, conVisible, inp, mover, norm, nuevoId, useAcciones, useAlternarVisible } from './compartido.jsx';

const CLAVE_FILTRO = 'aa:admin:filtro';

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

function EditorLeccion({ leccion, data, onChange, abrirPrimera }) {
  const set = (k, v) => onChange({ ...leccion, [k]: v });
  const { pedir, vista } = useAcciones();
  const [todas, setTodas] = useState(null);
  const [probar, setProbar] = useState(null);
  const acts = leccion.actividades || [];
  const [abrirIdx, setAbrirIdx] = useState(abrirPrimera ? Math.max(0, (leccion.actividades || []).length - 1) : -1);
  const agregar = (act) => {
    setAbrirIdx(acts.length);
    set('actividades', [...acts, act]);
  };
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-borde bg-slate-50 p-4" aria-label="Datos del tema">
        <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
          <Campo label="Nombre del tema (lo ven los estudiantes)"><input className={inp} value={leccion.titulo || ''} onChange={(e) => set('titulo', e.target.value)} /></Campo>
          <Campo label="Ícono (emoji)"><EmojiInput className={inp} value={leccion.icono || ''} onChange={(v) => set('icono', v)} /></Campo>
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs font-bold text-suave">Premio de juego al terminar el tema: {leccion.xp ?? 0} de experiencia y {leccion.monedas ?? 0} monedas</summary>
          <p className="mt-2 text-xs text-suave">Es un premio para motivar al estudiante. No es la nota: la nota de cada juego se pone en su pestaña «Nota».</p>
          <div className="mt-2 grid max-w-md grid-cols-2 gap-3">
            <Campo label="Experiencia (para subir de nivel)"><input className={inp} type="number" value={leccion.xp ?? 0} onChange={(e) => set('xp', +e.target.value)} /></Campo>
            <Campo label="Monedas"><input className={inp} type="number" value={leccion.monedas ?? 0} onChange={(e) => set('monedas', +e.target.value)} /></Campo>
          </div>
        </details>
      </section>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto flex items-center gap-2 text-base font-black">
          Juegos de este tema
          <span className="rounded-full bg-marca-50 px-2 py-0.5 text-xs font-bold text-marca-700">{acts.length}</span>
        </h3>
        {acts.length > 1 && (
          <>
            <button type="button" className="rounded-lg px-2 py-1 text-xs font-bold text-suave hover:bg-marca-50" onClick={() => setTodas({ v: true })}>Abrir todos</button>
            <button type="button" className="rounded-lg px-2 py-1 text-xs font-bold text-suave hover:bg-marca-50" onClick={() => setTodas({ v: false })}>Cerrar todos</button>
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
      {!acts.length && <p className="rounded-xl border border-dashed border-borde p-4 text-center text-sm text-suave">Este tema todavía no tiene juegos. Agrega el primero con el botón de abajo.</p>}
      <SelectorActividad tipos={TIPOS} onElegir={(id) => agregar(clon(TIPOS[id].nuevo))} onVer={setProbar} />
      {acts.length > 0 && <p className="text-xs text-suave">Toca un juego para abrirlo y cambiar sus preguntas. Cuando termines, pulsa «Guardar» arriba a la derecha para que los estudiantes lo vean.</p>}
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
  const [recien, setRecien] = useState(inicial?.abrir ? inicial.leccion : null); // id de la lección recién creada (abre su primera actividad)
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

  return (
    <div className="space-y-4">
      {/* ---------- Filtros en cascada ---------- */}
      <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-tarjeta md:grid-cols-[1fr_1fr_auto] md:items-end">
        <Campo label="1 · Grado">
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
        <Campo label="2 · Asignatura">
          <select className={inp} value={materiaId} onChange={(e) => { setMateriaId(e.target.value); setSel(null); }} disabled={!grado} required aria-required="true">
            <option value="">{grado ? 'Elige una asignatura…' : 'Primero elige el grado'}</option>
            {data.materias.map((m) => (
              <option key={m.id} value={m.id}>
                {m.icono} {m.nombre} · {cuenta(m.id)} {cuenta(m.id) === 1 ? 'tema' : 'temas'}{esVisible(m) ? '' : ' (oculta)'}
              </option>
            ))}
          </select>
        </Campo>
        <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} disabled={!listo} onClick={addUnidad} title={listo ? 'Crea una unidad (un capítulo) para esta asignatura' : 'Elige grado y asignatura primero'}>
          <Plus className="size-4" aria-hidden="true" />Agregar unidad
        </button>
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
        <div className="space-y-4">
          {(!esVisible(grado) || !esVisible(materia)) && (
            <p className="flex gap-2 rounded-xl bg-slate-100 p-3 text-xs font-bold text-suave">
              <EyeOff className="size-4 shrink-0" aria-hidden="true" />
              {!esVisible(grado) ? `El grado «${grado.nombre}» está oculto` : `La asignatura «${materia.nombre}» está oculta`}: los estudiantes no ven este contenido.
            </p>
          )}
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" />
            <input className={`${inp} pl-9`} type="search" placeholder="Buscar tema…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar temas" />
          </div>
          {!arbol.length && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-borde bg-white px-6 py-12 text-center">
              <h2 className="font-display text-lg font-black">Todavía no hay unidades de {materia.nombre} en {grado.nombre}</h2>
              <p className="max-w-md text-sm text-suave">Una unidad agrupa temas, y cada tema reúne juegos. Empieza creando la primera unidad.</p>
              <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} onClick={addUnidad}>
                <Plus className="size-4" aria-hidden="true" />Agregar unidad
              </button>
            </div>
          )}
          {arbol.map(({ u, ui, lecs }) => {
            const visibles = lecs.filter(({ l }) => !q || norm(`${l.titulo} ${l.id}`).includes(q));
            if (q && !visibles.length && !norm(u.titulo).includes(q)) return null;
            const oculta = !esVisible(u);
            const unidadAbierta = sel?.u === ui && sel.l == null;
            return (
              <section key={u.id} className="overflow-hidden rounded-2xl border border-borde bg-white shadow-tarjeta" aria-label={`Unidad ${u.titulo}`}>
                <div className="flex flex-wrap items-center gap-1.5 border-b border-borde bg-slate-50 px-4 py-3">
                  <span className="text-xl" aria-hidden="true">{u.icono}</span>
                  <h3 className={`mr-auto min-w-0 truncate font-display text-base font-black ${oculta ? 'text-suave line-through decoration-2' : ''}`}>
                    <span className="mr-2 text-[11px] font-black tracking-wide text-suave uppercase no-underline">Unidad</span>{u.titulo}
                  </h3>
                  {oculta && <EtiquetaOculto />}
                  <button type="button" className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${unidadAbierta ? 'bg-marca-100 text-marca-700' : 'text-suave hover:bg-marca-50'}`} aria-expanded={unidadAbierta} onClick={() => setSel(unidadAbierta ? null : { u: ui, l: null })}>
                    <Pencil className="size-3.5" aria-hidden="true" />Editar unidad
                  </button>
                  <BotonVisible visible={!oculta} nombre={`la unidad ${u.titulo}`} onClick={() => alternarVisible(data, 'unidad', u, (v) => setUnidad(ui, (x) => conVisible(x, v)))} />
                  <button type="button" aria-label="Subir unidad" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => moverUnidad(ui, -1)}><ArrowUp className="size-4" /></button>
                  <button type="button" aria-label="Bajar unidad" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => moverUnidad(ui, 1)}><ArrowDown className="size-4" /></button>
                </div>
                {unidadAbierta && (
                  <div className="space-y-3 border-b border-borde bg-slate-50/60 p-4">
                    <p className="text-xs text-suave">Agrupa varios temas bajo un título, como un capítulo.</p>
                    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_140px]">
                      <Campo label="Título"><input className={inp} value={u.titulo} onChange={(e) => setUnidad(ui, (x) => ({ ...x, titulo: e.target.value }))} /></Campo>
                      <Campo label="Descripción"><input className={inp} value={u.descripcion || ''} onChange={(e) => setUnidad(ui, (x) => ({ ...x, descripcion: e.target.value }))} /></Campo>
                      <Campo label="Ícono"><EmojiInput className={inp} value={u.icono || ''} onChange={(v) => setUnidad(ui, (x) => ({ ...x, icono: v }))} /></Campo>
                    </div>
                    {u.lecciones.some((l) => l.modulo !== materiaId) && (
                      <p className="rounded-lg bg-amber-50 p-2.5 text-xs font-semibold text-amber-800">
                        Esta unidad también tiene {u.lecciones.filter((l) => l.modulo !== materiaId).length} tema(s) de otras asignaturas. Ocultarla o borrarla también las afecta.
                      </p>
                    )}
                    <button
                      type="button"
                      className={`${btn} text-rose-700 hover:bg-rose-50`}
                      onClick={() =>
                        pedir({
                          titulo: '¿Borrar la unidad?',
                          texto: `Se borrará la unidad y sus ${u.lecciones.length} temas (de todas las asignaturas). El progreso de estudiantes en ellos se pierde. Si solo quieres que no se vea, usa el ojo para ocultarla.`,
                          boton: 'Borrar unidad',
                          onSi: () => {
                            actualizarGrado((g) => ({ ...g, unidades: g.unidades.filter((_, i) => i !== ui) }));
                            setSel(null);
                          },
                        })
                      }
                    >
                      <Trash2 className="size-4" />Borrar unidad
                    </button>
                  </div>
                )}
                <ul className={`divide-y divide-borde ${oculta ? 'opacity-60' : ''}`}>
                  {visibles.map(({ l, li }) => {
                    const activo = sel?.u === ui && sel?.l === li;
                    const nJuegos = l.actividades?.length || 0;
                    return (
                      <li key={l.id}>
                        <button type="button" aria-expanded={activo} onClick={() => setSel(activo ? null : { u: ui, l: li })} className={`flex w-full items-center gap-3 px-4 py-3 text-left ${activo ? 'bg-marca-50' : 'hover:bg-slate-50'}`}>
                          {activo ? <ChevronDown className="size-4 shrink-0 text-marca-700" aria-hidden="true" /> : <ChevronRight className="size-4 shrink-0 text-suave" aria-hidden="true" />}
                          <span className="shrink-0 text-lg" aria-hidden="true">{l.icono}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11px] font-black tracking-wide text-suave uppercase">Tema</span>
                            <span className={`block truncate text-sm ${activo ? 'font-black text-marca-700' : 'font-bold'}`}>{l.titulo}</span>
                          </span>
                          {!esVisible(l) && <EtiquetaOculto />}
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-suave">{nJuegos} {nJuegos === 1 ? 'juego' : 'juegos'}</span>
                        </button>
                        {activo && leccion && (
                          <div className="space-y-4 border-t border-borde bg-white p-4 sm:pl-10">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="mr-auto min-w-0 flex-1 basis-60 text-xs text-suave">Es lo que el estudiante abre en la app: reúne uno o más juegos.</p>
                              <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-marca-600 px-3 py-2 text-xs font-bold text-white hover:bg-marca-700" onClick={() => vista(leccion.id, 0)}>
                                <Play className="size-3.5 fill-current" aria-hidden="true" />Probar como estudiante
                              </button>
                              <span className="inline-flex overflow-hidden rounded-lg border border-borde">
                                <button type="button" className="p-2 text-suave hover:bg-marca-50" aria-label="Subir tema" title="Subir tema" onClick={() => { setUnidad(ui, (x) => ({ ...x, lecciones: mover(x.lecciones, li, -1) })); setSel({ u: ui, l: Math.max(0, li - 1) }); }}>
                                  <ArrowUp className="size-4" />
                                </button>
                                <button type="button" className="border-l border-borde p-2 text-suave hover:bg-marca-50" aria-label="Bajar tema" title="Bajar tema" onClick={() => { setUnidad(ui, (x) => ({ ...x, lecciones: mover(x.lecciones, li, 1) })); setSel({ u: ui, l: Math.min(u.lecciones.length - 1, li + 1) }); }}>
                                  <ArrowDown className="size-4" />
                                </button>
                              </span>
                              <button
                                type="button"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-borde px-3 py-2 text-xs font-bold text-suave hover:bg-marca-50"
                                title="Se crea una copia justo debajo"
                                onClick={() => {
                                  const copia = { ...clon(leccion), id: nuevoId(`${u.id}-l`), titulo: `${leccion.titulo} (copia)` };
                                  setUnidad(ui, (x) => ({ ...x, lecciones: [...x.lecciones.slice(0, li + 1), copia, ...x.lecciones.slice(li + 1)] }));
                                  setSel({ u: ui, l: li + 1 });
                                }}
                              >
                                <Copy className="size-3.5" aria-hidden="true" />Duplicar
                              </button>
                              <button
                                type="button"
                                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50"
                                onClick={() => pedir({ titulo: '¿Borrar este tema?', texto: `Se borrará «${leccion.titulo}» con sus ${leccion.actividades?.length || 0} actividades.`, boton: 'Borrar tema', onSi: () => { setUnidad(ui, (x) => ({ ...x, lecciones: x.lecciones.filter((_, i) => i !== li) })); setSel(null); } })}
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />Borrar
                              </button>
                            </div>
                            <EditorLeccion key={leccion.id} leccion={leccion} data={data} abrirPrimera={recien === leccion.id} onChange={(nl) => setUnidad(ui, (x) => ({ ...x, lecciones: x.lecciones.map((y, i) => (i === li ? nl : y)) }))} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                  {!lecs.length && <li className="px-4 py-3 text-sm text-suave">Esta unidad todavía no tiene temas.</li>}
                </ul>
                <div className="border-t border-borde p-3">
                  <button type="button" className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-marca-300 py-2.5 text-sm font-bold text-marca-700 hover:bg-marca-50" onClick={() => addLeccion(ui)}>
                    <Plus className="size-4" aria-hidden="true" />Agregar tema a esta unidad
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}
      {nuevaEn !== undefined && listo && (
        <NuevaLeccion materia={materia} destino={nuevaEn != null ? grado.unidades[nuevaEn]?.titulo : ''} onCrear={crearLeccion} onCerrar={() => setNuevaEn(undefined)} />
      )}
    </div>
  );
}
