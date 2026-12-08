import { NavLink, Outlet } from 'react-router-dom';
import { Flame, House, Trophy, UserRound, Zap } from 'lucide-react';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { rachaVigente } from '../../dominio/progreso/gamificacion.js';
import { Avatar } from '../componentes/Comunes.jsx';
import { Logo } from '../componentes/Iconos.jsx';
import BotonTema from '../componentes/BotonTema.jsx';
import BuscadorTemas from './BuscadorTemas.jsx';
import { ToastHost } from '../componentes/Toast.jsx';
import BotonInstalar, { AvisoInstalar } from '../componentes/BotonInstalar.jsx';

const ENLACES = [
  { to: '/', icono: House, texto: 'Asignaturas', end: true },
  { to: '/progreso', icono: Trophy, texto: 'Mi progreso' },
  { to: '/perfil', icono: UserRound, texto: 'Perfil' },
];

// Indicadores de racha y XP en el header (única ubicación: no se repiten en el dashboard)
function Indicadores() {
  const { progreso } = useProgress();
  const racha = rachaVigente(progreso.racha);
  return (
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
      <span className={`chip px-2 sm:px-2.5 ${racha ? 'bg-orange-100 text-orange-600' : 'bg-slate-100 text-suave'}`} title="Días seguidos aprendiendo">
        <Flame className="size-4" aria-hidden="true" />
        <span className="sr-only">Racha:</span>
        <span className="text-tinta tabular-nums">{racha}</span>
      </span>
      <span className="chip bg-amber-100 px-2 text-amber-600 sm:px-2.5" title="Puntos de experiencia">
        <Zap className="size-4" aria-hidden="true" />
        <span className="sr-only">XP:</span>
        <span className="text-tinta tabular-nums">{progreso.xp}</span>
      </span>
    </div>
  );
}

export default function AppShell() {
  const { perfil } = useProgress();
  const { getGrado } = useCurriculum();
  const grado = getGrado(perfil.grado);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[250px_1fr]">
      {/* ---------- Barra lateral (escritorio) ---------- */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-borde bg-lateral lg:flex">
        <div className="px-4 pt-5 pb-4">
          <Logo />
        </div>
        <nav aria-label="Principal" className="space-y-1 px-3">
          {ENLACES.map(({ to, icono: Icono, texto, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl py-2.5 pr-3 pl-4 font-semibold transition ${
                  isActive ? 'bg-marca-50 font-extrabold text-marca-700' : 'text-tinta/75 hover:bg-marca-50/60 hover:text-marca-700'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {/* indicador lateral del estado activo */}
                  <span
                    className={`absolute top-1.5 bottom-1.5 left-0 w-1.5 rounded-r-full bg-marca-600 transition-all ${isActive ? 'opacity-100' : 'scale-y-0 opacity-0'}`}
                    aria-hidden="true"
                  />
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-xl transition ${
                      isActive ? 'bg-linear-to-br from-marca-600 to-marca-500 text-white shadow-azul' : 'bg-transparent group-hover:bg-white'
                    }`}
                  >
                    <Icono className="size-5" strokeWidth={isActive ? 2.4 : 1.8} aria-hidden="true" />
                  </span>
                  {texto}
                  {isActive && <span className="sr-only">(página actual)</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="flex-1" />

        <BotonInstalar className="mx-3 mb-3 justify-center" />
        <p className="px-5 pb-4 text-[11px] font-semibold text-suave">© Editorial Prolipa · Vanguardia en educación</p>
      </aside>

      {/* ---------- Contenido ---------- */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 bg-fondo/90 px-3 pt-3 pb-3 backdrop-blur sm:px-5 sm:pt-4">
          {/* Barra azul principal */}
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 rounded-2xl bg-white/85 px-3 shadow-tarjeta ring-1 ring-borde/60 backdrop-blur sm:gap-4 sm:px-5">
            <span className="hidden shrink-0 sm:inline lg:hidden">
              <Logo compacto />
            </span>
            <BuscadorTemas />
            <div className="hidden flex-1 md:block" />
            {/* Controles agrupados con separación fija para que no se solapen */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <Indicadores />
              <span className="hidden h-7 w-px bg-borde sm:block" aria-hidden="true" />
              {/* En celulares el modo nocturno está en Perfil → Accesibilidad, para dejar espacio al buscador */}
              <span className="hidden sm:contents">
                <BotonTema />
              </span>
              <NavLink to="/perfil" className="flex items-center gap-3 rounded-xl p-1 hover:bg-marca-50 md:pl-2" aria-label="Perfil">
                <span className="hidden min-w-0 text-right md:block">
                  <span className="block max-w-40 truncate text-sm leading-tight font-extrabold text-tinta">{perfil.nombre}</span>
                  <span className="block truncate text-xs font-bold text-suave">{grado.nombre}</span>
                </span>
                <span className="flex shrink-0 rounded-full ring-2 ring-marca-200 ring-offset-2 ring-offset-superficie">
                  <Avatar nombre={perfil.nombre} color={perfil.avatar} emoji={perfil.emoji} tamano="size-9 text-sm" />
                </span>
              </NavLink>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 pt-2 pb-28 sm:px-5 lg:pb-10">
          <AvisoInstalar className="mb-3 lg:hidden" />
          <Outlet />
        </main>
      </div>

      {/* ---------- Barra inferior (tablets y celulares) ---------- */}
      <ToastHost />

      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-borde bg-lateral pb-[env(safe-area-inset-bottom)] lg:hidden">
        {ENLACES.map(({ to, icono: Icono, texto, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `flex flex-col items-center gap-1 py-2.5 text-xs font-bold ${isActive ? 'text-marca-700' : 'text-suave'}`}
          >
            {({ isActive }) => (
              <>
                <span className={`rounded-full px-5 py-1 ${isActive ? 'bg-linear-to-r from-marca-600 to-marca-500 text-white shadow-azul' : ''}`}>
                  <Icono className="size-5" aria-hidden="true" />
                </span>
                {texto}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
