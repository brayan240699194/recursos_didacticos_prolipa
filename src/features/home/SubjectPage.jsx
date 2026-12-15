import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronRight, Lock, Play, RotateCcw } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { Estrellas } from '../../ui/componentes/Comunes.jsx';
import { IconoActividad, IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import PortadaUnidad, { degradadoMateria } from '../../ui/componentes/PortadaUnidad.jsx';
import { NOMBRES_TIPO } from '../lesson/ActivityRenderer.jsx';

// Asignatura del estudiante, con el mismo recorrido en tarjetas que «Crear juegos» del docente:
// unidades → temas de la unidad (`?unidad=<id>`) → el tema se juega. La pestaña «Recursos» muestra
// cada juego en una tarjeta para practicarlo suelto.

const nombreTipo = (a) => NOMBRES_TIPO[a.tipo] || a.tipo;
const REJILLA = 'grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5';
const TARJETA = 'relative flex h-full flex-col overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta transition';
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** Sello sobre la portada: hecho (✓), bloqueado (candado) o «Aquí vas». */
function Sello({ hecho, abierta, actual, color }) {
  if (actual) return <span className="chip absolute top-2 left-2 text-xs text-white shadow-md" style={{ background: color }}>Aquí vas</span>;
  if (hecho) {
    return (
      <span className="absolute top-2 left-2 flex size-8 items-center justify-center rounded-full text-white shadow-md ring-2 ring-white" style={{ background: color }}>
        <Check className="size-5" strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  if (!abierta) {
    return (
      <span className="absolute inset-0 flex items-center justify-center bg-slate-900/35">
        <span className="flex size-11 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-md"><Lock className="size-5" aria-hidden="true" /></span>
      </span>
    );
  }
  return null;
}

function TarjetaUnidad({ unidad, lecciones, materia, progreso, actual, onAbrir }) {
  const hechos = lecciones.filter((l) => progreso.lecciones[l.id]).length;
  const completa = hechos === lecciones.length;
  const tieneActual = lecciones.some((l) => l.id === actual?.id);
  return (
    <li>
      <article className={`${TARJETA} hover:-translate-y-0.5 hover:shadow-elevada`} style={tieneActual ? { boxShadow: `0 0 0 3px ${materia.color}` } : undefined}>
        <button type="button" onClick={onAbrir} className="flex flex-1 flex-col text-left" aria-label={`Abrir ${unidad.titulo}: ${hechos} de ${lecciones.length} temas terminados`}>
          <span className="relative block">
            <PortadaUnidad unidad={unidad} materia={materia} />
            <Sello hecho={completa} abierta actual={tieneActual} color={materia.color} />
          </span>
          <span className="flex flex-1 flex-col gap-1.5 p-3">
            <span className="line-clamp-2 font-display text-sm leading-tight font-black sm:text-base">
              {!/^unidad\s/i.test(unidad.titulo) && <span className="mr-1.5 text-[10px] font-black tracking-wide text-suave uppercase">Unidad</span>}{unidad.titulo}
            </span>
            <span className="mt-auto text-[11px] font-bold text-suave">{hechos} de {plural(lecciones.length, 'tema', 'temas')}</span>
            <span className="block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
              <span className="block h-full rounded-full transition-[width]" style={{ width: `${(hechos / lecciones.length) * 100}%`, background: materia.color }} />
            </span>
          </span>
        </button>
      </article>
    </li>
  );
}

function TarjetaTema({ leccion, materia, actual, pendiente }) {
  const { estaDesbloqueada } = useCurriculum();
  const { progreso } = useProgress();
  const navigate = useNavigate();
  const hecho = progreso.lecciones[leccion.id];
  const abierta = estaDesbloqueada(leccion.id, progreso.lecciones);
  const jugar = () => navigate(`/leccion/${leccion.id}`);
  const n = leccion.actividades.length;
  return (
    <li>
      <article className={`${TARJETA} ${abierta ? 'hover:-translate-y-0.5 hover:shadow-elevada' : ''}`} style={actual ? { boxShadow: `0 0 0 3px ${materia.color}` } : undefined}>
        <button type="button" onClick={jugar} disabled={!abierta} className="relative block disabled:cursor-not-allowed" aria-label={abierta ? `${hecho ? 'Jugar de nuevo' : 'Empezar'} ${leccion.titulo}` : `${leccion.titulo} (bloqueado)`}>
          <PortadaUnidad unidad={leccion} materia={materia} className={abierta ? '' : 'grayscale'} />
          <Sello hecho={hecho} abierta={abierta} actual={actual} color={materia.color} />
          {hecho && (
            <span className="absolute top-2 right-2 rounded-full bg-white/95 px-1.5 py-1 shadow-md">
              <Estrellas cantidad={hecho.estrellas} tamano="size-3.5" />
            </span>
          )}
        </button>
        <div className="flex flex-1 flex-col gap-1 p-3">
          <h3 className={`line-clamp-2 font-display text-sm leading-tight font-black sm:text-base ${abierta ? '' : 'text-suave'}`}>{leccion.titulo}</h3>
          <div className="flex flex-wrap items-center gap-1" aria-label={plural(n, 'juego', 'juegos')}>
            {leccion.actividades.slice(0, 4).map((a, i) => (
              <span key={i} title={nombreTipo(a)} className="flex size-6 items-center justify-center rounded-md" style={{ background: tinte(materia.color, 0.12), color: materia.color }}>
                <IconoActividad tipo={a.tipo} className="size-3.5" />
              </span>
            ))}
            <span className="ml-0.5 text-[11px] font-bold text-suave">{plural(n, 'juego', 'juegos')} · <span className="text-amber-600">+{leccion.xp ?? 20} XP</span></span>
          </div>
          <div className="mt-auto pt-2">
            {abierta ? (
              <button
                type="button"
                onClick={jugar}
                className={`inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition active:scale-[.98] ${hecho ? 'border border-borde bg-slate-50 text-tinta hover:bg-slate-100' : 'text-white hover:brightness-110'}`}
                style={hecho ? undefined : { background: materia.color }}
              >
                {hecho ? <RotateCcw className="size-4" aria-hidden="true" /> : <Play className="size-4 fill-current" aria-hidden="true" />}
                {hecho ? 'Jugar de nuevo' : 'Empezar'}
              </button>
            ) : (
              <p className="text-[11px] leading-snug font-bold text-suave">
                {pendiente ? <>Primero termina <Link to={`/leccion/${pendiente.id}`} className="font-extrabold text-marca-700 underline">«{pendiente.titulo}»</Link></> : 'Completa el tema anterior'}
              </p>
            )}
          </div>
        </div>
      </article>
    </li>
  );
}

function TarjetaRecurso({ actividad, leccion, indice, materia, abierta }) {
  const contenido = (
    <>
      <span className="relative flex aspect-[16/6] items-center justify-center overflow-hidden" style={{ background: degradadoMateria(materia.color) }} aria-hidden="true">
        <span className="absolute -top-6 -left-6 size-20 rounded-full bg-white/15" />
        <span className="absolute -right-4 -bottom-8 size-28 rounded-full bg-white/10" />
        <span className="relative flex size-12 items-center justify-center rounded-2xl bg-white/20 text-white">
          {abierta ? <IconoActividad tipo={actividad.tipo} className="size-7" /> : <Lock className="size-6" />}
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-0.5 p-3">
        <span className="text-[10px] font-black tracking-wide text-suave uppercase">{nombreTipo(actividad)}</span>
        <span className="line-clamp-2 font-display text-sm leading-tight font-black">{actividad.titulo || leccion.titulo}</span>
        <span className="mt-auto truncate pt-1 text-[11px] font-bold text-suave">{leccion.titulo}</span>
      </span>
    </>
  );
  return (
    <li>
      {abierta ? (
        <Link to={`/practica/${leccion.id}/${indice}`} className={`${TARJETA} hover:-translate-y-0.5 hover:shadow-elevada`}>{contenido}</Link>
      ) : (
        <div className={`${TARJETA} opacity-55`} aria-label={`${actividad.titulo || leccion.titulo} (bloqueado)`}>{contenido}</div>
      )}
    </li>
  );
}

export default function SubjectPage() {
  const { materiaId } = useParams();
  const [params, setParams] = useSearchParams();
  const vista = params.get('vista') === 'recursos' ? 'recursos' : 'lecciones';
  const { getMateria, materias, getGrado, leccionesDeMateria, estaDesbloqueada } = useCurriculum();
  const { perfil, progreso } = useProgress();
  const navigate = useNavigate();
  const grado = getGrado(perfil.grado);
  const materia = getMateria(materiaId);
  const lista = leccionesDeMateria(grado.id, materiaId);

  if (!materias.some((m) => m.id === materiaId)) return <Navigate to="/" replace />;

  const hechas = lista.filter(({ leccion }) => progreso.lecciones[leccion.id]).length;
  // Agrupar lecciones por unidad, conservando el orden
  const unidades = [];
  lista.forEach(({ leccion, unidad }) => {
    const ultima = unidades[unidades.length - 1];
    if (ultima?.unidad.id === unidad.id) ultima.lecciones.push(leccion);
    else unidades.push({ unidad, lecciones: [leccion] });
  });
  // La primera lección pendiente que ya se puede jugar: «Aquí vas».
  const actual = lista.find(({ leccion }) => !progreso.lecciones[leccion.id] && estaDesbloqueada(leccion.id, progreso.lecciones))?.leccion;
  // Con una sola unidad se muestran sus temas directamente (un toque menos).
  const abierta = unidades.length === 1 ? unidades[0] : unidades.find((x) => x.unidad.id === params.get('unidad'));
  const enUnidad = Boolean(abierta) && unidades.length > 1 && vista === 'lecciones';
  const abrirUnidad = (id) => setParams({ unidad: id });
  const totalRecursos = lista.reduce((n, { leccion }) => n + leccion.actividades.length, 0);

  return (
    <div className="space-y-4">
      {/* Barra de la asignatura (como la de «Crear juegos» del docente): volver, ruta, avance, pestañas y «Continuar» en una sola franja */}
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-borde bg-superficie p-2 shadow-tarjeta sm:px-3">
        <button
          type="button"
          onClick={enUnidad ? () => setParams({}, { replace: true }) : () => navigate('/')}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-suave transition hover:bg-slate-100 hover:text-tinta"
          aria-label={enUnidad ? 'Volver a las unidades' : 'Volver a las asignaturas'}
          title={enUnidad ? 'Volver a las unidades' : 'Volver a las asignaturas'}
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm" style={{ background: degradadoMateria(materia.color) }} aria-hidden="true">
          <IconoMateria materia={materia} className="size-5" />
        </span>
        <div className="min-w-0 flex-1 basis-40">
          <nav aria-label="Ruta" className="flex min-w-0 items-center gap-1 text-[11px] font-extrabold text-suave">
            <Link to="/" className="shrink-0 hover:text-tinta hover:underline">Asignaturas</Link>
            <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
            {enUnidad ? (
              <button type="button" onClick={() => setParams({}, { replace: true })} className="min-w-0 truncate hover:text-tinta hover:underline">{materia.nombre}</button>
            ) : (
              <span className="truncate">{grado.nombre}</span>
            )}
          </nav>
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="min-w-0 truncate font-display text-base leading-tight font-black sm:text-lg">{enUnidad ? abierta.unidad.titulo : materia.nombre}</h1>
            <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-extrabold text-suave" title={`${hechas} de ${lista.length} temas terminados`}>
              <span className="block h-1.5 w-12 overflow-hidden rounded-full bg-slate-100 sm:w-16" aria-hidden="true">
                <span className="block h-full rounded-full transition-[width]" style={{ width: `${lista.length ? (hechas / lista.length) * 100 : 0}%`, background: materia.color }} />
              </span>
              {hechas}/{lista.length}
            </span>
          </div>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="flex flex-1 rounded-full bg-slate-100 p-1 sm:flex-none" role="tablist" aria-label="Vista">
            {[
              ['lecciones', 'Temas', lista.length],
              ['recursos', 'Recursos', totalRecursos],
            ].map(([id, texto, n]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={vista === id}
                onClick={() => setParams(id === 'recursos' ? { vista: 'recursos' } : {}, { replace: true })}
                className={`inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-extrabold transition sm:flex-none ${vista === id ? 'bg-superficie text-tinta shadow-sm' : 'text-suave hover:text-tinta'}`}
              >
                {texto}<span className="text-[11px] opacity-70">{n}</span>
              </button>
            ))}
          </div>
          {actual && (
            <button
              type="button"
              onClick={() => navigate(`/leccion/${actual.id}`)}
              title={`${hechas ? 'Continuar' : 'Empezar'}: ${actual.titulo}`}
              className="inline-flex h-10 min-w-0 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-extrabold text-white shadow-sm transition hover:brightness-110 active:scale-[.98] lg:max-w-64"
              style={{ background: degradadoMateria(materia.color) }}
            >
              <Play className="size-4 shrink-0 fill-current" aria-hidden="true" />
              <span className="truncate">{hechas ? 'Continuar' : 'Empezar'}<span className="hidden lg:inline">: {actual.titulo}</span></span>
            </button>
          )}
        </div>
      </header>

      {!lista.length && <p className="tarjeta text-center text-suave">Esta asignatura aún no tiene temas para {grado.nombre}.</p>}

      {vista === 'lecciones' ? (
        <div role="tabpanel">
          {abierta ? (
            <>
              <ol className={REJILLA} aria-label={`Temas de ${abierta.unidad.titulo}`}>
                {abierta.lecciones.map((l) => (
                  <TarjetaTema key={l.id} leccion={l} materia={materia} actual={l.id === actual?.id} pendiente={actual} />
                ))}
              </ol>
            </>
          ) : (
            <ul className={REJILLA} aria-label="Unidades">
              {unidades.map(({ unidad, lecciones }) => (
                <TarjetaUnidad key={unidad.id} unidad={unidad} lecciones={lecciones} materia={materia} progreso={progreso} actual={actual} onAbrir={() => abrirUnidad(unidad.id)} />
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div role="tabpanel">
          <p className="mb-3 text-sm font-semibold text-suave">Practica cualquier juego de los temas que ya desbloqueaste. Cada práctica suma +5 XP.</p>
          <ul className={REJILLA}>
            {lista.flatMap(({ leccion }) => {
              const abiertaL = estaDesbloqueada(leccion.id, progreso.lecciones);
              return leccion.actividades.map((a, i) => (
                <TarjetaRecurso key={`${leccion.id}-${i}`} actividad={a} leccion={leccion} indice={i} materia={materia} abierta={abiertaL} />
              ));
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
