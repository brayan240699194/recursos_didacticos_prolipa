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
function MenuDocente({ nombre, rol, email, onSalir, herramientas, enRiel = false, fijo = false }) {
  const avatar = <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#16264f] text-sm font-black text-white uppercase">{nombre.slice(0, 1)}</span>;
  return (
    <MenuPerfil
      etiqueta={`Perfil: ${nombre}`}
      titulo={nombre}
      subtitulo={email || rol}
      arriba={enRiel}
      sinFlecha={enRiel}
      claseBoton={enRiel ? 'w-full rounded-lg p-0.5 hover:bg-marca-50' : 'p-0.5 pr-1.5 hover:bg-marca-50'}
      boton={
        enRiel ? (
          <>
            {avatar}
            <span className={`min-w-0 flex-1 text-left leading-tight ${fijo ? 'opacity-100' : 'opacity-0 transition-opacity duration-150 group-hover/riel:opacity-100'}`}>
              <span className="block truncate text-sm font-extrabold text-tinta">{nombre}</span>
              <span className="block truncate text-xs text-suave">{rol}</span>
            </span>
          </>
        ) : avatar
      }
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
        perfil={<MenuDocente nombre={nombre} rol={rol} email={usuario?.email} onSalir={onSalir} herramientas={herramientas} enRiel fijo={fijo} />}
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

      <header className="sticky top-0 z-30 flex h-12 items-center max-sm:h-14 gap-2 border-b border-borde bg-superficie/95 px-3 backdrop-blur sm:gap-3 sm:px-5 lg:px-6">
        <button type="button" className="-ml-1 rounded-lg p-2 text-tinta hover:bg-superficie lg:hidden" aria-label="Abrir menú" onClick={() => setMenu(true)}>
          <Menu className="size-5" />
        </button>
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Ruta de la sección (p. ej. grado › asignatura › unidad › tema), si la hay. En celular reemplaza al título. */}
          <div id="slot-ruta" className="peer order-2 min-w-0 empty:hidden" />
          <h1 className="order-1 min-w-0 truncate font-display text-base font-black text-tinta peer-not-empty:max-sm:hidden sm:text-lg">{titulo}</h1>
        </div>
        {/* Hueco central: cada sección puede poner aquí sus filtros */}
        <div id="slot-filtros" className="hidden min-w-0 flex-1 justify-center empty:hidden md:flex" />
        <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
          {/* Hueco donde cada sección puede poner su buscador */}
          <div id="slot-buscador" className="min-w-0 empty:hidden sm:w-60" />
          {/* Hueco de la acción principal de la sección (p. ej. «Agregar unidad») */}
          <div id="slot-accion" className="shrink-0 empty:hidden" />
          {mostrarEstado && sucio && <span className={`max-sm:hidden rounded-full px-2.5 py-1 text-xs font-extrabold whitespace-nowrap bg-[#fbbf24] text-[#422006]`}>Sin guardar</span>}
          {acciones}
          <div className="lg:hidden">
            <MenuDocente nombre={nombre} rol={rol} email={usuario?.email} onSalir={onSalir} herramientas={herramientas} />
          </div>
        </div>
      </header>

      <div className="mt-3 flex gap-5 px-2 pb-3 sm:px-5 sm:pb-3 lg:px-6">
        <div className="h-[calc(100dvh-5rem)] min-w-0 flex-1 overflow-y-auto rounded-2xl border border-borde bg-superficie shadow-tarjeta">
          {/* Pestañas de las secciones del área (solo en celular: en escritorio están en el menú lateral) */}
          {delArea.length > 1 && (
            <div className="flex gap-1 overflow-x-auto border-b border-borde px-3 py-2 lg:hidden" role="tablist" aria-label={`Secciones de ${area.nombre}`}>
              {delArea.map(([id, x]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => elegir(id)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${tab === id ? ACTIVO : 'bg-fondo text-tinta/80'}`}>
                  {x.nombre}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-4 p-3 pb-8 sm:p-4 sm:pb-8">
            {avisos}
            <main className="min-w-0">{children}</main>
          </div>
        </div>
      </div>
      <ToastHost />
    </div>
  );
}
