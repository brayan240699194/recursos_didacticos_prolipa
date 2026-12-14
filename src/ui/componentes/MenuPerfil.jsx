// Menú del perfil del encabezado, compartido por la app del estudiante y el panel del docente.
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import BotonTema from './BotonTema.jsx';
import useCerrarFuera from '../hooks/useCerrarFuera.js';

/** Clases de una opción del menú (enlace o botón). */
export const ITEM_MENU = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-bold text-tinta hover:bg-marca-50';

/** Fila «Modo nocturno» con su interruptor. */
export function FilaModoNocturno() {
  return (
    <div className={`${ITEM_MENU} cursor-default justify-between hover:bg-transparent`}>
      Modo nocturno
      <BotonTema />
    </div>
  );
}

/**
 * `boton`: contenido del botón (avatar y, si se quiere, el nombre). `titulo` y `subtitulo` encabezan
 * el menú. `children(cerrar)` dibuja las opciones; `cerrar` oculta el menú tras elegir una.
 */
export default function MenuPerfil({ etiqueta, boton, titulo, subtitulo, children, arriba = false, sinFlecha = false, claseBoton = 'hover:bg-white/15 p-0.5 pr-1.5' }) {
  const [abierto, setAbierto] = useState(false);
  const cerrar = () => setAbierto(false);
  const ref = useCerrarFuera(abierto, cerrar);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        aria-expanded={abierto}
        aria-haspopup="menu"
        aria-label={etiqueta}
        className={`flex items-center gap-2 rounded-full transition ${claseBoton}`}
      >
        {boton}
        {!sinFlecha && <ChevronDown className={`size-4 text-suave transition ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />}
      </button>
      {abierto && (
        <div role="menu" className={`${arriba ? 'fixed bottom-16 left-3' : 'absolute top-full right-0 mt-2'} z-50 w-64 rounded-xl border border-borde bg-superficie p-1.5 text-tinta shadow-elevada`} style={{ animation: 'entrar 0.15s ease-out' }}>
          <div className="border-b border-borde px-3 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-extrabold">{titulo}</p>
            <p className="truncate text-xs text-suave">{subtitulo}</p>
          </div>
          {children(cerrar)}
        </div>
      )}
    </div>
  );
}
