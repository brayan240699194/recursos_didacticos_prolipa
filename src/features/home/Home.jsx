import { Link, useNavigate } from 'react-router-dom';
import { BookHeart, Calculator, Cpu, HandHeart, Landmark, Languages, CircleCheck, FlaskConical, Play, Rocket, Shapes, Sprout } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import Boton from '../../ui/componentes/Boton.jsx';

export const etiquetaGrado = (g) => g.corto || (g.numero ? `${g.numero}.º` : g.nombre);
export const esJoven = (g) => (g?.numero ?? 0) >= 8; // Básica Superior y Bachillerato

/** Selector de grado agrupado por nivel (Básica / Bachillerato). */
export function SelectorGrado() {
  const { grados } = useCurriculum();
  const { perfil, actualizarPerfil } = useProgress();
  const niveles = [];
  grados.forEach((g) => {
    const n = g.nivel || 'Educación General Básica';
    const grupo = niveles.find((x) => x.nombre === n);
    grupo ? grupo.grados.push(g) : niveles.push({ nombre: n, grados: [g] });
  });
  return (
    <div className="-mx-3 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
      <div className="inline-flex items-center gap-3 rounded-2xl bg-white p-1.5 shadow-tarjeta" role="radiogroup" aria-label="Grado">
        {niveles.map((nv, n) => (
          <div key={nv.nombre} className="flex items-center gap-1">
            {n > 0 && <span className="mx-1 h-7 w-px bg-borde" aria-hidden="true" />}
            <span className="hidden px-1 text-[10px] leading-tight font-black tracking-wider text-suave uppercase md:block">{nv.nombre.replace('Educación General ', '')}</span>
            {nv.grados.map((g) => {
              const activo = g.id === perfil.grado;
              return (
                <button
                  key={g.id}
                  type="button"
                  role="radio"
                  aria-checked={activo}
                  aria-label={g.nombre}
                  onClick={() => actualizarPerfil({ grado: g.id })}
                  className={`rounded-xl px-3 py-2 text-sm font-black whitespace-nowrap transition ${activo ? 'text-white shadow-md' : 'text-suave hover:bg-slate-100'}`}
                  style={activo ? { background: g.color || 'var(--color-marca-600)' } : undefined}
                >
                  {etiquetaGrado(g)}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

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

const ICONO_AREA = { lengua: BookHeart, matematica: Calculator, ciencias: FlaskConical, sociales: Landmark, extranjera: Languages, tecnologia: Cpu, inclusion: HandHeart, vida: Sprout, proyectos: Rocket };

export default function Home() {
  const { data, getGrado, materiasDeGrado, siguienteDeMateria, getMateria, leccionesDeMateria } = useCurriculum();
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


  // Agrupar materias por área (catálogo "areas" del JSON)
  const areas = [...(data.areas || []), { id: undefined, nombre: 'Otras asignaturas' }];
  const grupos = areas.map((a) => ({ ...a, materias: materias.filter((m) => m.area === a.id || (!a.id && !areas.some((x) => x.id && x.id === m.area))) })).filter((g) => g.materias.length);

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
        </div>
      </section>

      <h2 className="text-xl font-black sm:text-2xl">{joven ? 'Tus asignaturas' : 'Elige una asignatura'}</h2>

      {/* ---------- Asignaturas por área ---------- */}
      {grupos.map((g) => {
        const Icono = ICONO_AREA[g.id] || Shapes;
        return (
          <section key={g.id || 'otras'} aria-labelledby={`area-${g.id}`}>
            <div className="mb-3 flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-lg bg-superficie text-marca-600 ring-1 ring-borde">
                <Icono className="size-4.5" aria-hidden="true" />
              </span>
              <h3 id={`area-${g.id}`} className="text-lg font-extrabold">
                {g.nombre}
              </h3>
              {g.descripcion && <p className="hidden text-sm font-semibold text-suave sm:block">· {g.descripcion}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {g.materias.map((m) => (
                <FichaMateria key={m.id} materia={m} gradoId={grado.id} />
              ))}
            </div>
          </section>
        );
      })}

      {!materias.length && <p className="tarjeta text-center font-bold text-suave">Aún no hay asignaturas para {grado.nombre}.</p>}
    </div>
  );
}
