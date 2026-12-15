// Marco de la app del estudiante: el mismo estilo «suite» del panel del docente.
// Escritorio: barra de iconos (Riel) que se despliega al pasar el mouse, con las asignaturas del
// grado siempre visibles. Celulares y tablets: barra inferior de pestañas.
import { useRef, useState } from 'react';
import useRielFijo from '../hooks/useRielFijo.js';
import useBarraAlDesplazar from '../hooks/useBarraAlDesplazar.js';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookOpen, Flame, House, KeyRound, LogOut, Trophy, UserRound, Users, Zap } from 'lucide-react';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { rachaVigente } from '../../dominio/progreso/gamificacion.js';
import { resumenPareja } from '../../dominio/pareja/configPareja.js';
import { Avatar } from '../componentes/Comunes.jsx';
import { Logo } from '../componentes/Iconos.jsx';
import MenuPerfil, { FilaModoNocturno, ITEM_MENU } from '../componentes/MenuPerfil.jsx';
import BuscadorTemas from './BuscadorTemas.jsx';
import Riel from './Riel.jsx';
import Campana from './Campana.jsx';
import useCerrarFuera from '../hooks/useCerrarFuera.js';
import { ToastHost } from '../componentes/Toast.jsx';
import BotonInstalar, { AvisoInstalar } from '../componentes/BotonInstalar.jsx';

// Indicadores de racha y XP en el encabezado (única ubicación: no se repiten en el inicio).
// Al tocarlos se abre una ayuda corta que explica cómo ganar cada uno.
function Indicadores() {
  const { progreso } = useProgress();
  const racha = rachaVigente(progreso.racha);
  const [abierto, setAbierto] = useState(false);
  const ref = useCerrarFuera(abierto, () => setAbierto(false));
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        className="flex items-center gap-1.5 rounded-full"
        aria-expanded={abierto}
        aria-haspopup="dialog"
        title="¿Cómo gano días seguidos y XP?"
        onClick={() => setAbierto((a) => !a)}
      >
        {/* Sobre la barra azul (igual en tema claro y oscuro): fondo blanco translúcido, número blanco e ícono de color. */}
        <span className="chip bg-white/15 px-2 ring-1 ring-white/25 sm:px-2.5">
          <Flame className={`size-4 ${racha ? 'text-[#fdba74]' : 'text-white/60'}`} aria-hidden="true" />
          <span className="sr-only">Días seguidos:</span>
          <span className="barra-num text-white tabular-nums">{racha}</span>
        </span>
        <span className="chip bg-white/15 px-2 ring-1 ring-white/25 sm:px-2.5">
          <Zap className="size-4 text-[#fde047]" aria-hidden="true" />
          <span className="sr-only">Puntos de experiencia:</span>
          <span className="barra-num text-white tabular-nums">{progreso.xp}</span>
        </span>
      </button>
      {abierto && (
        <div
          role="dialog"
          aria-label="Cómo ganar días seguidos y puntos"
          className="fixed inset-x-3 top-16 z-40 space-y-3 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-72 rounded-2xl border border-borde bg-superficie p-4 text-sm shadow-xl"
        >
          <p className="flex gap-2.5">
            <Flame className="mt-0.5 size-5 shrink-0 text-orange-500" aria-hidden="true" />
            <span>
              <strong className="block text-tinta">Días seguidos</strong>
              <span className="text-suave">Completa al menos una lección cada día. Si dejas pasar un día, vuelves a empezar desde 0.</span>
            </span>
          </p>
          <p className="flex gap-2.5">
            <Zap className="mt-0.5 size-5 shrink-0 text-amber-500" aria-hidden="true" />
            <span>
              <strong className="block text-tinta">Puntos de experiencia (XP)</strong>
              <span className="text-suave">Gánalos al terminar lecciones y juegos. Con 3 estrellas ganas más; al repetir una lección, ganas la mitad.</span>
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

/** Menú del perfil (encabezado): datos del estudiante, accesos, modo nocturno y cambiar de estudiante. */
function MenuEstudiante({ perfil, grado }) {
  const { seleccionarPerfil, sync } = useProgress();
  const volverAEntrar = sync === 'vencida' || sync === 'sinSesion';
  return (
    <MenuPerfil
      etiqueta={`Perfil: ${perfil.nombre}`}
      titulo={perfil.nombre}
      subtitulo={grado.nombre}
      boton={
        <>
          <span className="barra-nombre hidden min-w-0 pl-1.5 text-right md:block">
            <span className="block max-w-40 truncate text-sm leading-tight font-extrabold text-tinta">{perfil.nombre}</span>
            <span className="block truncate text-xs font-bold text-suave">{grado.nombre}</span>
          </span>
          <Avatar nombre={perfil.nombre} color={perfil.avatar} emoji={perfil.emoji} tamano="size-9 text-sm" />
        </>
      }
    >
      {(cerrar) => (
        <>
          <Link role="menuitem" to="/perfil" className={ITEM_MENU} onClick={cerrar}>
            <UserRound className="size-4 text-suave" aria-hidden="true" /> Mi perfil
          </Link>
          {volverAEntrar && (
            <Link role="menuitem" to="/perfil" className={`${ITEM_MENU} text-rose-700`} onClick={cerrar}>
              <KeyRound className="size-4" aria-hidden="true" /> Cuenta Prolipa: vuelve a entrar
            </Link>
          )}
          <FilaModoNocturno />
          <button role="menuitem" type="button" className={`${ITEM_MENU} border-t border-borde`} onClick={() => seleccionarPerfil(null)}>
            <LogOut className="size-4 text-suave" aria-hidden="true" /> Cerrar sesión
          </button>
        </>
      )}
    </MenuPerfil>
  );
}

export default function AppShell() {
  const { perfil } = useProgress();
  const { data, getGrado, materiasDeGrado } = useCurriculum();
  const { pathname } = useLocation();
  const grado = getGrado(perfil.grado);
  const materias = materiasDeGrado(grado.id);
  const hayPareja = resumenPareja(data, grado.id).ids.length > 0;
  // Menú lateral: en pantallas grandes arranca abierto (los iconos solos no dicen a dónde lleva cada uno).
  const [fijo, alternarRiel] = useRielFijo();
  // Celulares y tablets: al bajar, la barra se encoge a íconos y luego desaparece (como WhatsApp).
  const barra = useRef(null);
  useBarraAlDesplazar(barra);

  const grupos = [
    { clave: 'inicio', nombre: 'Inicio', Icono: House, to: '/', activo: pathname === '/' },
    {
      clave: 'materias',
      nombre: 'Asignaturas',
      Icono: BookOpen,
      to: '/',
      activo: pathname.startsWith('/materia/'),
      hijos: materias.map((m) => ({ clave: m.id, nombre: m.nombre, color: m.color, to: `/materia/${m.id}`, activo: pathname === `/materia/${m.id}` })),
    },
    ...(hayPareja ? [{ clave: 'pareja', nombre: 'Juegos en pareja', Icono: Users, to: '/pareja', activo: false }] : []),
    { clave: 'progreso', nombre: 'Mi progreso', Icono: Trophy, to: '/progreso', activo: pathname === '/progreso' },
  ];

  // Barra inferior (celulares): las pestañas principales, sin la lista de asignaturas.
  const pestanas = [
    { to: '/', Icono: House, texto: 'Inicio', end: true },
    ...(hayPareja ? [{ to: '/pareja', Icono: Users, texto: 'Pareja' }] : []),
    { to: '/progreso', Icono: Trophy, texto: 'Progreso' },
    { to: '/perfil', Icono: UserRound, texto: 'Perfil' },
  ];

  return (
    <div className={`min-h-dvh bg-fondo ${fijo ? 'lg:pl-64' : 'lg:pl-16'} dark:from-fondo dark:to-fondo`}>
      <Riel grupos={grupos} fijo={fijo} alternar={alternarRiel} arriba={<BuscadorTemas enMenu />} pie={<BotonInstalar className="w-full justify-center" />} />

      {/* Franja fija con el fondo de la app: al bajar, el contenido pasa por debajo y no se ve cortado por encima ni a
          los lados de la barra azul. El contenedor sticky mide siempre lo mismo (la franja va encima, en absoluto), así
          compactar o esconder la barra no mueve el contenido. En celular/tablet se compacta y se esconde al bajar. */}
      <div ref={barra} className="barra-movil pointer-events-none sticky top-0 z-30 h-[5.25rem]">
      <div className="barra-franja pointer-events-auto absolute inset-x-0 top-0 bg-fondo px-3 pt-3 pb-2 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-4 after:bg-linear-to-b after:from-fondo after:to-transparent after:content-[''] sm:px-6 lg:px-8">
      <header className="barra-marca rounded-2xl">
        <div className="barra-fila flex h-16 w-full items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
          {/* En escritorio (≥ lg) el logo ya está en el menú lateral (Riel): aquí solo en tablet. */}
          <Link to="/" className="barra-logo mr-1 hidden shrink-0 items-center gap-2.5 sm:flex lg:hidden" aria-label="Inicio">
            <Logo compacto />
            <span className="hidden leading-tight md:block">
              <span className="block text-sm font-extrabold">Recursos didácticos</span>
              <span className="block text-xs text-suave">{grado.nombre}</span>
            </span>
          </Link>
          {/* En escritorio el buscador vive en el menú lateral */}
          <div className="barra-buscar flex min-w-0 flex-1 lg:hidden">
            <BuscadorTemas />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <Campana perfilId={perfil.id} grado={grado} />
            <Indicadores />
            <span className="barra-sep hidden h-7 w-px bg-white/30 sm:block" aria-hidden="true" />
            <MenuEstudiante perfil={perfil} grado={grado} />
          </div>
        </div>
      </header>
      </div>
      </div>

      <main className="w-full px-3 pt-2 pb-28 sm:px-6 sm:pt-4 lg:px-8 lg:pb-10">
        <AvisoInstalar className="mb-3 lg:hidden" />
        <Outlet />
      </main>

      <ToastHost />

      {/* ---------- Barra inferior (tablets y celulares) ---------- */}
      <nav
        aria-label="Principal"
        className={`nav-inferior fixed inset-x-0 bottom-0 z-30 grid border-t border-borde bg-superficie/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden ${pestanas.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}
      >
        {pestanas.map(({ to, Icono, texto, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `flex flex-col items-center gap-1 py-2 text-xs font-bold ${isActive ? 'text-tinta' : 'text-suave'}`}
          >
            {({ isActive }) => (
              <>
                <span className={`rounded-full px-5 py-1 transition-colors ${isActive ? 'bg-[#16264f] text-white dark:bg-marca-600' : ''}`}>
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
