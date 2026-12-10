import { Link, useNavigate } from 'react-router-dom';
import { CircleCheck, Flame, Play } from 'lucide-react';
import { META_DIARIA_XP, rachaEnRiesgo, xpDelDia } from '../../dominio/progreso/gamificacion.js';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import Boton from '../../ui/componentes/Boton.jsx';

export const etiquetaGrado = (g) => g.corto || (g.numero ? `${g.numero}.º` : g.nombre);
const esJoven = (g) => (g?.numero ?? 0) >= 8; // Básica Superior y Bachillerato

/** Ficha de asignatura: bloque de color con ícono grande (estilo videojuego). */
function FichaMateria({ materia, gradoId }) {
  const { leccionesDeMateria } = useCurriculum();
  const { progreso } = useProgress();
  const lecciones = leccionesDeMateria(gradoId, materia.id);
  const hechas = lecciones.filter(({ leccion }) => progreso.lecciones[leccion.id]).length;
  const completa = lecciones.length > 0 && hechas === lecciones.length;
  const pct = lecciones.length ? (hechas / lecciones.length) * 100 : 0;

  return (
    <Link
      to={`/materia/${materia.id}`}
      className="group relative flex min-h-40 flex-col justify-between overflow-hidden rounded-2xl p-4 text-white shadow-tarjeta transition hover:-translate-y-1 hover:shadow-elevada focus-visible:-translate-y-1 active:translate-y-0 sm:p-5"
      style={{ background: `linear-gradient(145deg, ${materia.color}, ${tinte(materia.color, 0.78)})` }}
      aria-label={`${materia.nombre}: ${hechas} de ${lecciones.length} lecciones`}
    >
      {/* formas decorativas */}
      <span className="pointer-events-none absolute -top-8 -right-8 size-28 rounded-full bg-white/15 transition group-hover:scale-110" aria-hidden="true" />
      <span className="pointer-events-none absolute right-10 -bottom-10 size-20 rounded-full bg-white/10" aria-hidden="true" />

      <div className="relative flex items-start justify-between gap-2">
        <span className="flex size-12 items-center justify-center siempre-blanco rounded-xl bg-white shadow-md transition group-hover:scale-105" style={{ color: materia.color }}>
          <IconoMateria materia={materia} className="size-7" strokeWidth={2.2} />
        </span>
        {completa ? (
          <span className="chip siempre-blanco bg-white text-xs text-emerald-700">
            <CircleCheck className="size-4" aria-hidden="true" /> ¡Lista!
          </span>
        ) : materia.inclusion ? (
          <span className="chip bg-white/25 text-xs">Inclusión</span>
        ) : null}
      </div>

      <div className="relative mt-4">
        <h3 className="text-lg leading-tight font-extrabold drop-shadow-sm sm:text-xl">{materia.nombre}</h3>
        <div className="mt-2 flex items-center gap-2">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/30">
            <div className="siempre-blanco h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-xs font-black tabular-nums">
            {hechas}/{lecciones.length}
          </span>
        </div>
      </div>
    </Link>
  );
}

export default function Home() {
  const { getGrado, materiasDeGrado, siguienteDeMateria, getMateria, leccionesDeMateria } = useCurriculum();
  const { perfil, progreso } = useProgress();
  const navigate = useNavigate();
  const grado = getGrado(perfil.grado);
  const joven = esJoven(grado);
  const materias = materiasDeGrado(grado.id);

  // Sugerencia: la siguiente lección de la primera materia ya empezada (o de la primera disponible)
  const empezada = materias.find(
    (m) => leccionesDeMateria(grado.id, m.id).some(({ leccion }) => progreso.lecciones[leccion.id]) && siguienteDeMateria(grado.id, m.id, progreso.lecciones),
  );
  const materiaSugerida = empezada || materias.find((m) => siguienteDeMateria(grado.id, m.id, progreso.lecciones));
  const sugerida = materiaSugerida && siguienteDeMateria(grado.id, materiaSugerida.id, progreso.lecciones);
  const leccionesSug = materiaSugerida ? leccionesDeMateria(grado.id, materiaSugerida.id) : [];
  const hechasSug = leccionesSug.filter(({ leccion }) => progreso.lecciones[leccion.id]).length;
  const xpHoy = xpDelDia(progreso);
  const metaCumplida = xpHoy >= META_DIARIA_XP;
  const riesgo = rachaEnRiesgo(progreso.racha) && xpHoy === 0;

  return (
    <div className="space-y-6">
      {/* ---------- Bienvenida compacta con «continuar» (racha y XP ya están en el encabezado) ---------- */}
      <section aria-label="Continuar">
        <div className="relative flex min-w-0 flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden rounded-2xl bg-linear-to-br from-[#16264f] via-[#1d3b7a] to-[#2563eb] p-4 text-white shadow-tarjeta sm:p-5">
          <span className="pointer-events-none absolute -top-16 -right-12 size-48 rounded-full bg-white/[0.07]" aria-hidden="true" />
          <div className="relative min-w-0 flex-1">
            <p className="text-xs font-extrabold tracking-wide text-white/70 uppercase">{grado.nombre}</p>
            <h1 className="truncate text-xl leading-tight font-black sm:text-2xl">
              {joven ? `¿Listo para el reto de hoy, ${perfil.nombre.split(' ')[0]}?` : `¡Hola, ${perfil.nombre.split(' ')[0]}! 👋`}
            </h1>
            {sugerida ? (
              <p className="mt-1 truncate text-sm font-semibold text-white/80">
                Sigue con <span className="font-black text-white">{sugerida.titulo}</span> · {getMateria(sugerida.modulo).nombre}
                <span className="tabular-nums"> ({hechasSug}/{leccionesSug.length})</span>
              </p>
            ) : (
              <p className="mt-1 flex items-center gap-1.5 text-sm font-bold">
                <CircleCheck className="size-4" aria-hidden="true" /> ¡Completaste todas las lecciones de {grado.nombre}!
              </p>
            )}
          </div>
          {sugerida && (
            <Boton tamano="md" variante="cta" className="relative shrink-0" onClick={() => navigate(`/leccion/${sugerida.id}`)}>
              <Play className="size-5 shrink-0 fill-current" aria-hidden="true" />
              {joven ? 'Continuar' : '¡A jugar!'}
            </Boton>
          )}
          <div className="relative w-full">
            {riesgo && (
              <p className="mb-2 flex items-center gap-1.5 text-sm font-extrabold text-amber-200">
                <Flame className="size-4 shrink-0" aria-hidden="true" /> ¡Juega hoy para no perder tus {progreso.racha.actual} {progreso.racha.actual === 1 ? 'día seguido' : 'días seguidos'}!
              </p>
            )}
            <div className="flex items-center gap-3">
              <div
                className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/25"
                role="progressbar"
                aria-valuenow={Math.min(xpHoy, META_DIARIA_XP)}
                aria-valuemin={0}
                aria-valuemax={META_DIARIA_XP}
                aria-label="Meta de hoy"
              >
                <div className="siempre-blanco h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.min(100, (xpHoy / META_DIARIA_XP) * 100)}%` }} />
              </div>
              <span className="shrink-0 text-xs font-extrabold text-white/90 tabular-nums">
                {metaCumplida ? '¡Meta de hoy cumplida! 🎉' : `Meta de hoy: ${xpHoy}/${META_DIARIA_XP} XP`}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Asignaturas (en el orden que define el docente en «Asignaturas») ---------- */}
      <section aria-labelledby="titulo-asignaturas" className="space-y-3">
        <h2 id="titulo-asignaturas" className="text-xl font-black sm:text-2xl">
          {joven ? 'Tus asignaturas' : 'Elige una asignatura'}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {materias.map((m) => (
            <FichaMateria key={m.id} materia={m} gradoId={grado.id} />
          ))}
        </div>
      </section>

      {!materias.length && <p className="tarjeta text-center font-bold text-suave">Aún no hay asignaturas para {grado.nombre}.</p>}
    </div>
  );
}
