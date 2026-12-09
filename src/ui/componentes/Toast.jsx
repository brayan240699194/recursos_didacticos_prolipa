import { useEffect, useState } from 'react';
import { CircleCheck, Info, X } from 'lucide-react';

/**
 * Muestra un mensaje flotante breve («Cambios guardados») desde cualquier parte de la app.
 * `tipo: 'info'` es un aviso de ayuda (azul, con botón para cerrarlo); `ms`, cuánto dura.
 */
export function mostrarToast(texto = 'Cambios guardados', { tipo = 'ok', ms } = {}) {
  window.dispatchEvent(new CustomEvent('aa:toast', { detail: { texto, tipo, ms: ms ?? (tipo === 'info' ? 7000 : 2200) } }));
}

/** Cierra el mensaje que se esté mostrando (p. ej. un aviso de ayuda al salir de su pantalla). */
export function ocultarToast() {
  window.dispatchEvent(new CustomEvent('aa:toast', { detail: null }));
}

export function ToastHost() {
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    let tiempo;
    const alMostrar = (e) => {
      clearTimeout(tiempo);
      if (!e.detail) return setMensaje(null);
      setMensaje({ ...e.detail, id: Date.now() });
      tiempo = setTimeout(() => setMensaje(null), e.detail.ms);
    };
    window.addEventListener('aa:toast', alMostrar);
    return () => {
      window.removeEventListener('aa:toast', alMostrar);
      clearTimeout(tiempo);
    };
  }, []);

  if (!mensaje) return null;
  if (mensaje.tipo === 'info')
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-8">
        <div
          key={mensaje.id}
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex max-w-md animate-pop items-start gap-2.5 rounded-2xl bg-[#16264f] py-3 pr-2 pl-4 text-sm font-semibold text-[#ffffff] shadow-elevada ring-2 ring-[#60a5fa]/50"
        >
          <Info className="mt-0.5 size-5 shrink-0 text-[#93c5fd]" aria-hidden="true" />
          <span className="flex-1">{mensaje.texto}</span>
          <button type="button" className="rounded-lg p-1 text-[#bfdbfe] hover:bg-[#ffffff]/10" aria-label="Cerrar aviso" onClick={() => setMensaje(null)}>
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-8">
      <div
        key={mensaje.id}
        role="status"
        aria-live="polite"
        className="animate-pop flex items-center gap-2 rounded-full bg-[#0f5132] px-5 py-3 text-sm font-extrabold text-white shadow-elevada ring-2 ring-[#34d399]/60"
      >
        <CircleCheck className="size-5 text-[#6ee7b7]" aria-hidden="true" />
        {mensaje.texto}
      </div>
    </div>
  );
}
