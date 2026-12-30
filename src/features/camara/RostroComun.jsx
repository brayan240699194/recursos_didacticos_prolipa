import { useEffect, useState } from 'react';
import { Camera, Hand, Lock } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import { enModoEvaluacion, publicarAyuda } from '../../dominio/comun/modoEvaluacion.js';
import { useCuentaRegresiva } from '../games/comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from '../games/Estandar.jsx';
import { precargarManos } from '../signs/useHandTracking.js';
import { BotonCambiarModo } from './Escenario.jsx';

// Piezas visuales comunes de las plantillas de cámara de rostro y escalada: «Apunta con la nariz», «Sí o no con la
// cabeza» y «Escalada del conocimiento». Aquí vive el selector «Con la cámara / Tocando la pantalla» (limpio y a
// pantalla completa), el marcador mínimo de la escena (vidas, avance y tiempo), el aviso de estado y el óvalo que
// encuadra la cara. Diseño sobrio y de colores vivos, sin personajes ni adornos, en tema claro y oscuro. Marcador y pregunta
// siguen el estándar de las plantillas (`games/Estandar.jsx`): avance en segmentos + corazones, y la pregunta en una cinta.

/**
 * Selector de modo (cámara o toque). En una evaluación la instrucción y las reglas se publican en la franja
 * «Cómo se responde» de la plataforma; aquí solo van el título y los dos botones.
 */
export default function ModoRostro({ actividad, etiqueta, instruccion, icono: Icono, color = '#1a76fa', reglas: reglasBase = [], precargar = precargarManos, children }) {
  const evaluacion = enModoEvaluacion();
  const reglas = reglasBase;
  const [modo, setModo] = useState(null); // null | 'camara' | 'toque'
  const hayCamara = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const claveReglas = JSON.stringify(reglas);
  useEffect(() => {
    if (enModoEvaluacion()) publicarAyuda({ titulo: actividad?.titulo, instruccion, reglas: JSON.parse(claveReglas) });
  }, [actividad?.titulo, instruccion, claveReglas]);

  // Mientras se lee el selector, se prepara el reconocimiento (en un momento libre).
  useEffect(() => {
    if (!hayCamara) return undefined;
    const pedir = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
    const cancelar = window.cancelIdleCallback || clearTimeout;
    const id = pedir(() => precargar());
    return () => cancelar(id);
  }, [hayCamara, precargar]);

  if (modo) return children({ camara: modo === 'camara', volver: () => setModo(null), pasarATocar: () => setModo('toque') });

  return (
    <div className="tarjeta rs-intro">
      <style>{ESTILOS_INTRO}</style>
      <div className="rs-intro-panel">
        <div className="rs-intro-cab">
          <span className="rs-intro-ico" style={{ '--c': color }} aria-hidden="true">
            <Icono className="size-9" />
          </span>
          <div className="min-w-0">
            <p className="rs-intro-etq">{etiqueta}</p>
            <h2 className="rs-intro-titulo">{actividad.titulo || etiqueta}</h2>
            {!evaluacion && (
              <div className="rs-intro-instr">
                <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
                <p>{instruccion}</p>
              </div>
            )}
          </div>
        </div>
        <div className="rs-intro-acc">
          <button
            type="button"
            className="rs-btn rs-btn-prim"
            onClick={() => {
              sonar('correcto');
              setModo('camara');
            }}
            disabled={!hayCamara}
            autoFocus={hayCamara}
          >
            <Camera className="size-6" aria-hidden="true" /> Con la cámara
          </button>
          <button
            type="button"
            className="rs-btn rs-btn-sec"
            onClick={() => {
              sonar('correcto');
              setModo('toque');
            }}
            autoFocus={!hayCamara}
          >
            <Hand className="size-6" aria-hidden="true" /> Tocando la pantalla
          </button>
          <p className="rs-intro-nota">
            <Lock className="size-4 shrink-0" aria-hidden="true" />
            {hayCamara ? 'Buena luz y a unos 50 cm. La cámara no guarda nada.' : 'No hay cámara disponible (se necesita HTTPS o localhost).'}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Fila del estándar: avance en segmentos (`hechas` de `total`) a la izquierda, «Cambiar modo» (solo ícono) a su lado y
 * los corazones de vidas a la derecha. `sobreVideo` = hay cámara detrás (sombras para que se lea sobre la imagen).
 */
export function MarcadorEscena({ hechas, total, vidas, maxVidas, volver, etiquetaProgreso, sobreVideo = false }) {
  return (
    <FilaEstandar hechas={hechas} total={total} vidas={vidas} maxVidas={maxVidas} etiqueta={etiquetaProgreso} sobreVideo={sobreVideo}>
      <span className="rs-fin">
        <BotonCambiarModo onConfirmar={volver} compacto />
      </span>
    </FilaEstandar>
  );
}

/**
 * Cuenta regresiva de la pregunta con su barra fina en el borde de arriba de la escena. El reloj vive aquí (no en el juego):
 * así, cada tic (6 por segundo) vuelve a dibujar solo la barra y no toda la escena.
 */
export function RelojEscena({ segundos, activo, reinicio, onFin }) {
  const tiempo = useCuentaRegresiva(segundos, activo, onFin, reinicio);
  if (tiempo == null) return null;
  return (
    <div className="rs-tiempo" aria-hidden="true">
      <i className={tiempo < 0.25 ? 'rs-poco' : ''} style={{ transform: `scaleX(${Math.max(0, Math.min(1, tiempo))})` }} />
    </div>
  );
}

/** Franja de estado (una línea o dos, de alto fijo): resultado de la respuesta o aviso de la cámara. */
export function Estado({ tipo, texto }) {
  return (
    <div className="rs-pie">
      <p role="status" aria-live="polite" className={`rs-estado ${tipo ? `rs-${tipo}` : ''} ${texto ? 'rs-visible' : ''}`}>
        <span>{texto}</span>
      </p>
    </div>
  );
}

/**
 * Óvalo punteado que encuadra la cara (solo con cámara). Se pinta sin re-render con `pintarOvalo` (refs): su borde
 * cambia según el estado y un anillo se llena mientras se calibra mirando al frente.
 */
export function OvaloRostro({ cajaRef, anilloRef }) {
  const CONTORNO = 'M40 3A37 47 0 0 1 40 97A37 47 0 0 1 40 3Z';
  return (
    <div ref={cajaRef} className="rs-ovalo-caja" data-estado="sin" aria-hidden="true">
      <svg className="rs-ovalo" viewBox="0 0 80 100">
        <path className="rs-ov-halo" d={CONTORNO} />
        <path className="rs-ov-base" d={CONTORNO} />
        <path ref={anilloRef} className="rs-ov-prog" d={CONTORNO} pathLength="100" strokeDasharray="100" strokeDashoffset="100" />
      </svg>
    </div>
  );
}

/** Actualiza el óvalo: `estado` = 'sin' (no te veo) | 'calibra' | 'centro' | 'ok'; `progreso` 0..1 llena el anillo de calibración. */
export function pintarOvalo(caja, anillo, estado, progreso = 0) {
  if (caja && caja.dataset.estado !== estado) caja.dataset.estado = estado;
  if (anillo) anillo.style.strokeDashoffset = String(Math.round((1 - (estado === 'calibra' ? progreso : 0)) * 100));
}

/** Estilos comunes de la escena (se inyectan una vez por juego dentro de su tarjeta, fuera de la escena). */
export const ESTILOS_BASE = `${CSS_ESTANDAR}
/* Tarjeta transparente: la escena lo es todo y ocupa todo el ancho y el alto libres (sin columna de cabecera). */
.tarjeta.rs-carta, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.rs-carta { background: transparent !important; border: 0 !important; box-shadow: none !important; padding: .375rem !important; border-radius: 0; max-width: none !important; }
.modo-juego > .tarjeta.rs-carta:has(> .esc-camara) { display: flex; flex-direction: column; }
.modo-juego > .tarjeta.rs-carta:has(> .esc-camara) > .esc-camara { grid-column: auto; grid-row: auto; }
.modo-juego .tarjeta.rs-carta > .esc-camara > .esc-area > .escenario.rs-escena { width: 100cqw; height: 100cqh; aspect-ratio: auto; max-width: none; border-radius: 1.5rem; }
.rs-escena { position: relative; overflow: hidden; container-type: size; touch-action: manipulation; user-select: none; background: var(--rs-fondo, #dbeafe); box-shadow: 0 0 0 2px color-mix(in srgb, var(--std-color, #1d4ed8) 40%, #fff); }
:root.oscuro .rs-escena { background: #101c36; box-shadow: 0 0 0 2px color-mix(in srgb, var(--std-color, #1d4ed8) 60%, #0f172a); }
.rs-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
.rs-velo { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(8, 20, 48, .5) 0%, rgba(8, 20, 48, .08) 34%, rgba(8, 20, 48, .08) 66%, rgba(8, 20, 48, .5) 100%); }
.rs-dentro { position: absolute; inset: 0; display: flex; flex-direction: column; gap: max(.4rem, calc(1.4 * var(--u))); padding: max(.45rem, calc(1.6 * var(--u))); }

/* Barra superior (estándar): fila de avance + corazones y, debajo, la cinta de la pregunta. En pantallas bajas van lado a lado. */
.rs-top { display: flex; flex-direction: column; gap: max(.35rem, calc(1.2 * var(--u))); flex: none; min-width: 0; }
.rs-top .std-fila { flex: none; }
.rs-fin .chip { min-height: 2.75rem !important; min-width: 2.75rem !important; background: rgba(255, 255, 255, .96) !important; color: #0f2a5c !important; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, .65) !important; }
.rs-fin .chip.bg-amber-100 { background: #fef3c7 !important; color: #78350f !important; }
.rs-preg { box-shadow: 0 10px 20px -12px rgba(15, 23, 42, .6); }
.rs-preg h2 { overflow-wrap: anywhere; }

/* Tiempo: línea fina en el borde de arriba. */
.rs-tiempo { position: absolute; inset: 0 0 auto 0; height: max(4px, calc(.9 * var(--u))); background: rgba(15, 42, 92, .12); z-index: 5; pointer-events: none; }
.rs-tiempo i { display: block; height: 100%; background: var(--std-color, #1a76fa); transform-origin: left; transition: transform .2s linear, background .3s; }
.rs-tiempo i.rs-poco { background: #f43f5e; }

/* Estado: franja de alto fijo abajo (no mueve nada al aparecer un aviso). */
.rs-pie { flex: none; height: clamp(2.2rem, calc(7 * var(--u)), 2.8rem); display: flex; align-items: center; justify-content: center; pointer-events: none; }
.rs-estado { max-width: 100%; margin: 0; padding: .3rem .9rem; border-radius: 999px; background: #0f2a5c; color: #fff; font-weight: 800; font-size: clamp(.875rem, calc(2.9 * var(--u)), 1.05rem); line-height: 1.15; text-align: center; opacity: 0; transform: translateY(6px); transition: opacity .2s, transform .2s; box-shadow: 0 10px 20px -12px rgba(15, 42, 92, .7); }
.rs-estado.rs-visible { opacity: 1; transform: none; }
.rs-estado > span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.rs-estado.rs-ok { background: #047857; }
.rs-estado.rs-mal { background: #be123c; }
.rs-estado.rs-info { background: var(--std-color, #1e3a8a); }

.rs-cubre { position: absolute; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; padding: 1rem; text-align: center; color: #fff; background: rgba(8, 20, 48, .82); }
@media (prefers-reduced-motion: reduce) { .rs-estado { transition: none !important; } }
@container (max-height: 340px) {
  .rs-top { flex-direction: row; align-items: center; }
  .rs-top .std-fila { width: auto; }
  .rs-top .std-prog { width: min(8rem, 22cqw); }
  .rs-top .std-pregunta { flex: 1; min-width: 0; }
  .rs-pie { height: 2.2rem; }
}
`;

const LADOS = `
.rs-campo { position: relative; flex: 1; min-height: 0; }
.rs-lados { position: absolute; inset: 0; display: flex; align-items: center; justify-content: space-between; gap: 2%; }
.rs-lado { --a: #1d4ed8; --t: #1e3a8a; --f: #bfdbfe; position: relative; overflow: hidden; display: grid; place-items: center; width: min(33%, 24rem); height: min(92%, 22rem); padding: 1rem .7rem; border-radius: calc(4.5 * var(--u)); border: 3px solid var(--a); background: var(--f); color: var(--t); font-weight: 900; text-align: center; box-shadow: 0 14px 28px -18px rgba(15, 42, 92, .6); cursor: pointer; transition: background .2s, color .2s, border-color .2s; }
.rs-der { --a: #c2410c; --t: #7c2d12; --f: #fed7aa; }
.rs-lado:not(:disabled):active { transform: scale(.98); }
.rs-lado:focus-visible { outline: 3px solid #facc15; outline-offset: 2px; }
.rs-relleno { position: absolute; inset: 0; transform-origin: bottom; background: color-mix(in srgb, var(--a) 30%, transparent); pointer-events: none; }
.rs-flecha { position: absolute; top: .55rem; width: clamp(1.6rem, calc(6 * var(--u)), 2.4rem); height: clamp(1.6rem, calc(6 * var(--u)), 2.4rem); padding: .3rem; border-radius: 50%; background: var(--a); color: #fff; }
.rs-izq .rs-flecha { left: .55rem; }
.rs-der .rs-flecha { right: .55rem; }
.rs-texto { position: relative; font-size: clamp(1rem, calc(var(--k) * var(--u)), 2.6rem); line-height: 1.12; overflow-wrap: anywhere; hyphens: auto; }
.rs-lado.rs-ok { background: #047857; border-color: #047857; color: #fff; }
.rs-lado.rs-ok .rs-flecha { background: #fff; color: #047857; }
.rs-lado.rs-mal { background: #be123c; border-color: #be123c; color: #fff; }
.rs-lado.rs-mal .rs-flecha { background: #fff; color: #be123c; }
.rs-lado:disabled:not(.rs-ok, .rs-mal) { opacity: .55; }

/* Nariz en la cámara: anillo blanco con punto; el rayo muestra hacia qué lado apunta. Se atenúa cuando no te ve. */
.rs-nariz { position: absolute; left: 0; top: 0; z-index: 20; width: 0; height: 0; opacity: 0; pointer-events: none; will-change: transform; transition: opacity .15s; }
.rs-punto { position: absolute; left: calc(-2 * var(--u)); top: calc(-2 * var(--u)); width: max(1.2rem, calc(4 * var(--u))); height: max(1.2rem, calc(4 * var(--u))); border-radius: 50%; border: max(3px, calc(.8 * var(--u))) solid #fff; background: rgba(15, 23, 42, .25); box-shadow: 0 0 0 1.5px rgba(15, 23, 42, .6); }
.rs-rayo { position: absolute; left: 0; top: calc(-.6 * var(--u)); height: max(4px, calc(1.2 * var(--u))); border-radius: 999px; box-shadow: 0 0 0 1px rgba(15, 23, 42, .45); }

/* Óvalo para encuadrar la cara. Sin cara parpadea en ámbar; al calibrar un anillo azul se llena (~1 s). */
.rs-ovalo-caja { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 1.5%; pointer-events: none; }
.rs-ovalo { height: min(100%, 42cqw); width: 100%; max-width: 100%; overflow: visible; }
.rs-ov-halo { fill: none; stroke: rgba(15, 23, 42, .45); stroke-width: 2.8; }
.rs-ov-base { fill: none; stroke: #fff; stroke-width: 1.5; stroke-dasharray: 4.5 3.5; stroke-linecap: round; }
.rs-ov-prog { fill: none; stroke: #60a5fa; stroke-width: 2.8; stroke-linecap: round; opacity: 0; transition: opacity .15s; }
.rs-ovalo-caja[data-estado='calibra'] .rs-ov-prog { opacity: 1; }
.rs-ovalo-caja[data-estado='sin'] .rs-ov-base, .rs-ovalo-caja[data-estado='centro'] .rs-ov-base { stroke: #fbbf24; }
.rs-ovalo-caja[data-estado='sin'] .rs-ovalo { animation: rs-parpadea 1.1s ease-in-out infinite; }
@keyframes rs-parpadea { 0%, 100% { opacity: 1; } 50% { opacity: .3; } }
@media (prefers-reduced-motion: reduce) { .rs-ovalo-caja[data-estado='sin'] .rs-ovalo { animation: none; opacity: .8; } .rs-ov-prog { transition: none; } }
.rs-lado.rs-ok .text-emerald-600 { color: #fff; }

/* Animaciones propias: puntero con pulso y estela, respuesta que se infla con destello (o se sacude y se apaga). */
.rs-punto::after { content: ''; position: absolute; inset: -.5rem; border-radius: 50%; border: 2px solid rgba(255, 255, 255, .85); animation: rs-pulso 1.4s ease-out infinite; }
.rs-estela { position: absolute; left: 0; top: 0; z-index: 19; width: 0; height: 0; opacity: 0; pointer-events: none; will-change: transform; transition: transform .28s cubic-bezier(.2, .7, .3, 1), opacity .15s; }
.rs-estela::before { content: ''; position: absolute; left: calc(-2 * var(--u)); top: calc(-2 * var(--u)); width: max(1.2rem, calc(4 * var(--u))); height: max(1.2rem, calc(4 * var(--u))); border-radius: 50%; background: radial-gradient(circle, rgba(255, 255, 255, .75), rgba(255, 255, 255, 0) 70%); }
.rs-rayo { background-image: linear-gradient(90deg, rgba(255, 255, 255, 0), rgba(255, 255, 255, .9)); transition: width .08s linear; }
@keyframes rs-pulso { 0% { transform: scale(.7); opacity: .9; } 100% { transform: scale(1.5); opacity: 0; } }
.rs-lado.rs-ok { animation: rs-infla .5s cubic-bezier(.2, 1.4, .4, 1); z-index: 2; }
.rs-lado.rs-ok::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: radial-gradient(circle at 50% 50%, rgba(255, 255, 255, .85) 0%, rgba(167, 243, 208, .5) 35%, rgba(255, 255, 255, 0) 70%); animation: rs-destello .65s ease-out forwards; }
.rs-lado.rs-ok .rs-flecha { animation: rs-gira-pop .5s cubic-bezier(.2, 1.5, .4, 1); }
.rs-lado.rs-mal { animation: rs-sacude .45s ease-in-out; }
.rs-lado.rs-mal .rs-flecha { animation: rs-gira-pop .35s ease-out; }
.rs-lado:disabled:not(.rs-ok, .rs-mal) { transition: opacity .35s, transform .35s; transform: scale(.96); }
@keyframes rs-infla { 0% { transform: scale(1); } 45% { transform: scale(1.09); } 100% { transform: scale(1.03); } }
@keyframes rs-destello { 0% { opacity: 0; transform: scale(.4); } 30% { opacity: 1; } 100% { opacity: 0; transform: scale(1.6); } }
@keyframes rs-sacude { 0%, 100% { transform: translateX(0); } 18% { transform: translateX(-7px) rotate(-1deg); } 36% { transform: translateX(7px) rotate(1deg); } 54% { transform: translateX(-5px); } 72% { transform: translateX(4px); } }
@keyframes rs-gira-pop { 0% { transform: scale(0) rotate(-120deg); } 100% { transform: scale(1) rotate(0); } }
@media (prefers-reduced-motion: reduce) { .rs-punto::after, .rs-lado.rs-ok, .rs-lado.rs-ok::after, .rs-lado.rs-mal, .rs-lado .rs-flecha { animation: none !important; } .rs-estela { display: none; } .rs-lado.rs-ok::after { display: none; } }

/* Celular en vertical: las respuestas bajan y el óvalo queda arriba. */
@container (max-aspect-ratio: 11/10) {
  .rs-ovalo-caja { inset: 0 0 var(--ov-abajo, 46%); }
  .rs-ovalo { height: 100%; }
  .rs-lados { align-items: flex-end; gap: 3%; }
  .rs-lado { width: 48.5%; height: min(44%, 16rem); }
  .rs-texto { font-size: clamp(1.05rem, calc(var(--k) * 1.35 * var(--u)), 2.6rem); }
}
/* Sin cámara no hay óvalo en el centro: las dos respuestas se reparten todo el ancho. */
.rs-escena.rs-toque .rs-lados { gap: 3%; }
.rs-escena.rs-toque .rs-lado { width: 48.5%; height: min(100%, 28rem); }
@container (max-height: 330px) {
  .rs-lado { height: 96%; padding: .4rem; }
  .rs-flecha { top: .35rem; }
}
`;

/** Estilos comunes de la escena y de las dos respuestas a los lados (nariz y sí/no). */
export const ESTILOS_ESCENA = `${ESTILOS_BASE}${LADOS}`;

const ESTILOS_INTRO = `
.tarjeta.rs-intro { display: flex; align-items: center; justify-content: center; padding: clamp(.75rem, 3vmin, 2rem); background: linear-gradient(165deg, #dbeafe 0%, #f5f9ff 60%, #eef6ff 100%); border: 1px solid #bfdbfe; border-radius: 1.75rem; }
:root.oscuro .tarjeta.rs-intro { background: linear-gradient(165deg, #0e1a33 0%, #13254a 70%, #0f2038 100%); border-color: #1e3a8a; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.rs-intro { background: transparent; border: 0; }
.rs-intro-panel { width: 100%; max-width: 34rem; display: grid; gap: clamp(1rem, 3.5vmin, 1.75rem); text-align: center; }
.rs-intro-cab { display: grid; justify-items: center; gap: .75rem; }
.rs-intro-ico { width: clamp(4rem, 12vmin, 6rem); height: clamp(4rem, 12vmin, 6rem); display: grid; place-items: center; border-radius: 1.6rem; color: #fff; background: linear-gradient(145deg, var(--c), color-mix(in srgb, var(--c) 70%, #000)); box-shadow: 0 16px 30px -14px var(--c); }
.rs-intro-ico svg { width: 52%; height: 52%; }
.rs-intro-etq { margin: 0; font-size: .875rem; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #1d4ed8; }
:root.oscuro .rs-intro-etq { color: #93c5fd; }
.rs-intro-titulo { margin: .15rem 0 0; font-size: clamp(1.4rem, 4.2vmin, 2.2rem); line-height: 1.1; font-weight: 900; color: var(--color-tinta, #0f2a5c); }
.rs-intro-instr { margin-top: .6rem; display: flex; align-items: center; justify-content: center; gap: .5rem; text-align: left; }
.rs-intro-instr p { margin: 0; font-size: clamp(.9rem, 2.4vmin, 1.1rem); font-weight: 600; color: var(--color-suave, #475569); }
.rs-intro-acc { display: grid; gap: .75rem; }
.rs-btn { display: inline-flex; align-items: center; justify-content: center; gap: .6rem; min-height: 3.5rem; padding: .6rem 1.2rem; border-radius: 1.1rem; font-weight: 800; font-size: clamp(1rem, 2.8vmin, 1.2rem); cursor: pointer; transition: transform .15s, box-shadow .15s; }
.rs-btn:disabled { opacity: .5; cursor: not-allowed; }
.rs-btn:not(:disabled):hover { transform: translateY(-2px); }
.rs-btn:not(:disabled):active { transform: translateY(1px) scale(.98); }
.rs-btn-prim { border: 0; color: #fff; background: linear-gradient(135deg, #1a6df0, #1457c9); box-shadow: 0 16px 28px -14px #1a76fa; }
.rs-btn-sec { color: #1e3a8a; background: #fff; border: 2px solid #bfdbfe; box-shadow: 0 10px 22px -14px rgba(26, 118, 250, .5); }
:root.oscuro .rs-btn-sec { color: #dbeafe; background: #ffffff10; border-color: #1e3a8a; }
.rs-intro-nota { margin: .15rem 0 0; display: flex; align-items: center; justify-content: center; gap: .4rem; font-size: .875rem; font-weight: 700; color: var(--color-suave, #475569); }
@media (min-width: 560px) and (max-height: 560px) {
  .rs-intro-panel { max-width: 46rem; grid-template-columns: 1fr 1fr; align-items: center; column-gap: 2rem; }
}
@media (min-width: 900px) and (min-height: 561px) {
  .rs-intro-panel { max-width: 40rem; }
}
`;
