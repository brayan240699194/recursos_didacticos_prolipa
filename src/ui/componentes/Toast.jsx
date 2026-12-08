import { useEffect, useState } from 'react';
import { CircleCheck } from 'lucide-react';

/** Muestra un mensaje flotante breve («Cambios guardados») desde cualquier parte de la app. */
export function mostrarToast(texto = 'Cambios guardados') {
  window.dispatchEvent(new CustomEvent('aa:toast', { detail: texto }));
}

export function ToastHost() {
  const [mensaje, setMensaje] = useState(null);

  useEffect(() => {
    let tiempo;
    const alMostrar = (e) => {
      setMensaje({ texto: e.detail, id: Date.now() });
      clearTimeout(tiempo);
      tiempo = setTimeout(() => setMensaje(null), 2200);
    };
    window.addEventListener('aa:toast', alMostrar);
    return () => {
      window.removeEventListener('aa:toast', alMostrar);
      clearTimeout(tiempo);
    };
  }, []);

  if (!mensaje) return null;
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
