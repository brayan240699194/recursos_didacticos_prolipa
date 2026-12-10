import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Hand, LoaderCircle, Repeat, RotateCcw } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { estadoDedos } from '../../dominio/senas/handShape.js';
import { useHandTracking } from '../signs/useHandTracking.js';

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

/** «Cambiar modo» sin accidentes: el primer toque pide confirmar (3 s) y el segundo sale. */
export function BotonCambiarModo({ onConfirmar }) {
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
      className={`chip min-h-12 ${seguro ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-suave hover:bg-slate-200'}`}
    >
      <Repeat className="size-4" aria-hidden="true" /> {seguro ? 'Toca otra vez para salir' : 'Cambiar modo'}
    </button>
  );
}

/**
 * Escenario 4:3 con la cámara (espejada) de fondo y un cursor.
 * children: (cursorRef) => nodos. Los juegos leen cursorRef.current cuando quieren.
 * Opcionales (los usuarios antiguos no los necesitan):
 *  - claseEscena: clases de tamaño del área 4:3 (por defecto `max-w-2xl`; p. ej. la clase global `escenario`).
 *  - onEstado(estado): avisa 'inactivo' | 'cargando' | 'activo' | 'error' (para pausar relojes mientras carga).
 */
export function Escenario({ camara, onSinCamara, children, className = '', claseEscena = 'max-w-2xl', onEstado }) {
  const cursor = useRef({ visible: false, x: 0.5, y: 0.5, pinch: false, dedos: 0 });
  const escenaRef = useRef(null);
  const punteroRef = useRef(null);
  const suave = useRef({ x: 0.5, y: 0.5 });
  const [vistaMano, setVistaMano] = useState(false);

  const alPuntos = useCallback((lm, todas) => {
    if (!lm) {
      cursor.current = { ...cursor.current, visible: false, pinch: false, dedos: 0 };
      setVistaMano((v) => (v ? false : v));
      return;
    }
    const punta = lm[8];
    cursor.current = {
      visible: true,
      x: zona(1 - punta.x), // espejo: la mano derecha se mueve a la derecha en pantalla
      y: zona(punta.y),
      pinch: hayPinza(lm, cursor.current.pinch),
      dedos: (todas || [lm]).reduce((n, m) => n + contarDedos(m), 0),
    };
    setVistaMano((v) => (v ? v : true));
  }, []);

  const { videoRef, estado, error, iniciar, detener } = useHandTracking(alPuntos);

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

  // Cursor visual suavizado (sin re-render de React)
  useEffect(() => {
    let id;
    const bucle = () => {
      id = requestAnimationFrame(bucle);
      const c = cursor.current;
      const s = suave.current;
      s.x += (c.x - s.x) * 0.28;
      s.y += (c.y - s.y) * 0.28;
      cursor.current.sx = s.x;
      cursor.current.sy = s.y;
      const el = punteroRef.current;
      if (!el) return;
      el.style.left = `${s.x * 100}%`;
      el.style.top = `${s.y * 100}%`;
      el.style.opacity = c.visible ? 1 : 0;
      el.style.transform = `translate(-50%,-50%) scale(${c.pinch ? 0.75 : 1})`;
      const d = c.dwell || 0;
      el.style.background = c.pinch
        ? 'rgba(16,185,129,.85)'
        : d > 0
          ? `conic-gradient(rgba(16,185,129,.95) ${Math.round(d * 360)}deg, rgba(99,102,241,.4) 0)`
          : 'rgba(99,102,241,.4)';
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
  }, []);

  // Mouse / dedo en pantalla → mismo cursor
  const punteroEvento = (e, abajo) => {
    const r = escenaRef.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const c = cursor.current;
    cursor.current = { ...c, visible: true, x, y, pinch: abajo ?? c.pinch };
    if (abajo != null || !camara) {
      suave.current.x = x;
      suave.current.y = y;
    }
  };

  return (
    <div className={`esc-camara ${className}`}>
      <div className="esc-area">
      <div
        ref={escenaRef}
        className={`relative mx-auto aspect-[4/3] w-full ${claseEscena} touch-none overflow-hidden rounded-3xl bg-slate-900 select-none`}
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
          if (!camara) cursor.current = { ...cursor.current, visible: false, pinch: false };
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-sky-200 via-sky-100 to-emerald-100" />
        {/* La cámara es solo una vista pequeña de apoyo (esquina), no el fondo del juego */}
        <video ref={videoRef} playsInline muted className={`pointer-events-none absolute right-1.5 bottom-1.5 z-20 w-[15%] min-w-16 max-w-28 -scale-x-100 rounded-xl object-cover opacity-35 ring-1 ring-white/70 ${camara && estado === 'activo' ? '' : 'hidden'}`} />
        {children(cursor)}
        <div ref={punteroRef} className="pointer-events-none absolute z-30 size-12 rounded-full shadow ring-4 ring-white transition-[opacity] duration-150" style={{ opacity: 0 }} />
        {camara && estado === 'cargando' && (
          <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-[#0f172a]/80 text-center text-lg font-extrabold text-[#ffffff]" role="status">
            <LoaderCircle className="size-10 animate-girar" aria-hidden="true" />
            Preparando la cámara…
            <span className="text-sm font-bold text-[#cbd5e1]">Si el navegador pregunta, elige «Permitir».</span>
          </div>
        )}
      </div>
      </div>
      {camara && estado === 'activo' && (
        <p className={`mx-auto mt-2 w-fit rounded-full px-3 py-1 text-xs font-extrabold ${vistaMano ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`} aria-live="polite">
          {vistaMano ? 'Te veo' : 'Muestra tu mano a la cámara'}
        </p>
      )}
      {camara && estado === 'error' && (
        <div role="alert" className="mt-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-900">
          <p className="flex items-start gap-2">
            <Camera className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <span>
              {error}
              <span className="mt-1 block font-semibold">
                Si negaste el permiso: toca el candado o el ícono de la cámara junto a la dirección de la página, elige «Permitir» y pulsa «Reintentar». También puedes seguir jugando sin cámara.
              </span>
            </span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Boton variante="secundario" onClick={() => iniciar()}>
              <RotateCcw className="size-4" aria-hidden="true" /> Reintentar
            </Boton>
            <Boton onClick={onSinCamara}>
              <Hand className="size-4" aria-hidden="true" /> Jugar tocando la pantalla
            </Boton>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Pantalla de inicio: elegir cámara o pantalla táctil. `soloCamara`: sin alternativa táctil.
 * Opcionales: `icono` + `color` + `reglas` muestran la portada estilo minijuego (como InicioJuego);
 * `sinTarjeta`: el juego dibuja su propia `tarjeta` (para usar FinJuego sin tarjetas anidadas).
 */
export default function ModoCamara({ actividad, etiqueta, instruccion, soloCamara = false, icono, color = 'var(--color-marca-600)', reglas = [], sinTarjeta = false, children }) {
  const [modo, setModo] = useState(null); // null | 'camara' | 'toque'
  const hayCamara = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  if (modo) {
    const contenido = children({ camara: modo === 'camara', volver: () => setModo(null), pasarATocar: () => setModo('toque') });
    return sinTarjeta ? contenido : <div className="tarjeta">{contenido}</div>;
  }

  if (icono) {
    const Icono = icono;
    return (
      <div className="tarjeta text-center">
        <span className="mx-auto flex size-20 animate-[rebote_.5s_ease-out] items-center justify-center rounded-3xl text-white shadow-lg" style={{ background: color }}>
          <Icono className="size-10" aria-hidden="true" />
        </span>
        <p className="etiqueta mt-4">{etiqueta}</p>
        <h2 className="mt-1 text-3xl font-black">{actividad.titulo || etiqueta}</h2>
        <div className="mx-auto mt-3 flex max-w-md items-center justify-center gap-2">
          <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
          <p className="text-lg font-bold text-suave">{instruccion}</p>
        </div>
        {reglas.length > 0 && (
          <ul className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
            {reglas.map((r) => (
              <li key={r} className="chip bg-slate-100 text-suave">{r}</li>
            ))}
          </ul>
        )}
        <ul className="mx-auto mt-5 max-w-md space-y-1.5 rounded-2xl bg-sky-50 p-4 text-left text-sm font-semibold text-sky-900">
          <li>📷 Apoya el equipo en un lugar firme, a unos 50 cm, con buena luz.</li>
          <li>🔒 La cámara se usa solo en tu dispositivo: no se guarda ni se envía nada.</li>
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
            No encuentro una cámara disponible en este equipo o navegador (se necesita HTTPS o localhost). Puedes jugar tocando la pantalla.
          </p>
        )}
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
        <Boton tamano="lg" onClick={() => setModo('camara')} disabled={!hayCamara}>Jugar con la cámara</Boton>
        {!soloCamara && <Boton tamano="lg" variante="secundario" onClick={() => setModo('toque')}>Jugar tocando la pantalla</Boton>}
      </div>
      {!hayCamara && <p className="mt-3 text-sm font-bold text-amber-800">No veo una cámara en este equipo (se necesita HTTPS o localhost).</p>}
    </div>
  );
}
