import { Moon, Sun } from 'lucide-react';
import { useTema } from '../../app/tema.js';

/** Interruptor rápido entre modo claro y nocturno (sol / luna). */
export default function BotonTema({ className = '' }) {
  const { oscuro, alternar } = useTema();
  return (
    <button
      type="button"
      onClick={alternar}
      className={`relative flex h-9 w-16 shrink-0 items-center rounded-full p-1 transition-colors ${oscuro ? 'bg-indigo-500' : 'bg-amber-300'} ${className}`}
      role="switch"
      aria-checked={oscuro}
      aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo nocturno'}
      title={oscuro ? 'Modo claro' : 'Modo nocturno'}
    >
      <span
        className={`flex size-7 items-center justify-center rounded-full bg-white shadow transition-transform duration-300 ${oscuro ? 'translate-x-7' : 'translate-x-0'}`}
        style={{ backgroundColor: '#fff' }}
      >
        {oscuro ? <Moon className="size-4 fill-indigo-500 text-indigo-500" aria-hidden="true" /> : <Sun className="size-4 fill-amber-400 text-amber-500" aria-hidden="true" />}
      </span>
    </button>
  );
}
