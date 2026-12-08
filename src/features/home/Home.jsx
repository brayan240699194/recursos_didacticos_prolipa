import { Link, useNavigate } from 'react-router-dom';
import { Atom, BookHeart, Calculator, ChevronRight, Cpu, HandHeart, Landmark, Languages, CircleCheck, FlaskConical, Play, Rocket, Sparkles, Star, Target, TrendingUp, Users } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { resumenPareja } from '../../dominio/pareja/configPareja.js';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { META_DIARIA_XP, hoy, rachaVigente } from '../../dominio/progreso/gamificacion.js';
import { IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import { Donut } from '../../ui/componentes/Comunes.jsx';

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
      className="group relative flex min-h-40 flex-col justify-between overflow-hidden rounded-3xl p-4 text-white shadow-[0_6px_0_0_rgb(0_0_0/0.12)] transition hover:-translate-y-1 hover:rotate-[-0.6deg] active:translate-y-0.5 active:shadow-none sm:p-5"
      style={{ background: `linear-gradient(145deg, ${materia.color}, ${tinte(materia.color, 0.78)})` }}
      aria-label={`${materia.nombre}: ${hechas} de ${lecciones.length} lecciones`}
    >
      {/* formas decorativas */}
      <span className="pointer-events-none absolute -top-8 -right-8 size-28 rounded-full bg-white/15 transition group-hover:scale-110" aria-hidden="true" />
      <span className="pointer-events-none absolute right-10 -bottom-10 size-20 rounded-full bg-white/10" aria-hidden="true" />

      <div className="relative flex items-start justify-between gap-2">
        <span className="flex size-14 items-center justify-center siempre-blanco rounded-2xl bg-white shadow-md transition group-hover:scale-110 group-hover:rotate-6" style={{ color: materia.color }}>
          <IconoMateria materia={materia} className="size-8" strokeWidth={2.4} />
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

/** Mensaje motivacional según el estado del día (racha, meta diaria y avance). */
function mensajeMotivador({ xpHoy, racha, restantes, joven }) {
  if (xpHoy >= META_DIARIA_XP) return { titulo: '¡Meta de hoy cumplida! 🎉', texto: joven ? 'Sigue sumando XP para subir de nivel.' : '¡Eres una estrella! Puedes seguir jugando.' };
  if (restantes === 1) return { titulo: '¡Te falta solo una lección!', texto: 'Termina la asignatura y gana tu insignia.' };
  if (racha >= 2) return { titulo: `¡${racha} días seguidos!`, texto: 'No rompas tu racha: juega una lección hoy.' };
  if (xpHoy > 0) return { titulo: '¡Vas muy bien!', texto: `Te faltan ${META_DIARIA_XP - xpHoy} XP para la meta de hoy.` };
  return { titulo: joven ? 'Empieza tu racha hoy' : '¡Empecemos a jugar!', texto: `Gana ${META_DIARIA_XP} XP hoy para cumplir tu meta.` };
}

const ICONO_AREA = { lengua: BookHeart, matematica: Calculator, ciencias: FlaskConical, sociales: Landmark, extranjera: Languages, tecnologia: Cpu, inclusion: HandHeart, vida: Sparkles, proyectos: Rocket };

export default function Home() {
  const { data, getGrado, materiasDeGrado, siguienteDeMateria, getMateria, leccionesDeMateria } = useCurriculum();
  const { perfil, progreso } = useProgress();
  const navigate = useNavigate();
  const grado = getGrado(perfil.grado);
  const joven = esJoven(grado);
  const materias = materiasDeGrado(grado.id);
  const xpHoy = progreso.xpHoy?.dia === hoy() ? progreso.xpHoy.xp : 0;
  const racha = rachaVigente(progreso.racha);

  // Sugerencia: la siguiente lección de la primera materia ya empezada (o de la primera disponible)
  const empezada = materias.find(
    (m) => leccionesDeMateria(grado.id, m.id).some(({ leccion }) => progreso.lecciones[leccion.id]) && siguienteDeMateria(grado.id, m.id, progreso.lecciones),
  );
  const materiaSugerida = empezada || materias.find((m) => siguienteDeMateria(grado.id, m.id, progreso.lecciones));
  const sugerida = materiaSugerida && siguienteDeMateria(grado.id, materiaSugerida.id, progreso.lecciones);
  const leccionesSug = materiaSugerida ? leccionesDeMateria(grado.id, materiaSugerida.id) : [];
  const hechasSug = leccionesSug.filter(({ leccion }) => progreso.lecciones[leccion.id]).length;
  const motivo = mensajeMotivador({ xpHoy, racha, restantes: leccionesSug.length - hechasSug, joven });

  const pareja = resumenPareja(data, grado.id);

  // Agrupar materias por área (catálogo "areas" del JSON)
  const areas = [...(data.areas || []), { id: undefined, nombre: 'Otras asignaturas' }];
  const grupos = areas.map((a) => ({ ...a, materias: materias.filter((m) => m.area === a.id || (!a.id && !areas.some((x) => x.id && x.id === m.area))) })).filter((g) => g.materias.length);

  return (
    <div className="space-y-8">
      {/* ---------- Banner de bienvenida ---------- */}
      <section className="relative overflow-hidden rounded-[2rem] bg-linear-to-br from-marca-700 via-marca-600 to-sky-400 p-6 text-white shadow-azul sm:p-8">
        {/* ilustración decorativa liviana (íconos vectoriales flotando) */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span className="absolute -top-20 -right-16 size-72 rounded-full bg-white/10" />
          <span className="absolute -bottom-24 left-1/4 size-56 rounded-full bg-yellow-300/20" />
          <Star className="absolute top-6 right-[38%] size-6 animate-[globo_4s_ease-in-out_infinite] fill-yellow-300 text-yellow-300" />
          <Star className="absolute right-[12%] bottom-8 size-4 animate-[globo_3s_ease-in-out_infinite] fill-white/80 text-white/80" />
          <Rocket className="absolute top-8 right-8 hidden size-20 -rotate-12 animate-[globo_5s_ease-in-out_infinite] text-white/90 sm:block" strokeWidth={1.6} />
          <Atom className="absolute right-[24%] bottom-6 hidden size-12 animate-[girar_14s_linear_infinite] text-white/30 md:block" />
          <Sparkles className="absolute top-1/2 left-[46%] hidden size-7 text-yellow-200/70 lg:block" />
        </div>

        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-extrabold">
            {grado.nombre}
          </p>
          <h1 className="mt-3 text-3xl leading-tight font-black sm:text-4xl">
            {joven ? `¿Listo para el reto de hoy, ${perfil.nombre.split(' ')[0]}?` : `¡Hola, ${perfil.nombre.split(' ')[0]}! 👋`}
          </h1>
          <p className="mt-1 text-lg font-bold text-white/85">{joven ? 'Supera desafíos, gana XP y mantén tu racha.' : '¿Qué vamos a aprender jugando hoy?'}</p>

          {sugerida ? (
            <Boton tamano="xl" variante="cta" className="mt-6 max-w-full" onClick={() => navigate(`/leccion/${sugerida.id}`)}>
              <Play className="size-6 shrink-0 fill-current" aria-hidden="true" />
              <span className="truncate">{joven ? 'Continuar' : '¡A jugar!'}</span>
            </Boton>
          ) : (
            <p className="mt-5 flex items-center gap-2 font-bold">
              <CircleCheck className="size-6" aria-hidden="true" /> ¡Completaste todas las lecciones de {grado.nombre}!
            </p>
          )}
          {sugerida && (
            <p className="mt-3 text-base font-bold text-white/90">
              Siguiente: <span className="font-black text-white">{sugerida.titulo}</span> · {getMateria(sugerida.modulo).nombre}
            </p>
          )}
        </div>
      </section>

      {/* ---------- Progreso actual + banner motivacional (racha y XP ya están en el header) ---------- */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-[1.3fr_1fr]" aria-label="Tu avance">
        {materiaSugerida ? (
          <Link
            to={`/materia/${materiaSugerida.id}`}
            className="tarjeta flex min-w-0 items-center gap-4 p-4! transition hover:-translate-y-0.5 hover:shadow-elevada sm:p-5!"
          >
            <Donut valor={leccionesSug.length ? hechasSug / leccionesSug.length : 0} color={materiaSugerida.color} tamano={76} grosor={9} etiqueta={`Avance en ${materiaSugerida.nombre}`}>
              <span className="text-sm font-black tabular-nums">
                {hechasSug}/{leccionesSug.length}
              </span>
            </Donut>
            <div className="min-w-0 flex-1">
              <p className="etiqueta flex items-center gap-1.5">
                <TrendingUp className="size-3.5" aria-hidden="true" /> Lección actual
              </p>
              <p className="mt-0.5 truncate text-lg font-black">{sugerida?.titulo || materiaSugerida.nombre}</p>
              <p className="truncate text-sm font-semibold text-suave">
                {materiaSugerida.nombre} · {hechasSug} de {leccionesSug.length} lecciones completadas
              </p>
            </div>
          </Link>
        ) : (
          <div className="tarjeta flex items-center gap-3 p-4!">
            <CircleCheck className="size-10 text-emerald-500" aria-hidden="true" />
            <p className="font-bold">¡Terminaste todo! Repite lecciones para conseguir 3 estrellas.</p>
          </div>
        )}
        <div className="relative flex min-w-0 items-center gap-4 overflow-hidden rounded-3xl bg-linear-to-br from-emerald-500 to-teal-600 p-4 text-white shadow-tarjeta sm:p-5" role="status">
          <span className="pointer-events-none absolute -right-6 -bottom-8 size-28 rounded-full bg-white/10" aria-hidden="true" />
          <Donut valor={xpHoy / META_DIARIA_XP} color="#ffffff" tamano={76} grosor={9} etiqueta="Meta diaria de XP" className="[&_circle:first-child]:stroke-white/25">
            <Target className="size-6" aria-hidden="true" />
          </Donut>
          <div className="relative min-w-0">
            <p className="text-lg leading-tight font-black">{motivo.titulo}</p>
            <p className="text-sm font-bold text-white/90">{motivo.texto}</p>
            <p className="mt-1 text-xs font-black tracking-wide text-white/80 uppercase tabular-nums">
              Meta de hoy: {Math.min(xpHoy, META_DIARIA_XP)}/{META_DIARIA_XP} XP
            </p>
          </div>
        </div>
      </section>

      {/* Juego en pareja (en línea): solo si el admin dejó algún juego para este grado */}
      {pareja.ids.length > 0 && (
      <Link to="/pareja" className="tarjeta flex items-center gap-4 bg-linear-to-r from-indigo-600 to-fuchsia-600 p-4 text-white transition hover:brightness-110">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/20">
          <Users className="size-7" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-black">Juegos en pareja {pareja.emojis}</span>
          <span className="block text-sm font-semibold text-white/85">Reta a un compañero, cada uno en su dispositivo: {pareja.lista}.</span>
        </span>
        <ChevronRight className="size-6 shrink-0" aria-hidden="true" />
      </Link>
      )}

      <h2 className="text-2xl font-black">{joven ? 'Tus asignaturas' : 'Elige una asignatura'}</h2>

      {/* ---------- Asignaturas por área ---------- */}
      {grupos.map((g) => {
        const Icono = ICONO_AREA[g.id] || Sparkles;
        return (
          <section key={g.id || 'otras'} aria-labelledby={`area-${g.id}`}>
            <div className="mb-3 flex items-center gap-2">
              <span className="flex size-8 items-center justify-center rounded-xl bg-white text-marca-600 shadow-tarjeta">
                <Icono className="size-4.5" aria-hidden="true" />
              </span>
              <h3 id={`area-${g.id}`} className="text-lg font-extrabold">
                {g.nombre}
              </h3>
              {g.descripcion && <p className="hidden text-sm font-semibold text-suave sm:block">· {g.descripcion}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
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
