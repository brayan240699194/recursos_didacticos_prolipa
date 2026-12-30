import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { animoPorSeguidas } from '../../dominio/comun/animo.js';

// Piezas de interfaz de los cuatro juegos de sensores (Fútbol del saber, Atrapa en el espacio, Sopla y navega y
// Sintoniza la radio): una sola cabecera mínima (avance en segmentos · pregunta · herramientas · vidas) y la escena a
// pantalla completa debajo. No hay pastillas de teclas ni textos de instrucción: eso lo dice la franja «Cómo se responde»
// de la plataforma. Los estilos van en `ESTILOS_SENSOR` (cada juego lo inyecta una vez en su tarjeta).
// También reúne lo que comparten los juegos de movimiento: vibración, permiso del giroscopio y bucle de animación.

/** Feedback háptico: solo si el navegador lo soporta (Android/Chrome; iOS lo ignora). */
export function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

/** ¿Es un celular o tablet? (pantalla táctil como entrada principal o disponible). */
export const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

export const reducirMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export const anguloPantalla = () => (typeof screen !== 'undefined' && screen.orientation ? screen.orientation.angle : Number(window.orientation) || 0);

/**
 * iOS 13+ exige pedir permiso a los sensores dentro de un gesto del usuario (clic).
 * Se llama UNA sola vez y sin ningún await previo: en iOS orientación y movimiento son el mismo
 * permiso («Movimiento y orientación»), y una segunda solicitud puede anular la primera.
 * Devuelve { estado: 'ok' | 'denegado' | 'gesto' | 'inseguro', detalle? }.
 */
export function pedirPermisoSensores() {
  if (typeof window === 'undefined') return Promise.resolve({ estado: 'denegado' });
  if (window.isSecureContext === false) return Promise.resolve({ estado: 'inseguro' });
  const O = window.DeviceOrientationEvent;
  const M = window.DeviceMotionEvent;
  const C = O && typeof O.requestPermission === 'function' ? O : M && typeof M.requestPermission === 'function' ? M : null;
  if (!C) return Promise.resolve({ estado: 'ok' }); // Android y otros: no piden permiso
  try {
    return C.requestPermission().then(
      (r) => ({ estado: r === 'granted' ? 'ok' : 'denegado' }),
      // NotAllowedError: Safari no consideró el toque como gesto del usuario
      (e) => ({ estado: 'gesto', detalle: e?.message || String(e) }),
    );
  } catch (e) {
    return Promise.resolve({ estado: 'gesto', detalle: e?.message || String(e) });
  }
}

/** Comprueba que el giroscopio envía lecturas reales (algunos equipos tardan en emitir la primera). */
export function detectarSensores(espera = 2500) {
  return new Promise((resolver) => {
    if (!esTactil() || !('DeviceOrientationEvent' in window)) return resolver(false);
    let listo = false;
    const fin = (v) => {
      if (listo) return;
      listo = true;
      window.removeEventListener('deviceorientation', oir);
      window.removeEventListener('devicemotion', oirMov);
      resolver(v);
    };
    const oir = (e) => e.beta != null && e.gamma != null && fin(true);
    // Si llega el acelerómetro pero aún no la orientación, se espera un poco más a esta.
    const oirMov = (e) => e.accelerationIncludingGravity?.x != null && setTimeout(() => fin(false), 1500);
    window.addEventListener('deviceorientation', oir);
    window.addEventListener('devicemotion', oirMov);
    setTimeout(() => fin(false), espera);
  });
}

/** Brave bloquea los sensores de movimiento con su protección anti-rastreo. */
const esBrave = () => typeof navigator !== 'undefined' && !!navigator.brave;

/** Por qué no se usa el giroscopio en un celular o tablet (textos cortos). */
export const MOTIVOS_GIRO = {
  inseguro: 'El giroscopio necesita una página segura (https).',
  denegado: 'Sin permiso para el giroscopio. En iPhone: cierra Safari, ábrelo de nuevo y toca «Permitir».',
  brave: 'Brave bloquea el giroscopio. Desactiva su protección para este sitio o usa Chrome o Safari.',
  gesto: 'Toca el botón del giroscopio y elige «Permitir».',
  sinsensor: 'Este equipo no envía lecturas del giroscopio.',
};

/** Motivo (clave de `MOTIVOS_GIRO`) por el que no hay sensores, o null si funcionan. */
export const motivoSensores = (estado, hay) => (hay ? null : estado === 'inseguro' ? estado : esBrave() ? 'brave' : estado === 'ok' ? 'sinsensor' : estado);

/**
 * Bucle de animación que se detiene con la pestaña oculta y retoma sin saltos al volver.
 * `cuadro(t, dt)` recibe el instante y los segundos desde el cuadro anterior (limitados a `dtMax`). Devuelve la función que lo detiene.
 */
export function iniciarBucle(cuadro, dtMax = 0.032) {
  let raf = 0;
  let anterior = performance.now();
  const paso = (t) => {
    const dt = Math.min(dtMax, (t - anterior) / 1000);
    anterior = t;
    cuadro(t, dt);
    raf = requestAnimationFrame(paso);
  };
  const visibilidad = () => {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    anterior = performance.now();
    raf = requestAnimationFrame(paso);
  };
  document.addEventListener('visibilitychange', visibilidad);
  if (!document.hidden) raf = requestAnimationFrame(paso);
  return () => {
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', visibilidad);
  };
}

/**
 * Mensaje al acertar: la frase de ánimo al 3.º, 6.º, 9.º… acierto seguido; si no, la explicación del docente o «¡Correcto!».
 * Con ánimo y explicación juntas, la frase va primero (no se pierde lo que enseña la pregunta).
 */
export function mensajeAcierto(seguidas, explicacion) {
  const animo = animoPorSeguidas(seguidas);
  if (animo) return explicacion ? `${animo} ${explicacion}` : animo;
  return explicacion || '¡Correcto!';
}

/**
 * Mide la escena (`ref`) y la sigue: devuelve su tamaño real `dim` y el tablero lógico `tab` que le corresponde
 * (`tableroDe(ancho, alto)`, una función fija del módulo). Si la forma de la pantalla cambia de verdad (la franja de ayuda
 * de la plataforma se cierra, se gira el equipo) el tablero se vuelve a armar; con cambios pequeños se queda igual.
 */
export function useMedidaEscena(ref, activo, tableroDe, porDefecto) {
  const [dim, setDim] = useState(null);
  useLayoutEffect(() => {
    if (!activo) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    const forma = (t) => t.ancho / t.alto;
    const medir = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (!(cw > 0 && ch > 0)) return;
      setDim((d) => {
        if (d && Math.abs(forma(tableroDe(d.cw, d.ch)) - forma(tableroDe(cw, ch))) / forma(tableroDe(d.cw, d.ch)) < 0.06) return d;
        return { cw, ch };
      });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, activo, tableroDe]);
  const tab = useMemo(() => (dim ? tableroDe(dim.cw, dim.ch) : porDefecto), [dim, tableroDe, porDefecto]);
  return { dim, tab };
}

/** Corazones de las vidas (SVG propio, compactos). */
export function Corazones({ vidas, maxVidas }) {
  return (
    <span className="sx-vidas" role="img" aria-label={`${vidas} ${vidas === 1 ? 'vida' : 'vidas'}`}>
      {Array.from({ length: maxVidas }, (_, i) => (
        <svg key={i} viewBox="0 0 24 24" className={i < vidas ? 'sx-vida' : 'sx-vida sx-vida-off'} aria-hidden="true">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      ))}
    </span>
  );
}

/** Avance de la evaluación en segmentos: hechas, la actual (con borde) y las que faltan. Sin números. */
export function Progreso({ actual, total }) {
  return (
    <span className="sx-prog" role="img" aria-label={`Pregunta ${actual + 1} de ${total}`}>
      {Array.from({ length: total }, (_, k) => (
        <i key={k} className={k < actual ? 'sx-seg-hecha' : k === actual ? 'sx-seg-actual' : undefined} />
      ))}
    </span>
  );
}

/** Botón cuadrado de la cabecera (recalibrar, usar el dedo…). La etiqueta se ve solo en cabeceras anchas. */
export function BotonHerramienta({ Icono, etiqueta, onClick, activo = false }) {
  return (
    <button type="button" className={`sx-btn${activo ? ' sx-btn-on' : ''}`} onClick={onClick} aria-label={etiqueta} title={etiqueta}>
      <Icono className="size-5" aria-hidden="true" />
      <span className="sx-btn-txt">{etiqueta}</span>
    </button>
  );
}

/**
 * Cabecera de una sola fila en pantallas anchas y de dos filas en celular vertical:
 * avance, pregunta (cinta azul), herramientas opcionales y vidas.
 */
export function Cabecera({ actual, total, vidas, maxVidas, pregunta, children }) {
  return (
    <div className="sx-cab">
      <Progreso actual={actual} total={total} />
      <div className="sx-cinta">
        <BotonEscuchar texto={pregunta} etiqueta="Escuchar pregunta" className="sx-escuchar" />
        <h2>{pregunta}</h2>
      </div>
      {children ? <div className="sx-tools">{children}</div> : null}
      <Corazones vidas={vidas} maxVidas={maxVidas} />
    </div>
  );
}

/** Tarjeta del juego: ocupa todo el alto libre (sin scroll) y contiene la cabecera y la escena. */
export function MarcoSensor({ clase, children, ...resto }) {
  return (
    <div className={`tarjeta sx ${clase}`} {...resto}>
      <style>{ESTILOS_SENSOR}</style>
      {children}
    </div>
  );
}

/** Aviso corto que flota dentro de la escena (acierto, error…). Es el único mensaje de estado. */
export function Aviso({ aviso }) {
  return (
    <div className="sx-aviso-caja" role="status" aria-live="assertive">
      {aviso?.texto ? (
        <p key={aviso.texto} className="sx-aviso" data-tipo={aviso.tipo}>
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}

const VISIBLE_MOTIVO_MS = 4500;

/**
 * Nota discreta, arriba de la escena, de por qué no se usa el sensor o el micrófono. No tapa los controles de abajo,
 * se oculta sola y se cierra al tocarla; vuelve a salir si cambia el motivo.
 */
export function AvisoMotivo({ texto, detalle }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    setVisible(true);
    const t = setTimeout(() => setVisible(false), VISIBLE_MOTIVO_MS);
    return () => clearTimeout(t);
  }, [texto, detalle]);
  if (!visible || !texto) return null;
  return (
    <button type="button" role="status" className="sx-motivo" onClick={() => setVisible(false)} title={detalle || undefined}>
      <Info className="size-5 shrink-0" aria-hidden="true" />
      <span>{texto}</span>
    </button>
  );
}

export const ESTILOS_SENSOR = `
.tarjeta.sx { --sx-azul: #1d4ed8; --sx-azul2: #1e40af; display: flex; flex-direction: column; gap: .45rem; padding: .5rem; overflow: hidden; container-type: inline-size; position: relative; }
.modo-juego > .tarjeta.sx { --alto-juego: calc(100dvh - 7.5rem); height: var(--alto-juego); min-height: 0; }
.ajuste-caja > .modo-juego > .tarjeta.sx { height: 100%; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.sx { max-width: none !important; border-radius: 0; }
@media (orientation: landscape) and (max-height: 500px) { .modo-juego > .tarjeta.sx { --alto-juego: calc(100dvh - 3.5rem); } .tarjeta.sx { padding: .35rem; gap: .3rem; } }
.sx-cab { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: .4rem .6rem; flex: none; }
.sx-prog { grid-area: 1 / 1; display: flex; gap: 3px; width: min(11rem, 34cqw); min-width: 0; }
.sx-prog i { flex: 1 1 0; min-width: 0; max-width: 1.4rem; height: .6rem; border-radius: 999px; background: #cbd5e1; box-sizing: border-box; }
.sx-prog .sx-seg-hecha { background: var(--sx-azul); }
.sx-prog .sx-seg-actual { background: #fff; border: 2px solid var(--sx-azul); }
.sx-tools { grid-area: 1 / 1; justify-self: end; display: flex; gap: .35rem; }
.sx-vidas { grid-area: 1 / 2; display: inline-flex; gap: .15rem; }
.sx-vida { width: 1.6rem; height: 1.6rem; fill: #dc2626; }
.sx-vida-off { fill: #cbd5e1; }
.sx-cinta { grid-area: 2 / 1 / 3 / 3; display: flex; align-items: center; gap: .5rem; min-width: 0; padding: .3rem .5rem .3rem .35rem; color: #fff; background: var(--sx-azul); border-radius: .9rem; }
.sx-cinta h2 { flex: 1; margin: 0; min-width: 0; font-weight: 800; font-size: clamp(1rem, 4.2cqw, 1.35rem); line-height: 1.15; color: #fff; text-wrap: balance; }
.sx-cinta .sx-escuchar { width: 2.75rem; height: 2.75rem; background: #fff; color: var(--sx-azul); border-radius: .7rem; }
.sx-btn { display: inline-flex; align-items: center; justify-content: center; gap: .35rem; min-width: 2.75rem; height: 2.75rem; padding: 0 .6rem; border-radius: .8rem; border: 2px solid #cbd5e1; background: #fff; color: var(--sx-azul2); font-weight: 700; font-size: .875rem; transition: background .15s; }
.sx-btn:hover { background: #eff6ff; }
.sx-btn:active { background: #dbeafe; }
.sx-btn-on { background: #eff6ff; border-color: var(--sx-azul); }
.sx-btn-txt { display: none; }
@container (min-width: 560px) {
  .sx-cab { grid-template-columns: auto 1fr auto auto; }
  .sx-prog { grid-area: 1 / 1; width: 9rem; }
  .sx-cinta { grid-area: 1 / 2; }
  .sx-tools { grid-area: 1 / 3; }
  .sx-vidas { grid-area: 1 / 4; }
  .sx-btn-txt { display: inline; }
}
.sx-escena { position: relative; flex: 1 1 0; min-height: 0; border-radius: 1rem; overflow: hidden; container-type: size; isolation: isolate; box-shadow: 0 0 0 1px rgb(16 24 40 / .1); }
.sx-lienzo { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; user-select: none; -webkit-user-select: none; }
.sx-aviso-caja { position: absolute; left: .6rem; right: .6rem; bottom: .6rem; display: flex; justify-content: center; pointer-events: none; z-index: 5; }
.sx-aviso { margin: 0; max-width: 34rem; padding: .5rem 1rem; border-radius: 999px; font-weight: 800; font-size: clamp(.95rem, 3.4cqw, 1.1rem); line-height: 1.2; text-align: center; color: #fff; background: rgb(15 23 42 / .88); animation: sx-entra .2s ease-out; }
.sx-aviso[data-tipo="ok"] { background: #047857; }
.sx-aviso[data-tipo="mal"] { background: #be123c; }
.sx-aviso[data-tipo="info"] { background: #92400e; }
@keyframes sx-entra { from { opacity: 0; } }
.sx-motivo { position: absolute; top: .5rem; left: .5rem; right: .5rem; z-index: 6; display: flex; align-items: center; gap: .5rem; margin: 0 auto; max-width: 30rem; padding: .5rem .75rem; border: 0; border-radius: .8rem; text-align: left; font-weight: 700; font-size: .875rem; line-height: 1.25; color: #78350f; background: #fef3c7; box-shadow: 0 0 0 1px #fcd34d; }
.sx-cta { display: inline-flex; align-items: center; justify-content: center; gap: .5rem; padding: .7rem 1.3rem; min-height: 3.5rem; border-radius: 999px; border: 0; font-weight: 800; font-size: 1.125rem; color: #fff; background: var(--sx-azul); transition: background .15s; }
.sx-cta:hover { background: var(--sx-azul2); }
.sx-cta:active { background: #1e3a8a; }
.sx-cta:disabled { background: #e2e8f0; color: #64748b; }
.sx-redondo { display: inline-flex; align-items: center; justify-content: center; width: 4.5rem; height: 4.5rem; border-radius: 50%; border: 0; color: #fff; background: var(--sx-azul); box-shadow: 0 0 0 4px rgb(255 255 255 / .85), 0 6px 16px -6px rgb(15 23 42 / .6); transition: background .15s; }
.sx-redondo:hover { background: var(--sx-azul2); }
.sx-redondo:active { background: #1e3a8a; }
@media (prefers-reduced-motion: reduce) { .sx-aviso { animation: none; } }
`;
