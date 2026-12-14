// Menú del engrane de las tarjetas (unidades, temas, juegos…): un botón con engrane que abre una lista de acciones.
// Se dibuja fuera de la tarjeta (portal) para que nada lo recorte, se coloca solo hacia arriba o hacia abajo según el
// espacio, y se maneja con teclado: flechas, Inicio/Fin, Esc (vuelve al botón) y Tab (lo cierra).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Settings } from 'lucide-react';

const ANCHO_DEFECTO = 208; // px (w-52)
const MARGEN = 8;

/**
 * `opciones`: [{ texto, Icono?, onClick, peligro?, descripcion?, deshabilitada? }]. Las de `peligro` se separan
 * con una línea y van en rojo. `etiqueta`: texto para lectores de pantalla («Opciones de la unidad X»).
 * `activo`: resalta el botón (p. ej. mientras se edita ese elemento).
 */
export default function MenuEngrane({ opciones, etiqueta = 'Opciones', activo = false, className = '', Icono = Settings, sobreImagen = false, ancho = ANCHO_DEFECTO }) {
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState(null);
  const boton = useRef(null);
  const menu = useRef(null);

  const cerrar = (devolverFoco = false) => {
    setAbierto(false);
    if (devolverFoco) boton.current?.focus();
  };

  // Posición: pegado al borde derecho del botón; hacia arriba si abajo no cabe.
  useLayoutEffect(() => {
    if (!abierto || !boton.current) return;
    const r = boton.current.getBoundingClientRect();
    const alto = menu.current?.offsetHeight || opciones.length * 40 + 12;
    const left = Math.min(Math.max(MARGEN, r.right - ancho), window.innerWidth - ancho - MARGEN);
    const cabeAbajo = r.bottom + 6 + alto <= window.innerHeight - MARGEN;
    setPos(cabeAbajo ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 });
  }, [abierto, opciones.length, ancho]);

  // Cerrar al tocar fuera, desplazar o cambiar el tamaño; foco en la primera opción.
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => {
      if (!menu.current?.contains(e.target) && !boton.current?.contains(e.target)) cerrar();
    };
    const suelto = () => cerrar();
    document.addEventListener('pointerdown', fuera);
    window.addEventListener('resize', suelto);
    window.addEventListener('scroll', suelto, true);
    menu.current?.querySelector('[role=menuitem]:not([disabled])')?.focus();
    return () => {
      document.removeEventListener('pointerdown', fuera);
      window.removeEventListener('resize', suelto);
      window.removeEventListener('scroll', suelto, true);
    };
  }, [abierto, pos === null]);

  const teclas = (e) => {
    const items = [...menu.current.querySelectorAll('[role=menuitem]:not([disabled])')];
    const i = items.indexOf(document.activeElement);
    const ir = (n) => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus();
    };
    if (e.key === 'ArrowDown') ir(i + 1);
    else if (e.key === 'ArrowUp') ir(i - 1);
    else if (e.key === 'Home') ir(0);
    else if (e.key === 'End') ir(items.length - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      cerrar(true);
    } else if (e.key === 'Tab') cerrar();
  };

  const comunes = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors outline-none disabled:opacity-40';
  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-label={etiqueta}
        title={etiqueta}
        onClick={(e) => {
          e.stopPropagation();
          setPos(null);
          setAbierto(!abierto);
        }}
        className={`inline-flex size-8 shrink-0 items-center justify-center transition-colors ${
          sobreImagen
            ? `rounded-full ring-1 ring-white/30 text-white ${abierto ? 'bg-white/40' : 'bg-white/20 backdrop-blur-sm hover:bg-white/35'}`
            : `rounded-lg ${abierto || activo ? 'bg-marca-100 text-marca-700' : 'text-suave hover:bg-slate-100 hover:text-tinta'}`
        } ${className}`}
      >
        <Icono className="size-4" aria-hidden="true" />
      </button>
      {abierto &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            aria-label={etiqueta}
            onKeyDown={teclas}
            style={{ position: 'fixed', width: ancho, visibility: pos ? 'visible' : 'hidden', ...(pos || { top: 0, left: 0 }), animation: pos ? 'entrar 0.12s ease-out' : undefined }}
            className="z-[60] rounded-xl border border-borde bg-superficie p-1 text-tinta shadow-elevada"
          >
            {opciones.map((o, i) => (
              <div key={o.texto}>
                {o.peligro && i > 0 && <div className="my-1 border-t border-borde" role="separator" />}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={o.deshabilitada}
                  onClick={() => {
                    cerrar();
                    o.onClick?.();
                  }}
                  className={`${comunes} ${o.peligro ? 'text-rose-700 hover:bg-rose-50 focus-visible:bg-rose-50' : 'hover:bg-marca-50 focus-visible:bg-marca-50'}`}
                >
                  {o.Icono && <o.Icono className="size-4 shrink-0 opacity-80" aria-hidden="true" />}
                  <span className="min-w-0 flex-1">
                    {o.texto}
                    {o.descripcion && <span className="block text-[11px] font-normal text-suave">{o.descripcion}</span>}
                  </span>
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
