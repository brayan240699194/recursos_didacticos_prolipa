import { useCallback, useEffect, useRef, useState } from 'react';
import Boton from '../../components/ui/Boton.jsx';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { estadoDedos } from '../signs/handShape.js';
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

/**
 * Escenario 4:3 con la cámara (espejada) de fondo y un cursor.
 * children: (cursorRef) => nodos. Los juegos leen cursorRef.current cuando quieren.
 */
export function Escenario({ camara, onSinCamara, children, className = '' }) {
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
    <div className={className}>
      <div
        ref={escenaRef}
        className="relative mx-auto aspect-[4/3] w-full max-w-2xl touch-none overflow-hidden rounded-3xl bg-slate-900 select-none"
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
        <video ref={videoRef} playsInline muted className={`pointer-events-none absolute right-2 bottom-2 z-20 w-[22%] min-w-24 -scale-x-100 rounded-xl object-cover shadow-lg ring-2 ring-white ${camara && estado === 'activo' ? '' : 'hidden'}`} />
        {children(cursor)}
        <div ref={punteroRef} className="pointer-events-none absolute z-30 size-12 rounded-full shadow ring-4 ring-white transition-[opacity] duration-150" style={{ opacity: 0 }} />
        {camara && estado === 'cargando' && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/70 text-lg font-extrabold text-white">Preparando la cámara…</div>
        )}
        {camara && estado === 'activo' && (
          <span className={`absolute top-2 left-2 z-30 rounded-full px-3 py-1 text-xs shadow font-extrabold ${vistaMano ? 'bg-emerald-500 text-white' : 'bg-white/80 text-slate-700'}`}>
            {vistaMano ? '✋ Te veo' : '👀 Muestra tu mano'}
          </span>
        )}
      </div>
      {camara && estado === 'error' && (
        <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">
          {error}{' '}
          <button type="button" className="underline" onClick={onSinCamara}>Jugar tocando la pantalla</button>
        </p>
      )}
    </div>
  );
}

/** Pantalla de inicio: elegir cámara o pantalla táctil. `soloCamara`: sin alternativa táctil. */
export default function ModoCamara({ actividad, etiqueta, icono, instruccion, soloCamara = false, children }) {
  const [modo, setModo] = useState(null); // null | 'camara' | 'toque'
  const hayCamara = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  if (modo) return <div className="tarjeta">{children({ camara: modo === 'camara', volver: () => setModo(null), pasarATocar: () => setModo('toque') })}</div>;

  return (
    <div className="tarjeta">
      <Encabezado tipo={`${icono} ${etiqueta}`} titulo={actividad.titulo} instruccion={instruccion} />
      <ul className="mb-5 space-y-2 rounded-2xl bg-sky-50 p-4 text-sm font-semibold text-sky-900">
        <li>📱 Apoya el equipo en un lugar firme, a unos 50 cm.</li>
        <li>💡 Busca buena luz para que la cámara vea bien tus manos.</li>
        <li>🔒 La cámara se usa solo en tu dispositivo: no se guarda ni se envía nada.</li>
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <Boton tamano="lg" onClick={() => setModo('camara')} disabled={!hayCamara}>📷 Jugar con la cámara</Boton>
        {!soloCamara && <Boton tamano="lg" variante="secundario" onClick={() => setModo('toque')}>👆 Jugar tocando la pantalla</Boton>}
      </div>
      {!hayCamara && <p className="mt-3 text-sm font-bold text-amber-800">No veo una cámara en este equipo (se necesita HTTPS o localhost).</p>}
    </div>
  );
}
