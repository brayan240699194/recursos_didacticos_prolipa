import { Award, BookCheck, Flame, Lock, Star, TrendingUp, Zap } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { nivelDesdeXp, rachaVigente } from '../../dominio/progreso/gamificacion.js';
import { BarraProgreso } from '../../ui/componentes/Comunes.jsx';
import { IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';

function Dato({ icono: Icono, valor, etiqueta, color }) {
  return (
    <div className="tarjeta flex flex-wrap items-center gap-3 p-4 sm:gap-4 sm:p-5">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: tinte(color), color }}>
        <Icono className="size-6" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-2xl leading-none font-black">{valor}</p>
        <p className="mt-1 text-sm font-bold [overflow-wrap:anywhere] text-suave">{etiqueta}</p>
      </div>
    </div>
  );
}

export default function Progress() {
  const { insignias, materiasDeGrado, leccionesDeMateria, getGrado } = useCurriculum();
  const { perfil, progreso } = useProgress();
  const nivel = nivelDesdeXp(progreso.xp);
  const completadas = Object.values(progreso.lecciones);
  const estrellas = completadas.reduce((s, v) => s + v.estrellas, 0);
  const grado = getGrado(perfil.grado);
  const ganadas = insignias.filter((i) => progreso.insignias[i.id]).length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-black">Mi progreso</h1>
        <p className="font-semibold text-suave">Todo lo que has logrado aprendiendo.</p>
      </div>

      {/* Nivel */}
      <section className="tarjeta flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-marca-600 text-2xl font-black text-white">{nivel.nivel}</span>
        <div className="flex-1">
          <p className="etiqueta">Nivel actual</p>
          <p className="mb-2 text-xl font-black">
            Nivel {nivel.nivel} · {progreso.xp} XP
          </p>
          <BarraProgreso valor={nivel.progreso} color="var(--color-marca-600)" etiqueta="Progreso al siguiente nivel" alto="h-3" />
          <p className="mt-1.5 text-sm font-bold text-suave">Te faltan {nivel.xpParaSubir - nivel.xpEnNivel} XP para el nivel {nivel.nivel + 1}</p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Resumen">
        <Dato icono={Flame} valor={rachaVigente(progreso.racha)} etiqueta="Días de racha" color="#ea580c" />
        <Dato icono={TrendingUp} valor={progreso.racha.mejor} etiqueta="Mejor racha" color="#0891b2" />
        <Dato icono={BookCheck} valor={completadas.length} etiqueta="Lecciones completadas" color="#059669" />
        <Dato icono={Star} valor={estrellas} etiqueta="Estrellas" color="#d97706" />
      </section>

      {/* Avance por asignatura */}
      <section aria-labelledby="t-materias">
        <h2 id="t-materias" className="mb-4 text-xl font-black">
          Avance por asignatura · {grado.nombre}
        </h2>
        <div className="tarjeta grid gap-x-8 gap-y-5 md:grid-cols-2">
          {materiasDeGrado(grado.id).map((m) => {
            const lista = leccionesDeMateria(grado.id, m.id);
            const hechas = lista.filter(({ leccion }) => progreso.lecciones[leccion.id]).length;
            return (
              <div key={m.id} className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={{ background: tinte(m.color), color: m.color }}>
                  <IconoMateria materia={m} className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex justify-between gap-2 text-sm">
                    <span className="truncate font-extrabold">{m.nombre}</span>
                    <span className="font-bold text-suave">
                      {hechas}/{lista.length}
                    </span>
                  </div>
                  <BarraProgreso valor={lista.length ? hechas / lista.length : 0} color={m.color} etiqueta={m.nombre} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Insignias */}
      <section aria-labelledby="t-insignias">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 id="t-insignias" className="text-xl font-black">
            Insignias
          </h2>
          <span className="text-sm font-extrabold text-suave">
            {ganadas} de {insignias.length}
          </span>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {insignias.map((i) => {
            const fecha = progreso.insignias[i.id];
            return (
              <li key={i.id} className={`tarjeta flex items-center gap-3 p-4 sm:p-4 ${fecha ? '' : 'bg-slate-50 shadow-none'}`}>
                <span className={`flex size-12 shrink-0 items-center justify-center rounded-full text-2xl ${fecha ? 'bg-amber-100' : 'bg-slate-200 grayscale'}`} aria-hidden="true">
                  {fecha ? i.icono : <Lock className="size-5 text-slate-400" />}
                </span>
                <div className="min-w-0">
                  <p className={`leading-tight font-black ${fecha ? '' : 'text-suave'}`}>{i.nombre}</p>
                  <p className="text-xs font-semibold text-suave">{fecha ? `Ganada el ${fecha}` : i.descripcion}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="flex items-center gap-2 text-sm font-semibold text-suave">
        <Award className="size-4" aria-hidden="true" />
        <Zap className="size-4" aria-hidden="true" /> Ganas XP al completar lecciones (más si consigues 3 estrellas) y +5 XP por cada recurso practicado.
      </p>
    </div>
  );
}
