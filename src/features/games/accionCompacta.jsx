import { useEffect, useMemo, useRef } from 'react';
import { Heart } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';

// Marco compacto de los juegos de acción (carrera, kart, zona segura, salta y responde).
// Cabecera mínima (progreso + vidas + pregunta), la escena ocupa todo el espacio restante y el único mensaje de estado
// es un aviso corto que flota sobre la escena (sin ocupar alto). Las instrucciones y los controles NO se dibujan aquí:
// viven en la portada o, en una evaluación, en la franja «Cómo se responde» de la plataforma (`publicarAyuda`).
//
// Estructura:  <div class="tarjeta ac ac-<juego>"> <div class="ac-raiz">
//                <CabAccion … />                        (área «cab»)
//                <div class="ac-area"><div class="ac-escena …">…</div></div>   (área «esc»)
//                <div class="ac-controles">…</div>       (área «ctl», opcional)
//              </div></div>
// En vertical las áreas van en columna; en horizontal (≥ 640 px) la escena ocupa todo el espacio y la cabecera (y los
// controles) flotan sobre ella en la esquina izquierda: cada juego deja libre esa franja al encuadrar su mundo.

/** Corazones compactos (vidas). */
function Vidas({ vidas, maxVidas }) {
  return (
    <span className="ac-vidas" role="img" aria-label={`${vidas} ${vidas === 1 ? 'vida' : 'vidas'}`}>
      {Array.from({ length: maxVidas }, (_, k) => (
        <Heart key={k} className={k < vidas ? 'ac-vida ac-vida-on' : 'ac-vida'} aria-hidden="true" />
      ))}
    </span>
  );
}

/** Avance en segmentos (el mismo de las demás plantillas): hechas, la actual con borde y las que faltan. `actual` empieza en 1. */
function ProgresoLinea({ actual, total }) {
  return (
    <span className="ac-progreso" role="img" aria-label={`Pregunta ${actual} de ${total}`}>
      {Array.from({ length: total }, (_, k) => (
        <i key={k} className={k < actual - 1 ? 'ac-seg-hecha' : k === actual - 1 ? 'ac-seg-actual' : undefined} />
      ))}
    </span>
  );
}

/** Cabecera: avance y vidas en una fila y la pregunta en una tarjeta limpia con el botón de escuchar. `progreso`: { actual, total }. */
export function CabAccion({ progreso, vidas, maxVidas, pregunta, extra = null, claveRonda }) {
  return (
    <header className="ac-cab">
      <div className="ac-hud">
        <ProgresoLinea actual={progreso.actual} total={progreso.total} />
        {extra}
        <Vidas vidas={vidas} maxVidas={maxVidas} />
      </div>
      <div className="ac-pregunta" key={claveRonda}>
        <BotonEscuchar texto={pregunta} etiqueta="Escuchar pregunta" className="ac-oir" />
        <h2>{pregunta}</h2>
      </div>
    </header>
  );
}

/**
 * Aviso corto sobre la escena (un solo mensaje de estado). `aviso`: { tipo: 'ok' | 'mal' | 'info', texto, extra? }.
 * Con `semaforo` y sin aviso muestra las tres luces de «listo, preparados…» en lugar de un texto.
 */
export function AvisoEscena({ aviso, semaforo = false }) {
  if (!aviso?.texto && !semaforo) return null;
  return (
    <div className="ac-aviso-caja" role="status" aria-live="polite">
      {aviso?.texto ? (
        <div key={`${aviso.tipo}-${aviso.texto}`} className={`ac-aviso ac-aviso-${aviso.tipo || 'info'}`}>
          <p>{aviso.texto}</p>
          {aviso.extra && <small>{aviso.extra}</small>}
        </div>
      ) : (
        <div className="ac-semaforo" aria-hidden="true">
          <i style={{ '--c': '#dc2626', '--n': 0 }} />
          <i style={{ '--c': '#f59e0b', '--n': 1 }} />
          <i style={{ '--c': '#16a34a', '--n': 2 }} />
        </div>
      )}
    </div>
  );
}

/**
 * Cuenta los aciertos seguidos (solo en memoria, nunca se muestra) y devuelve la frase de ánimo cuando toca.
 * `acierto()` → frase o '' · `fallo()` → vuelve a cero.
 */
export function useSeguidas() {
  const n = useRef(0);
  return useMemo(
    () => ({
      acierto: () => {
        n.current = seguidasTras(n.current, true);
        return animoPorSeguidas(n.current);
      },
      fallo: () => {
        n.current = 0;
      },
    }),
    [],
  );
}

/**
 * Bucle de animación: llama a `cuadro(t, dt)` en cada cuadro mientras `activo`, y se detiene si la pestaña
 * se oculta (al volver retoma sin salto de tiempo). `dt` va en segundos y limitado a `dtMax`.
 */
export function useBucle(activo, cuadro, dtMax = 0.033) {
  const ultimo = useRef(cuadro);
  ultimo.current = cuadro;
  useEffect(() => {
    if (!activo) return undefined;
    let raf = 0;
    let antes = performance.now();
    const paso = (t) => {
      const dt = Math.min(dtMax, Math.max(0, (t - antes) / 1000));
      antes = t;
      ultimo.current(t, dt);
      raf = requestAnimationFrame(paso);
    };
    const arrancar = () => {
      antes = performance.now();
      raf = requestAnimationFrame(paso);
    };
    const visibilidad = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
      } else if (!raf) arrancar();
    };
    if (!document.hidden) arrancar();
    document.addEventListener('visibilitychange', visibilidad);
    return () => {
      document.removeEventListener('visibilitychange', visibilidad);
      cancelAnimationFrame(raf);
    };
  }, [activo, dtMax]);
}

/**
 * CSS del marco. `c` = clase propia del juego (p. ej. `ac-carrera`), `fondo` = degradado claro de la tarjeta,
 * `fondoOscuro` = el del tema oscuro, `acento` = color del juego (botones y detalles; con texto blanco ≥ 4,5:1).
 */
export function cssAccion(c, { fondo = 'linear-gradient(160deg,#f4f8ff,#eef2ff 60%,#f0f9ff)', fondoOscuro = 'linear-gradient(160deg,#0f172a,#111a2e 60%,#0f1f2e)', acento = '#1565d8' } = {}) {
  return `
.modo-juego > .tarjeta.${c} { --acento: ${acento}; --alto-juego: calc(100dvh - 7.5rem); height: var(--alto-juego); min-height: 0; padding: .5rem; overflow: hidden; border-radius: 1.5rem; display: flex; flex-direction: column; justify-content: stretch; }
.modo-juego > .tarjeta.${c} { background: ${fondo}; border: 1px solid color-mix(in srgb, ${acento} 18%, #fff); }
:root.oscuro .modo-juego > .tarjeta.${c} { background: ${fondoOscuro}; border-color: #26334d; }
.ajuste-caja > .modo-juego > .tarjeta.${c} { --alto-juego: 100%; height: 100%; }
@media (orientation: landscape) and (max-height: 500px) { .modo-juego > .tarjeta.${c} { --alto-juego: calc(100dvh - 3.5rem); } .ajuste-caja > .modo-juego > .tarjeta.${c} { --alto-juego: 100%; } }
.${c} .ac-raiz { --ac-col: clamp(11.5rem, 28vw, 20rem); position: relative; flex: 1; min-height: 0; display: grid; gap: .45rem; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; grid-template-areas: "cab" "esc" "ctl"; }
.${c} .ac-cab { grid-area: cab; display: flex; flex-direction: column; gap: .35rem; min-width: 0; align-self: start; }
.${c} .ac-area { grid-area: esc; min-height: 0; min-width: 0; container-type: size; display: grid; place-items: center; }
.${c} .ac-controles { grid-area: ctl; display: flex; justify-content: center; }
.${c} .ac-controles:empty { display: none; }
.${c} .ac-hud { display: flex; align-items: center; gap: .4rem; min-height: 2rem; }
.${c} .ac-progreso { display: flex; gap: 3px; width: min(11rem, 34vw); min-width: 0; }
.${c} .ac-progreso i { flex: 1 1 0; min-width: 0; max-width: 1.4rem; height: .6rem; border-radius: 999px; background: #cbd5e1; box-sizing: border-box; }
.${c} .ac-progreso .ac-seg-hecha { background: ${acento}; }
.${c} .ac-progreso .ac-seg-actual { background: #fff; border: 2px solid ${acento}; }
:root.oscuro .${c} .ac-progreso i:not(.ac-seg-hecha):not(.ac-seg-actual) { background: #475569; }
.${c} .ac-pastilla { display: inline-flex; align-items: center; gap: .3rem; padding: .15rem .65rem; border-radius: 999px; font-size: .9rem; font-weight: 800; line-height: 1.5; background: var(--color-superficie); color: ${acento}; box-shadow: 0 0 0 1px color-mix(in srgb, ${acento} 22%, transparent), 0 6px 14px -8px color-mix(in srgb, ${acento} 60%, transparent); font-variant-numeric: tabular-nums; white-space: nowrap; }
:root.oscuro .${c} .ac-pastilla { background: #1e293b; color: #bfdbfe; box-shadow: 0 0 0 1px #334155; }
.${c} .ac-vidas { margin-left: auto; display: inline-flex; gap: .15rem; }
.${c} .ac-vida { width: 1.6rem; height: 1.6rem; fill: #cbd5e1; color: #cbd5e1; }
.${c} .ac-vida-on { fill: #dc2626; color: #dc2626; }
:root.oscuro .${c} .ac-vida:not(.ac-vida-on) { fill: #475569; color: #475569; }
.${c} .ac-pregunta { display: flex; align-items: center; gap: .5rem; padding: .3rem .5rem .3rem .35rem; background: ${acento}; border-radius: .9rem; }
.${c} .ac-pregunta h2 { flex: 1; min-width: 0; margin: 0; font-size: clamp(.95rem, 2.4vmin + .35rem, 1.35rem); line-height: 1.22; font-weight: 800; color: #fff; text-wrap: balance; }
.${c} .ac-pregunta .ac-oir { order: 0; flex: none; width: 2.75rem; height: 2.75rem; border-radius: .7rem; background: #fff; color: ${acento}; }
.${c} .ac-escena { position: relative; overflow: hidden; border-radius: 1.25rem; width: 100cqw; height: 100cqh; box-shadow: 0 0 0 1px color-mix(in srgb, ${acento} 18%, transparent), 0 18px 38px -24px color-mix(in srgb, ${acento} 80%, #000); user-select: none; -webkit-user-select: none; touch-action: none; }
.${c} .ac-escena.ac-razon { width: min(100cqw, calc(100cqh * var(--r))); height: min(100cqh, calc(100cqw / var(--r))); }
.${c} .ac-escena > svg { display: block; width: 100%; height: 100%; }
.${c} .ac-aviso-caja { position: absolute; z-index: 5; left: 0; right: 0; top: .6rem; display: flex; justify-content: center; padding-inline: .6rem; pointer-events: none; }
.${c} .ac-aviso { max-width: 94%; padding: .45rem 1rem; border-radius: 999px; text-align: center; color: #fff; font-weight: 800; font-size: clamp(.95rem, 2.2vmin + .3rem, 1.2rem); line-height: 1.25; box-shadow: 0 12px 26px -12px rgba(15,23,42,.6); }
.${c} .ac-aviso p { margin: 0; }
.${c} .ac-aviso small { display: block; margin-top: .1rem; font-size: .85em; font-weight: 600; opacity: .95; }
.${c} .ac-aviso:has(small) { border-radius: 1.1rem; }
.${c} .ac-aviso-ok { background: #047857; }
.${c} .ac-aviso-mal { background: #be123c; }
.${c} .ac-aviso-info { background: #1565d8; }
.${c} .ac-semaforo { display: inline-flex; gap: .55rem; padding: .6rem .85rem; border-radius: 999px; background: #0f172a; box-shadow: 0 12px 26px -12px rgba(15,23,42,.7); }
.${c} .ac-semaforo i { width: 1.7rem; height: 1.7rem; border-radius: 50%; background: var(--c); animation: ac-luz .01s both; animation-delay: calc(var(--n) * .45s); }
.${c} .ac-tecla { display: inline-flex; align-items: center; justify-content: center; width: 4rem; height: 4rem; min-width: 3.5rem; min-height: 3.5rem; border-radius: 1.2rem; border: 0; color: ${acento}; background: rgba(255,255,255,.92); box-shadow: 0 10px 22px -10px rgba(15,23,42,.55), 0 0 0 1px color-mix(in srgb, ${acento} 25%, #fff); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-tap-highlight-color: transparent; }
.${c} .ac-tecla:not(:disabled):active { transform: scale(.95); }
.${c} .ac-tecla:disabled { opacity: .45; }
.${c} .ac-tecla svg { width: 2rem; height: 2rem; pointer-events: none; }
.${c} .ac-tecla-llena { background: ${acento}; color: #fff; box-shadow: 0 12px 24px -12px ${acento}; }
:root.oscuro .${c} .ac-tecla:not(.ac-tecla-llena) { background: rgba(30,41,59,.92); color: #bfdbfe; box-shadow: 0 10px 22px -10px #000, 0 0 0 1px #334155; }
.${c} .ac-tecla:focus-visible { outline: 3px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 5px ${acento}; }
@media (min-width: 640px) and (orientation: landscape) {
  .${c} .ac-raiz { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); grid-template-areas: "esc"; }
  .${c} .ac-cab { position: absolute; z-index: 6; left: .55rem; top: .55rem; width: var(--ac-col); }
  .${c} .ac-controles { position: absolute; z-index: 6; left: .55rem; bottom: .55rem; }
  .${c} .ac-pregunta { box-shadow: 0 12px 26px -12px rgba(15,23,42,.45); }
  .${c} .ac-pregunta h2 { font-size: clamp(.95rem, 1.2vw + .55rem, 1.3rem); }
  .${c} .ac-aviso-caja { padding-left: calc(var(--ac-col) + 1rem); }
}
@media (max-width: 640px) { .modo-juego > .tarjeta.${c} { padding: .4rem; border-radius: 1.1rem; } .${c} .ac-escena { border-radius: 1rem; } }
@media (orientation: landscape) and (max-height: 500px) { .${c} .ac-pregunta { padding-block: .25rem; } .${c} .ac-tecla { width: 3.5rem; height: 3.5rem; } .${c} .ac-hud { min-height: 1.8rem; } }
@keyframes ac-luz { from { background: #475569; } }
.${c} .ac-pregunta { animation: ac-pregunta-entra .42s cubic-bezier(.22,1,.36,1) backwards; }
.${c} .ac-aviso { animation: ac-aviso-entra .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.${c} .ac-aviso-mal { animation: ac-aviso-entra .4s cubic-bezier(.34,1.56,.64,1) backwards, ac-aviso-sacude .5s .1s ease-in-out; }
.${c} .ac-aviso-ok::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.5) 50%, transparent 70%); transform: translateX(-120%); animation: ac-brillo .8s .25s ease-out forwards; pointer-events: none; }
.${c} .ac-aviso { position: relative; overflow: hidden; }
.${c} .ac-vida { transition: fill .3s, color .3s; }
.${c} .ac-vida:not(.ac-vida-on) { animation: ac-vida-pierde .55s ease-out; }
.${c} .ac-progreso .ac-seg-hecha { animation: ac-seg-llena .45s cubic-bezier(.34,1.56,.64,1); transform-origin: left center; }
.${c} .ac-progreso .ac-seg-actual { animation: ac-seg-late 1.8s ease-in-out infinite; }
.${c} .ac-semaforo i { animation: ac-luz .01s both, ac-luz-pop .35s both; animation-delay: calc(var(--n) * .45s), calc(var(--n) * .45s); }
@keyframes ac-pregunta-entra { from { opacity: 0; transform: translateY(-.7rem) scale(.97); } }
@keyframes ac-aviso-entra { 0% { opacity: 0; transform: translateY(-.8rem) scale(.8); } 100% { opacity: 1; transform: none; } }
@keyframes ac-aviso-sacude { 0%, 100% { translate: 0; } 20% { translate: -7px; } 40% { translate: 6px; } 60% { translate: -4px; } 80% { translate: 3px; } }
@keyframes ac-brillo { to { transform: translateX(120%); } }
@keyframes ac-vida-pierde { 0% { transform: scale(1.35) rotate(-8deg); } 35% { transform: scale(.7) rotate(8deg); } 100% { transform: none; } }
@keyframes ac-seg-llena { from { transform: scaleX(.2); opacity: .5; } 60% { transform: scaleX(1.15); } }
@keyframes ac-seg-late { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }
@keyframes ac-luz-pop { from { transform: scale(.6); } 60% { transform: scale(1.15); } }
@media (prefers-reduced-motion: reduce) { .${c} :is(.ac-semaforo i, .ac-pregunta, .ac-aviso, .ac-aviso-mal, .ac-aviso-ok::after, .ac-vida, .ac-progreso .ac-seg-hecha, .ac-progreso .ac-seg-actual) { animation: none; } }
`;
}
