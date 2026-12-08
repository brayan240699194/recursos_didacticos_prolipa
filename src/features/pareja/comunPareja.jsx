import { useEffect, useRef, useState } from 'react';
import { Avatar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import { actualizarJugador } from '../../adaptadores/firebase/salas.js';

// Piezas compartidas por los juegos en pareja.

export const COLORES_OPCION = ['bg-sky-500', 'bg-fuchsia-500', 'bg-amber-500', 'bg-emerald-500'];
export const otroRol = (rol) => (rol === 'j1' ? 'j2' : 'j1');
/** Colores fijos por jugador (anfitrión azul, invitado fucsia) para tableros y marcadores. */
export const COLOR_ROL = {
  j1: { texto: 'text-marca-600', fondo: 'bg-marca-500', suave: 'bg-marca-100 dark:bg-marca-900/40', anillo: 'ring-marca-400' },
  j2: { texto: 'text-fuchsia-600', fondo: 'bg-fuchsia-500', suave: 'bg-fuchsia-100', anillo: 'ring-fuchsia-400' },
};

/** Jugador con nombre y un dato a la derecha (puntos, «tu turno»…). */
export function FilaJugador({ jugador, yo, derecha, activo, rol }) {
  return (
    <div className={`flex items-center gap-2 rounded-2xl px-2 py-1.5 transition ${activo ? `ring-2 ${COLOR_ROL[rol]?.anillo || 'ring-marca-400'} bg-white/60` : ''}`}>
      <Avatar nombre={jugador?.nombre || '?'} color={jugador?.avatar} emoji={jugador?.emoji} tamano="size-9 text-sm" />
      <span className="min-w-0 flex-1 truncate text-sm font-extrabold">
        {jugador?.nombre || 'Esperando…'}
        {yo && <span className="text-suave"> (tú)</span>}
      </span>
      {derecha != null && <span className={`shrink-0 text-sm font-black tabular-nums ${COLOR_ROL[rol]?.texto || ''}`}>{derecha}</span>}
    </div>
  );
}

/** Pista de carrera con cohete (progreso ronda/total). */
export function Pista({ jugador, total, yo }) {
  const pct = jugador && total ? Math.min(100, (jugador.ronda / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <Avatar nombre={jugador?.nombre || '?'} color={jugador?.avatar} emoji={jugador?.emoji} tamano="size-9 text-sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-xs font-extrabold">
          <span className="truncate">
            {jugador?.nombre || 'Esperando…'}
            {yo && <span className="text-suave"> (tú)</span>}
          </span>
          <span className="shrink-0 tabular-nums text-emerald-600">✓ {jugador?.aciertos || 0}</span>
        </div>
        <div className="relative mt-1 h-7 rounded-full bg-slate-200/80 ring-1 ring-borde">
          <div className={`absolute inset-y-0 left-0 rounded-full ${yo ? 'bg-marca-500/30' : 'bg-fuchsia-500/25'}`} style={{ width: `${pct}%`, transition: 'width .5s ease-out' }} />
          <span className="absolute top-1/2 text-xl" style={{ left: `calc(${pct}% - ${pct / 100} * 1.6rem)`, transform: 'translateY(-50%) rotate(45deg)', transition: 'left .5s ease-out' }} aria-hidden="true">
            🚀
          </span>
          <span className="absolute top-1/2 right-1.5 -translate-y-1/2 text-sm" aria-hidden="true">
            🏁
          </span>
        </div>
      </div>
    </div>
  );
}

/** Pregunta con botones grandes de colores y la respuesta marcada al elegir. */
export function Opciones({ pregunta, elegida, onResponder, deshabilitado, encabezado, sinMensaje }) {
  return (
    <div className="tarjeta">
      {encabezado && <p className="text-xs font-extrabold text-suave">{encabezado}</p>}
      <h2 className="mt-1 text-xl leading-snug font-black sm:text-2xl">{pregunta.pregunta}</h2>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {pregunta.opciones.map((o, k) => {
          const estado = elegida == null ? '' : k === pregunta.correcta ? 'ring-4 ring-emerald-300 !bg-emerald-500' : k === elegida ? '!bg-rose-500 animate-[temblor_.35s]' : 'opacity-40';
          return (
            <button
              key={k}
              type="button"
              onClick={() => onResponder(k)}
              disabled={elegida != null || deshabilitado}
              className={`min-h-16 rounded-2xl px-4 py-3 text-lg font-black text-white shadow-[0_4px_0_0_rgb(0_0_0/0.2)] transition active:translate-y-1 active:shadow-none disabled:cursor-default ${COLORES_OPCION[k % 4]} ${estado} ${deshabilitado && elegida == null ? 'opacity-60' : ''}`}
            >
              {o}
            </button>
          );
        })}
      </div>
      {elegida != null && !sinMensaje && (
        <p role="status" className={`mt-3 text-center text-lg font-black ${elegida === pregunta.correcta ? 'text-emerald-600' : 'text-rose-600'}`}>
          {elegida === pregunta.correcta ? '¡Correcto! 🎉' : `¡Casi! Era «${pregunta.opciones[pregunta.correcta]}» 💪`}
        </p>
      )}
    </div>
  );
}

/**
 * Responder a tu ritmo (duelo y cuerda): progreso local inmediato y guardado en la sala.
 * Devuelve { prog, pregunta, elegida, responder, total, termine }.
 */
export function useRespuestaRapida({ sala, rol, codigo, listo, tInicio, onError }) {
  const total = sala.preguntas.length;
  const guardado = sala[rol] || { ronda: 0, aciertos: 0 };
  const [prog, setProg] = useState({ ronda: guardado.ronda, aciertos: guardado.aciertos });
  const [elegida, setElegida] = useState(null);
  // Revancha: vuelve a empezar desde lo guardado.
  const rev = useRef(sala.rev);
  useEffect(() => {
    if (rev.current === sala.rev) return;
    rev.current = sala.rev;
    setProg({ ronda: 0, aciertos: 0 });
    setElegida(null);
  }, [sala.rev]);
  const pregunta = sala.preguntas[prog.ronda];
  const responder = (k) => {
    if (elegida != null || !pregunta || !listo) return;
    const ok = k === pregunta.correcta;
    setElegida(k);
    sonar(ok ? 'correcto' : 'incorrecto');
    const nuevo = { ronda: prog.ronda + 1, aciertos: prog.aciertos + (ok ? 1 : 0) };
    actualizarJugador(codigo, rol, { ...nuevo, ms: Math.round(Date.now() - tInicio.current) }).catch(() => onError?.('Se perdió la conexión: tu avance puede no verse en el otro dispositivo.'));
    setTimeout(
      () => {
        setProg(nuevo);
        setElegida(null);
      },
      ok ? 650 : 1300,
    );
  };
  return { prog, pregunta, elegida, responder, total, termine: prog.ronda >= total && total > 0 };
}
