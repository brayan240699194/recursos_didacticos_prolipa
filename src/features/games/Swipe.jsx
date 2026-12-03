import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Hand, X } from 'lucide-react';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';

// ¿Verdadero o falso? Desliza la tarjeta: → verdadero, ← falso (o usa los botones / flechas del teclado).
// { tipo: "desliza", titulo, instruccion?, afirmaciones: [{ texto, verdadero: true|false, explicacion? }] }
const UMBRAL = 90;

export default function Swipe({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const cartas = useMemo(() => mezclar(actividad.afirmaciones), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = cartas.length;
  const [fase, setFase] = useState('inicio');
  const [i, setI] = useState(0);
  const [dx, setDx] = useState(0);
  const [saliendo, setSaliendo] = useState(null); // 'der' | 'izq'
  const [resultado, setResultado] = useState(null); // { ok, carta }
  const [aciertos, setAciertos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const arrastrando = useRef(false); // mientras el dedo arrastra, la tarjeta sigue al dedo sin transición
  const carta = cartas[i];

  const decidir = (verdadero) => {
    if (!carta || saliendo || resultado) return;
    const ok = verdadero === carta.verdadero;
    setSaliendo(verdadero ? 'der' : 'izq');
    sonar(ok ? 'correcto' : 'incorrecto');
    if (ok) {
      const c = combo + 1;
      setCombo(c);
      setAciertos((a) => a + 1);
      setPuntos((p) => p + 100 + (c > 1 ? c * 20 : 0));
    } else setCombo(0);
    setTimeout(() => {
      setResultado({ ok, carta });
      setSaliendo(null);
      setDx(0);
    }, 280);
  };

  const siguiente = () => {
    setResultado(null);
    if (i + 1 < total) setI(i + 1);
    else setFase('fin');
  };

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      if (resultado && (e.key === 'Enter' || e.key === ' ')) siguiente();
      else if (e.key === 'ArrowRight') decidir(true);
      else if (e.key === 'ArrowLeft') decidir(false);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  // Arrastre horizontal de la tarjeta (use-gesture): pasa el umbral o lánzala con un golpe rápido (swipe).
  const bindCarta = useDrag(
    ({ event, active, xy: [x], initial: [x0], swipe: [sx] }) => {
      // Distancia real desde el punto de contacto (movement de use-gesture descuenta el umbral de toque)
      const d = x - x0;
      arrastrando.current = active;
      if (active) return setDx(d);
      if (event.type === 'pointercancel') return setDx(0); // gesto interrumpido: la tarjeta vuelve
      if (sx) decidir(sx > 0);
      else if (d > UMBRAL) decidir(true);
      else if (d < -UMBRAL) decidir(false);
      else setDx(0);
    },
    {
      enabled: fase === 'juego',
      axis: 'x', // solo horizontal: un arrastre vertical no mueve la tarjeta
      filterTaps: true, // un toque o clic no mueve la tarjeta
      pointer: { capture: true, keys: false },
      swipe: { distance: 40, velocity: 0.5 }, // golpe rápido de al menos 40 px aunque no llegue al umbral
    },
  );

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Hand}
        titulo={actividad.titulo || '¿Verdadero o falso?'}
        instruccion={actividad.instruccion || 'Desliza la tarjeta a la derecha si es verdadero y a la izquierda si es falso.'}
        color="#14b8a6"
        reglas={[`${total} tarjetas`, '→ Verdadero', '← Falso']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        puntos={puntos}
        onRepetir={() => {
          setI(0);
          setAciertos(0);
          setPuntos(0);
          setCombo(0);
          setResultado(null);
          setPartida((n) => n + 1);
          setFase('juego');
        }}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos } })}
      />
    );

  const giro = saliendo === 'der' ? 600 : saliendo === 'izq' ? -600 : dx;
  const tinteFondo = dx > 30 ? 'rgb(16 185 129 / 0.15)' : dx < -30 ? 'rgb(244 63 94 / 0.15)' : 'transparent';

  return (
    <div className="tarjeta overflow-hidden">
      <Marcador puntos={puntos} combo={combo} progreso={`${Math.min(i + 1, total)}/${total}`} />

      <div className="relative flex min-h-72 items-center justify-center rounded-3xl p-4 transition-colors" style={{ background: tinteFondo }}>
        {/* tarjetas de atrás (efecto mazo) */}
        {cartas.slice(i + 1, i + 3).map((c, k) => (
          <div key={k} className="absolute h-56 w-full max-w-md rounded-3xl border border-borde bg-white shadow" style={{ transform: `translateY(${(k + 1) * 10}px) scale(${1 - (k + 1) * 0.04})`, zIndex: 1 - k }} aria-hidden="true" />
        ))}

        {resultado ? (
          <div className={`relative z-10 w-full max-w-md animate-pop rounded-3xl p-6 text-center shadow-elevada ${resultado.ok ? 'bg-emerald-500' : 'bg-rose-500'} text-white`} role="status">
            <p className="text-3xl font-black">{resultado.ok ? '¡Correcto!' : '¡Ups!'}</p>
            <p className="mt-2 font-bold">
              Es <strong>{resultado.carta.verdadero ? 'VERDADERO' : 'FALSO'}</strong>
            </p>
            {resultado.carta.explicacion && <p className="mt-2 text-sm font-semibold text-white/90">{resultado.carta.explicacion}</p>}
            <button type="button" onClick={siguiente} autoFocus className="mt-4 rounded-xl bg-white px-6 py-2.5 font-black text-tinta shadow">
              Siguiente
            </button>
          </div>
        ) : (
          carta && (
            <div
              className="relative z-10 flex h-56 w-full max-w-md cursor-grab touch-none items-center justify-center rounded-3xl border border-borde bg-white p-6 text-center shadow-elevada select-none active:cursor-grabbing"
              style={{ transform: `translateX(${giro}px) rotate(${giro / 18}deg)`, transition: arrastrando.current ? 'none' : 'transform .28s ease-out' }}
              {...bindCarta()}
            >
              <span className="absolute top-4 left-4 rotate-[-12deg] rounded-lg border-4 border-rose-500 px-2 text-lg font-black text-rose-500 transition" style={{ opacity: Math.min(1, -dx / UMBRAL) }} aria-hidden="true">
                FALSO
              </span>
              <span className="absolute top-4 right-4 rotate-12 rounded-lg border-4 border-emerald-500 px-2 text-lg font-black text-emerald-500 transition" style={{ opacity: Math.min(1, dx / UMBRAL) }} aria-hidden="true">
                VERDADERO
              </span>
              <p className="text-xl leading-snug font-extrabold sm:text-2xl">{carta.texto}</p>
            </div>
          )
        )}
      </div>

      {!resultado && (
        <div className="mt-5 flex justify-center gap-6">
          <button type="button" onClick={() => decidir(false)} className="flex size-16 items-center justify-center rounded-full bg-rose-500 text-white shadow-[0_5px_0_0_#be123c] active:translate-y-1 active:shadow-none" aria-label="Falso">
            <X className="size-8" strokeWidth={3} />
          </button>
          <button type="button" onClick={() => decidir(true)} className="flex size-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-[0_5px_0_0_#047857] active:translate-y-1 active:shadow-none" aria-label="Verdadero">
            <Check className="size-8" strokeWidth={3} />
          </button>
        </div>
      )}
    </div>
  );
}
