import { NavLink, Outlet } from 'react-router-dom';
import { Flame, House, Trophy, UserRound, Zap } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext.jsx';
import { useCurriculum } from '../../context/CurriculumContext.jsx';
import { rachaVigente } from '../../services/gamification.js';
import { Avatar } from '../ui/Comunes.jsx';
import { Logo } from '../ui/Iconos.jsx';
import BotonTema from '../ui/BotonTema.jsx';
import BuscadorTemas from './BuscadorTemas.jsx';
import { ToastHost } from '../ui/Toast.jsx';

const ENLACES = [
  { to: '/', icono: House, texto: 'Asignaturas', end: true },
  { to: '/progreso', icono: Trophy, texto: 'Mi progreso' },
  { to: '/perfil', icono: UserRound, texto: 'Perfil' },
];

// Indicadores en la barra azul (equivalente al indicador de actividad de la plataforma)
function Indicadores() {
  const { progreso } = useProgress();
  const racha = rachaVigente(progreso.racha);
  return (
    <div className="hidden items-center gap-2 sm:flex">
      <span className={`chip ${racha ? 'bg-orange-100 text-orange-600' : 'bg-slate-100 text-suave'}`} title="Días seguidos aprendiendo">
        <Flame className="size-4" aria-hidden="true" />
        <span className="sr-only">Racha:</span>
        <span className="text-tinta">{racha}</span>
      </span>
      <span className="chip bg-amber-100 text-amber-600" title="Puntos de experiencia">
        <Zap className="size-4" aria-hidden="true" />
        <span className="sr-only">XP:</span>
        <span className="text-tinta">{progreso.xp}</span>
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
        <nav aria-label="Principal" className="space-y-1.5 px-3">
          {ENLACES.map(({ to, icono: Icono, texto, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3.5 py-2.5 font-semibold transition ${
                  isActive ? 'bg-linear-to-r from-marca-600 to-marca-500 text-white shadow-azul' : 'text-tinta/80 hover:bg-white hover:text-marca-700'
                }`
              }
            >
              <Icono className="size-5" strokeWidth={1.8} aria-hidden="true" />
              {texto}
            </NavLink>
          ))}
        </nav>

        <div className="flex-1" />

        <p className="px-5 pb-4 text-[11px] font-semibold text-suave">© Editorial Prolipa · Vanguardia en educación</p>
      </aside>

      {/* ---------- Contenido ---------- */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 bg-fondo/90 px-3 pt-3 pb-3 backdrop-blur sm:px-5 sm:pt-4">
          {/* Barra azul principal */}
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 rounded-2xl bg-white/85 px-4 shadow-tarjeta ring-1 ring-borde/60 backdrop-blur sm:px-5">
            <span className="hidden sm:inline lg:hidden">
              <Logo compacto />
            </span>
            <BuscadorTemas />
            <div className="hidden flex-1 sm:block" />
            <Indicadores />
            <BotonTema />
            <NavLink to="/perfil" className="flex items-center gap-3 rounded-xl py-1 pl-2 hover:bg-marca-50" aria-label="Perfil">
              <span className="hidden min-w-0 text-right md:block">
                <span className="block max-w-48 truncate text-sm leading-tight font-extrabold text-tinta">{perfil.nombre}</span>
                <span className="block truncate text-xs font-bold text-suave">{grado.nombre}</span>
              </span>
              <span className="rounded-full ring-2 ring-marca-200">
                <Avatar nombre={perfil.nombre} color={perfil.avatar} emoji={perfil.emoji} tamano="size-10 text-sm" />
              </span>
            </NavLink>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-3 pt-2 pb-28 sm:px-5 lg:pb-10">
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
