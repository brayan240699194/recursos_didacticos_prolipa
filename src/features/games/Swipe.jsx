import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Flame, Hand, Keyboard, X } from 'lucide-react';
import Confetti from '../../components/ui/Confetti.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from './comun.jsx';

// ¿Verdadero o falso? Desliza la tarjeta: → verdadero, ← falso (o usa los botones / flechas del teclado).
// { tipo: "desliza", titulo, instruccion?, afirmaciones: [{ texto, verdadero: true|false, explicacion? }] }
// 3 vidas: cada error quita una; sin vidas termina la partida (las tarjetas no vistas cuentan como no acertadas).
// Puntos: 100 por acierto + rapidez (hasta +50 si respondes en ~2 s) + racha (+20 por nivel, máx. +100).
const UMBRAL = 90;
const VIDAS = 3;

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}
const esTactil = () => typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

function puntosRespuesta(segundos, racha) {
  const rapidez = Math.round(Math.max(0, Math.min(1, (8 - segundos) / 6)) * 50);
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 20;
  return { base: 100, rapidez, racha: bonoRacha, total: 100 + rapidez + bonoRacha };
}

export default function Swipe({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const cartas = useMemo(() => mezclar(actividad.afirmaciones), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = cartas.length;
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio');
  const [i, setI] = useState(0);
  const [dx, setDx] = useState(0);
  const [saliendo, setSaliendo] = useState(null); // 'der' | 'izq'
  const [resultado, setResultado] = useState(null); // { ok, carta, ganado, sinVidas }
  const [aciertos, setAciertos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [vidas, setVidas] = useState(VIDAS);
  const [fallos, setFallos] = useState(0);
  const [confeti, setConfeti] = useState(0);
  const inicioCarta = useRef(0);
  const arrastrando = useRef(false); // mientras el dedo arrastra, la tarjeta sigue al dedo sin transición
  const carta = cartas[i];

  const decidir = (verdadero) => {
    if (!carta || saliendo || resultado) return;
    const ok = verdadero === carta.verdadero;
    setSaliendo(verdadero ? 'der' : 'izq');
    sonar(ok ? 'correcto' : 'incorrecto');
    let ganado = null;
    let v = vidas;
    if (ok) {
      const c = combo + 1;
      ganado = puntosRespuesta((performance.now() - inicioCarta.current) / 1000, c);
      setCombo(c);
      setMejorRacha((m) => Math.max(m, c));
      setAciertos((a) => a + 1);
      setPuntos((p) => p + ganado.total);
      if (c % 3 === 0) setConfeti((n) => n + 1);
      vibrar(30);
    } else {
      v = vidas - 1;
      setVidas(v);
      setCombo(0);
      setFallos((f) => f + 1);
      vibrar([80, 40, 80]);
    }
    setTimeout(() => {
      setResultado({ ok, carta, ganado, sinVidas: v <= 0 });
      setSaliendo(null);
      setDx(0);
    }, 280);
  };

  const siguiente = () => {
    const sinVidas = resultado?.sinVidas;
    setResultado(null);
    inicioCarta.current = performance.now();
    if (i + 1 < total && !sinVidas) setI(i + 1);
    else setFase('fin');
  };

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (resultado && (e.key === 'Enter' || e.key === ' ')) {
        if (e.target.closest?.('button, a')) return; // el botón «Siguiente» ya lo maneja
        e.preventDefault();
        siguiente();
      } else if (e.key === 'ArrowRight') decidir(true);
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
        color="#0f766e"
        reglas={[`${total} tarjetas`, '3 vidas', '→ Verdadero', '← Falso']}
        onJugar={() => {
          inicioCarta.current = performance.now();
          setFase('juego');
        }}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : mejorRacha > 1 ? `¡Mejor racha: ${mejorRacha}!` : undefined}
        onRepetir={() => {
          setI(0);
          setAciertos(0);
          setPuntos(0);
          setCombo(0);
          setMejorRacha(0);
          setVidas(VIDAS);
          setFallos(0);
          setResultado(null);
          setPartida((n) => n + 1);
          inicioCarta.current = performance.now();
          setFase('juego');
        }}
        onContinuar={() =>
          onComplete({ aciertos, total, detalle: { puntos, mejorRacha, fallos, vidasRestantes: Math.max(0, vidas), respondidas: Math.min(i + 1, total) } })
        }
      />
    );

  const giro = saliendo === 'der' ? 600 : saliendo === 'izq' ? -600 : dx;
  const tinteFondo = dx > 30 ? 'rgb(16 185 129 / 0.18)' : dx < -30 ? 'rgb(244 63 94 / 0.18)' : 'transparent';
  const aviso = resultado
    ? resultado.ok
      ? `¡Correcto! Es ${resultado.carta.verdadero ? 'verdadero' : 'falso'}. +${resultado.ganado?.total ?? 0} puntos.`
      : `Incorrecto. Es ${resultado.carta.verdadero ? 'verdadero' : 'falso'}. ${resultado.sinVidas ? 'Se acabaron las vidas.' : '−1 vida.'}`
    : '';

  return (
    <div className="tarjeta swp overflow-hidden">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} maxVidas={VIDAS} combo={combo} progreso={`${Math.min(i + 1, total)}/${total}`} />

      <div className="relative flex min-h-80 items-center justify-center overflow-hidden rounded-3xl p-4 transition-colors" style={{ background: tinteFondo }}>
        {/* bordes que se iluminan hacia el lado al que arrastras */}
        <span className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-[#e11d48]" style={{ opacity: Math.min(0.9, Math.max(0, -dx / UMBRAL)) }} aria-hidden="true" />
        <span className="pointer-events-none absolute inset-y-0 right-0 w-3 bg-[#10b981]" style={{ opacity: Math.min(0.9, Math.max(0, dx / UMBRAL)) }} aria-hidden="true" />

        {/* tarjetas de atrás (efecto mazo) */}
        {cartas.slice(i + 1, i + 3).map((c, k) => (
          <div
            key={k}
            className="absolute h-60 w-full max-w-md rounded-3xl border border-borde bg-white shadow"
            style={{ transform: `translateY(${(k + 1) * 10}px) scale(${1 - (k + 1) * 0.04})`, zIndex: 1 - k }}
            aria-hidden="true"
          />
        ))}

        {resultado ? (
          <div className={`swp-resultado relative z-10 w-full max-w-md rounded-3xl p-6 text-center text-[#ffffff] shadow-elevada ${resultado.ok ? 'bg-[#047857]' : 'bg-[#be123c]'}`}>
            {resultado.ok && resultado.ganado && <Chispas x="50%" y="14%" color="#facc15" />}
            <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#ffffff]/20" aria-hidden="true">
              {resultado.ok ? <Check className="size-8" strokeWidth={3} /> : <X className="size-8" strokeWidth={3} />}
            </span>
            <p className="mt-2 text-3xl font-black">{resultado.ok ? '¡Correcto!' : '¡Ups!'}</p>
            <p className="mt-1 font-bold">
              Es <strong>{resultado.carta.verdadero ? 'VERDADERO' : 'FALSO'}</strong>
            </p>
            {resultado.carta.explicacion && <p className="mt-2 text-base font-semibold">💡 {resultado.carta.explicacion}</p>}
            {resultado.ok && resultado.ganado && (
              <p className="mt-3 flex flex-wrap justify-center gap-x-2 gap-y-1 text-sm font-extrabold tabular-nums">
                <span className="rounded-full bg-[#ffffff]/20 px-2.5 py-0.5">+{resultado.ganado.base}</span>
                {resultado.ganado.rapidez > 0 && <span className="rounded-full bg-[#ffffff]/20 px-2.5 py-0.5">⚡ +{resultado.ganado.rapidez} rapidez</span>}
                {resultado.ganado.racha > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#ffffff]/20 px-2.5 py-0.5">
                    <Flame className="size-4" aria-hidden="true" /> +{resultado.ganado.racha} racha
                  </span>
                )}
              </p>
            )}
            {!resultado.ok && <p className="mt-3 text-sm font-extrabold">{resultado.sinVidas ? 'Se acabaron las vidas' : '−1 vida'}</p>}
            <button
              type="button"
              onClick={siguiente}
              autoFocus
              className="mt-4 min-h-12 rounded-xl bg-[#ffffff] px-7 py-2.5 font-black text-[#0f172a] shadow transition hover:scale-105 active:scale-95"
            >
              {resultado.sinVidas || i + 1 >= total ? 'Ver resultados' : 'Siguiente'}
            </button>
          </div>
        ) : (
          carta && (
            <div
              key={`${partida}-${i}`}
              className="swp-carta relative z-10 flex h-60 w-full max-w-md cursor-grab touch-none items-center justify-center rounded-3xl border-2 border-borde bg-white p-6 pb-9 text-center shadow-elevada select-none active:cursor-grabbing"
              style={{ transform: `translateX(${giro}px) rotate(${giro / 18}deg)`, transition: arrastrando.current ? 'none' : 'transform .28s ease-out' }}
              {...bindCarta()}
            >
              <span
                className="absolute top-4 left-4 rotate-[-12deg] rounded-lg border-4 border-[#e11d48] bg-[#ffffff] px-2 text-lg font-black text-[#be123c]"
                style={{ opacity: Math.min(1, Math.max(0, -dx / UMBRAL)) }}
                aria-hidden="true"
              >
                FALSO
              </span>
              <span
                className="absolute top-4 right-4 rotate-12 rounded-lg border-4 border-[#10b981] bg-[#ffffff] px-2 text-lg font-black text-[#047857]"
                style={{ opacity: Math.min(1, Math.max(0, dx / UMBRAL)) }}
                aria-hidden="true"
              >
                VERDADERO
              </span>
              <p className="text-xl leading-snug font-extrabold sm:text-2xl">{carta.texto}</p>
              <span className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 text-xs font-bold text-suave" aria-hidden="true">
                <span className="swp-pista-izq">←</span> desliza <span className="swp-pista-der">→</span>
              </span>
            </div>
          )
        )}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {aviso}
      </p>

      {!resultado && (
        <div className="mt-5 flex items-start justify-center gap-8">
          <span className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => decidir(false)}
              className="flex size-16 items-center justify-center rounded-full bg-[#e11d48] text-[#ffffff] shadow-[0_5px_0_0_#9f1239] transition hover:scale-105 active:translate-y-1 active:shadow-none"
              aria-label="Falso"
            >
              <X className="size-8" strokeWidth={3} />
            </button>
            <span className="text-sm font-black text-rose-700" aria-hidden="true">
              Falso
            </span>
          </span>
          <span className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => decidir(true)}
              className="flex size-16 items-center justify-center rounded-full bg-[#047857] text-[#ffffff] shadow-[0_5px_0_0_#064e3b] transition hover:scale-105 active:translate-y-1 active:shadow-none"
              aria-label="Verdadero"
            >
              <Check className="size-8" strokeWidth={3} />
            </button>
            <span className="text-sm font-black text-emerald-700" aria-hidden="true">
              Verdadero
            </span>
          </span>
        </div>
      )}
      {!tactil && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
          <Keyboard className="size-4" aria-hidden="true" /> Teclas: ← falso · → verdadero · Enter siguiente
        </p>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
@keyframes swp-entra { from { opacity: 0; scale: .92; translate: 0 24px } to { opacity: 1; scale: 1; translate: 0 0 } }
.swp-carta { animation: swp-entra .3s ease-out }
@keyframes swp-resultado { 0% { opacity: 0; transform: scale(.7) rotate(-3deg) } 60% { opacity: 1; transform: scale(1.04) rotate(1deg) } 100% { transform: none } }
.swp-resultado { animation: swp-resultado .38s ease-out }
@keyframes swp-pista-izq { 0%, 100% { transform: translateX(0) } 50% { transform: translateX(-4px) } }
@keyframes swp-pista-der { 0%, 100% { transform: translateX(0) } 50% { transform: translateX(4px) } }
.swp-pista-izq { display: inline-block; animation: swp-pista-izq 1.4s ease-in-out infinite }
.swp-pista-der { display: inline-block; animation: swp-pista-der 1.4s ease-in-out infinite }
.swp button:focus-visible { outline: 3px solid #0f766e; outline-offset: 3px }
@media (prefers-reduced-motion: reduce) {
  .swp-carta, .swp-resultado, .swp-pista-izq, .swp-pista-der { animation: none }
}
`;
