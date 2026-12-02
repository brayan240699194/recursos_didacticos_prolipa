import { useEffect } from 'react';
import { CircleCheck, Lightbulb, Star, Volume2, X } from 'lucide-react';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';
import AvatarPersonaje from './AvatarPersonaje.jsx';
import { personajeDe } from '../../features/profile/avatares.js';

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

export function Modal({ abierto, onCerrar, titulo, children, ancho = 'max-w-md' }) {
  useEffect(() => {
    if (!abierto) return undefined;
    const esc = (e) => e.key === 'Escape' && onCerrar?.();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-[2px] sm:items-center" onClick={onCerrar}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className={`tarjeta max-h-[90dvh] w-full overflow-y-auto ${ancho} animate-pop shadow-elevada`} onClick={(e) => e.stopPropagation()}>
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

/**
 * Gráfico circular (donut) accesible. `valor` entre 0 y 1.
 * El centro muestra `children` (o el porcentaje si no se pasa nada).
 */
export function Donut({ valor = 0, color = 'var(--color-marca-600)', tamano = 96, grosor = 10, etiqueta, children, className = '' }) {
  const v = Math.max(0, Math.min(1, valor || 0));
  const r = (tamano - grosor) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className={`relative inline-grid shrink-0 place-items-center ${className}`}
      style={{ width: tamano, height: tamano }}
      role="img"
      aria-label={`${etiqueta ? `${etiqueta}: ` : ''}${Math.round(v * 100)} %`}
    >
      <svg width={tamano} height={tamano} viewBox={`0 0 ${tamano} ${tamano}`} className="-rotate-90" aria-hidden="true">
        <circle cx={tamano / 2} cy={tamano / 2} r={r} fill="none" stroke="var(--color-borde)" strokeWidth={grosor} />
        <circle
          cx={tamano / 2}
          cy={tamano / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={grosor}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset .6s ease' }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-center leading-tight" aria-hidden="true">
        {children ?? <span className="text-lg font-black tabular-nums">{Math.round(v * 100)}%</span>}
      </span>
    </div>
  );
}

/** Avatar sin mascota: iniciales o emoji sobre un degradado del color elegido por el estudiante. */
export const COLORES_AVATAR = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#e11d48', '#7c3aed', '#db2777', '#475569'];

/** Mezcla un color hex con blanco (t = 0 → igual, 1 → blanco). */
function aclarar(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => Math.round(x + (255 - x) * t));
  return `rgb(${c.join(' ')})`;
}

export function Avatar({ nombre = '', color, emoji, tamano = 'size-10 text-base', className = '' }) {
  const iniciales = nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const fondo = /^#[0-9a-f]{6}$/i.test(color || '') ? color : COLORES_AVATAR[0];
  const personaje = personajeDe(emoji);
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-black text-white shadow-[inset_0_-4px_0_rgb(0_0_0/0.15)] ${tamano} ${className}`}
      style={{ background: `radial-gradient(circle at 30% 25%, ${aclarar(fondo, 0.45)}, ${fondo} 70%)` }}
      aria-hidden="true"
    >
      {/* brillo superior */}
      <span className="pointer-events-none absolute inset-x-[18%] top-[8%] h-[28%] rounded-full bg-white/25 blur-[1px]" />
      {personaje ? (
        <AvatarPersonaje p={personaje} />
      ) : emoji ? (
        <span className="relative leading-none drop-shadow-[0_2px_2px_rgb(0_0_0/0.25)]" style={{ fontSize: '1.25em' }}>
          {emoji}
        </span>
      ) : (
        <span className="relative drop-shadow-sm">{iniciales || '?'}</span>
      )}
    </span>
  );
}
