import { useEffect, useMemo, useRef, useState } from 'react';
import { Brain, Check, Keyboard, MousePointerClick } from 'lucide-react';
import Confetti from '../../../ui/componentes/Confetti.jsx';
import { useSpeechSynthesis } from '../../../ui/hooks/useSpeechSynthesis.js';
import { sonar } from '../../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from '../../games/comun.jsx';
import { mezclar } from '../../../dominio/comun/utilidades.js';

/**
 * Juego de memoria (parejas). Sirve para vocabulario de inglés, señas, conceptos…
 * { tipo: "memoria", titulo, instruccion, idioma?, segundos?, pares: [["cat", "🐱"], ["dog", "🐶"]] }
 * Si hay "idioma", al voltear la primera carta de cada par se pronuncia.
 *
 * Flujo de minijuego: inicio → tablero → fin. Aquí NO hay vidas que terminen la partida (equivocarse es
 * parte de memorizar y el niño siempre debe poder completar el tablero). En su lugar:
 *  - Reloj de bonus («segundos», por defecto 8 s por pareja, mínimo 30): no corta el juego; los segundos
 *    que sobren al terminar valen 5 puntos cada uno.
 *  - Combo: parejas seguidas sin fallar suman bonus (+25 por nivel, máx. +125).
 *  - La nota (aciertos) sigue saliendo de los intentos, con la misma fórmula de siempre.
 */
const PUNTOS_PAR = 100;

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}
const esTactil = () => typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

export default function Memory({ actividad, onComplete }) {
  const n = actividad.pares.length;
  const segundos = Math.max(10, Number(actividad.segundos) || Math.max(30, n * 8));
  const tactil = useMemo(esTactil, []);
  const [partida, setPartida] = useState(0);
  const cartas = useMemo(
    () => mezclar(actividad.pares.flatMap(([a, b], par) => [{ id: `${par}a`, par, texto: a, lado: 0 }, { id: `${par}b`, par, texto: b, lado: 1 }])),
    [actividad.pares, partida], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [fase, setFase] = useState('inicio');
  const [abiertas, setAbiertas] = useState([]);
  const [encontradas, setEncontradas] = useState([]);
  const [movimientos, setMovimientos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [bonusTiempo, setBonusTiempo] = useState(0);
  const [fallo, setFallo] = useState([]); // ids que tiemblan tras un fallo
  const [chispa, setChispa] = useState(null); // { id, par, texto }
  const [aviso, setAviso] = useState('');
  const [confeti, setConfeti] = useState(0);
  const { hablar } = useSpeechSynthesis();
  const botones = useRef([]);
  const timers = useRef(new Set());
  const terminado = encontradas.length === n;

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const fraccion = useCuentaRegresiva(
    segundos,
    fase === 'juego' && !terminado,
    () => setAviso('Se acabó el bonus de tiempo. ¡Sigue buscando, aún puedes ganar puntos con combos!'),
    partida,
  );
  const fr = fraccion ?? 0;
  const frRef = useRef(fr);
  frRef.current = fr;

  useEffect(() => {
    if (abiertas.length !== 2) return undefined;
    const [a, b] = abiertas.map((id) => cartas.find((c) => c.id === id));
    const iguales = a.par === b.par;
    const t = setTimeout(
      () => {
        if (iguales) {
          const r = racha + 1;
          const bono = Math.min(r - 1, 5) * 25;
          const nuevas = encontradas.length + 1;
          let suma = PUNTOS_PAR + bono;
          setEncontradas((e) => [...e, a.par]);
          setRacha(r);
          setMejorRacha((m) => Math.max(m, r));
          setChispa({ id: Date.now(), par: a.par, texto: `+${suma}` });
          sonar('correcto');
          vibrar(30);
          if (nuevas === n) {
            const extra = Math.round(frRef.current * segundos) * 5;
            suma += extra;
            setBonusTiempo(extra);
            setConfeti((c) => c + 1);
            esperar(() => sonar('victoria'), 250);
            setAviso(`¡Tablero completo!${extra ? ` Bonus de tiempo: +${extra}.` : ''}`);
            esperar(() => setFase('fin'), 1600);
          } else setAviso(`¡Pareja! +${suma} puntos${r > 1 ? ` · combo ×${r}` : ''}. Llevas ${nuevas} de ${n}.`);
          setPuntos((p) => p + suma);
        } else {
          setRacha(0);
          setFallo([a.id, b.id]);
          sonar('incorrecto');
          vibrar(60);
          setAviso(`${a.texto} y ${b.texto} no son pareja.`);
          esperar(() => setFallo([]), 450);
        }
        setAbiertas([]);
      },
      iguales ? 450 : 1000,
    );
    return () => clearTimeout(t);
  }, [abiertas, cartas]); // eslint-disable-line react-hooks/exhaustive-deps

  const voltear = (c) => {
    if (fase !== 'juego' || abiertas.length === 2 || abiertas.includes(c.id) || encontradas.includes(c.par)) return;
    sonar('click');
    if (actividad.idioma && c.lado === 0) hablar(c.texto, { lang: actividad.idioma });
    if (abiertas.length === 1) setMovimientos((m) => m + 1);
    setAbiertas((x) => [...x, c.id]);
  };

  const total = cartas.length;
  const columnas = total <= 4 ? 2 : total <= 6 ? 3 : 4;
  const filas = Math.ceil(total / columnas);

  // Flechas para moverse entre cartas (Enter o espacio la voltea, por ser un botón)
  const mover = (e, k) => {
    const paso = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columnas, ArrowUp: -columnas }[e.key];
    if (!paso) return;
    const destino = k + paso;
    if (destino < 0 || destino >= total) return;
    e.preventDefault();
    botones.current[destino]?.focus();
  };

  const aciertos = Math.max(0, Math.min(n, n - Math.max(0, movimientos - n - 2) / 2));

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setAbiertas([]);
    setEncontradas([]);
    setMovimientos(0);
    setRacha(0);
    setMejorRacha(0);
    setPuntos(0);
    setBonusTiempo(0);
    setFallo([]);
    setChispa(null);
    setAviso('');
    setPartida((p) => p + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Brain}
        titulo={actividad.titulo || 'Memoria'}
        instruccion={actividad.instruccion || 'Voltea dos cartas a la vez y encuentra todas las parejas.'}
        color="#7c3aed"
        reglas={[`${n} parejas`, 'Combo = más puntos', `Bonus de tiempo: ${segundos} s`]}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        puntos={puntos}
        mensaje={movimientos <= n ? '¡Memoria perfecta!' : `¡Lo lograste en ${movimientos} intentos!`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { movimientos, puntos, mejorRacha, bonusTiempo } })}
      />
    );

  return (
    <div className="tarjeta mem">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} combo={racha} tiempo={fraccion} progreso={`${encontradas.length}/${n} parejas`} />
      <p className="-mt-2 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-suave">
        <span className="tabular-nums">Intentos: {movimientos}</span>
        <span>{fr > 0 ? `Bonus de tiempo: ${Math.ceil(fr * segundos)} s` : 'Sin bonus de tiempo'}</span>
      </p>

      <div className="escenario [--max:40rem] [--reservado:15rem]" style={{ '--ratio': ((columnas * 4) / (filas * 3)).toFixed(3) }}>
        <div className="grid gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))` }} role="group" aria-label="Tablero de cartas">
          {cartas.map((c, k) => {
            const hecha = encontradas.includes(c.par);
            const visible = abiertas.includes(c.id) || hecha;
            const corto = [...c.texto].length <= 3;
            return (
              <button
                key={`${partida}-${c.id}`}
                ref={(el) => (botones.current[k] = el)}
                type="button"
                onClick={() => voltear(c)}
                onKeyDown={(e) => mover(e, k)}
                aria-label={visible ? `${c.texto}${hecha ? ' (pareja encontrada)' : ''}` : `Carta ${k + 1} boca abajo`}
                aria-disabled={hecha || undefined}
                className="mem-carta relative aspect-[4/3] min-h-12 w-full rounded-2xl"
                style={{ animationDelay: `${k * 35}ms` }}
              >
                <span className={`mem-envoltura ${fallo.includes(c.id) ? 'mem-tiembla' : ''}`}>
                  <span className={`mem-interior ${visible ? 'mem-volteada' : ''}`}>
                    <span className="mem-cara mem-dorso" aria-hidden="true">
                      <span className="text-3xl font-black text-[#ffffff]/90 sm:text-4xl">?</span>
                    </span>
                    <span
                      className={`mem-cara mem-frente border-2 border-b-4 p-1 text-center font-extrabold break-words ${hecha ? 'mem-hecha border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-violet-300 bg-white'} ${
                        corto ? 'text-3xl sm:text-5xl' : 'text-sm leading-tight sm:text-lg'
                      }`}
                      aria-hidden="true"
                    >
                      {c.texto}
                      {hecha && (
                        <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-[#047857] text-[#ffffff]">
                          <Check className="size-3.5" strokeWidth={3} />
                        </span>
                      )}
                    </span>
                  </span>
                </span>
                {chispa && chispa.par === c.par && c.lado === 1 && <Chispas key={chispa.id} x="50%" y="30%" color="#8b5cf6" texto={chispa.texto} />}
              </button>
            );
          })}
        </div>
      </div>

      <p role="status" aria-live="polite" className="mt-3 min-h-6 text-center font-extrabold text-suave">
        {aviso}
      </p>
      <p className="mt-1 flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
        {tactil ? (
          <>
            <MousePointerClick className="size-4" aria-hidden="true" /> Toca dos cartas para voltearlas
          </>
        ) : (
          <>
            <Keyboard className="size-4" aria-hidden="true" /> Flechas para moverte · Enter o espacio para voltear
          </>
        )}
      </p>

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
.mem-carta { animation: mem-reparte .4s cubic-bezier(.34, 1.56, .64, 1) backwards }
.mem-carta:focus-visible { outline: 3px solid #7c3aed; outline-offset: 3px }
.mem-envoltura { position: absolute; inset: 0; perspective: 900px }
.mem-interior { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .42s cubic-bezier(.4, .2, .2, 1) }
.mem-volteada { transform: rotateY(180deg) }
.mem-cara { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; border-radius: 1rem; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden }
.mem-frente { transform: rotateY(180deg) }
.mem-dorso {
  background: radial-gradient(circle at 30% 25%, rgb(255 255 255 / .22) 0 12%, transparent 13%), linear-gradient(135deg, #6d28d9, #4338ca);
  box-shadow: inset 0 -5px 0 rgb(0 0 0 / .25);
}
.mem-carta:not([aria-disabled]):hover .mem-interior:not(.mem-volteada) { transform: translateY(-3px) rotate(-1deg) }
.mem-hecha { animation: mem-pareja .5s ease-out }
@keyframes mem-pareja { 0% { transform: rotateY(180deg) scale(1) } 45% { transform: rotateY(180deg) scale(1.1) } 100% { transform: rotateY(180deg) scale(1) } }
@keyframes mem-tiembla { 0%, 100% { transform: translateX(0) } 25%, 75% { transform: translateX(-6px) } 50% { transform: translateX(6px) } }
.mem-tiembla { animation: mem-tiembla .4s ease-in-out }
@keyframes mem-reparte { from { opacity: 0; transform: translateY(-20px) scale(.8) rotate(-6deg) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) {
  .mem-carta, .mem-hecha, .mem-tiembla { animation: none }
  .mem-interior { transition: none }
}
`;
