import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Hand, LoaderCircle, Lock, Repeat } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { estadoDedos } from '../../dominio/senas/handShape.js';
import { acercar, crearFiltro } from '../../dominio/camara/filtro.js';
import { gestoMano } from '../../dominio/camara/eleccionMano.js';
import { precargarManos, useHandTracking } from '../signs/useHandTracking.js';
import ErrorCamara from './ErrorCamara.jsx';
import { enModoEvaluacion, publicarAyuda, reglasSinRacha } from '../../dominio/comun/modoEvaluacion.js';

// ============================================================================
//  Base común de los juegos con cámara (visión artificial en el navegador).
//  Convierte la mano detectada por MediaPipe (o el mouse/dedo en pantalla) en un
//  "cursor" único: { visible, x, y (0-1, espejado), pinch, dedos }.
//  Así cada juego funciona igual con cámara que tocando la pantalla.
// ============================================================================

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Cuenta los dedos arriba de una mano (0-5). */
export function contarDedos(lm) {
  const e = estadoDedos(lm);
  return e ? e.pulgar + e.indice + e.medio + e.anular + e.menique : 0;
}

/** Pinza con histéresis (evita parpadeos): se cierra por debajo de 0.32 y se abre por encima de 0.5. */
export function hayPinza(lm, previa = false) {
  const palma = dist(lm[0], lm[9]) || 1;
  const r = dist(lm[4], lm[8]) / palma;
  return previa ? r < 0.5 : r < 0.32;
}

// Solo se usa la zona central de la cámara (70 %): así no hay que estirar el brazo hasta los bordes.
const ZONA = 0.7;
const MARGEN = (1 - ZONA) / 2;
const zona = (v) => Math.min(1, Math.max(0, (v - MARGEN) / ZONA));
// Para soltar hacen falta 2 detecciones seguidas con la pinza abierta: un solo cuadro dudoso
// de la cámara ya no deja caer la tarjeta que se arrastra.
const CUADROS_PARA_SOLTAR = 2;

/** «Cambiar modo» sin accidentes: el primer toque pide confirmar (3 s) y el segundo sale. `compacto`: solo el ícono (hasta pedir confirmar). */
export function BotonCambiarModo({ onConfirmar, compacto = false }) {
  const [seguro, setSeguro] = useState(false);
  useEffect(() => {
    if (!seguro) return undefined;
    const id = setTimeout(() => setSeguro(false), 3000);
    return () => clearTimeout(id);
  }, [seguro]);
  return (
    <button
      type="button"
      aria-live="polite"
      onClick={() => (seguro ? onConfirmar() : setSeguro(true))}
      aria-label={compacto ? (seguro ? 'Toca otra vez para salir' : 'Cambiar modo') : undefined}
      className={`chip min-h-12 ${compacto && !seguro ? 'min-w-12 justify-center px-0' : ''} ${seguro ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-suave hover:bg-slate-200'}`}
    >
      <Repeat className="size-4" aria-hidden="true" /> {compacto && !seguro ? null : seguro ? 'Toca otra vez para salir' : 'Cambiar modo'}
    </button>
  );
}

/**
 * Escenario 4:3 con la cámara (espejada) de fondo y un cursor.
 * children: (cursorRef) => nodos. Los juegos leen cursorRef.current cuando quieren.
 * Opcionales (los usuarios antiguos no los necesitan):
 *  - claseEscena: clases de tamaño del área 4:3 (por defecto `max-w-2xl`; p. ej. la clase global `escenario`).
 *  - onEstado(estado): avisa 'inactivo' | 'cargando' | 'activo' | 'error' (para pausar relojes mientras carga).
 *  - vertical: escena 4:5 en lugar de 4:3 (celular en vertical; el juego debe dibujar su tablero en 4×5).
 *  - manos: cuántas manos buscar (1 por defecto, más rápido; CuentaDedos usa 2).
 * El cursor también trae `puno` (true con la mano cerrada en puño).
 * El cursor es un objeto estable (se modifica en su lugar): x/y = posición filtrada de la mano y
 * sx/sy = posición que se dibuja (60 fps). Los juegos usan sx/sy.
 */
export function Escenario({ camara, onSinCamara, children, className = '', claseEscena = 'max-w-2xl', onEstado, manos = 1, vertical = false }) {
  const cursor = useRef({ visible: false, x: 0.5, y: 0.5, sx: 0.5, sy: 0.5, pinch: false, dedos: 0, dwell: 0, puno: false });
  const escenaRef = useRef(null);
  const punteroRef = useRef(null);
  const filtros = useRef({ x: crearFiltro(), y: crearFiltro(), abierta: 0 });
  const [vistaMano, setVistaMano] = useState(false);

  const alPuntos = useCallback((lm, todas, t) => {
    const c = cursor.current;
    const f = filtros.current;
    if (!lm) {
      c.visible = false;
      c.pinch = false;
      c.puno = false;
      c.dedos = 0;
      f.x.reiniciar();
      f.y.reiniciar();
      f.abierta = 0;
      setVistaMano((v) => (v ? false : v));
      return;
    }
    const punta = lm[8];
    const ahora = t ?? performance.now();
    // espejo: la mano derecha se mueve a la derecha en pantalla
    c.x = f.x.filtrar(zona(1 - punta.x), ahora);
    c.y = f.y.filtrar(zona(punta.y), ahora);
    if (!c.visible) {
      // la mano reaparece: el cursor salta a ella en vez de cruzar la pantalla
      c.sx = c.x;
      c.sy = c.y;
    }
    c.visible = true;
    if (hayPinza(lm, c.pinch)) {
      c.pinch = true;
      f.abierta = 0;
    } else if (!c.pinch || ++f.abierta >= CUADROS_PARA_SOLTAR) {
      c.pinch = false;
      f.abierta = 0;
    }
    c.dedos = (todas || [lm]).reduce((n, m) => n + contarDedos(m), 0);
    c.puno = gestoMano(lm) === 'puno'; // mano cerrada (los 4 dedos doblados); la mano abierta o a medias no cuenta
    setVistaMano((v) => (v ? v : true));
  }, []);

  const { videoRef, estado, error, iniciar, detener } = useHandTracking(alPuntos, { manos });

  const estadoRef = useRef(onEstado);
  estadoRef.current = onEstado;
  useEffect(() => {
    estadoRef.current?.(camara ? estado : 'inactivo');
  }, [camara, estado]);

  useEffect(() => {
    if (camara) iniciar();
    return () => detener();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camara]);

  // Cursor visual a 60 fps sin re-render de React: `transform` (lo mueve la tarjeta gráfica), el estado
  // (ausente, detectado o listo) y el avance del anillo solo cuando cambian.
  const camaraRef = useRef(camara);
  camaraRef.current = camara;
  useEffect(() => {
    let id;
    let tPrevio = performance.now();
    let ancho = 0;
    let alto = 0;
    let estadoPrevio = '';
    let gradosPrevios = -1;
    let opacidadPrevia = '';
    const medir = () => {
      ancho = escenaRef.current?.clientWidth || 0;
      alto = escenaRef.current?.clientHeight || 0;
    };
    medir();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    if (ro && escenaRef.current) ro.observe(escenaRef.current);
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      if (document.hidden) {
        tPrevio = t;
        return;
      }
      const dt = t - tPrevio;
      tPrevio = t;
      const c = cursor.current;
      c.sx = acercar(c.sx, c.x, dt);
      c.sy = acercar(c.sy, c.y, dt);
      const el = punteroRef.current;
      if (!el) return;
      // Con cámara y sin mano, el anillo queda tenue donde estuvo; sin cámara solo se ve mientras se toca.
      const op = c.visible ? '1' : camaraRef.current ? '.35' : '0';
      if (op !== opacidadPrevia) el.style.opacity = opacidadPrevia = op;
      if (!c.visible && !camaraRef.current) return;
      el.style.transform = `translate3d(${c.sx * ancho}px,${c.sy * alto}px,0) translate(-50%,-50%) scale(${c.pinch ? 0.8 : 1})`;
      const d = Math.min(1, c.dwell || 0);
      const estado = !c.visible ? 'ausente' : c.pinch || d >= 1 ? 'listo' : 'detectado';
      if (estado !== estadoPrevio) el.dataset.estado = estadoPrevio = estado;
      const grados = estado === 'detectado' ? Math.round(d * 36) * 10 : 0;
      if (grados !== gradosPrevios) el.style.setProperty('--p', `${gradosPrevios = grados}deg`);
    };
    id = requestAnimationFrame(bucle);
    return () => {
      cancelAnimationFrame(id);
      ro?.disconnect();
    };
  }, []);

  // Mouse / dedo en pantalla → mismo cursor (sin suavizado: va pegado al dedo)
  const punteroEvento = (e, abajo) => {
    const r = escenaRef.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const c = cursor.current;
    c.visible = true;
    c.x = x;
    c.y = y;
    if (abajo != null) c.pinch = abajo;
    if (abajo != null || !camara) {
      c.sx = x;
      c.sy = y;
    }
  };

  return (
    <div className={`esc-camara ${className}`}>
      <div className="esc-area">
      <div
        ref={escenaRef}
        className={`relative mx-auto ${vertical ? 'esc-vertical aspect-[4/5]' : 'aspect-[4/3]'} w-full ${claseEscena} touch-none overflow-hidden rounded-3xl bg-slate-900 select-none`}
        onPointerDown={(e) => {
          try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* puntero sintético */ }
          punteroEvento(e, true);
        }}
        onPointerMove={(e) => punteroEvento(e)}
        onPointerUp={(e) => {
          punteroEvento(e, false);
          if (e.pointerType !== 'mouse') cursor.current.visible = false;
        }}
        onPointerLeave={() => {
          if (!camara) {
            cursor.current.visible = false;
            cursor.current.pinch = false;
          }
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-sky-200 via-sky-100 to-emerald-100" />
        {/* Con cámara, el video llena la escena (nítido) y un velo suave deja leer lo que se dibuja encima. */}
        <video ref={videoRef} playsInline muted className={`pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover ${camara && estado === 'activo' ? '' : 'hidden'}`} />
        {camara && estado === 'activo' && <div className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(15,23,42,.38) 0%, rgba(15,23,42,.1) 30%, rgba(15,23,42,.1) 70%, rgba(15,23,42,.38) 100%)' }} aria-hidden="true" />}
        {children(cursor)}
        <div ref={punteroRef} className="esc-cur pointer-events-none absolute top-0 left-0 z-30" data-estado="ausente" style={{ opacity: 0 }} aria-hidden="true">
          <span className="esc-cur-anillo" />
          <span className="esc-cur-punto" />
        </div>
        {camara && estado === 'activo' && (
          <span role="status" aria-live="polite" className="pointer-events-none absolute right-2 bottom-2 z-[35] grid size-9 place-items-center rounded-full text-[#ffffff] ring-2 ring-[#ffffff]/80" style={{ background: vistaMano ? '#047857' : '#b45309' }}>
            <Hand className="size-5" aria-hidden="true" />
            <span className="sr-only">{vistaMano ? 'Mano detectada' : 'Muestra tu mano a la cámara'}</span>
          </span>
        )}
        {camara && estado === 'cargando' && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-[#0f172a]/80 text-center text-lg font-extrabold text-[#ffffff]" role="status">
            <LoaderCircle className="size-10 animate-girar" aria-hidden="true" />
            Preparando la cámara…
            <span className="text-sm font-bold text-[#cbd5e1]">Si el navegador pregunta, elige «Permitir».</span>
          </div>
        )}
        {camara && estado === 'error' && <ErrorCamara enEscena error={error} onReintentar={() => iniciar()} onTocar={onSinCamara} />}
      </div>
      </div>
      <style>{ESTILOS_CURSOR}</style>
    </div>
  );
}

const ESTILOS_CURSOR = `
.esc-cur { width: 3.25rem; height: 3.25rem; will-change: transform; transition: opacity .15s; --p: 0deg; --c: #2563eb; }
.esc-cur::before { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 3px solid #fff; background: rgba(15, 23, 42, .18); box-shadow: 0 0 0 1.5px rgba(15, 23, 42, .55), inset 0 0 0 1.5px rgba(15, 23, 42, .35); }
.esc-cur-anillo { position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(var(--c) var(--p), transparent 0); -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 7px), #000 calc(100% - 6px)); mask: radial-gradient(farthest-side, transparent calc(100% - 7px), #000 calc(100% - 6px)); }
.esc-cur-punto { position: absolute; inset: calc(50% - 4px); border-radius: 50%; background: #fff; box-shadow: 0 0 0 1.5px rgba(15, 23, 42, .55); }
.esc-cur[data-estado='ausente']::before { border-style: dashed; background: transparent; }
.esc-cur[data-estado='ausente'] .esc-cur-punto { display: none; }
.esc-cur[data-estado='listo'] { --c: #059669; --p: 360deg; }
.esc-cur[data-estado='listo']::before { background: rgba(5, 150, 105, .3); }
.esc-cur[data-estado='listo'] .esc-cur-punto { background: #34d399; }
@media (prefers-reduced-motion: reduce) { .esc-cur { transition: none; } }
`;

/**
 * Pantalla de inicio: elegir cámara o pantalla táctil. `soloCamara`: sin alternativa táctil.
 * Opcionales: `icono` + `color` + `reglas` muestran la portada estilo minijuego (como InicioJuego);
 * `sinTarjeta`: el juego dibuja su propia `tarjeta` (para usar FinJuego sin tarjetas anidadas).
 */
export default function ModoCamara({ actividad, etiqueta, instruccion, soloCamara = false, icono, color = 'var(--color-marca-600)', reglas: reglasBase = [], sinTarjeta = false, precargar = precargarManos, children }) {
  const evaluando = enModoEvaluacion();
  const reglas = evaluando ? reglasSinRacha(reglasBase) : reglasBase;
  const [modo, setModo] = useState(null); // null | 'camara' | 'toque'
  const hayCamara = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  // En una evaluación, la instrucción se muestra arriba, en la franja «Cómo se responde» de la plataforma.
  const claveReglas = JSON.stringify(reglas);
  useEffect(() => {
    if (enModoEvaluacion()) publicarAyuda({ titulo: actividad?.titulo, instruccion, reglas: JSON.parse(claveReglas) });
  }, [actividad?.titulo, instruccion, claveReglas]);

  // Mientras se lee la portada, se prepara el reconocimiento de manos (en un momento libre).
  useEffect(() => {
    if (!hayCamara) return undefined;
    const pedir = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
    const cancelar = window.cancelIdleCallback || clearTimeout;
    const id = pedir(() => precargar());
    return () => cancelar(id);
  }, [hayCamara, precargar]);

  if (modo) {
    const contenido = children({ camara: modo === 'camara', volver: () => setModo(null), pasarATocar: () => setModo('toque') });
    return sinTarjeta ? contenido : <div className="tarjeta">{contenido}</div>;
  }

  if (icono) {
    const Icono = icono;
    return (
      <div className="tarjeta intro-camara text-center">
        <div className="ic-izq">
        <span className="mx-auto flex size-20 items-center justify-center rounded-3xl text-white shadow-lg" style={{ background: color }}>
          <Icono className="size-10" aria-hidden="true" />
        </span>
        {evaluando ? (
          <h2 className="mt-4 text-2xl font-black">¿Cómo quieres responder?</h2>
        ) : (
          <>
            <p className="etiqueta mt-4">{etiqueta}</p>
            <h2 className="mt-1 text-3xl font-black">{actividad.titulo || etiqueta}</h2>
            <div className="mx-auto mt-3 flex max-w-md items-center justify-center gap-2">
              <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
              <p className="text-lg font-bold text-suave">{instruccion}</p>
            </div>
          </>
        )}
        {!evaluando && reglas.length > 0 && (
          <ul className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
            {reglas.map((r) => (
              <li key={r} className="chip bg-slate-100 text-suave">{r}</li>
            ))}
          </ul>
        )}
        </div>
        <div className="ic-der">
        <ul className="mx-auto mt-5 max-w-md space-y-1.5 rounded-2xl bg-sky-50 p-4 text-left text-sm font-semibold text-sky-900">
          <li className="flex items-start gap-2"><Camera className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> Apoya el equipo en un lugar firme, a unos 50 cm, con buena luz.</li>
          <li className="flex items-start gap-2"><Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> La cámara se usa solo en tu dispositivo: no se guarda ni se envía nada.</li>
        </ul>
        <div className="mx-auto mt-6 grid max-w-md gap-3 sm:grid-cols-2">
          <Boton tamano="lg" onClick={() => { sonar('correcto'); setModo('camara'); }} disabled={!hayCamara} autoFocus={hayCamara}>
            <Camera className="size-5" aria-hidden="true" /> Con la cámara
          </Boton>
          {!soloCamara && (
            <Boton tamano="lg" variante="secundario" onClick={() => { sonar('correcto'); setModo('toque'); }} autoFocus={!hayCamara}>
              <Hand className="size-5" aria-hidden="true" /> Tocando la pantalla
            </Boton>
          )}
        </div>
        {!hayCamara && (
          <p role="status" className="mx-auto mt-3 max-w-md rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">
            No encuentro una cámara disponible en este equipo o navegador (se necesita HTTPS o localhost). Puedes responder tocando la pantalla.
          </p>
        )}
        </div>
      </div>
    );
  }

  return (
    <div className="tarjeta">
      <Encabezado tipo={etiqueta} titulo={actividad.titulo} instruccion={instruccion} />
      <ul className="mb-5 space-y-2 rounded-2xl bg-sky-50 p-4 text-sm font-semibold text-sky-900">
        <li>Apoya el equipo en un lugar firme, a unos 50 cm.</li>
        <li>Busca buena luz para que la cámara vea bien tus manos.</li>
        <li>La cámara se usa solo en tu dispositivo: no se guarda ni se envía nada.</li>
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Boton tamano="lg" onClick={() => setModo('camara')} disabled={!hayCamara}>Responder con la cámara</Boton>
        {!soloCamara && <Boton tamano="lg" variante="secundario" onClick={() => setModo('toque')}>Responder tocando la pantalla</Boton>}
      </div>
      {!hayCamara && <p className="mt-3 text-sm font-bold text-amber-800">No veo una cámara en este equipo (se necesita HTTPS o localhost).</p>}
    </div>
  );
}
