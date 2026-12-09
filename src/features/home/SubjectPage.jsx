import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookMarked, Check, ChevronRight, Lock, Play, RotateCcw } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { Estrellas } from '../../ui/componentes/Comunes.jsx';
import { IconoActividad, IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import { NOMBRES_TIPO } from '../lesson/ActivityRenderer.jsx';
import { materiasConBanco } from '../../aplicacion/cuentas.js';
import { materiaConBanco } from '../../dominio/cuentas/cuentas.js';

const nombreTipo = (a) => (a.tipo === 'simulador' && a.simulador === 'monedas' ? 'Simulador de dinero' : NOMBRES_TIPO[a.tipo] || a.tipo);

/** true si el banco de preguntas de la base tiene preguntas de esta asignatura (consulta en segundo plano). */
function useHayBanco(grado, materiaId) {
  const [hay, setHay] = useState(false);
  useEffect(() => {
    let vigente = true;
    setHay(false);
    materiasConBanco(grado)
      .then((lista) => vigente && setHay(materiaConBanco(lista, materiaId)))
      .catch(() => {}); // sin API o sin conexión: no se muestra nada
    return () => {
      vigente = false;
    };
  }, [grado, materiaId]);
  return hay;
}

/** Tarjeta «Preguntas de tus libros Prolipa» (pestaña Recursos). */
function TarjetaBanco({ materia }) {
  return (
    <Link
      to={`/banco/${materia.id}`}
      className="tarjeta mb-4 flex items-center gap-3 border-2 p-4 transition hover:-translate-y-0.5 hover:shadow-elevada sm:p-5"
      style={{ borderColor: tinte(materia.color, 0.35) }}
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl" style={{ background: tinte(materia.color), color: materia.color }}>
        <BookMarked className="size-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-black">Preguntas de tus libros Prolipa</span>
        <span className="block text-sm font-semibold text-suave">10 preguntas nuevas cada vez · +5 XP · Necesita internet</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-suave" aria-hidden="true" />
    </Link>
  );
}

function FilaLeccion({ leccion, numero, materia }) {
  const { estaDesbloqueada } = useCurriculum();
  const { progreso } = useProgress();
  const navigate = useNavigate();
  const hecho = progreso.lecciones[leccion.id];
  const abierta = estaDesbloqueada(leccion.id, progreso.lecciones);

  return (
    <li className={`tarjeta flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5 ${abierta ? '' : 'opacity-60'}`}>
      <span
        className="flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-black"
        style={hecho ? { background: materia.color, color: '#fff' } : abierta ? { background: tinte(materia.color), color: materia.color } : { background: '#eef0f4', color: '#94a3b8' }}
        aria-hidden="true"
      >
        {hecho ? <Check className="size-6" strokeWidth={3} /> : abierta ? numero : <Lock className="size-5" />}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-lg font-black">{leccion.titulo}</h3>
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
          <span className="ml-auto text-sm font-bold text-suave sm:ml-0">Completa la anterior</span>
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
  const hayBanco = useHayBanco(grado.id, materiaId);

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

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-borde bg-white px-5 py-2.5 text-base font-extrabold text-tinta shadow-[0_3px_0_0_var(--color-borde)] transition hover:border-marca-300 hover:bg-marca-50 active:translate-y-0.5 active:shadow-none"
      >
        <ArrowLeft className="size-5" aria-hidden="true" /> Volver a asignaturas
      </Link>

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
              <p className="etiqueta mb-3">{unidad.titulo}</p>
              <ol className="space-y-3">
                {lecciones.map((l) => (
                  <FilaLeccion key={l.id} leccion={l} numero={++contador} materia={materia} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <div role="tabpanel">
          {hayBanco && <TarjetaBanco materia={materia} />}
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
