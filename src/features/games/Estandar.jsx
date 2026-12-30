import { Heart } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';

// ESTÁNDAR VISUAL DE LAS PLANTILLAS (el mismo en las 32). Una sola fila de arriba y una cinta de pregunta:
//   fila:     avance en segmentos (izquierda)  ·  corazones de vidas (derecha)  ·  [herramientas opcionales entre medio]
//   pregunta: cinta del color de la plantilla, botón de escuchar (parlante) blanco a la IZQUIERDA y texto blanco en negrita.
// Cada plantilla solo elige su color (`color`) y lo pasa por la variable --std-color. Colores vivos y planos, sin degradados ni emojis.
// Uso:  <style>{CSS_ESTANDAR}</style>  y luego  <FilaEstandar …/> + <CintaPregunta …/>  (o las piezas sueltas).

/** Avance en segmentos: `hechas` ya respondidas, la siguiente con borde y el resto vacías. */
export function ProgresoSeg({ hechas = 0, total = 1, etiqueta }) {
  return (
    <span className="std-prog" role="img" aria-label={etiqueta || `Pregunta ${Math.min(hechas + 1, total)} de ${total}`}>
      {Array.from({ length: total }, (_, k) => (
        <i key={k} className={k < hechas ? 'std-hecha' : k === hechas ? 'std-actual' : undefined} />
      ))}
    </span>
  );
}

/** Corazones de vidas: rojos los que quedan, grises los perdidos. */
export function VidasCorazones({ vidas = 3, maxVidas = 3 }) {
  return (
    <span className="std-vidas" role="img" aria-label={`${vidas} ${vidas === 1 ? 'vida' : 'vidas'}`}>
      {Array.from({ length: maxVidas }, (_, k) => (
        <Heart key={k} className={k < vidas ? 'std-vida std-vida-on' : 'std-vida'} aria-hidden="true" />
      ))}
    </span>
  );
}

/** Fila superior: avance a la izquierda, vidas a la derecha y, en medio, lo que pongas en `children`. */
export function FilaEstandar({ hechas, total, vidas, maxVidas, etiqueta, sobreVideo = false, children }) {
  return (
    <div className={`std-fila${sobreVideo ? ' std-sobre-video' : ''}`}>
      <ProgresoSeg hechas={hechas} total={total} etiqueta={etiqueta} />
      {children}
      {vidas != null && <VidasCorazones vidas={vidas} maxVidas={maxVidas ?? vidas} />}
    </div>
  );
}

/** Cinta de la pregunta: parlante blanco a la izquierda, texto blanco. `children` va a la derecha (p. ej. otro botón). */
export function CintaPregunta({ texto, etiqueta = 'Escuchar pregunta', children, className = '' }) {
  return (
    <div key={texto} className={`std-pregunta ${className}`.trim()}>
      <BotonEscuchar texto={texto} etiqueta={etiqueta} className="std-oir" />
      <h2>{texto}</h2>
      {children}
    </div>
  );
}

/** CSS del estándar. El color de la plantilla va en `--std-color` (hereda del contenedor o se pasa con style). */
export const CSS_ESTANDAR = `
.std-fila { display: flex; align-items: center; gap: .5rem; min-height: 2.1rem; min-width: 0; }
.std-prog { display: flex; gap: 3px; width: min(11rem, 36vw); min-width: 0; flex: 0 1 auto; }
.std-prog i { flex: 1 1 0; min-width: 0; max-width: 1.4rem; height: .6rem; border-radius: 999px; background: #cbd5e1; box-sizing: border-box; }
.std-prog .std-hecha { background: var(--std-color, #1a76fa); }
.std-prog .std-actual { background: #fff; border: 2px solid var(--std-color, #1a76fa); }
:root.oscuro .std-prog i:not(.std-hecha):not(.std-actual) { background: #475569; }
.std-vidas { margin-left: auto; display: inline-flex; gap: .15rem; flex: none; }
.std-vida { width: 1.6rem; height: 1.6rem; fill: #cbd5e1; color: #cbd5e1; }
.std-vida-on { fill: #dc2626; color: #dc2626; }
:root.oscuro .std-vida:not(.std-vida-on) { fill: #475569; color: #475569; }
.std-sobre-video .std-vida { filter: drop-shadow(0 1px 2px rgb(15 23 42 / .55)); }
.std-sobre-video .std-prog i:not(.std-hecha):not(.std-actual) { background: rgb(255 255 255 / .55); }
.std-pregunta { display: flex; align-items: center; gap: .5rem; min-width: 0; padding: .3rem .55rem .3rem .35rem; background: var(--std-color, #1a76fa); border-radius: .9rem; color: #fff; }
.std-pregunta h2 { flex: 1; min-width: 0; margin: 0; font-weight: 800; font-size: clamp(1rem, 4.2cqw, 1.35rem); line-height: 1.18; color: #fff; text-wrap: balance; }
.std-pregunta .std-oir { order: 0; flex: none; width: 2.75rem; height: 2.75rem; border-radius: .7rem; background: #fff; color: var(--std-color, #1a76fa); }
.std-pregunta { animation: std-entra .42s cubic-bezier(.2,.9,.3,1.25) backwards; box-shadow: 0 10px 22px -14px var(--std-color, #1a76fa); }
.std-pregunta .std-oir { animation: std-pop .5s .12s cubic-bezier(.2,.9,.3,1.5) backwards; transition: transform .15s; }
.std-pregunta .std-oir:active { transform: scale(.9); }
.std-prog i { transition: background-color .25s, border-color .25s; }
.std-prog .std-hecha { animation: std-seg .55s cubic-bezier(.2,.9,.3,1.6); }
.std-prog .std-actual { animation: std-late 1.6s ease-in-out infinite; }
.std-vida { transition: fill .3s, color .3s; transform-origin: 50% 55%; }
.std-vida:not(.std-vida-on) { animation: std-rompe .6s ease-out; }
@keyframes std-entra { from { opacity: 0; transform: translateY(-14px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes std-pop { from { opacity: 0; transform: scale(.4) rotate(-12deg); } to { opacity: 1; transform: none; } }
@keyframes std-seg { 0% { transform: scale(1); } 40% { transform: scale(1.7, 1.9); } 100% { transform: scale(1); } }
@keyframes std-late { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12, 1.25); } }
@keyframes std-rompe { 0% { transform: scale(1.5); } 20% { transform: scale(1.5) rotate(-14deg); } 40% { transform: scale(1.2) rotate(12deg); } 60% { transform: scale(.8) rotate(-8deg); } 100% { transform: scale(1); } }
@media (prefers-reduced-motion: reduce) { .std-pregunta, .std-pregunta .std-oir, .std-prog i, .std-vida { animation: none !important; } }
`;
