// Marco del panel del docente (estilo «suite»): barra de iconos que se despliega al pasar el mouse
// con las secciones de cada área, y el contenido en una tarjeta a página completa.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { Logo } from '../../ui/componentes/Iconos.jsx';
import MenuPerfil, { FilaModoNocturno, ITEM_MENU } from '../../ui/componentes/MenuPerfil.jsx';
import Riel, { ACTIVO } from '../../ui/layout/Riel.jsx';
import { ToastHost } from '../../ui/componentes/Toast.jsx';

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
function MenuDocente({ nombre, rol, email, onSalir, herramientas }) {
  return (
    <MenuPerfil
      etiqueta={`Perfil: ${nombre}`}
      titulo={nombre}
      subtitulo={email || rol}
      boton={<span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#16264f] text-sm font-black text-white uppercase">{nombre.slice(0, 1)}</span>}
    >
      {(cerrar) => (
        <>
          <Link role="menuitem" to="/" className={ITEM_MENU} title="Abre la app tal como la ve un estudiante">
            Ver como estudiante
          </Link>
          <FilaModoNocturno />
          <div className="border-t border-borde pt-1" onClick={cerrar}>
            {herramientas}
          </div>
          {onSalir && (
            <button role="menuitem" type="button" className={`${ITEM_MENU} border-t border-borde text-rose-700 hover:bg-rose-50`} onClick={onSalir}>
              Cerrar sesión
            </button>
          )}
        </>
      )}
    </MenuPerfil>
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
export default function MarcoAdmin({ secciones, grupos, tab, setTab, usuario, firebaseOn, sucio, herramientas, onSalir, acciones, avisos, mostrarEstado = true, children }) {
  const [menu, setMenu] = useState(false);
  const s = secciones[tab];
  const area = grupos.find((g) => g.id === s?.grupo) || grupos[0];
  const delArea = Object.entries(secciones).filter(([, x]) => x.grupo === area.id);
  const elegir = (id) => {
    setTab(id);
    setMenu(false);
    window.scrollTo({ top: 0 });
  };
  // `usuario`: el de Firebase ({ email }) o el de la cuenta Prolipa ({ nombre, rolTexto }).
  const nombre = usuario?.nombre || (usuario?.email ? usuario.email.split('@')[0] : 'Docente');
  const rol = usuario?.rolTexto || (firebaseOn ? 'Administrador' : 'Modo de prueba');

  return (
    <div className="min-h-dvh bg-linear-to-br from-[#e8effa] via-fondo to-[#f8eef5] lg:pl-16 dark:from-fondo dark:to-fondo">
      <Riel
        grupos={grupos.map((g) => {
          const hijos = Object.entries(secciones).filter(([, x]) => x.grupo === g.id);
          return {
            clave: g.id,
            nombre: g.nombre,
            Icono: g.Icono,
            activo: g.id === area.id,
            onClick: () => elegir(hijos[0][0]),
            hijos: hijos.length > 1 ? hijos.map(([id, x]) => ({ clave: id, nombre: x.nombre, activo: tab === id, onClick: () => elegir(id) })) : [],
          };
        })}
      />
      {menu && (
        <MenuMovil grupos={grupos} secciones={secciones} tab={tab} elegir={elegir} herramientas={herramientas} onCerrar={() => setMenu(false)} />
      )}

      <header className="flex items-center gap-2 px-3 sm:gap-3 pt-3 pb-2 sm:px-5 lg:px-6 lg:pt-4">
        <button type="button" className="-ml-1 rounded-lg p-2 text-tinta hover:bg-superficie lg:hidden" aria-label="Abrir menú" onClick={() => setMenu(true)}>
          <Menu className="size-5" />
        </button>
        <p className="min-w-0 truncate font-display text-lg font-black sm:text-xl">{area.nombre}</p>
        <span className="hidden h-8 w-px bg-borde sm:block" aria-hidden="true" />
        <div className="hidden items-center gap-2.5 sm:flex">
          <Logo compacto />
          <span className="leading-tight">
            <span className="block text-sm font-extrabold">Recursos didácticos</span>
            <span className="block text-xs text-suave">{firebaseOn ? 'Panel del docente' : 'Modo de prueba'}</span>
          </span>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {mostrarEstado && <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${sucio ? 'bg-[#fbbf24] text-[#422006]' : 'hidden bg-superficie text-suave ring-1 ring-borde sm:inline'}`}>{sucio ? 'Sin guardar' : 'Guardado'}</span>}
          <MenuDocente nombre={nombre} rol={rol} email={usuario?.email} onSalir={onSalir} herramientas={herramientas} />
        </div>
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
      <ToastHost />
    </div>
  );
}
