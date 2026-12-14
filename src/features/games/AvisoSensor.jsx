import { useEffect, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';

const VISIBLE_MS = 7000;

/**
 * Aviso flotante de por qué no se usa el giroscopio. No ocupa lugar en la página (no tapa ni empuja el juego)
 * y se oculta solo a los pocos segundos; también se cierra al tocarlo. Vuelve a salir si cambia el motivo.
 */
export default function AvisoSensor({ texto, detalle, extra }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(true);
    const t = setTimeout(() => setVisible(false), VISIBLE_MS);
    return () => clearTimeout(t);
  }, [texto, detalle]);

  if (!visible || !texto) return null;
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-4 z-50 flex justify-center">
      <button
        type="button"
        role="status"
        onClick={() => setVisible(false)}
        className="aviso-sensor pointer-events-auto flex max-w-md items-start gap-2 rounded-2xl bg-amber-50 p-3 text-left text-sm font-bold text-amber-900 shadow-xl ring-1 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-800"
      >
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          {texto} {extra}
          {detalle && <span className="mt-1 block text-xs font-semibold opacity-70">Detalle: {detalle}</span>}
        </span>
        <X className="mt-0.5 size-4 shrink-0 opacity-70" aria-label="Cerrar aviso" />
      </button>
      <style>{`.aviso-sensor{animation:aviso-sensor-in .25s ease-out}@keyframes aviso-sensor-in{from{opacity:0;transform:translateY(1rem)}}`}</style>
    </div>
  );
}
