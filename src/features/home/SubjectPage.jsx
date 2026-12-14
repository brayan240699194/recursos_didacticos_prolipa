import { useEffect, useRef } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronRight, Lock, Play, RotateCcw } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { Estrellas } from '../../ui/componentes/Comunes.jsx';
import { IconoActividad, IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import { NOMBRES_TIPO } from '../lesson/ActivityRenderer.jsx';

const nombreTipo = (a) => (a.tipo === 'simulador' && a.simulador === 'monedas' ? 'Simulador de dinero' : NOMBRES_TIPO[a.tipo] || a.tipo);

function FilaLeccion({ leccion, numero, materia, actual, pendiente, avisar }) {
  const { estaDesbloqueada } = useCurriculum();
  const { progreso } = useProgress();
  const navigate = useNavigate();
  const hecho = progreso.lecciones[leccion.id];
  const abierta = estaDesbloqueada(leccion.id, progreso.lecciones);
  const ref = useRef(null);
  // Si ya empezó la asignatura, la lección «Aquí vas» queda a la vista.
  useEffect(() => {
    if (actual && avisar) ref.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [actual, avisar]);

  return (
    <li
      ref={ref}
      className={`tarjeta flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5`}
      style={actual ? { boxShadow: `0 0 0 3px ${materia.color}` } : undefined}
    >
      <span
        className={`flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-black ${abierta ? '' : 'bg-slate-100 text-suave opacity-70'}`}
        style={hecho ? { background: materia.color, color: '#fff' } : abierta ? { background: tinte(materia.color), color: materia.color } : undefined}
        aria-hidden="true"
      >
        {hecho ? <Check className="size-6" strokeWidth={3} /> : abierta ? numero : <Lock className="size-5" />}
      </span>

      <div className={`min-w-0 flex-1 ${abierta ? '' : 'opacity-60'}`}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-lg font-black">{leccion.titulo}</h3>
          {actual && (
            <span className="chip text-xs text-white" style={{ background: materia.color }}>
              Aquí vas
            </span>
          )}
          {hecho && <Estrellas cantidad={hecho.estrellas} tamano="size-4" />}
        </div>
        <ul className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Actividades de la lección">
          {leccion.actividades.map((a, i) => (
            <li
              key={i}
              title={nombreTipo(a)}
              className="flex size-7 items-center justify-center rounded-lg"
              style={{ background: tinte(materia.color, 0.1), color: materia.color }}
            >
              <IconoActividad tipo={a.tipo === 'simulador' && a.simulador === 'monedas' ? 'monedas' : a.tipo} className="size-4" />
              <span className="sr-only">{nombreTipo(a)}</span>
            </li>
          ))}
          <li className="ml-1 text-xs font-bold text-suave">
            {leccion.actividades.length} {leccion.actividades.length === 1 ? 'actividad' : 'actividades'}
          </li>
        </ul>
      </div>

      <div className="flex items-center gap-3 sm:flex-col sm:items-end">
        <span className="text-sm font-extrabold text-amber-600">+{leccion.xp ?? 20} XP</span>
        {abierta ? (
          <Boton variante={hecho ? 'secundario' : 'primario'} onClick={() => navigate(`/leccion/${leccion.id}`)} className="ml-auto sm:ml-0">
            {hecho ? <RotateCcw className="size-4" aria-hidden="true" /> : <Play className="size-4 fill-current" aria-hidden="true" />}
            {hecho ? 'Jugar de nuevo' : 'Empezar'}
          </Boton>
        ) : (
          <span className="ml-auto flex flex-col gap-1 text-sm font-bold text-suave sm:ml-0 sm:items-end sm:text-right">
            {pendiente ? (
              <>
                <span>
                  Primero termina «{pendiente.titulo}»
                </span>
                <Link to={`/leccion/${pendiente.id}`} className="font-extrabold text-marca-700 underline">
                  Ir a esa lección
                </Link>
              </>
            ) : (
              <span>Completa la anterior</span>
            )}
          </span>
        )}
      </div>
    </li>
  );
}

export default function SubjectPage() {
  const { materiaId } = useParams();
  const [params, setParams] = useSearchParams();
  const vista = params.get('vista') === 'recursos' ? 'recursos' : 'lecciones';
  const { getMateria, materias, getGrado, leccionesDeMateria, estaDesbloqueada } = useCurriculum();
  const { perfil, progreso } = useProgress();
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
  let contador = 0;
  // La primera lección pendiente que ya se puede jugar: «Aquí vas».
  const actual = lista.find(({ leccion }) => !progreso.lecciones[leccion.id] && estaDesbloqueada(leccion.id, progreso.lecciones))?.leccion;

  return (
    <div className="space-y-6">
      <nav aria-label="Ruta" className="flex min-h-10 items-center gap-1 text-sm font-extrabold text-suave">
        <Link to="/" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg pr-2 hover:text-marca-700 hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" /> Asignaturas
        </Link>
        <ChevronRight className="size-4" aria-hidden="true" />
        <span className="truncate text-tinta" aria-current="page">{materia.nombre}</span>
      </nav>

      {/* Cabecera de la asignatura */}
      <header className="overflow-hidden rounded-3xl p-6 text-white sm:p-8" style={{ background: `linear-gradient(135deg, ${materia.color}, ${materia.color}cc)` }}>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-3xl">
            <IconoMateria materia={materia} className="size-8" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold tracking-wider uppercase opacity-80">{grado.nombre}</p>
            <h1 className="text-3xl font-black sm:text-4xl">{materia.nombre}</h1>
            <p className="mt-1 max-w-2xl font-semibold opacity-90">{materia.descripcion}</p>
          </div>
          <div className="w-full sm:w-48">
            <p className="mb-1.5 text-sm font-extrabold">
              {hechas} de {lista.length} {lista.length === 1 ? 'tema' : 'temas'}
            </p>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/25">
              <div className="siempre-blanco h-full rounded-full bg-white transition-[width]" style={{ width: `${lista.length ? (hechas / lista.length) * 100 : 0}%` }} />
            </div>
          </div>
        </div>
      </header>

      {/* Pestañas */}
      <div className="flex gap-1 border-b border-borde" role="tablist">
        {[
          ['lecciones', 'Temas', lista.length],
          ['recursos', 'Recursos', lista.reduce((n, { leccion }) => n + leccion.actividades.length, 0)],
        ].map(([id, texto, n]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={vista === id}
            onClick={() => setParams(id === 'recursos' ? { vista: 'recursos' } : {}, { replace: true })}
            className={`-mb-px border-b-[3px] px-4 py-3 font-extrabold transition ${vista === id ? 'text-tinta' : 'border-transparent text-suave hover:text-tinta'}`}
            style={vista === id ? { borderColor: materia.color } : undefined}
          >
            {texto} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-suave">{n}</span>
          </button>
        ))}
      </div>

      {!lista.length && <p className="tarjeta text-center text-suave">Esta asignatura aún no tiene temas para {grado.nombre}.</p>}

      {vista === 'lecciones' ? (
        <div className="space-y-6" role="tabpanel">
          {unidades.map(({ unidad, lecciones }) => (
            <section key={unidad.id}>
              {unidad.portada && <img src={unidad.portada} alt="" className="mb-3 aspect-video max-h-40 w-full rounded-2xl border border-borde object-cover sm:max-h-48" />}
              <p className="etiqueta mb-3">{unidad.titulo}</p>
              <ol className="space-y-3">
                {lecciones.map((l) => (
                  <FilaLeccion key={l.id} leccion={l} numero={++contador} materia={materia} actual={l.id === actual?.id} pendiente={actual} avisar={hechas > 0} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <div role="tabpanel">
          <p className="mb-4 font-semibold text-suave">Practica cualquier recurso de los temas que ya desbloqueaste. Cada práctica suma +5 XP.</p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {lista.flatMap(({ leccion }) => {
              const abierta = estaDesbloqueada(leccion.id, progreso.lecciones);
              return leccion.actividades.map((a, i) => {
                const contenido = (
                  <>
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl" style={{ background: tinte(materia.color), color: materia.color }}>
                      {abierta ? <IconoActividad tipo={a.tipo === 'simulador' && a.simulador === 'monedas' ? 'monedas' : a.tipo} className="size-5" /> : <Lock className="size-5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-black">{a.titulo || leccion.titulo}</span>
                      <span className="block truncate text-xs font-bold text-suave">
                        {nombreTipo(a)} · {leccion.titulo}
                      </span>
                    </span>
                    {abierta && <ChevronRight className="size-5 text-suave" aria-hidden="true" />}
                  </>
                );
                return (
                  <li key={`${leccion.id}-${i}`}>
                    {abierta ? (
                      <Link to={`/practica/${leccion.id}/${i}`} className="tarjeta flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-elevada sm:p-4">
                        {contenido}
                      </Link>
                    ) : (
                      <div className="tarjeta flex items-center gap-3 p-4 opacity-55 sm:p-4" aria-label={`${a.titulo || leccion.titulo} (bloqueado)`}>
                        {contenido}
                      </div>
                    )}
                  </li>
                );
              });
            })}
          </ul>
        </div>
      )}

    </div>
  );
}
