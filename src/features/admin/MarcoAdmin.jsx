// Marco del panel del docente: barra lateral (menú), encabezado azul y título con migas de pan.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, History, House, Menu, MoreHorizontal, UserRound, X } from 'lucide-react';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import { Logo } from '../../ui/componentes/Iconos.jsx';

const itemLateral = (activo) =>
  `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-bold transition ${
    activo ? 'bg-marca-600 text-white shadow-azul' : 'text-tinta/80 hover:bg-marca-50 hover:text-marca-700'
  }`;

/** Menú lateral: secciones agrupadas y herramientas. */
function Lateral({ secciones, tab, elegir, onVersiones, herramientas }) {
  const grupos = [...new Set(Object.values(secciones).map((s) => s.grupo))];
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-5 pb-4">
        <Logo compacto />
      </div>
      <nav aria-label="Secciones del panel" className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {grupos.map((g) => (
          <div key={g} className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-black tracking-wider text-suave uppercase">{g}</p>
            {Object.entries(secciones)
              .filter(([, s]) => s.grupo === g)
              .map(([id, s]) => (
                <button key={id} type="button" className={itemLateral(tab === id)} aria-current={tab === id ? 'page' : undefined} onClick={() => elegir(id)}>
                  <s.Icono className="size-[18px] shrink-0" aria-hidden="true" />
                  {s.nombre}
                </button>
              ))}
          </div>
        ))}
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-black tracking-wider text-suave uppercase">Herramientas</p>
          <button type="button" className={itemLateral(false)} onClick={onVersiones}>
            <History className="size-[18px] shrink-0" aria-hidden="true" />
            Versiones anteriores
          </button>
          <details className="group">
            <summary className={`${itemLateral(false)} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
              <MoreHorizontal className="size-[18px] shrink-0" aria-hidden="true" />
              <span className="flex-1">Más opciones</span>
              <ChevronRight className="size-4 transition group-open:rotate-90" aria-hidden="true" />
            </summary>
            <div className="mt-1 space-y-0.5 border-l-2 border-borde pl-2 ml-5">{herramientas}</div>
          </details>
        </div>
      </nav>
    </div>
  );
}

/** Botón de las herramientas de «Más opciones» (para pasar como `herramientas`). */
export function Herramienta({ children, peligro = false, ...props }) {
  return (
    <button
      type="button"
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] font-bold transition ${peligro ? 'text-[#be123c] hover:bg-[#fde2e0]' : 'text-tinta/80 hover:bg-marca-50'}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** Menú del perfil (encabezado): ver como estudiante, modo nocturno y cerrar sesión. */
function MenuPerfil({ nombre, rol, email, onSalir }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => !ref.current?.contains(e.target) && setAbierto(false);
    const tecla = (e) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  const item = 'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-bold text-tinta hover:bg-marca-50';
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} aria-haspopup="menu" className="flex items-center gap-2.5 rounded-xl py-1 pr-1 pl-2 text-right transition hover:bg-white/10">
        <span className="leading-tight">
          <span className="block max-w-[9rem] truncate text-sm font-extrabold sm:max-w-[14rem]">{nombre}</span>
          <span className="block text-[11px] font-semibold text-white/80">{rol}</span>
        </span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-white/40 bg-white/15">
          <UserRound className="size-[18px]" aria-hidden="true" />
        </span>
        <ChevronDown className={`size-4 text-white/80 transition ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {abierto && (
        <div role="menu" className="absolute top-full right-0 z-30 mt-2 w-64 rounded-xl border border-borde bg-superficie p-1.5 text-tinta shadow-elevada" style={{ animation: 'entrar 0.15s ease-out' }}>
          {email && <p className="truncate border-b border-borde px-3 pt-1.5 pb-2.5 text-xs text-suave">{email}</p>}
          <Link role="menuitem" to="/" className={item} title="Abre la app tal como la ve un estudiante">
            Ver como estudiante
          </Link>
          <div className={`${item} cursor-default hover:bg-transparent`}>
            Modo nocturno
            <BotonTema />
          </div>
          {onSalir && (
            <button role="menuitem" type="button" className={`${item} border-t border-borde text-rose-700 hover:bg-rose-50`} onClick={onSalir}>
              Cerrar sesión
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Estructura de la página. `acciones` va a la derecha del título (deshacer, publicar…);
 * `avisos` debajo del título (borrador, problemas). El menú se pliega en celulares.
 */
export default function MarcoAdmin({ secciones, tab, setTab, usuario, firebaseOn, sucio, onVersiones, herramientas, onSalir, acciones, avisos, children }) {
  const [menu, setMenu] = useState(false);
  const s = secciones[tab];
  useEffect(() => {
    if (!menu) return undefined;
    const f = (e) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [menu]);
  const elegir = (id) => {
    setTab(id);
    setMenu(false);
    window.scrollTo({ top: 0 });
  };
  const nombre = usuario?.email ? usuario.email.split('@')[0] : 'Docente';
  const lateral = <Lateral secciones={secciones} tab={tab} elegir={elegir} onVersiones={() => (setMenu(false), onVersiones())} herramientas={herramientas} />;

  return (
    <div className="min-h-dvh bg-fondo lg:grid lg:grid-cols-[256px_1fr]">
      <aside className="sticky top-0 hidden h-dvh border-r border-borde bg-lateral lg:block">{lateral}</aside>
      {menu && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú del panel">
          <button type="button" className="absolute inset-0 bg-black/40" aria-label="Cerrar menú" onClick={() => setMenu(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-lateral shadow-elevada" style={{ animation: 'entrar 0.2s ease-out' }}>
            <button type="button" className="absolute top-4 right-3 rounded-lg p-2 text-suave hover:bg-marca-50" aria-label="Cerrar menú" onClick={() => setMenu(false)}>
              <X className="size-5" />
            </button>
            {lateral}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col gap-4 p-3 sm:p-5">
        <header className="relative z-30 flex items-center gap-3 rounded-2xl bg-linear-to-r from-[#0b5ed7] to-[#1a6fe0] px-4 py-3 text-white shadow-azul sm:px-5">
          <button type="button" className="-ml-1 rounded-lg p-1.5 hover:bg-white/15 lg:hidden" aria-label="Abrir menú" onClick={() => setMenu(true)}>
            <Menu className="size-5" />
          </button>
          <p className="mr-auto truncate text-sm font-bold sm:text-base">Panel del docente</p>
          <span className={`hidden rounded-full px-2.5 py-1 text-xs font-extrabold sm:inline ${sucio ? 'bg-[#fbbf24] text-[#422006]' : 'bg-white/15'}`}>{sucio ? 'Borrador sin publicar' : 'Todo publicado'}</span>
          <MenuPerfil nombre={nombre} rol={firebaseOn ? 'Administrador' : 'Modo de prueba'} email={usuario?.email} onSalir={onSalir} />
        </header>

        <div className="sticky top-0 z-20 -mx-3 flex flex-wrap items-end gap-3 bg-fondo/95 px-3 pt-1 pb-2 backdrop-blur sm:-mx-5 sm:px-5">
          <div className="mr-auto min-w-0">
            <p className="flex items-center gap-1 text-xs font-semibold text-suave">
              <button type="button" onClick={() => elegir('resumen')} className="rounded p-0.5 text-marca-600 hover:bg-marca-50" aria-label="Ir al resumen">
                <House className="size-3.5" />
              </button>
              <ChevronRight className="size-3" aria-hidden="true" />
              {s?.nombre}
            </p>
            <h1 className="font-display text-xl font-black sm:text-2xl">{s?.nombre}</h1>
          </div>
          {acciones}
        </div>
        {s?.ayuda && <p className="-mt-4 text-sm text-suave">{s.ayuda}</p>}
        {avisos}
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
