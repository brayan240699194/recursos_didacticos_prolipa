import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Heart, Play, RotateCcw, Star, Target, Timer, Trophy } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Estrellas } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { PUNTAJE_MAXIMO, puntajeObtenido } from '../../dominio/progreso/puntaje.js';
import { enModoEvaluacion, opcionesEvaluacion, publicarAyuda, quitarRacha, reglasSinRacha } from '../../dominio/comun/modoEvaluacion.js';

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
        {combo > 1 && !enModoEvaluacion() && (
          <span key={combo} className="chip chip-combo animate-[rebote_.3s_ease-out] bg-amber-100 text-amber-700">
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

/** iPhone y iPad (incluido el iPad que se presenta como Mac): ahí el permiso de sensores y el audio piden un toque dentro de la página. */
function esDispositivoApple() {
  if (typeof navigator === 'undefined') return false;
  return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Pantalla previa: portada minimalista tipo videojuego (estilos `.ij-*` en index.css). */
export function InicioJuego({ icono: Icono, titulo, instruccion, color = 'var(--color-marca-600)', onJugar, reglas: reglasBase = [], extra = null, requiereGesto = false }) {
  const evaluacion = enModoEvaluacion();
  const reglas = evaluacion ? reglasSinRacha(reglasBase) : reglasBase;
  // En una evaluación la plataforma ya mostró su pantalla «Iniciar evaluación»: esta portada sobra y la partida arranca sola.
  // Se conserva si el juego necesita un toque propio (micrófono, sensores) o ofrece otra opción en la portada (`extra`).
  // 'ios': el sensor o el audio solo exigen un toque en iPhone y iPad; en el resto el sistema lo permite y la portada se omite. true: siempre.
  const exigeToque = requiereGesto === true || (requiereGesto === 'ios' && esDispositivoApple());
  const omitir = evaluacion && !exigeToque && !extra;
  const alJugar = useRef(onJugar);
  alJugar.current = onJugar;
  // La instrucción de este juego se muestra arriba, en la franja «Cómo se responde» de la plataforma.
  const claveReglas = JSON.stringify(reglasBase);
  useEffect(() => {
    if (evaluacion) publicarAyuda({ titulo, instruccion, reglas: JSON.parse(claveReglas) });
  }, [evaluacion, titulo, instruccion, claveReglas]);
  // Se arranca en el siguiente turno: así los temporizadores que programa `onJugar` no se pierden con la limpieza de los efectos del padre.
  useEffect(() => {
    if (!omitir) return undefined;
    const id = setTimeout(() => alJugar.current(), 0);
    return () => clearTimeout(id);
  }, [omitir]);
  if (omitir) return null;
  return (
    <div className="tarjeta inicio-juego ij" style={{ '--ij': color }}>
      <span className="ij-fondo" aria-hidden="true" />
      <span className="inicio-icono ij-icono" aria-hidden="true">
        <Icono className="size-10" />
      </span>
      <span className="ij-etq">Listo para jugar</span>
      <h2 className="ij-titulo">{titulo}</h2>
      <div className="ij-instr">
        <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
        <p>{instruccion}</p>
      </div>
      {reglas.length > 0 && (
        <ul className="ij-reglas">
          {reglas.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      <button
        type="button"
        className="ij-jugar"
        onClick={() => {
          sonar('correcto');
          onJugar();
        }}
        autoFocus
      >
        <Play className="size-5 fill-current" aria-hidden="true" /> Jugar
      </button>
      <span className="ij-tecla" aria-hidden="true">o pulsa <kbd>Enter</kbd></span>
      {extra}
    </div>
  );
}

/** Milisegundos que se muestra el resultado de una ronda antes de pasar sola a la siguiente (más si hay explicación que leer). */
export const msAvance = (explicacion = '', base = 2600, porLetra = 40) => Math.min(7500, base + String(explicacion || '').length * porLetra);

/** Ritmo general de la barra de avance de TODOS los juegos: 0,6 = dura el 60 % de lo que pide cada juego (más baja = más rápida). */
const RITMO_AVANCE = 0.6;
const MIN_AVANCE_MS = 1200;
// En una evaluación el estudiante no espera: la pausa tras responder es más corta (y se salta con un toque o Enter).
const RITMO_AVANCE_EVALUACION = 0.4;
const MIN_AVANCE_EVALUACION_MS = 700;

/**
 * Reemplaza al botón «Siguiente»: una barra que se llena y pasa sola a la siguiente ronda (o a los resultados si es la última).
 * Un toque sobre la barra, o Enter, adelanta. `ref` permite darle el foco para que Enter funcione sin buscar nada.
 */
export function AvanceAuto({ onAvanzar, ms: msBase = 2600, ultima = false, ref, className = '' }) {
  const ms = enModoEvaluacion()
    ? Math.max(MIN_AVANCE_EVALUACION_MS, Math.round(msBase * RITMO_AVANCE_EVALUACION))
    : Math.max(MIN_AVANCE_MS, Math.round(msBase * RITMO_AVANCE));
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
// Niveles de la pantalla final: según las estrellas ganadas (color del brillo y del texto, título y medalla).
const NIVELES_FIN = [
  { color: '#8b5cf6', texto: '#6d28d9' },
  { color: '#14b8a6', texto: '#0f766e' },
  { color: '#3b82f6', texto: '#1d4ed8' },
  { color: '#f59e0b', texto: '#b45309' },
];

/** Los puntos suben de 0 al valor final (sin animación si el usuario prefiere menos movimiento). */
function useContarHasta(valor, retardo = 550, duracion = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !valor) {
      setV(valor);
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now() + retardo;
    const paso = (ahora) => {
      const t = Math.min(1, Math.max(0, (ahora - t0) / duracion));
      setV(t >= 1 ? valor : Math.round(valor * (1 - (1 - t) ** 3) * 10) / 10);
      if (t < 1) raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [valor, retardo, duracion]);
  return v;
}

/**
 * Final dentro de una evaluación de la plataforma: sin estrellas ni «jugar de nuevo». Se parece al final de una evaluación
 * normal: resumen corto y un solo botón «Finalizar evaluación» que guarda el resultado (el intento es único).
 */
function FinEvaluacion({ aciertos, total, max, onContinuar, onRepetir }) {
  const { mostrarNota, vistaPrevia } = opcionesEvaluacion();
  const [enviando, setEnviando] = useState(false);
  const nota = puntajeObtenido({ aciertos, total }, max);
  useEffect(() => {
    sonar('correcto');
  }, []);
  // Si la plataforma no pudo guardar (sin conexión), el botón vuelve a estar disponible para reintentar.
  useEffect(() => {
    if (!enviando || vistaPrevia) return undefined;
    const t = setTimeout(() => setEnviando(false), 12000);
    return () => clearTimeout(t);
  }, [enviando, vistaPrevia]);
  const finalizar = () => {
    if (enviando) return;
    setEnviando(true);
    onContinuar();
  };
  return (
    <div className="tarjeta fe mx-auto max-w-md text-center">
      <span className="fe-icono" aria-hidden="true">
        <Check className="size-9" strokeWidth={3} />
      </span>
      <h2 className="fe-titulo">{vistaPrevia ? 'Fin de la vista previa' : 'Terminaste la evaluación'}</h2>
      <p className="fe-sub">{vistaPrevia ? 'Así termina la evaluación para tus estudiantes.' : 'Revisa que estés listo y finaliza para enviar tus respuestas.'}</p>
      {mostrarNota ? (
        <dl className="fe-datos">
          <div>
            <dt>Aciertos</dt>
            <dd>
              {aciertos}
              <span>/{total}</span>
            </dd>
          </div>
          <div>
            <dt>Nota</dt>
            <dd>
              {conComa(nota)}
              <span>/{conComa(max)}</span>
            </dd>
          </div>
        </dl>
      ) : (
        <p className="fe-oculta">Tu docente publicará la nota más tarde.</p>
      )}
      <Boton tamano="lg" className="fe-boton" onClick={finalizar} disabled={enviando} autoFocus>
        {enviando && !vistaPrevia ? 'Guardando tu evaluación…' : vistaPrevia ? 'Cerrar vista previa' : 'Finalizar evaluación'}
        {!enviando && <ArrowRight className="size-5" aria-hidden="true" />}
      </Boton>
      {vistaPrevia && onRepetir ? (
        <Boton variante="fantasma" onClick={onRepetir}>
          <RotateCcw className="size-4" aria-hidden="true" /> Probar de nuevo
        </Boton>
      ) : (
        !vistaPrevia && <p className="fe-nota">Al finalizar se guarda tu resultado y no podrás repetir la evaluación.</p>
      )}
      <style>{`
        .fe { padding: 2rem 1.5rem; display: flex; flex-direction: column; align-items: center; gap: .75rem; }
        .fe-icono { display: grid; place-items: center; width: 4.5rem; height: 4.5rem; border-radius: 9999px; background: #dcfce7; color: #15803d; }
        .fe-titulo { font-size: 1.6rem; font-weight: 900; line-height: 1.2; }
        .fe-sub { color: var(--color-suave, #64748b); font-weight: 600; max-width: 22rem; }
        .fe-datos { display: flex; gap: .75rem; width: 100%; justify-content: center; margin: .5rem 0; }
        .fe-datos > div { flex: 1; max-width: 10rem; border: 1px solid #e2e8f0; border-radius: .9rem; padding: .7rem .5rem; background: #f8fafc; }
        .fe-datos dt { font-size: .75rem; font-weight: 800; letter-spacing: .04em; text-transform: uppercase; color: #64748b; }
        .fe-datos dd { font-size: 1.9rem; font-weight: 900; color: #0f172a; font-variant-numeric: tabular-nums; }
        .fe-datos dd span { font-size: 1rem; font-weight: 700; color: #64748b; }
        .fe-oculta { font-weight: 700; color: #475569; background: #f1f5f9; border-radius: .75rem; padding: .7rem 1rem; }
        .fe-boton { width: 100%; max-width: 20rem; margin-top: .25rem; }
        .fe-icono { position: relative; animation: fe-pop .7s cubic-bezier(.2,.9,.3,1.5) backwards; }
        .fe-icono::after { content: ''; position: absolute; inset: 0; border-radius: 9999px; border: 3px solid #4ade80; animation: fe-onda 1.4s .5s ease-out 2 backwards; }
        .fe-titulo { animation: fe-sube .5s .25s ease-out backwards; }
        .fe-sub { animation: fe-sube .5s .35s ease-out backwards; }
        .fe-datos > div { animation: fe-sube .5s ease-out backwards; }
        .fe-datos > div:nth-child(1) { animation-delay: .45s; }
        .fe-datos > div:nth-child(2) { animation-delay: .6s; }
        .fe-boton { animation: fe-sube .5s .75s ease-out backwards; }
        @keyframes fe-pop { from { opacity: 0; transform: scale(.3) rotate(-25deg); } to { opacity: 1; transform: none; } }
        @keyframes fe-onda { from { opacity: .9; transform: scale(1); } to { opacity: 0; transform: scale(1.7); } }
        @keyframes fe-sube { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { .fe-icono, .fe-icono::after, .fe-titulo, .fe-sub, .fe-datos > div, .fe-boton { animation: none !important; } }
        .fe-nota { font-size: .8rem; color: #64748b; font-weight: 600; }
        :root.oscuro .fe-icono { background: #14532d; color: #86efac; }
        :root.oscuro .fe-datos > div { background: #1e293b; border-color: #334155; }
        :root.oscuro .fe-datos dd { color: #f1f5f9; }
        :root.oscuro .fe-oculta { background: #1e293b; color: #cbd5e1; }
      `}</style>
    </div>
  );
}

export function FinJuego(props) {
  const max = useContext(PuntajeJuego);
  if (enModoEvaluacion()) return <FinEvaluacion aciertos={props.aciertos} total={props.total} max={max} onContinuar={props.onContinuar} onRepetir={props.onRepetir} />;
  return <FinJuegoNormal {...props} />;
}

function FinJuegoNormal({ aciertos, total, puntos, mensaje, onContinuar, onRepetir }) {
  const max = useContext(PuntajeJuego);
  const obtenido = puntajeObtenido({ aciertos, total }, max);
  const ratio = total ? aciertos / total : 0;
  const estrellas = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : ratio > 0 ? 1 : 0;
  const nivel = NIVELES_FIN[estrellas];
  const perfecto = total > 0 && aciertos === total;
  const Medalla = Trophy;
  const mostrado = useContarHasta(obtenido);
  const precision = Math.round(ratio * 100);
  useEffect(() => {
    sonar(estrellas >= 2 ? 'victoria' : 'correcto');
    if (estrellas >= 3) { const t = setTimeout(() => sonar('aplauso'), 700); return () => clearTimeout(t); }
  }, [estrellas]);
  return (
    <div className="tarjeta fj text-center" style={{ '--fj': nivel.color, '--fj-t': nivel.texto }}>
      {estrellas >= 2 && <Confetti activo />}
      <span className="fj-fondo" aria-hidden="true" />
      {perfecto && (
        <p className="fj-nivel">
          <Medalla className="size-4" aria-hidden="true" /> ¡Perfecto!
        </p>
      )}
      <h2 className="fj-titulo">{(enModoEvaluacion() ? quitarRacha(mensaje) : mensaje) || (estrellas === 3 ? '¡Increíble!' : estrellas === 2 ? '¡Muy bien!' : '¡Buen intento!')}</h2>
      <div className="fj-estrellas" role="img" aria-label={`${estrellas} de 3 estrellas`}>
        {[0, 1, 2].map((i) => (
          <Star key={i} className={`fj-estrella${i < estrellas ? ' fj-on' : ''}`} style={{ '--d': `${0.2 + i * 0.22}s` }} aria-hidden="true" />
        ))}
      </div>
      <p className="fj-puntos" aria-label={`${conComa(obtenido)} de ${conComa(max)} puntos`}>
        <span className="fj-num">{conComa(mostrado)}</span>
        <span className="fj-max">/{conComa(max)}</span>
        <span className="fj-etq">puntos</span>
      </p>
      <div className="fj-barra" aria-hidden="true">
        <span style={{ width: `${precision}%` }} />
      </div>
      <p className="fj-chips">
        <span className="fj-chip">
          <Check className="size-4" aria-hidden="true" /> {aciertos}/{total} aciertos
        </span>
        <span className="fj-chip">
          <Target className="size-4" aria-hidden="true" /> {precision}% de precisión
        </span>
      </p>
      <div className="fj-acciones">
        <Boton tamano="lg" className="fj-continuar" onClick={onContinuar} autoFocus>
          Continuar <ArrowRight className="size-5" aria-hidden="true" />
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
