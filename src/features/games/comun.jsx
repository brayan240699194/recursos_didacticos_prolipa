import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Heart, Play, RotateCcw, Timer } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Estrellas } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { PUNTAJE_MAXIMO, puntajeObtenido } from '../../dominio/progreso/puntaje.js';

/**
 * Puntaje máximo de la actividad en juego (1–10, `puntajeMaxDe`). Lo da `ActivityRenderer`.
 * Todos los juegos muestran su resultado en esta escala: el puntaje propio de cada juego (combos,
 * rapidez…) ya no se muestra, así ningún juego pasa de 10 puntos.
 */
export const PuntajeJuego = createContext(PUNTAJE_MAXIMO);
const conComa = (n) => String(n).replace('.', ',');

// Piezas compartidas por todos los minijuegos: marcador, temporizador, chispas, inicio y final.

/** Marcador superior: puntos, combo, vidas y barra de tiempo. */
export function Marcador({ puntos, vidas, maxVidas = 3, combo = 0, tiempo, progreso, children }) {
  return (
    <div className="mb-3 space-y-2">
      <div className="flex items-center gap-2">
        {children && <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs font-bold whitespace-nowrap">{children}</div>}
        {combo > 1 && (
          <span key={combo} className="chip animate-[rebote_.3s_ease-out] bg-amber-100 text-amber-700">
            ×{combo} combo
          </span>
        )}
        <span className="flex-1" />
        {progreso && <span className="text-sm font-extrabold text-suave tabular-nums">{progreso}</span>}
        {vidas != null && (
          <span className="flex gap-0.5" aria-label={`${vidas} vidas`}>
            {Array.from({ length: maxVidas }, (_, i) => (
              <Heart key={i} className={`size-6 transition ${i < vidas ? 'fill-rose-500 text-rose-500' : 'fill-slate-200 text-slate-200'}`} aria-hidden="true" />
            ))}
          </span>
        )}
      </div>
      {tiempo != null && (
        <div className="flex items-center gap-2">
          <Timer className={`size-4 ${tiempo < 0.25 ? 'text-rose-500' : 'text-suave'}`} aria-hidden="true" />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-[width] duration-200 ease-linear ${tiempo < 0.25 ? 'bg-rose-500' : 'bg-emerald-500'}`}
              style={{ width: `${Math.max(0, tiempo) * 100}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** Cuenta regresiva en segundos. Devuelve la fracción restante (1 → 0). Llama onFin al llegar a 0. */
export function useCuentaRegresiva(segundos, activo, onFin, reinicio) {
  const [restante, setRestante] = useState(segundos);
  const restanteRef = useRef(segundos);
  const ultimoReinicio = useRef(reinicio);
  const finRef = useRef(onFin);
  finRef.current = onFin;

  // Al cambiar "reinicio" (nueva pregunta/partida) el reloj vuelve a empezar; al pausar, se conserva.
  if (ultimoReinicio.current !== reinicio) {
    ultimoReinicio.current = reinicio;
    restanteRef.current = segundos;
  }

  useEffect(() => {
    if (!activo || !segundos) {
      setRestante(restanteRef.current);
      return undefined;
    }
    const inicio = performance.now();
    const base = restanteRef.current;
    setRestante(base);
    const id = setInterval(() => {
      const r = base - (performance.now() - inicio) / 1000;
      restanteRef.current = Math.max(0, r);
      setRestante(restanteRef.current);
      if (r <= 0) {
        clearInterval(id);
        finRef.current?.();
      }
    }, 150);
    return () => clearInterval(id);
  }, [activo, segundos, reinicio]);
  return segundos ? restante / segundos : null;
}

/** Explosión de chispas (CSS puro) en una posición absoluta. */
export function Chispas({ x, y, color = '#f59e0b', texto }) {
  return (
    <span className="pointer-events-none absolute z-20" style={{ left: x, top: y }} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => {
        const ang = (i / 10) * Math.PI * 2;
        return (
          <span
            key={i}
            className="absolute size-2.5 rounded-full"
            style={{ background: i % 2 ? color : '#facc15', '--dx': `${Math.cos(ang) * 48}px`, '--dy': `${Math.sin(ang) * 48}px`, animation: 'chispa .55s ease-out forwards' }}
          />
        );
      })}
      {texto && (
        <span className="absolute -translate-x-1/2 text-lg font-black whitespace-nowrap text-emerald-600" style={{ animation: 'subir-puntos .8s ease-out forwards' }}>
          {texto}
        </span>
      )}
    </span>
  );
}

/** Pantalla previa: explica el juego en una frase y un botón grande. */
export function InicioJuego({ icono: Icono, titulo, instruccion, color = 'var(--color-marca-600)', onJugar, reglas = [], extra = null }) {
  return (
    <div className="tarjeta inicio-juego text-center">
      <span className="inicio-icono mx-auto flex size-20 animate-[rebote_.5s_ease-out] items-center justify-center rounded-3xl text-white shadow-lg" style={{ background: color }}>
        <Icono className="size-10" aria-hidden="true" />
      </span>
      <h2 className="mt-5 text-3xl font-black">{titulo}</h2>
      <div className="mx-auto mt-3 flex max-w-md items-center justify-center gap-2">
        <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
        <p className="text-lg font-bold text-suave">{instruccion}</p>
      </div>
      {reglas.length > 0 && (
        <ul className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
          {reglas.map((r) => (
            <li key={r} className="chip bg-slate-100 text-suave">
              {r}
            </li>
          ))}
        </ul>
      )}
      <Boton
        tamano="lg"
        className="mt-7 w-full max-w-xs"
        onClick={() => {
          sonar('correcto');
          onJugar();
        }}
        autoFocus
      >
        <Play className="size-5 fill-current" aria-hidden="true" /> ¡Jugar!
      </Boton>
      {extra}
    </div>
  );
}

/** Milisegundos que se muestra el resultado de una ronda antes de pasar sola a la siguiente (más si hay explicación que leer). */
export const msAvance = (explicacion = '', base = 2600, porLetra = 40) => Math.min(7500, base + String(explicacion || '').length * porLetra);

/** Ritmo general de la barra de avance de TODOS los juegos: 0,6 = dura el 60 % de lo que pide cada juego (más baja = más rápida). */
const RITMO_AVANCE = 0.6;
const MIN_AVANCE_MS = 1200;

/**
 * Reemplaza al botón «Siguiente»: una barra que se llena y pasa sola a la siguiente ronda (o a los resultados si es la última).
 * Un toque sobre la barra, o Enter, adelanta. `ref` permite darle el foco para que Enter funcione sin buscar nada.
 */
export function AvanceAuto({ onAvanzar, ms: msBase = 2600, ultima = false, ref, className = '' }) {
  const ms = Math.max(MIN_AVANCE_MS, Math.round(msBase * RITMO_AVANCE));
  const ultimo = useRef(onAvanzar);
  ultimo.current = onAvanzar;
  useEffect(() => {
    const t = setTimeout(() => ultimo.current(), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return (
    <button ref={ref} type="button" onClick={onAvanzar} className={`avance-auto ${className}`} aria-label={ultima ? 'Ver los resultados ahora' : 'Pasar a la siguiente ahora'}>
      <span className="avance-auto-barra" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />
    </button>
  );
}

/** Pantalla final del minijuego con estrellas y puntos. */
// eslint-disable-next-line no-unused-vars -- `puntos` (puntaje propio del juego) se ignora: se muestra la escala de 10.
export function FinJuego({ aciertos, total, puntos, mensaje, onContinuar, onRepetir }) {
  const max = useContext(PuntajeJuego);
  const obtenido = puntajeObtenido({ aciertos, total }, max);
  const ratio = total ? aciertos / total : 0;
  const estrellas = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio > 0 ? 1 : 0;
  useEffect(() => {
    sonar(estrellas >= 2 ? 'victoria' : 'correcto');
  }, [estrellas]);
  return (
    <div className="tarjeta animate-pop text-center">
      {estrellas >= 2 && <Confetti activo />}
      <p className="etiqueta">Fin del juego</p>
      <h2 className="mt-1 text-3xl font-black">{mensaje || (estrellas === 3 ? '¡Increíble!' : estrellas === 2 ? '¡Muy bien!' : '¡Buen intento!')}</h2>
      <div className="mt-4">
        <Estrellas cantidad={estrellas} tamano="size-10" />
      </div>
      <div className="mx-auto mt-5 grid max-w-xs grid-cols-2 divide-x divide-borde rounded-2xl border border-borde">
        <div className="p-3">
          <p className="text-2xl font-black tabular-nums">
            {aciertos}/{total}
          </p>
          <p className="text-xs font-bold text-suave">Aciertos</p>
        </div>
        <div className="p-3">
          <p className="text-2xl font-black text-marca-600 tabular-nums">
            {conComa(obtenido)}
            <span className="text-base text-suave">/{conComa(max)}</span>
          </p>
          <p className="text-xs font-bold text-suave">Puntos</p>
        </div>
      </div>
      <div className="mt-6 flex flex-col items-center gap-2">
        <Boton tamano="lg" className="w-full max-w-xs" onClick={onContinuar} autoFocus>
          Continuar
        </Boton>
        {onRepetir && (
          <Boton variante="fantasma" onClick={onRepetir}>
            <RotateCcw className="size-4" aria-hidden="true" /> Jugar de nuevo
          </Boton>
        )}
      </div>
    </div>
  );
}
