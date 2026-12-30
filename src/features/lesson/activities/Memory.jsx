import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Brain, Check } from 'lucide-react';
import { useSpeechSynthesis } from '../../../ui/hooks/useSpeechSynthesis.js';
import { BotonEscuchar } from '../../../ui/componentes/Comunes.jsx';
import { sonar } from '../../../ui/sonido.js';
import { FinJuego, InicioJuego } from '../../games/comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from '../../games/Estandar.jsx';
import { mezclar } from '../../../dominio/comun/utilidades.js';
import { mejorRejilla, tamanoLetra } from '../../../dominio/juegos/memoriaLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../../dominio/comun/animo.js';

const CONSIGNA = 'Encuentra las parejas';
const PAUSA_ACIERTO_MS = 350; // pausa breve al acertar una pareja (≤ 400 ms)
const CIERRE_FALLO_MS = 1000; // tiempo que se ven dos cartas distintas antes de taparse solas

/**
 * Juego de memoria (parejas). Sirve para vocabulario de inglés, señas, conceptos…
 * { tipo: "memoria", titulo, instruccion, idioma?, pares: [["cat", "🐱"], ["dog", "🐶"]] }
 * Si hay "idioma", al voltear la primera carta de cada par se pronuncia.
 *
 * Flujo: inicio → tablero → fin. No hay vidas (equivocarse es parte de memorizar y el niño siempre debe poder completar el
 * tablero) ni reloj: la nota (aciertos) sale solo de los intentos, menos intentos = mejor nota.
 * Si hay dos cartas distintas destapadas y el niño toca otra, esas dos se tapan al instante y se abre la nueva.
 */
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
  const [fallo, setFallo] = useState([]); // ids que tiemblan tras un fallo
  const [aviso, setAviso] = useState('');
  const { hablar } = useSpeechSynthesis();
  const botones = useRef([]);
  const tablero = useRef(null);
  const timers = useRef(new Set());
  const cierre = useRef(0); // temporizador que tapa las dos cartas distintas
  const seguidas = useRef(0); // intentos acertados seguidos (interno: no se muestra)

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const parejaAbierta = abiertas.length === 2 && cartas.find((c) => c.id === abiertas[0])?.par === cartas.find((c) => c.id === abiertas[1])?.par;

  useEffect(() => {
    if (abiertas.length !== 2) return undefined;
    const [a, b] = abiertas.map((id) => cartas.find((c) => c.id === id));
    if (a.par === b.par) {
      const t = setTimeout(() => {
        seguidas.current = seguidasTras(seguidas.current, true);
        const nuevas = encontradas.length + 1;
        setEncontradas((e) => [...e, a.par]);
        sonar('correcto');
        vibrar(30);
        if (nuevas === n) {
          esperar(() => sonar('victoria'), 250);
          setAviso('¡Tablero completo!');
          esperar(() => setFase('fin'), 1200);
        } else setAviso(animoPorSeguidas(seguidas.current) || '¡Pareja!');
        setAbiertas([]);
      }, PAUSA_ACIERTO_MS);
      return () => clearTimeout(t);
    }
    seguidas.current = 0;
    setFallo([a.id, b.id]);
    setAviso('');
    sonar('incorrecto');
    vibrar(60);
    clearTimeout(cierre.current);
    cierre.current = setTimeout(() => {
      setFallo([]);
      setAbiertas([]);
    }, CIERRE_FALLO_MS);
    return undefined;
  }, [abiertas, cartas]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(cierre.current), []);

  const voltear = (c) => {
    if (fase !== 'juego' || parejaAbierta || abiertas.includes(c.id) || encontradas.includes(c.par)) return;
    sonar('click');
    setAviso('');
    if (actividad.idioma && c.lado === 0) hablar(c.texto, { lang: actividad.idioma });
    // Dos cartas distintas destapadas: se tapan al instante y se abre la nueva (no hay que esperar a que se cierren solas).
    const base = abiertas.length === 2 ? [] : abiertas;
    if (abiertas.length === 2) {
      clearTimeout(cierre.current);
      setFallo([]);
    }
    if (base.length === 1) setMovimientos((m) => m + 1);
    setAbiertas([...base, c.id]);
  };

  const total = cartas.length;
  // El tablero ocupa todo el espacio libre: se mide y se elige la rejilla que deja las cartas más grandes.
  const [medida, setMedida] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = tablero.current;
    if (fase !== 'juego' || !el) return undefined;
    const medir = () => setMedida((m) => (m.w === el.clientWidth && m.h === el.clientHeight ? m : { w: el.clientWidth, h: el.clientHeight }));
    medir();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [fase, partida]);
  const hueco = medida.w < 480 ? 8 : 12;
  const { columnas, w: anchoCarta, h: altoCarta } = mejorRejilla(total, medida.w, medida.h, hueco);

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
    clearTimeout(cierre.current);
    seguidas.current = 0;
    setAbiertas([]);
    setEncontradas([]);
    setMovimientos(0);
    setFallo([]);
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
        reglas={[`${n} parejas`, tactil ? 'Toca dos cartas para voltearlas' : 'Flechas para moverte · Enter o espacio voltea', 'Con menos intentos sacas mejor nota']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        mensaje={movimientos <= n ? '¡Memoria perfecta!' : `¡Lo lograste en ${movimientos} intentos!`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { movimientos } })}
      />
    );

  return (
    <div className="tarjeta mem">
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
      <div className="mem-cab">
        <FilaEstandar hechas={encontradas.length} total={n} etiqueta={`${encontradas.length} de ${n} parejas`}>
          <span role="status" aria-live="polite" className="mem-estado">
            {aviso}
          </span>
          <span className="mem-intentos">Intentos {movimientos}</span>
          <div className="std-pregunta mem-consigna">
            <BotonEscuchar texto={CONSIGNA} etiqueta="Escuchar la consigna" className="std-oir" />
            <h2>{CONSIGNA}</h2>
          </div>
        </FilaEstandar>
      </div>

      <div ref={tablero} className="mem-tablero">
        <div
          className="mem-rejilla"
          style={{ gridTemplateColumns: `repeat(${columnas}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.ceil(total / columnas)}, minmax(0, 1fr))`, gap: hueco }}
          role="group"
          aria-label="Tablero de cartas"
        >
          {cartas.map((c, k) => {
            const hecha = encontradas.includes(c.par);
            const visible = abiertas.includes(c.id) || hecha;
            return (
              <button
                key={`${partida}-${c.id}`}
                ref={(el) => (botones.current[k] = el)}
                type="button"
                onClick={() => voltear(c)}
                onKeyDown={(e) => mover(e, k)}
                aria-label={visible ? `${c.texto}${hecha ? ' (pareja encontrada)' : ''}` : `Carta ${k + 1} boca abajo`}
                aria-disabled={hecha || undefined}
                className="mem-carta"
              >
                <span className={`mem-envoltura ${fallo.includes(c.id) ? 'mem-tiembla' : ''}`}>
                  <span className={`mem-interior ${visible ? 'mem-volteada' : ''}`}>
                    <span className="mem-cara mem-dorso" aria-hidden="true" />
                    <span className={`mem-cara mem-frente ${hecha ? 'mem-hecha' : ''}`} style={{ fontSize: tamanoLetra(c.texto, anchoCarta, altoCarta) }} aria-hidden="true">
                      <span className="mem-texto">{c.texto}</span>
                      {hecha && (
                        <span className="mem-ok">
                          <Check className="size-3.5" strokeWidth={3.5} />
                        </span>
                      )}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Memoria: tablero a pantalla completa. Dorso liso con el azul de la plataforma, frente blanco y parejas halladas en verde. Sin etiquetas de
// teclas ni textos de ayuda: las instrucciones viven en la portada o en la franja «Cómo se responde» de la plataforma.
const ESTILOS = `
.tarjeta.mem, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.mem { display: flex; flex-direction: column; gap: .5rem; padding: clamp(.4rem, 1.6vmin, .75rem); --std-color: #0e7490; background: #ecfeff !important; border: 0 !important; box-shadow: none; overflow: hidden; max-width: none; }
:root.oscuro .tarjeta.mem, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.mem { background: #12202a !important; }
.modo-juego > .tarjeta.mem { --alto-juego: calc(100dvh - 7.5rem); height: var(--alto-juego); min-height: 0; }
.ajuste-caja > .modo-juego > .tarjeta.mem { --alto-juego: 100%; }
.mem-cab { flex: none; }
.mem-cab .std-fila { flex-wrap: wrap; row-gap: .4rem; }
.mem-consigna { order: 5; flex: 1 1 100%; }
.mem-consigna h2 { font-size: clamp(1rem, 3.2vmin, 1.35rem); text-wrap: auto; }
.mem-intentos { flex: none; font-weight: 800; font-size: .9rem; color: var(--color-suave); font-variant-numeric: tabular-nums; white-space: nowrap; }
.mem-estado { flex: 1; min-width: 0; text-align: center; font-weight: 800; font-size: 1rem; color: #0e7490; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
:root.oscuro .mem-estado { color: #67e8f9; }
.mem-tablero { flex: 1 1 0; min-height: 10rem; min-width: 0; }
.mem-rejilla { display: grid; width: 100%; height: 100%; }
.mem-carta { position: relative; display: block; min-width: 0; min-height: 0; padding: 0; border: 0; background: none; border-radius: 1rem; cursor: pointer; container-type: size; -webkit-tap-highlight-color: transparent; }
.mem-carta:focus-visible { outline: 3px solid #0e7490; outline-offset: 3px; }
.mem-envoltura { position: absolute; inset: 0; perspective: 900px; }
.mem-interior { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .45s cubic-bezier(.3,1.35,.5,1); }
.mem-volteada { transform: rotateY(180deg); }
.mem-cara { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; border-radius: 1rem; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; }
.mem-frente { transform: rotateY(180deg); background: #fff; border: 3px solid #a5f3fc; color: #1e293b; text-align: center; font-weight: 800; line-height: 1.15; padding: 4%; }
:root.oscuro .mem-frente { background: #23262b; border-color: #34405c; color: #f1f5f9; }
.mem-texto { overflow-wrap: anywhere; }
.mem-frente.mem-hecha { background: #ecfdf5; border-color: #10b981; color: #065f46; }
:root.oscuro .mem-frente.mem-hecha { background: #0b2a20; border-color: #059669; color: #a7f3d0; }
.mem-ok { position: absolute; top: 6%; right: 6%; display: grid; place-items: center; width: clamp(1.1rem, 16cqmin, 1.7rem); aspect-ratio: 1; border-radius: 999px; background: #047857; color: #fff; }
.mem-dorso { background: #0e7490; box-shadow: inset 0 0 0 3px rgb(255 255 255 / .28); }
.mem-dorso::after { content: '?'; color: #fff; font-weight: 900; font-size: clamp(1.25rem, 38cqmin, 3.5rem); line-height: 1; opacity: .92; }
.mem-carta:nth-child(5n+2) .mem-dorso { background: #be185d; }
.mem-carta:nth-child(5n+3) .mem-dorso { background: #b45309; }
.mem-carta:nth-child(5n+4) .mem-dorso { background: #6d28d9; }
.mem-carta:nth-child(5n+5) .mem-dorso { background: #15803d; }
.mem-carta:not([aria-disabled]):active .mem-interior:not(.mem-volteada) { transform: scale(.97); }
@keyframes mem-tiembla { 0%, 100% { transform: translateX(0); } 25%, 75% { transform: translateX(-5px); } 50% { transform: translateX(5px); } }
.mem-tiembla { animation: mem-tiembla .35s ease-in-out; }
.mem-tiembla .mem-frente { border-color: #e11d48; background: #fff1f2; color: #881337; }
/* Cartas con vida: entran en cascada, el dorso se mece al pasar, la pareja encontrada brilla con barrido, aro y sello que rebota. */
@keyframes mem-entra { from { opacity: 0; transform: translateY(14px) scale(.85) rotate(-4deg); } }
@keyframes mem-barrido { from { transform: translateX(-140%) skewX(-18deg); } to { transform: translateX(140%) skewX(-18deg); } }
@keyframes mem-aro { 0% { transform: scale(.9); opacity: .9; } 100% { transform: scale(1.25); opacity: 0; } }
@keyframes mem-sello { 0% { transform: scale(0) rotate(-90deg); } 70% { transform: scale(1.35); } 100% { transform: none; } }
@keyframes mem-meneo { 0%, 100% { transform: rotate(0); } 30% { transform: rotate(-6deg) scale(1.08); } 70% { transform: rotate(6deg) scale(1.08); } }
.mem-carta { animation: mem-entra .4s cubic-bezier(.2,.8,.3,1.2) backwards; }
.mem-carta:nth-child(3n+2) { animation-delay: .05s; } .mem-carta:nth-child(3n+3) { animation-delay: .1s; } .mem-carta:nth-child(4n+4) { animation-delay: .15s; }
.mem-carta:not([aria-disabled]):hover .mem-dorso::after { animation: mem-meneo .5s ease-in-out; }
.mem-frente.mem-hecha::before { content: ''; position: absolute; inset: 0; border-radius: inherit; border: 4px solid #10b981; pointer-events: none; animation: mem-aro .7s ease-out forwards; }
.mem-frente.mem-hecha::after { content: ''; position: absolute; inset: 0; width: 45%; background: linear-gradient(100deg, transparent, rgb(255 255 255 / .8), transparent); pointer-events: none; animation: mem-barrido .8s ease-out .2s backwards; }
.mem-ok { animation: mem-sello .5s cubic-bezier(.3,1.5,.5,1) .15s backwards; }
@media (orientation: landscape) and (max-height: 520px) { .mem-consigna { order: 1; flex: 1 1 0; } .tarjeta.mem { padding: .4rem .6rem; gap: .3rem; } .mem-carta, .mem-cara { border-radius: .8rem; } .mem-tablero { min-height: 6rem; } }
@media (prefers-reduced-motion: reduce) {
  .mem-tiembla, .mem-carta, .mem-ok, .mem-dorso::after, .mem-hecha::before, .mem-hecha::after { animation: none !important; }
  .mem-interior { transition: none; }
}
`;
