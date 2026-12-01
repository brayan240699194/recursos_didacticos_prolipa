import { useEffect } from 'react';
import { CircleCheck, Lightbulb, Star, Volume2, X } from 'lucide-react';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';

export function BarraProgreso({ valor, color, className = '', etiqueta, alto = 'h-2.5' }) {
  const pct = Math.round(Math.max(0, Math.min(1, valor || 0)) * 100);
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-slate-200/80 ${alto} ${className}`}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={etiqueta}
    >
      <div className={`h-full rounded-full transition-[width] duration-500 ${color ? '' : 'bg-emerald-500'}`} style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function Estrellas({ cantidad = 0, total = 3, tamano = 'size-5' }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${cantidad} de ${total} estrellas`} role="img">
      {Array.from({ length: total }, (_, i) => (
        <Star key={i} className={`${tamano} ${i < cantidad ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'}`} aria-hidden="true" />
      ))}
    </span>
  );
}

/** Botón de altavoz: lee en voz alta (indispensable para niños que aún no leen con fluidez). */
export function BotonEscuchar({ texto, lang = 'es-EC', className = '', etiqueta = 'Escuchar' }) {
  const { soportado, hablar, hablando } = useSpeechSynthesis();
  if (!soportado) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        hablar(texto, { lang });
      }}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-marca-700 transition hover:bg-marca-100 ${hablando ? 'animate-latido' : ''} ${className}`}
      aria-label={`${etiqueta}: ${texto}`}
      title={etiqueta}
    >
      <Volume2 className="size-5" aria-hidden="true" />
    </button>
  );
}

export function Modal({ abierto, onCerrar, titulo, children }) {
  useEffect(() => {
    if (!abierto) return undefined;
    const esc = (e) => e.key === 'Escape' && onCerrar?.();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-[2px] sm:items-center" onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className="tarjeta w-full max-w-md animate-pop shadow-elevada" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          {titulo && <h2 className="text-xl font-black">{titulo}</h2>}
          <button type="button" onClick={onCerrar} className="rounded-lg p-1 text-suave hover:bg-slate-100" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Franja de retroalimentación inmediata (correcto / incorrecto). */
export function Retroalimentacion({ tipo, titulo, children, accion }) {
  if (!tipo) return null;
  const ok = tipo === 'ok';
  const Icono = ok ? CircleCheck : Lightbulb;
  return (
    <div
      role="status"
      aria-live="assertive"
      className={`mt-5 animate-entrar rounded-2xl border p-4 ${ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Icono className={`size-8 shrink-0 ${ok ? 'text-emerald-600' : 'text-amber-600'}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-black">{titulo}</p>
          {children && <div className="text-sm font-semibold opacity-90">{children}</div>}
        </div>
        {accion}
      </div>
    </div>
  );
}

/** Avatar sin mascota: iniciales sobre un color elegido por el estudiante. */
export const COLORES_AVATAR = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#e11d48', '#7c3aed', '#db2777', '#475569'];

export function Avatar({ nombre = '', color, emoji, tamano = 'size-10 text-base' }) {
  const iniciales = nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const fondo = color?.startsWith('#') ? color : COLORES_AVATAR[0];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-black text-white ${tamano}`} style={{ background: fondo }} aria-hidden="true">
      {emoji ? <span className="leading-none" style={{ fontSize: '1.15em' }}>{emoji}</span> : iniciales || '?'}
    </span>
  );
}
