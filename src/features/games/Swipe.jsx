import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Hand, Keyboard } from 'lucide-react';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { AvanceAuto, Chispas, FinJuego, InicioJuego, msAvance } from './comun.jsx';
import { TIEMPO_CARTA, VIDAS, aplicarRespuesta, decisionArrastre, estadoInicial, mensajeAnimo, multiplicador } from '../../dominio/juegos/deslizaLogica.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// ¿Verdadero o falso? «Game show» de portales: arrastra la tarjeta al portal verde (verdadero, →)
// o al rojo (falso, ←); también con los botones o las flechas del teclado.
// { tipo: "desliza", titulo, instruccion?, afirmaciones: [{ texto, verdadero: true|false, explicacion? }] }
// 3 vidas: cada error quita una (salvo que tengas escudo 🛡️, que se gana con 5 seguidas).
// Puntos: (100 + rapidez hasta 50 según el anillo de 10 s) × combo (×1, ×1.5, ×2, ×3).
// El arrastre mueve la tarjeta con transform directo en el DOM (refs) y los portales leen la
// variable CSS --p de la arena: nada se vuelve a renderizar mientras el dedo se mueve.
const UMBRAL = 90;
const LANZAR_MS = 340;
const AUTO_MS = 1100;
const R_ANILLO = 15;
const CIRC = 2 * Math.PI * R_ANILLO;

const esTactil = () => typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
const reduceMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const limitar = (v) => Math.max(-1, Math.min(1, v));

export default function Swipe({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const cartas = useMemo(() => mezclar(actividad.afirmaciones), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = cartas.length;
  const tactil = useMemo(esTactil, []);
  const reducida = useMemo(reduceMovimiento, []);
  const [fase, setFase] = useState('inicio');
  const [i, setI] = useState(0);
  const [st, setSt] = useState(estadoInicial);
  const [lanzando, setLanzando] = useState(false);
  const [resultado, setResultado] = useState(null); // { ok, carta, ganado, mensaje, escudoUsado, sinVidas }
  const [fx, setFx] = useState(null); // efectos del último golpe
  const [confeti, setConfeti] = useState(0);

  const arenaRef = useRef(null);
  const cartaRef = useRef(null); // envoltorio que se arrastra
  const anilloRef = useRef(null);
  const relojRef = useRef(null);
  const portalIzq = useRef(null);
  const portalDer = useRef(null);
  const inicioCarta = useRef(0);
  const bloqueo = useRef(false); // evita decidir dos veces (tecla repetida, doble toque)
  const timers = useRef([]);
  const carta = cartas[i];

  const programar = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const reiniciarClase = (el, clase) => {
    if (!el) return;
    el.classList.remove(clase);
    void el.offsetWidth; // fuerza reflujo para repetir la animación
    el.classList.add(clase);
  };

  // ---- Movimiento directo en el DOM (sin setState por cuadro) ----
  const fijarP = (p) => arenaRef.current?.style.setProperty('--p', String(p));
  const mover = (d) => {
    const c = cartaRef.current;
    if (!c) return;
    c.style.transition = 'none';
    c.style.transform = `translate3d(${d}px,0,0) rotate(${d / 18}deg)`;
    fijarP(limitar(d / UMBRAL).toFixed(3));
  };
  const soltar = () => {
    const c = cartaRef.current;
    if (c) {
      c.style.transition = 'transform .28s cubic-bezier(.2,.9,.3,1.3)';
      c.style.transform = '';
    }
    fijarP(0);
  };
  const lanzar = (dir) => {
    const c = cartaRef.current;
    const ancho = arenaRef.current?.offsetWidth || 400;
    if (c) {
      c.style.transition = `transform ${LANZAR_MS}ms cubic-bezier(.45,0,.9,.55), opacity ${LANZAR_MS}ms ease-in`;
      c.style.transform = `translate3d(${dir * ancho * 0.38}px,-6px,0) rotate(${dir * 42}deg) scale(.18)`;
      c.style.opacity = '0';
      c.classList.add(dir > 0 ? 'swp-estela-der' : 'swp-estela-izq');
    }
    fijarP(dir);
    reiniciarClase((dir > 0 ? portalDer : portalIzq).current, 'swp-traga');
  };

  const decidir = (verdadero) => {
    if (!carta || bloqueo.current || fase !== 'juego') return;
    bloqueo.current = true;
    const segundos = (performance.now() - inicioCarta.current) / 1000;
    const ok = verdadero === carta.verdadero;
    const { estado, evento } = aplicarRespuesta(st, ok, segundos);
    const dir = verdadero ? 1 : -1;
    lanzar(dir);
    sonar(ok ? (estado.racha >= 3 ? 'racha' : 'correcto') : 'incorrecto');
    if (!ok) reiniciarClase(arenaRef.current, 'swp-sacude');
    if (evento.letrero) setConfeti((n) => n + 1);
    setSt(estado);
    setLanzando(true);
    setFx({ id: performance.now(), ok, dir, ganado: evento.ganado, letrero: evento.letrero, escudoGanado: evento.escudoGanado, escudoUsado: evento.escudoUsado });
    programar(() => {
      fijarP(0);
      setLanzando(false);
      setResultado({ ok, carta, ganado: evento.ganado, mensaje: mensajeAnimo(ok, carta.verdadero, i), escudoUsado: evento.escudoUsado, sinVidas: evento.sinVidas });
    }, LANZAR_MS);
  };

  const siguiente = () => {
    if (!resultado) return;
    const fin = resultado.sinVidas || i + 1 >= total;
    setResultado(null);
    setFx(null);
    bloqueo.current = false;
    if (fin) setFase('fin');
    else setI(i + 1);
  };

  // Sin explicación: avanza sola.
  useEffect(() => {
    if (!resultado || resultado.carta.explicacion) return undefined;
    const t = setTimeout(siguiente, AUTO_MS);
    return () => clearTimeout(t);
  }, [resultado]); // eslint-disable-line react-hooks/exhaustive-deps

  // Anillo de tiempo de cada carta: rAF que escribe directo en el SVG (solo informa el bonus).
  useEffect(() => {
    if (fase !== 'juego' || resultado) return undefined;
    inicioCarta.current = performance.now();
    let raf = 0;
    const tick = () => {
      const frac = Math.max(0, 1 - (performance.now() - inicioCarta.current) / 1000 / TIEMPO_CARTA);
      if (anilloRef.current) anilloRef.current.style.strokeDashoffset = String(CIRC * (1 - frac));
      if (frac <= 0) {
        relojRef.current?.classList.add('swp-agotado');
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fase, i, partida, resultado]);

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (resultado && (e.key === 'Enter' || e.key === ' ')) {
        if (e.target.closest?.('button, a')) return; // el botón «Siguiente» ya lo maneja
        e.preventDefault();
        siguiente();
      } else if (!resultado && e.key === 'ArrowRight') {
        e.preventDefault();
        decidir(true);
      } else if (!resultado && e.key === 'ArrowLeft') {
        e.preventDefault();
        decidir(false);
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  // Arrastre horizontal: pasa el umbral o lánzala con un golpe rápido.
  const bindCarta = useDrag(
    ({ event, active, xy: [x], initial: [x0], swipe: [sx] }) => {
      if (bloqueo.current) return;
      const d = x - x0; // distancia real desde el contacto
      if (active) return mover(d);
      if (event.type === 'pointercancel') return soltar();
      const dec = decisionArrastre(d, sx, UMBRAL);
      if (dec === null) soltar();
      else decidir(dec);
    },
    {
      enabled: fase === 'juego' && !resultado,
      axis: 'x',
      filterTaps: true,
      pointer: { capture: true, keys: false },
      swipe: { distance: 40, velocity: 0.5 },
    },
  );

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    bloqueo.current = false;
    setI(0);
    setSt(estadoInicial());
    setResultado(null);
    setFx(null);
    setLanzando(false);
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Hand}
        titulo={actividad.titulo || '¿Verdadero o falso?'}
        instruccion={actividad.instruccion || 'Lanza la tarjeta al portal verde si es verdadero y al portal rojo si es falso.'}
        color="#0f766e"
        reglas={[`${total} tarjetas`, '3 vidas', '→ Verdadero', '← Falso', '🛡️ Escudo con 5 seguidas']}
        onJugar={reiniciar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={st.aciertos}
        total={total}
        puntos={st.puntos}
        mensaje={st.vidas <= 0 ? '¡Buen esfuerzo! Sigue practicando 💪' : st.mejorRacha >= 3 ? `¡Mejor racha: ${st.mejorRacha}! 🔥` : undefined}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos: st.aciertos,
            total,
            detalle: {
              puntos: st.puntos,
              mejorRacha: st.mejorRacha,
              fallos: st.fallos,
              vidasRestantes: st.vidas,
              respondidas: st.respondidas,
              escudosGanados: st.escudosGanados,
              escudosUsados: st.escudosUsados,
            },
          })
        }
      />
    );

  const mult = multiplicador(st.racha);
  const quedan = Math.max(0, total - i - 1);
  const bloqueado = lanzando || !!resultado;
  const aviso = resultado
    ? `${resultado.mensaje}${resultado.ok ? `.` : resultado.escudoUsado ? ' Tu escudo te protegió.' : ''}${resultado.carta.explicacion ? ` ${resultado.carta.explicacion}` : ''}`
    : '';

  return (
    <div className="tarjeta swp overflow-hidden">
      <Confetti key={confeti} activo={confeti > 0} />

      <div className="mx-auto w-full max-w-5xl">
        <div
          ref={arenaRef}
          className="swp-arena @container relative h-[clamp(18rem,calc(100dvh-18rem),34rem)] overflow-hidden rounded-3xl text-[#ffffff] select-none pointer-coarse:h-[clamp(18rem,calc(100dvh-14rem),34rem)]"
          style={{ '--p': 0 }}
          role="group"
          aria-label="Lado izquierdo: falso. Lado derecho: verdadero."
        >
          <Zona lado="izq" ref={portalIzq} />
          <Zona lado="der" ref={portalDer} />

          {/* Marcador */}
          <div className="absolute inset-x-3 top-3 z-30 flex items-center gap-1.5 text-[clamp(.8rem,2.4cqw,1.05rem)] font-black">
            {mult > 1 && (
              <span key={mult} className="swp-chip swp-mult" aria-label={`Combo por ${mult}`}>
                🔥 ×{mult}
              </span>
            )}
            <span className="flex-1" />
            <span className="swp-chip tabular-nums" aria-label={`Tarjeta ${i + 1} de ${total}`}>
              {i + 1} / {total}
            </span>
            <span className="flex-1" />
            {st.escudo && (
              <span className="swp-chip swp-escudo-hud" aria-label="Tienes un escudo">
                🛡️
              </span>
            )}
            <span className="swp-chip gap-0.5" aria-label={`${st.vidas} vidas`}>
              {Array.from({ length: VIDAS }, (_, k) => (
                <span key={k} className={k < st.vidas ? 'swp-vida' : 'swp-vida swp-vida-off'} aria-hidden="true">
                  ♥
                </span>
              ))}
            </span>
          </div>

          {/* Mazo + carta */}
          <div className="swp-ranura absolute top-[17%] bottom-[8%] left-1/2 z-20 w-[min(42rem,64%)] -translate-x-1/2 max-sm:w-[76%]">
            {quedan > 0 &&
              Array.from({ length: Math.min(3, quedan) }, (_, k) => (
                <div key={k} className="swp-dorso absolute inset-0 rounded-3xl" style={{ transform: `translateY(${(k + 1) * 7}px) scale(${1 - (k + 1) * 0.045})`, zIndex: -1 - k }} aria-hidden="true" />
              ))}
            {resultado ? (
              <Resultado resultado={resultado} final={resultado.sinVidas || i + 1 >= total} onSiguiente={siguiente} />
            ) : (
              carta && (
                <div
                  key={`${partida}-${i}`}
                  ref={cartaRef}
                  className="swp-arrastre absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
                  {...bindCarta()}
                >
                  <Carta texto={carta.texto} fuego={mult} escudo={st.escudo} relojRef={relojRef} anilloRef={anilloRef} />
                </div>
              )
            )}
          </div>

          {/* Efectos del último golpe */}
          {fx && <Efectos key={fx.id} fx={fx} reducida={reducida} />}
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {aviso}
      </p>

      <div className="mx-auto mt-4 grid w-full max-w-5xl grid-cols-2 gap-3">
        <button type="button" onClick={() => decidir(false)} disabled={bloqueado} className="swp-boton swp-boton-falso" aria-label="Falso">
          <span aria-hidden="true">✗</span> Falso
          {!tactil && <kbd aria-hidden="true">←</kbd>}
        </button>
        <button type="button" onClick={() => decidir(true)} disabled={bloqueado} className="swp-boton swp-boton-verdadero" aria-label="Verdadero">
          {!tactil && <kbd aria-hidden="true">→</kbd>}
          Verdadero <span aria-hidden="true">✓</span>
        </button>
      </div>
      {!tactil && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
          <Keyboard className="size-4" aria-hidden="true" /> Teclas: ← falso · → verdadero · Enter siguiente
        </p>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

/** Franja lateral: izquierda «Falso», derecha «Verdadero». Se enciende al arrastrar hacia ella (--p). */
const Zona = memo(function Zona({ lado, ref }) {
  const der = lado === 'der';
  return (
    <div
      ref={ref}
      className={`swp-zona ${der ? 'swp-zona-der right-0' : 'swp-zona-izq left-0'} pointer-events-none absolute inset-y-0 z-10 flex w-[18%] flex-col items-center justify-center gap-1 max-sm:w-[12%]`}
      aria-hidden="true"
    >
      <span className="swp-zona-icono">{der ? '✓' : '✗'}</span>
      <span className="swp-zona-texto">{der ? 'Verdadero' : 'Falso'}</span>
    </div>
  );
});

const Carta = memo(function Carta({ texto, fuego, escudo, relojRef, anilloRef }) {
  return (
    <div className={`swp-carta swp-fuego-${fuego > 1 ? (fuego >= 3 ? 3 : fuego >= 2 ? 2 : 1) : 0} ${escudo ? 'swp-con-escudo' : ''}`}>
      <span className="swp-sello swp-sello-falso" aria-hidden="true">
        FALSO
      </span>
      <span className="swp-sello swp-sello-verdadero" aria-hidden="true">
        VERDADERO
      </span>
      <span ref={relojRef} className="swp-reloj" title="Responde rápido para ganar bonus" aria-hidden="true">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90">
          <circle cx="18" cy="18" r={R_ANILLO} fill="#0f172a" stroke="#cbd5e1" strokeWidth="4" />
          <circle ref={anilloRef} cx="18" cy="18" r={R_ANILLO} fill="none" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" strokeDasharray={CIRC} strokeDashoffset="0" />
        </svg>
        <span className="swp-rayo">⚡</span>
      </span>
      <p className="px-1 text-[clamp(1.15rem,3.6cqw,2.25rem)] leading-snug font-extrabold text-balance">{texto}</p>
      <span className="swp-pista" aria-hidden="true">
        <span className="swp-pista-izq">←</span> desliza <span className="swp-pista-der">→</span>
      </span>
    </div>
  );
});

function Resultado({ resultado, final, onSiguiente }) {
  const { ok, ganado, mensaje, escudoUsado, carta } = resultado;
  return (
    <div className={`swp-resultado absolute -inset-x-[12%] inset-y-0 flex flex-col items-center justify-center overflow-y-auto rounded-3xl p-3 text-center ${ok ? 'swp-res-ok' : 'swp-res-animo'}`}>
      <p className="text-[clamp(1.1rem,5cqw,2rem)] leading-tight font-black">{mensaje}</p>
      {ok && ganado && (
        <p className="mt-2 flex flex-wrap justify-center gap-1.5 text-[clamp(.7rem,2.8cqw,.95rem)] font-extrabold tabular-nums">
          {ganado.mult > 1 && <span className="swp-pildora">🔥 ×{ganado.mult}</span>}
        </p>
      )}
      {!ok && <p className="mt-1.5 text-[clamp(.8rem,3cqw,1rem)] font-extrabold">{escudoUsado ? '🛡️ ¡Tu escudo te protegió!' : '¡La próxima es tuya!'}</p>}
      {carta.explicacion ? (
        <>
          <p className="mt-2 max-w-prose rounded-2xl bg-[#ffffff] px-3 py-2 text-[clamp(.85rem,3.2cqw,1.1rem)] font-bold text-[#0f172a]">💡 {carta.explicacion}</p>
          <AvanceAuto ultima={final} ms={msAvance(carta.explicacion)} onAvanzar={onSiguiente} className="mt-2 max-w-xs" />
        </>
      ) : (
        <span className="swp-auto mt-3" aria-hidden="true" />
      )}
    </div>
  );
}

function Efectos({ fx, reducida }) {
  const { ok, dir, ganado, letrero, escudoGanado, escudoUsado } = fx;
  return (
    <div className="pointer-events-none absolute inset-0 z-40" aria-hidden="true">
      <div className={`absolute inset-0 ${ok ? 'swp-destello-ok' : 'swp-destello-animo'}`} />
      {ok && !reducida && <Chispas x={dir > 0 ? '89%' : '11%'} y="45%" color="#4ade80" />}
      {ok && !reducida && <Chispas x="50%" y="50%" color="#facc15" />}
      {ok && ganado && <span className="swp-vuela">¡Bien!</span>}
      {letrero && <span className="swp-letrero">{letrero}</span>}
      {escudoGanado && <span className={`swp-letrero swp-letrero-escudo ${letrero ? 'swp-letrero-bajo' : ''}`}>🛡️ ¡ESCUDO!</span>}
      {escudoUsado && (
        <span className="swp-rompe">
          <span className="swp-mitad swp-mitad-a">🛡️</span>
          <span className="swp-mitad swp-mitad-b">🛡️</span>
        </span>
      )}
    </div>
  );
}

const ESTILOS = `
.swp-arena { background: linear-gradient(160deg, #1e293b, #0f172a); box-shadow: inset 0 0 0 2px #334155; perspective: 900px; }

.swp-chip { display: inline-flex; align-items: center; gap: .3em; border-radius: 999px; padding: .2em .7em; background: rgb(15 23 42 / .85); color: #ffffff; box-shadow: 0 0 0 1.5px #475569; }
.swp-puntos { animation: swp-pop .35s ease-out .45s both; }
.swp-mult { background: #9a3412; box-shadow: 0 0 0 2px #fb923c, 0 0 14px #f97316; animation: swp-pop .35s ease-out; }
.swp-escudo-hud { background: #075985; box-shadow: 0 0 0 2px #38bdf8, 0 0 12px #0ea5e9; animation: swp-pop .35s ease-out; }
.swp-vida { color: #fb7185; text-shadow: 0 0 8px #f43f5e; font-size: 1.15em; line-height: 1; transition: color .3s, transform .3s; }
.swp-vida-off { color: #475569; text-shadow: none; transform: scale(.8); }
@keyframes swp-pop { 0% { transform: scale(1) } 40% { transform: scale(1.3) } 100% { transform: scale(1) } }

/* Franjas laterales: --q (0→1) sale de --p, que el arrastre escribe en la arena */
.swp-zona-izq { --q: clamp(0, calc(var(--p, 0) * -1), 1); --c: 225 29 72; --claro: #fda4af; }
.swp-zona-der { --q: clamp(0, var(--p, 0), 1); --c: 5 150 105; --claro: #6ee7b7; }
.swp-zona-izq { background: linear-gradient(to right, rgb(var(--c) / calc(.22 + var(--q) * .55)), transparent); }
.swp-zona-der { background: linear-gradient(to left, rgb(var(--c) / calc(.22 + var(--q) * .55)), transparent); }
.swp-zona-icono { font-size: clamp(1.6rem, 6cqw, 3.4rem); font-weight: 900; line-height: 1; color: var(--claro); transform: scale(calc(1 + var(--q) * .3)); transition: transform .1s ease-out; }
.swp-zona-texto { font-size: clamp(.62rem, 1.9cqw, 1rem); font-weight: 900; letter-spacing: .04em; text-transform: uppercase; color: var(--claro); }
@container (max-width: 30rem) { .swp-zona-texto { display: none } }
.swp-traga { animation: swp-traga .45s ease-out; }
@keyframes swp-traga { 35% { filter: brightness(1.9) } }

/* Mazo y carta */
.swp-dorso { background: repeating-linear-gradient(45deg, #4338ca 0 10px, #3730a3 10px 20px); border: 2px solid #a5b4fc; box-shadow: 0 6px 18px rgb(0 0 0 / .4); }
.swp-arrastre { will-change: transform; }
.swp-carta { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: clamp(2.8rem, 9cqh, 4rem) clamp(.9rem, 3cqw, 2rem) 2.4rem; text-align: center; border-radius: 1.5rem; background: #ffffff; color: #0f172a; border: 2px solid #e0e7ff; box-shadow: 0 14px 30px rgb(0 0 0 / .45), 0 0 0 3px rgb(129 140 248 / .5); animation: swp-volteo .45s cubic-bezier(.2,.8,.3,1.2) both; backface-visibility: hidden; }
@keyframes swp-volteo { 0% { transform: rotateY(95deg) translateY(10px) scale(.9); opacity: .2 } 100% { transform: none; opacity: 1 } }
.swp-carta::before { content: ''; position: absolute; inset: -10px; z-index: -1; border-radius: 2rem; opacity: 0; background: radial-gradient(ellipse at 50% 100%, #facc15, #f97316 45%, #dc2626 75%, transparent 80%); filter: blur(10px); }
.swp-fuego-1::before { opacity: .55; animation: swp-llama .5s ease-in-out infinite alternate; }
.swp-fuego-2::before { opacity: .8; inset: -14px; animation: swp-llama .4s ease-in-out infinite alternate; }
.swp-fuego-3::before { opacity: 1; inset: -18px; animation: swp-llama .3s ease-in-out infinite alternate; }
@keyframes swp-llama { from { transform: scale(1, 1) } to { transform: scale(1.04, 1.09) translateY(-4px) } }
.swp-con-escudo { border-color: #38bdf8; box-shadow: 0 14px 30px rgb(0 0 0 / .45), 0 0 0 3px #38bdf8, 0 0 18px #0ea5e9; }
.swp-sello { position: absolute; top: 22%; border-radius: .5rem; border: 2px solid; background: #ffffff; padding: 0 .35em; font-weight: 900; font-size: clamp(.75rem, 3.3cqw, 1.15rem); pointer-events: none; }
.swp-sello-falso { left: 6%; rotate: -12deg; border-color: #e11d48; color: #be123c; opacity: clamp(0, calc(var(--p, 0) * -1), 1); }
.swp-sello-verdadero { right: 6%; rotate: 12deg; border-color: #10b981; color: #047857; opacity: clamp(0, var(--p, 0), 1); }
.swp-reloj { position: absolute; left: 50%; top: 4%; translate: -50% 0; width: clamp(1.9rem, 8cqw, 2.6rem); aspect-ratio: 1; transition: opacity .4s; }
.swp-rayo { position: absolute; inset: 0; display: grid; place-items: center; font-size: .8em; }
.swp-agotado { opacity: .45; animation: swp-suave 1.6s ease-in-out infinite; }
@keyframes swp-suave { 50% { opacity: .8 } }
.swp-pista { position: absolute; bottom: 5%; left: 50%; translate: -50% 0; display: flex; gap: .4rem; font-size: .75rem; font-weight: 800; color: #475569; white-space: nowrap; }
@keyframes swp-pista-izq { 0%, 100% { transform: translateX(0) } 50% { transform: translateX(-4px) } }
@keyframes swp-pista-der { 0%, 100% { transform: translateX(0) } 50% { transform: translateX(4px) } }
.swp-pista-izq { display: inline-block; animation: swp-pista-izq 1.4s ease-in-out infinite; }
.swp-pista-der { display: inline-block; animation: swp-pista-der 1.4s ease-in-out infinite; }
.swp-estela-der .swp-carta { box-shadow: -40px 0 30px -6px rgb(34 197 94 / .75), -80px 0 40px -12px rgb(34 197 94 / .4); }
.swp-estela-izq .swp-carta { box-shadow: 40px 0 30px -6px rgb(244 63 94 / .75), 80px 0 40px -12px rgb(244 63 94 / .4); }

/* Resultado */
.swp-resultado { z-index: 5; color: #ffffff; animation: swp-res .38s cubic-bezier(.2,.8,.3,1.3) both; }
.swp-res-ok { background: #065f46; box-shadow: 0 0 0 3px #4ade80, 0 0 28px #22c55e; }
.swp-res-animo { background: #4c1d95; box-shadow: 0 0 0 3px #c4b5fd, 0 0 28px #8b5cf6; }
@keyframes swp-res { 0% { opacity: 0; transform: scale(.7) rotate(-3deg) } 60% { opacity: 1; transform: scale(1.04) rotate(1deg) } 100% { transform: none } }
.swp-pildora { border-radius: 999px; padding: .15em .6em; background: rgb(255 255 255 / .18); }
.swp-pildora-total { background: #facc15; color: #0f172a; }
.swp-siguiente { min-height: 3.5rem; border-radius: 1rem; padding: .5rem 1.6rem; background: #ffffff; color: #0f172a; font-weight: 900; font-size: 1.05rem; box-shadow: 0 9px 20px -7px #c7d2fe; transition: transform .15s; }
.swp-siguiente:hover { transform: scale(1.05); }
.swp-siguiente:active { transform: translateY(3px); box-shadow: none; }
.swp-auto { display: block; height: 5px; width: 60%; border-radius: 999px; background: rgb(255 255 255 / .9); transform-origin: left; animation: swp-auto ${AUTO_MS}ms linear forwards; }
@keyframes swp-auto { from { transform: scaleX(0) } to { transform: scaleX(1) } }

/* Efectos */
.swp-destello-ok { background: radial-gradient(circle at 50% 50%, rgb(74 222 128 / .45), transparent 70%); animation: swp-destello .5s ease-out forwards; }
.swp-destello-animo { background: radial-gradient(circle at 50% 50%, transparent 40%, rgb(244 63 94 / .35)); animation: swp-destello .55s ease-out forwards; }
@keyframes swp-destello { from { opacity: 1 } to { opacity: 0 } }
.swp-vuela { position: absolute; left: 50%; top: 50%; translate: -50% -50%; font-weight: 900; font-size: clamp(1.4rem, 7cqw, 2.6rem); color: #fde047; text-shadow: 0 0 12px #f59e0b, 0 3px 0 #78350f; animation: swp-vuela .8s cubic-bezier(.5,0,.75,0) forwards; }
@keyframes swp-vuela { 0% { left: 50%; top: 50%; scale: .6; opacity: 0 } 20% { scale: 1.25; opacity: 1 } 100% { left: 10%; top: 6%; scale: .45; opacity: .2 } }
.swp-letrero { position: absolute; left: 50%; top: 30%; translate: -50% -50%; white-space: nowrap; font-weight: 900; font-style: italic; font-size: clamp(1.6rem, 10cqw, 4rem); color: #fef08a; -webkit-text-stroke: 2px #7c2d12; text-shadow: 0 0 18px #f97316, 0 4px 0 #7c2d12; animation: swp-letrero 1.3s cubic-bezier(.2,.9,.3,1.2) forwards; }
.swp-letrero-escudo { color: #e0f2fe; -webkit-text-stroke-color: #0c4a6e; text-shadow: 0 0 18px #0ea5e9, 0 4px 0 #0c4a6e; font-size: clamp(1.2rem, 7cqw, 2.8rem); }
.swp-letrero-bajo { top: 72%; }
@keyframes swp-letrero { 0% { scale: .2; rotate: -12deg; opacity: 0 } 25% { scale: 1.15; rotate: 3deg; opacity: 1 } 40% { scale: 1; rotate: 0deg } 80% { opacity: 1 } 100% { scale: 1.1; opacity: 0 } }
.swp-rompe { position: absolute; left: 50%; top: 45%; translate: -50% -50%; font-size: clamp(2.5rem, 14cqw, 5rem); }
.swp-mitad { position: absolute; left: 0; top: 0; translate: -50% -50%; }
.swp-mitad-a { clip-path: inset(0 50% 0 0); animation: swp-mitad-a .9s ease-in forwards; }
.swp-mitad-b { clip-path: inset(0 0 0 50%); animation: swp-mitad-b .9s ease-in forwards; }
@keyframes swp-mitad-a { 0%, 25% { transform: none; opacity: 1 } 100% { transform: translate(-60%, 40%) rotate(-35deg); opacity: 0 } }
@keyframes swp-mitad-b { 0%, 25% { transform: none; opacity: 1 } 100% { transform: translate(60%, 40%) rotate(35deg); opacity: 0 } }
.swp-sacude { animation: swp-sacude .4s ease-in-out; }
@keyframes swp-sacude { 0%, 100% { transform: none } 20% { transform: translateX(-8px) rotate(-.6deg) } 40% { transform: translateX(7px) rotate(.5deg) } 60% { transform: translateX(-5px) } 80% { transform: translateX(3px) } }

/* Botones */
.swp-boton { display: flex; min-height: 3.75rem; align-items: center; justify-content: center; gap: .5rem; border-radius: 1.25rem; color: #ffffff; font-size: 1.2rem; font-weight: 900; transition: transform .12s, opacity .2s; }
.swp-boton kbd { border-radius: .4rem; background: rgb(255 255 255 / .2); padding: 0 .4rem; font-size: .85rem; font-family: inherit; }
.swp-boton-falso { background: #be123c; box-shadow: 0 9px 20px -7px #881337, 0 0 16px rgb(244 63 94 / .45); }
.swp-boton-verdadero { background: #047857; box-shadow: 0 9px 20px -7px #064e3b, 0 0 16px rgb(34 197 94 / .45); }
.swp-boton:hover:not(:disabled) { transform: translateY(-2px); }
.swp-boton:active:not(:disabled) { transform: translateY(4px); box-shadow: none; }
.swp-boton:disabled { opacity: .5; cursor: default; }
.swp button:focus-visible { outline: 3px solid #fbbf24; outline-offset: 3px; }

/* Estilo infantil (rosa): tarjeta suave, arena clara con borde y sombra, chips amarillos y mazo de colores. */
.tarjeta.swp, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.swp { background: linear-gradient(160deg, #fce7f3 0%, #fef9c3 60%, #fff7ed 100%) !important; border: 2px solid #fbcfe8 !important; }
:root.oscuro .tarjeta.swp, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.swp { background: linear-gradient(160deg, #3a1a2e 0%, #1e1b3a 60%, #2a2118 100%) !important; border-color: #9d174d !important; }
.swp .swp-arena { background: radial-gradient(ellipse 22% 12% at 15% 88%, #ffffff 60%, transparent 62%), radial-gradient(ellipse 26% 14% at 86% 80%, #ffffff 60%, transparent 62%), linear-gradient(#f9a8d4, #fce7f3 65%, #fef9c3); border: 2px solid #f472b6; box-shadow: 0 11px 24px -9px #db2777; margin-bottom: 7px; }
:root.oscuro .swp .swp-arena { background: linear-gradient(#4a1d3a, #2a1830 70%, #1e1b3a); border-color: #be185d; box-shadow: 0 11px 24px -9px #831843; }
.swp .swp-chip { background: #fff; color: #3730a3; box-shadow: 0 0 0 2px #c7d2fe, 0 7px 16px -5px #a5b4fc; }
.swp .swp-chip.swp-mult { background: #c2410c; color: #ffffff; box-shadow: 0 0 0 2px #fdba74, 0 7px 16px -5px #c2410c; }
.swp .swp-chip.swp-escudo-hud { background: #38bdf8; color: #ffffff; box-shadow: 0 0 0 2px #bae6fd, 0 7px 16px -5px #0284c7; }
.swp .swp-vida { text-shadow: none; color: #e11d48; }
.swp .swp-vida-off { color: #d6b8c4; }
.swp .swp-zona-izq { --claro: #be123c; } .swp .swp-zona-der { --claro: #047857; }
:root.oscuro .swp .swp-zona-izq { --claro: #fda4af; } :root.oscuro .swp .swp-zona-der { --claro: #6ee7b7; }
.swp .swp-dorso { background: repeating-linear-gradient(45deg, #ec4899 0 10px, #f472b6 10px 20px); border-color: #fbcfe8; box-shadow: 0 9px 20px -7px #be185d; }
.swp .swp-carta:not(.swp-con-escudo) { border: 2px solid #f472b6; }
.swp .swp-boton { border: 2px solid rgb(255 255 255 / .55); }
.swp .swp-boton-falso { background: #f43f5e; box-shadow: 0 9px 20px -7px #be123c; }
.swp .swp-boton-verdadero { background: #22c55e; box-shadow: 0 9px 20px -7px #15803d; }
@media (max-width: 640px) { .tarjeta.swp { padding: .5rem; border-width: 2px !important; } .swp .swp-arena { border-width: 2px; } }

@media (prefers-reduced-motion: reduce) {
  .swp-carta, .swp-carta::before, .swp-pista-izq, .swp-pista-der, .swp-sacude, .swp-agotado, .swp-traga { animation: none !important; }
  .swp-vuela, .swp-rompe, .swp-destello-ok, .swp-destello-animo { display: none; }
  .swp-letrero { animation: swp-aparece 1.3s linear forwards !important; animation-duration: 1.3s !important; }
  @keyframes swp-aparece { 0%, 85% { opacity: 1 } 100% { opacity: 0 } }
}
`;
