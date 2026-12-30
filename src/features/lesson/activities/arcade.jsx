import { useEffect, useRef } from 'react';
import { Flame, Keyboard } from 'lucide-react';
import { enModoEvaluacion, quitarRacha } from '../../../dominio/comun/modoEvaluacion.js';

// Piezas de interfaz compartidas por las actividades clásicas en «modo arcade»:
// detección de táctil / movimiento reducido, vibración, teclado global, avisos y estilos (prefijo arc-).

export const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

export const prefiereReducido = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

/** ¿El evento viene de un campo de texto o de un botón/enlace con foco? (allí Enter ya hace su trabajo) */
export const enControl = (e) => !!e.target?.closest?.('input, textarea, select, [contenteditable="true"]');
export const enBoton = (e) => !!e.target?.closest?.('button, a, [role="button"]');

/** Teclado global mientras `activo`: llama `alPulsar(evento)` (se ignoran Ctrl/Alt/Meta y los campos de texto). */
export function useTeclado(alPulsar, activo = true) {
  const ref = useRef(alPulsar);
  ref.current = alPulsar;
  useEffect(() => {
    if (!activo) return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || enControl(e)) return;
      ref.current(e);
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  }, [activo]);
}

/** Aviso del juego (lectores de pantalla lo anuncian). */
export function AvisoJuego({ aviso, porDefecto = '' }) {
  const texto = enModoEvaluacion() ? quitarRacha(aviso?.texto) : aviso?.texto;
  return (
    <p
      role="status"
      aria-live="polite"
      className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.texto ? '' : 'enfoque-oculto'} ${aviso?.tipo === 'ok' ? 'text-emerald-700' : aviso?.tipo === 'mal' ? 'text-rose-700' : 'text-suave'}`}
    >
      {texto || porDefecto}
    </p>
  );
}

/** Fila de ayudas: racha visible y, en PC, las teclas disponibles. */
export function AyudasJuego({ racha: rachaBase = 0, teclas, tactil }) {
  const racha = enModoEvaluacion() ? 0 : rachaBase;
  if (racha < 2 && (tactil || !teclas)) return null;
  return (
    <div className="enfoque-oculto mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
      {racha > 1 && (
        <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
          <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
        </span>
      )}
      {!tactil && teclas && (
        <span className="pista-teclas chip bg-sky-100 text-sky-800">
          <Keyboard className="size-4" aria-hidden="true" /> {teclas}
        </span>
      )}
    </div>
  );
}

/**
 * Barra de «bonus de rapidez»: se vacía con una animación CSS (sin re-renderizar).
 * Solo informa: tardar no resta puntos. Se oculta con movimiento reducido.
 */
export function BarraBonus({ duracion, reinicio, activo = true, reducido }) {
  if (reducido) return null;
  return (
    <div className="mb-3 flex items-center gap-2" aria-hidden="true">
      <span className="text-[11px] font-extrabold tracking-wide text-amber-700 uppercase">Bonus</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
        <div
          key={reinicio}
          className="arc-bonus h-full rounded-full bg-amber-400"
          style={{ animationDuration: `${duracion}ms`, animationPlayState: activo ? 'running' : 'paused' }}
        />
      </div>
    </div>
  );
}

/** Puntos que suben y se desvanecen sobre el elemento (posición absoluta dentro de un contenedor relativo). */
export function PuntosFlotantes({ texto, clase = 'text-emerald-600' }) {
  if (!texto) return null;
  return (
    <span className={`arc-sube pointer-events-none absolute -top-2 left-1/2 z-20 text-xl font-black whitespace-nowrap ${clase}`} aria-hidden="true">
      {texto}
    </span>
  );
}

/** Animaciones propias del modo arcade (se respetan las preferencias de movimiento reducido). */
export function EstilosArcade() {
  return (
    <style>{`
      @keyframes arc-bonus { from { width: 100% } to { width: 0% } }
      .arc-bonus { animation-name: arc-bonus; animation-timing-function: linear; animation-fill-mode: forwards }
      @keyframes arc-sube { 0% { opacity: 0; transform: translate(-50%, 6px) scale(.8) } 20% { opacity: 1; transform: translate(-50%, 0) scale(1.1) } 100% { opacity: 0; transform: translate(-50%, -34px) scale(1) } }
      .arc-sube { animation: arc-sube .9s ease-out forwards }
      @keyframes arc-entra { from { opacity: 0; transform: translateY(10px) scale(.96) } to { opacity: 1; transform: none } }
      .arc-entra { animation: arc-entra .28s ease-out both }
      @keyframes arc-acierto { 0% { transform: scale(1) } 40% { transform: scale(1.06) } 100% { transform: scale(1) } }
      .arc-acierto { animation: arc-acierto .35s ease-out }
      @keyframes arc-tiembla { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-7px) } 40% { transform: translateX(6px) } 60% { transform: translateX(-4px) } 80% { transform: translateX(2px) } }
      .arc-tiembla { animation: arc-tiembla .4s ease-in-out }
      @keyframes arc-voltea { from { transform: rotateX(90deg); opacity: .2 } to { transform: none; opacity: 1 } }
      .arc-voltea { animation: arc-voltea .35s cubic-bezier(.34, 1.56, .64, 1) both }
      @keyframes arc-onda { 0%, 100% { transform: scaleY(.35) } 50% { transform: scaleY(1) } }
      .arc-onda { transform-origin: bottom; animation: arc-onda .9s ease-in-out infinite }
      @keyframes arc-brilla { 0%, 100% { box-shadow: 0 0 0 0 rgb(245 158 11 / .55) } 50% { box-shadow: 0 0 0 8px rgb(245 158 11 / 0) } }
      .arc-brilla { animation: arc-brilla 1.4s ease-out infinite }
      .arc-boton:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px }
      @media (prefers-reduced-motion: reduce) {
        .arc-sube, .arc-entra, .arc-acierto, .arc-tiembla, .arc-voltea, .arc-onda, .arc-brilla { animation: none }
        .arc-sube { display: none }
      }
    `}</style>
  );
}
