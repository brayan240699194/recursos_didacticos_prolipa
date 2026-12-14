// Marco del panel del docente (estilo «suite»): barra de iconos que se despliega al pasar el mouse
// con las secciones de cada área, y el contenido en una tarjeta a página completa.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Menu, X } from 'lucide-react';
import useRielFijo from '../../ui/hooks/useRielFijo.js';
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
          {herramientas && (
            <div className="border-t border-borde pt-1" onClick={cerrar}>
              <p className="px-3 pt-1 pb-0.5 text-[11px] font-black tracking-wider text-suave uppercase">Copia de seguridad</p>
              {herramientas}
            </div>
          )}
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
function MenuMovil({ grupos, secciones, tab, elegir, nombre, rol, onCerrar }) {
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
        <nav className="flex-1 space-y-2 overflow-y-auto p-3">
          {grupos.map((g) => {
            const delGrupo = Object.entries(secciones).filter(([, s]) => s.grupo === g.id);
            return (
            <div key={g.id} className={delGrupo.length > 1 ? 'border-t border-borde pt-3 first:border-t-0 first:pt-0' : ''}>
              {/* Un área con una sola sección (Inicio) es una fila; con varias, una etiqueta */}
              {delGrupo.length > 1 && <p className="px-3 pb-1 text-[11px] font-black tracking-wider text-suave uppercase">{g.nombre}</p>}
              {delGrupo.map(([id, s]) => (
                  <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => elegir(id)} className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-bold ${tab === id ? ACTIVO : 'text-tinta/80 hover:bg-marca-50'}`}>
                    {(() => { const I = delGrupo.length > 1 ? s.Icono : g.Icono; return I && <I className="size-4 shrink-0" aria-hidden="true" />; })()}
                    {delGrupo.length > 1 ? s.nombre : g.nombre}
                  </button>
              ))}
            </div>
            );
          })}
        </nav>
        <div className="space-y-0.5 border-t border-borde p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Link to="/" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-bold text-tinta/80 hover:bg-marca-50">
            <Eye className="size-4 shrink-0" aria-hidden="true" /> Ver como estudiante
          </Link>
          <p className="truncate px-3 pt-2 text-xs leading-tight text-suave">
            <span className="block truncate font-extrabold text-tinta">{nombre}</span>
            {rol}
          </p>
        </div>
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
  // Menú lateral: en pantallas anchas arranca abierto (la misma preferencia que la app del estudiante).
  const [fijo, alternarRiel] = useRielFijo();
  const s = secciones[tab];
  const area = grupos.find((g) => g.id === s?.grupo) || grupos[0];
  const delArea = Object.entries(secciones).filter(([, x]) => x.grupo === area.id);
  // Título de la cabecera: la vista actual; si el área tiene una sola vista (Inicio), el nombre del área.
  const titulo = delArea.length > 1 ? s?.nombre || area.nombre : area.nombre;
  const elegir = (id) => {
    setTab(id);
    setMenu(false);
    window.scrollTo({ top: 0 });
  };
  // `usuario`: el de Firebase ({ email }) o el de la cuenta Prolipa ({ nombre, rolTexto }).
  const nombre = usuario?.nombre || (usuario?.email ? usuario.email.split('@')[0] : 'Docente');
  const rol = usuario?.rolTexto || (firebaseOn ? 'Administrador' : 'Modo de prueba');

  return (
    <div className={`min-h-dvh bg-fondo ${fijo ? 'lg:pl-64' : 'lg:pl-16'} dark:from-fondo dark:to-fondo`}>
      <Riel
        fijo={fijo}
        alternar={alternarRiel}
        pie={
          <div className="space-y-2 border-t border-borde pt-3">
            <Link to="/" className="flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-sm font-bold whitespace-nowrap text-tinta/75 transition-colors hover:bg-marca-50 hover:text-marca-700" title="Abre la app tal como la ve un estudiante">
              <Eye className="size-5 shrink-0" aria-hidden="true" /> Ver como estudiante
            </Link>
            <p className="truncate px-2.5 text-xs leading-tight text-suave">
              <span className="block truncate font-extrabold text-tinta">{nombre}</span>
              {rol}
            </p>
          </div>
        }
        grupos={grupos.map((g) => {
          const hijos = Object.entries(secciones).filter(([, x]) => x.grupo === g.id);
          // Un área con varias secciones es solo una etiqueta; cada sección es una fila con su ícono.
          const varias = hijos.length > 1;
          return {
            clave: g.id,
            nombre: g.nombre,
            Icono: g.Icono,
            activo: g.id === area.id,
            seccion: varias,
            onClick: () => elegir(hijos[0][0]),
            hijos: varias ? hijos.map(([id, x]) => ({ clave: id, nombre: x.nombre, Icono: x.Icono, activo: tab === id, onClick: () => elegir(id) })) : [],
          };
        })}
      />
      {menu && (
        <MenuMovil grupos={grupos} secciones={secciones} tab={tab} elegir={elegir} nombre={nombre} rol={rol} onCerrar={() => setMenu(false)} />
      )}

      <header className="barra-marca mx-3 mt-3 flex items-center gap-2 rounded-2xl px-3 py-2.5 sm:mx-5 sm:gap-3 lg:mx-6 lg:mt-4">
        <button type="button" className="-ml-1 rounded-lg p-2 text-tinta hover:bg-superficie lg:hidden" aria-label="Abrir menú" onClick={() => setMenu(true)}>
          <Menu className="size-5" />
        </button>
        <div className="min-w-0 leading-tight">
          <h1 className="truncate font-display text-lg font-black sm:text-xl">{titulo}</h1>
          {/* Con menú lateral (escritorio) el logo y el nombre ya están ahí: solo queda el área y el panel */}
          <p className="hidden truncate text-xs text-suave lg:block">
            {titulo !== area.nombre && `${area.nombre} · `}
            {firebaseOn ? 'Panel del docente' : 'Modo de prueba'}
          </p>
        </div>
        <span className="hidden h-8 w-px bg-borde sm:block lg:hidden" aria-hidden="true" />
        <div className="hidden items-center gap-2.5 sm:flex lg:hidden">
          <Logo compacto />
          <span className="leading-tight">
            <span className="block text-sm font-extrabold">Recursos didácticos</span>
            <span className="block text-xs text-suave">{firebaseOn ? 'Panel del docente' : 'Modo de prueba'}</span>
          </span>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
          {mostrarEstado && sucio && <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap bg-[#fbbf24] text-[#422006]`}>Sin guardar</span>}
          <MenuDocente nombre={nombre} rol={rol} email={usuario?.email} onSalir={onSalir} herramientas={herramientas} />
        </div>
      </header>

      <div className="mt-3 flex gap-5 px-2 pb-3 sm:mt-4 sm:px-5 sm:pb-5 lg:px-6">
        <div className="min-h-[calc(100dvh-5.5rem)] min-w-0 flex-1 rounded-2xl border border-borde bg-superficie shadow-tarjeta">
          {/* Franja superior solo si tiene algo: pestañas (celular) o ayuda/acciones. Vacía dejaba una línea y un hueco. */}
          {(delArea.length > 1 || s?.ayuda || acciones) && (
          <div className={`z-20 rounded-t-2xl sm:sticky sm:top-0 border-b border-borde bg-superficie/95 px-4 pt-3 pb-3 backdrop-blur sm:px-6 sm:pt-4 ${s?.ayuda || acciones ? '' : 'lg:hidden'}`}>
            {delArea.length > 1 && (
              <div className={`-mx-1 flex ${s?.ayuda || acciones ? 'mb-3' : ''} gap-1 overflow-x-auto pb-1 lg:hidden`} role="tablist" aria-label={`Secciones de ${area.nombre}`}>
                {delArea.map(([id, x]) => (
                  <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => elegir(id)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${tab === id ? ACTIVO : 'bg-fondo text-tinta/80'}`}>
                    {x.nombre}
                  </button>
                ))}
              </div>
            )}
            {(s?.ayuda || acciones) && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="mr-auto min-w-0">
                  {s?.ayuda && <p className="text-sm text-suave">{s.ayuda}</p>}
                </div>
                {acciones}
              </div>
            )}
          </div>
          )}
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
