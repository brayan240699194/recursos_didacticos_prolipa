// Marco del panel del docente (estilo «suite»): barra de iconos que se despliega al pasar el mouse,
// menú secundario con las secciones del área y el contenido en una tarjeta a página completa.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Menu, X } from 'lucide-react';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import { Logo } from '../../ui/componentes/Iconos.jsx';

/** Cierra un menú flotante al tocar fuera o con Escape. */
function useCerrarFuera(abierto, cerrar) {
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => !ref.current?.contains(e.target) && cerrar();
    const tecla = (e) => e.key === 'Escape' && cerrar();
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto, cerrar]);
  return ref;
}

const ACTIVO = 'bg-[#16264f] text-white dark:bg-marca-600';

/** Texto que solo se ve con la barra desplegada. */
const soloAbierta = 'opacity-0 transition-opacity duration-150 group-hover/riel:opacity-100 group-has-[:focus-visible]/riel:opacity-100';

/**
 * Barra de iconos (escritorio). Cerrada muestra solo los iconos de las áreas; al pasar el mouse
 * se despliega sobre el contenido y cada área muestra siempre sus secciones.
 */
function Riel({ grupos, secciones, tab, area, elegir }) {
  return (
    <aside
      aria-label="Menú principal"
      className="group/riel fixed inset-y-0 left-0 z-40 hidden w-16 flex-col overflow-x-hidden overflow-y-auto border-r border-borde bg-superficie px-3 py-4 transition-[width,box-shadow] duration-200 hover:w-64 hover:shadow-elevada hover:delay-75 has-[:focus-visible]:w-64 has-[:focus-visible]:shadow-elevada lg:flex"
    >
      <div className="mb-5 flex h-10 shrink-0 items-center gap-3 px-1">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#16264f] font-display text-sm font-black text-white dark:bg-marca-600">P</span>
        <span className={`truncate text-sm leading-tight font-black whitespace-nowrap ${soloAbierta}`}>
          Prolipa
          <span className="block text-[11px] font-semibold text-suave">Recursos didácticos</span>
        </span>
      </div>
      <nav aria-label="Secciones del panel" className="space-y-1">
        {grupos.map((g) => {
          const hijos = Object.entries(secciones).filter(([, x]) => x.grupo === g.id);
          const activa = g.id === area;
          const varias = hijos.length > 1;
          return (
            <div key={g.id}>
              <button
                type="button"
                aria-current={!varias && activa ? 'page' : undefined}
                onClick={() => elegir(hijos[0][0])}
                className={`flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm font-bold whitespace-nowrap transition-colors ${
                  activa ? (varias ? 'bg-marca-50 text-marca-700' : ACTIVO) : 'text-tinta/75 hover:bg-marca-50 hover:text-marca-700'
                }`}
              >
                <g.Icono className="size-5 shrink-0" aria-hidden="true" />
                <span className={`flex-1 truncate ${soloAbierta}`}>{g.nombre}</span>
              </button>
              {varias && (
                <div className="mt-0.5 mb-1 hidden space-y-0.5 pl-[2.6rem] group-hover/riel:block group-has-[:focus-visible]/riel:block">
                  {hijos.map(([id, x]) => (
                    <button
                      key={id}
                      type="button"
                      aria-current={tab === id ? 'page' : undefined}
                      onClick={() => elegir(id)}
                      className={`flex w-full rounded-lg px-3 py-2 text-left text-[13px] font-bold whitespace-nowrap transition-colors ${tab === id ? ACTIVO : 'text-tinta/75 hover:bg-marca-50 hover:text-marca-700'}`}
                    >
                      {x.nombre}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

/** Botón de las herramientas de «Más opciones» (para pasar como `herramientas`). */
export function Herramienta({ children, peligro = false, ...props }) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-bold transition ${peligro ? 'text-[#be123c] hover:bg-[#fde2e0]' : 'text-tinta hover:bg-marca-50'}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** Menú del perfil (encabezado): ver como estudiante, modo nocturno, copias y cerrar sesión. */
function MenuPerfil({ nombre, rol, email, onSalir, herramientas }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useCerrarFuera(abierto, () => setAbierto(false));
  const item = 'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-bold text-tinta hover:bg-marca-50';
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setAbierto(!abierto)} aria-expanded={abierto} aria-haspopup="menu" aria-label={`Perfil: ${nombre}`} className="flex items-center gap-2 rounded-full p-0.5 pr-1.5 transition hover:bg-superficie">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#16264f] text-sm font-black text-white uppercase">{nombre.slice(0, 1)}</span>
        <ChevronDown className={`size-4 text-suave transition ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {abierto && (
        <div role="menu" className="absolute top-full right-0 z-50 mt-2 w-64 rounded-xl border border-borde bg-superficie p-1.5 text-tinta shadow-elevada" style={{ animation: 'entrar 0.15s ease-out' }}>
          <div className="border-b border-borde px-3 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-extrabold">{nombre}</p>
            <p className="truncate text-xs text-suave">{email || rol}</p>
          </div>
          <Link role="menuitem" to="/" className={item} title="Abre la app tal como la ve un estudiante">
            Ver como estudiante
          </Link>
          <div className={`${item} cursor-default hover:bg-transparent`}>
            Modo nocturno
            <BotonTema />
          </div>
          <div className="border-t border-borde pt-1" onClick={() => setAbierto(false)}>
            {herramientas}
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

/** Menú completo para celulares (cajón lateral). */
function MenuMovil({ grupos, secciones, tab, elegir, herramientas, onCerrar }) {
  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú del panel">
      <button type="button" className="absolute inset-0 bg-black/40" aria-label="Cerrar menú" onClick={onCerrar} />
      <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-superficie shadow-elevada" style={{ animation: 'entrar 0.2s ease-out' }}>
        <div className="flex items-center justify-between border-b border-borde px-4 py-3">
          <Logo compacto />
          <button type="button" className="rounded-lg p-2 text-suave hover:bg-marca-50" aria-label="Cerrar menú" onClick={onCerrar}>
            <X className="size-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto p-3">
          {grupos.map((g) => (
            <div key={g.id}>
              <p className="flex items-center gap-2 px-3 pb-1 text-xs font-black tracking-wider text-suave uppercase">
                <g.Icono className="size-4" aria-hidden="true" />
                {g.nombre}
              </p>
              {Object.entries(secciones)
                .filter(([, s]) => s.grupo === g.id)
                .map(([id, s]) => (
                  <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => elegir(id)} className={`flex w-full rounded-lg px-3 py-2.5 text-left text-sm font-bold ${tab === id ? ACTIVO : 'text-tinta/80 hover:bg-marca-50'}`}>
                    {s.nombre}
                  </button>
                ))}
            </div>
          ))}
          <div className="space-y-0.5 border-t border-borde pt-3">
            {herramientas}
          </div>
        </nav>
      </aside>
    </div>
  );
}

/**
 * Estructura de la página. `grupos` define las áreas de la barra de iconos ({ id, nombre, Icono });
 * cada sección pertenece a un área por su `grupo`. `acciones` va a la derecha del título
 * (deshacer, guardar…) y `avisos` debajo (cambios sin guardar, problemas).
 */
export default function MarcoAdmin({ secciones, grupos, tab, setTab, usuario, firebaseOn, sucio, herramientas, onSalir, acciones, avisos, children }) {
  const [menu, setMenu] = useState(false);
  const s = secciones[tab];
  const area = grupos.find((g) => g.id === s?.grupo) || grupos[0];
  const delArea = Object.entries(secciones).filter(([, x]) => x.grupo === area.id);
  const elegir = (id) => {
    setTab(id);
    setMenu(false);
    window.scrollTo({ top: 0 });
  };
  const nombre = usuario?.email ? usuario.email.split('@')[0] : 'Docente';

  return (
    <div className="min-h-dvh bg-linear-to-br from-[#e8effa] via-fondo to-[#f8eef5] lg:pl-16 dark:from-fondo dark:to-fondo">
      <Riel grupos={grupos} secciones={secciones} tab={tab} area={area.id} elegir={elegir} />
      {menu && (
        <MenuMovil grupos={grupos} secciones={secciones} tab={tab} elegir={elegir} herramientas={herramientas} onCerrar={() => setMenu(false)} />
      )}

      <header className="flex items-center gap-2 px-3 sm:gap-3 pt-3 pb-2 sm:px-5 lg:px-6 lg:pt-4">
        <button type="button" className="-ml-1 rounded-lg p-2 text-tinta hover:bg-superficie lg:hidden" aria-label="Abrir menú" onClick={() => setMenu(true)}>
          <Menu className="size-5" />
        </button>
        <p className="min-w-0 truncate font-display text-lg font-black sm:text-xl">{area.nombre}</p>
        <span className="hidden h-8 w-px bg-borde sm:block" aria-hidden="true" />
        <div className="mr-auto hidden items-center gap-2.5 sm:flex">
          <Logo compacto />
          <span className="leading-tight">
            <span className="block text-sm font-extrabold">Recursos didácticos</span>
            <span className="block text-xs text-suave">{firebaseOn ? 'Panel del docente' : 'Modo de prueba'}</span>
          </span>
        </div>
        <span className={`ml-auto rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap sm:ml-0 ${sucio ? 'bg-[#fbbf24] text-[#422006]' : 'hidden bg-superficie text-suave ring-1 ring-borde sm:inline'}`}>{sucio ? 'Sin guardar' : 'Guardado'}</span>
        <span className={sucio ? 'hidden' : 'ml-auto sm:hidden'} aria-hidden="true" />
        <MenuPerfil nombre={nombre} rol={firebaseOn ? 'Administrador' : 'Modo de prueba'} email={usuario?.email} onSalir={onSalir} herramientas={herramientas} />
      </header>

      <div className="flex gap-5 px-2 pb-3 sm:px-5 sm:pb-5 lg:px-6">
        <div className="min-h-[calc(100dvh-5.5rem)] min-w-0 flex-1 rounded-2xl border border-borde bg-superficie shadow-tarjeta">
          <div className="z-20 rounded-t-2xl sm:sticky sm:top-0 border-b border-borde bg-superficie/95 px-4 pt-3 pb-3 backdrop-blur sm:px-6 sm:pt-4">
            {delArea.length > 1 && (
              <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto pb-1 lg:hidden" role="tablist" aria-label={`Secciones de ${area.nombre}`}>
                {delArea.map(([id, x]) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => elegir(id)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${tab === id ? ACTIVO : 'bg-fondo text-tinta/80'}`}>
                    {x.nombre}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <div className="mr-auto min-w-0">
                <h1 className="font-display text-lg font-black sm:text-xl">{s?.nombre}</h1>
                {s?.ayuda && <p className="text-sm text-suave">{s.ayuda}</p>}
              </div>
              {acciones}
            </div>
          </div>
          <div className="space-y-4 p-3 sm:p-6">
            {avisos}
            <main className="min-w-0">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}
