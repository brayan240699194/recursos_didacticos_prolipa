import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Disc3, Music2, Pause, Play, VolumeX, X } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import {
  caratula,
  imanSoltar,
  midiAFrecuencia,
  normalizarRondas,
  pasoPista,
  pistaRonda,
  separarEmoji,
  teclaAOpcion,
  zonaSoltar,
} from '../../dominio/juegos/djLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// DJ de mezclas
// Un reproductor de música sencillo toca una pista sintetizada que suena DISTORSIONADA
// (filtro paso bajo muy cerrado + vaivén de afinación + siseo). Abajo hay 2-4 carátulas con las
// opciones: el estudiante ARRASTRA la correcta al vinilo (dedo o ratón) y la música se limpia.
//  · La zona de soltar es amplia y tiene imán: la carátula se atrae al vinilo cuando está cerca.
//  · Alternativas: tocar una carátula y luego el reproductor (o tocarla dos veces), teclas 1-4 / A-D + Enter.
//  · Carátula incorrecta: scratch, rebota y se tacha, una vida menos; se puede reintentar con las demás.
//  · La carátula muestra el emoji solo si el docente lo escribió en la opción; si no, color y forma.
//  · Sin tiempo ni puntos propios: la música sigue en bucle hasta resolver y la nota es aciertos/total.
//
// { tipo: "dj-mezclas", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: [2..4] (pueden empezar con emoji: «🔋 Batería»), correcta, explicacion? }] }

const VOLUMEN = 0.18;
const ESPERA_ACIERTO = 2100; // ms antes de pasar a la siguiente ronda
const ESPERA_EXPLICACION = 3200; // si hay explicación, un poco más para leerla
const ESPERA_FIN = 2600;
const LETRAS = ['A', 'B', 'C', 'D'];
const UMBRAL_ARRASTRE = 8; // px antes de considerar que es arrastre y no un toque

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const reducirMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

// ---------- Motor de audio ----------
// fuentes → mezcla → filtro paso bajo (con vaivén) → maestro → compresor → salida
// siseo → maestro (solo mientras está distorsionada) · efectos (scratch) → compresor
function crearMotor(conMusica) {
  const m = { ctx: null, intervalo: null, paso: 0, siguiente: 0, pista: pistaRonda(0), distorsion: true };
  const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
  if (!AC) return m;
  try {
    const ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    const t = ctx.currentTime;
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    const maestro = ctx.createGain();
    maestro.gain.value = conMusica ? VOLUMEN : 0;
    maestro.connect(comp);
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'lowpass';
    filtro.frequency.setValueAtTime(420, t);
    filtro.Q.value = 7;
    filtro.connect(maestro);
    const mezcla = ctx.createGain();
    mezcla.connect(filtro);
    // Vaivén (wobble): un LFO mueve la afinación de cada nota y la frecuencia del filtro.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.5;
    const lfoAfinacion = ctx.createGain();
    lfoAfinacion.gain.value = 45; // cents
    const lfoFiltro = ctx.createGain();
    lfoFiltro.gain.value = 170; // Hz
    lfo.connect(lfoAfinacion);
    lfo.connect(lfoFiltro).connect(filtro.frequency);
    lfo.start(t);
    // Siseo continuo (como una radio mal sintonizada)
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
    const siseo = ctx.createBufferSource();
    siseo.buffer = buf;
    siseo.loop = true;
    const siseoFiltro = ctx.createBiquadFilter();
    siseoFiltro.type = 'bandpass';
    siseoFiltro.frequency.value = 2600;
    siseoFiltro.Q.value = 0.6;
    const siseoGain = ctx.createGain();
    siseoGain.gain.value = 0.32;
    siseo.connect(siseoFiltro).connect(siseoGain).connect(maestro);
    siseo.start(t);
    const efectos = ctx.createGain();
    efectos.gain.value = 0.9;
    efectos.connect(comp);
    Object.assign(m, { ctx, maestro, filtro, mezcla, lfoAfinacion, lfoFiltro, siseoGain, efectos, ruido: buf });
    m.siguiente = t + 0.12;
  } catch {
    m.ctx = null;
  }
  return m;
}

function semicorchea(m) {
  return 60 / m.pista.bpm / 4;
}

function programarPaso(m, paso, t) {
  const { ctx, mezcla } = m;
  const p = pasoPista(paso, m.pista);
  const tono = (midi, inicio, dur, tipo, vol, ataque = 0.01) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(midiAFrecuencia(midi), inicio);
    // Desafinado aleatorio mientras está distorsionada (+ el vaivén del LFO, que se apaga al limpiarse)
    if (m.distorsion) o.detune.setValueAtTime(Math.random() * 70 - 35, inicio);
    m.lfoAfinacion.connect(o.detune);
    g.gain.setValueAtTime(0.0001, inicio);
    g.gain.exponentialRampToValueAtTime(vol, inicio + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, inicio + dur);
    o.connect(g).connect(mezcla);
    o.start(inicio);
    o.stop(inicio + dur + 0.05);
    o.onended = () => {
      try {
        m.lfoAfinacion?.disconnect(o.detune);
      } catch {
        /* ya desconectado */
      }
    };
  };
  const ruido = (tipo, frec, vol, dur) => {
    const f = ctx.createBufferSource();
    f.buffer = m.ruido;
    const filtro = ctx.createBiquadFilter();
    filtro.type = tipo;
    filtro.frequency.value = frec;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    f.connect(filtro).connect(g).connect(mezcla);
    f.start(t, Math.random());
    f.stop(t + dur + 0.02);
  };
  if (p.bombo) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.8, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g).connect(mezcla);
    o.start(t);
    o.stop(t + 0.3);
  }
  if (p.palmada) ruido('bandpass', 1600, 0.32, 0.13);
  if (p.hihat === 'cerrado') ruido('highpass', 7800, 0.07, 0.04);
  if (p.hihat === 'abierto') ruido('highpass', 7200, 0.12, 0.12);
  const compas = semicorchea(m) * 16;
  if (p.acorde) p.acorde.forEach((n) => tono(n, t, compas * 0.95, 'triangle', 0.07, 0.08));
  if (p.bajo) tono(p.bajo, t, 0.22, 'sawtooth', 0.16);
  if (p.arpegio) tono(p.arpegio, t, 0.16, 'square', 0.035);
}

function arrancarSecuenciador(m) {
  if (!m?.ctx || m.intervalo) return;
  m.intervalo = setInterval(() => {
    if (!m.ctx || m.ctx.state !== 'running') return;
    const sc = semicorchea(m);
    if (m.siguiente < m.ctx.currentTime - 0.05) {
      const saltar = Math.ceil((m.ctx.currentTime - m.siguiente) / sc);
      m.siguiente += saltar * sc;
      m.paso += saltar;
    }
    while (m.siguiente < m.ctx.currentTime + 0.12) {
      try {
        programarPaso(m, m.paso, m.siguiente);
      } catch {
        /* el audio nunca debe romper el juego */
      }
      m.siguiente += sc;
      m.paso += 1;
    }
  }, 25);
}

function detenerSecuenciador(m) {
  if (m?.intervalo) clearInterval(m.intervalo);
  if (m) m.intervalo = null;
}

/** Quita o pone la distorsión con rampas suaves. */
function fijarDistorsion(m, on) {
  if (!m) return;
  m.distorsion = on;
  if (!m.ctx) return;
  const t = m.ctx.currentTime;
  try {
    m.filtro.frequency.cancelScheduledValues(t);
    m.filtro.frequency.setTargetAtTime(on ? 420 : 16000, t, on ? 0.08 : 0.35);
    m.filtro.Q.setTargetAtTime(on ? 7 : 0.7, t, 0.2);
    m.lfoFiltro.gain.setTargetAtTime(on ? 170 : 0, t, 0.25);
    m.lfoAfinacion.gain.setTargetAtTime(on ? 45 : 0, t, 0.25);
    m.siseoGain.gain.setTargetAtTime(on ? 0.32 : 0, t, 0.2);
  } catch {
    /* sin audio */
  }
}

/** Nueva pista para la ronda (empieza desde el primer acorde). */
function cambiarPista(m, indice) {
  if (!m) return;
  m.pista = pistaRonda(indice);
  m.paso = 0;
}

/** Scratch de vinilo + chirrido. */
function rasguno(m) {
  if (!m?.ctx || m.ctx.state !== 'running') return false;
  try {
    const { ctx, efectos } = m;
    const t = ctx.currentTime;
    const f = ctx.createBufferSource();
    f.buffer = m.ruido;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.setValueAtTime(3200, t);
    bp.frequency.exponentialRampToValueAtTime(500, t + 0.14);
    bp.frequency.exponentialRampToValueAtTime(2600, t + 0.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    f.connect(bp).connect(g).connect(efectos);
    f.start(t);
    f.stop(t + 0.4);
    const o = ctx.createOscillator();
    const go = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(880, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.3);
    go.gain.setValueAtTime(0.0001, t);
    go.gain.exponentialRampToValueAtTime(0.1, t + 0.02);
    go.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(go).connect(efectos);
    o.start(t);
    o.stop(t + 0.35);
    return true;
  } catch {
    return false;
  }
}

function cerrarMotor(m) {
  if (!m) return;
  detenerSecuenciador(m);
  try {
    m.ctx?.close();
  } catch {
    /* ya cerrado */
  }
  m.ctx = null;
}

// ---------- Piezas visuales ----------
function Motivo({ tipo }) {
  const c = '#ffffff';
  switch (tipo) {
    case 'ondas':
      return (
        <g fill="none" stroke={c} strokeOpacity=".28" strokeWidth="4">
          {[22, 40, 58, 76].map((y) => (
            <path key={y} d={`M-5 ${y}q13-12 26 0t26 0t26 0t26 0`} />
          ))}
        </g>
      );
    case 'circulos':
      return (
        <g fill="none" stroke={c} strokeOpacity=".25" strokeWidth="3">
          {[12, 24, 36, 48].map((r) => (
            <circle key={r} cx="82" cy="18" r={r} />
          ))}
        </g>
      );
    case 'rayas':
      return (
        <g stroke={c} strokeOpacity=".18" strokeWidth="7">
          {[-40, -15, 10, 35, 60, 85].map((x) => (
            <line key={x} x1={x} y1="105" x2={x + 60} y2="-5" />
          ))}
        </g>
      );
    case 'sol':
      return (
        <g fill={c} fillOpacity=".2">
          <circle cx="50" cy="96" r="34" />
          {Array.from({ length: 9 }, (_, k) => {
            const a = Math.PI + (k / 8) * Math.PI;
            return <rect key={k} x="48" y="40" width="4" height="14" transform={`rotate(${(a * 180) / Math.PI + 90} 50 96)`} />;
          })}
        </g>
      );
    case 'cuadros':
      return (
        <g fill={c} fillOpacity=".14">
          {Array.from({ length: 16 }, (_, k) => ((Math.floor(k / 4) + k) % 2 ? <rect key={k} x={(k % 4) * 25} y={Math.floor(k / 4) * 25} width="25" height="25" /> : null))}
        </g>
      );
    default:
      return (
        <g fill={c} fillOpacity=".3">
          {[
            [16, 18, 3],
            [80, 14, 2.5],
            [70, 80, 3.5],
            [22, 74, 2],
            [50, 10, 2],
            [88, 52, 2],
          ].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
          ))}
        </g>
      );
  }
}

/** Carátula cuadrada generada: degradado + motivo geométrico + el emoji que escribió el docente (si lo hay). */
function Arte({ id, colores, motivo, emoji, className = '', fuente }) {
  return (
    <span className={`relative block aspect-square overflow-hidden ${className}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={colores[0]} />
            <stop offset="1" stopColor={colores[1]} />
          </linearGradient>
        </defs>
        <rect width="100" height="100" fill={`url(#${id})`} />
        <Motivo tipo={motivo} />
      </svg>
      {emoji && (
        <span className="absolute inset-0 flex items-center justify-center font-black text-[#ffffff]" style={{ fontSize: fuente || 'clamp(1.8rem, 9vw, 3.2rem)' }} aria-hidden="true">
          {emoji}
        </span>
      )}
    </span>
  );
}

export default function DjMezclas({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = useMemo(() => normalizarRondas(actividad), [actividad]);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [pausado, setPausado] = useState(false);
  const [i, setI] = useState(0);
  const [orden, setOrden] = useState([]); // orden[k] = índice de la opción en la posición k
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [descartadas, setDescartadas] = useState([]); // posiciones falladas en la ronda
  const [seleccion, setSeleccion] = useState(null); // posición elegida (toque/teclado)
  const [estado, setEstado] = useState('sonando'); // sonando | ok | sinVidas
  const [colocada, setColocada] = useState(null); // posición en el reproductor (acierto)
  const [rebote, setRebote] = useState(null); // { k, id }
  const [arrastrando, setArrastrando] = useState(null);
  const [cerca, setCerca] = useState('lejos');
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [musica, setMusica] = useState(true);
  const [partida, setPartida] = useState(0);
  const [tactil] = useState(esTactil);
  const [sinMov] = useState(reducirMovimiento);

  const ronda = rondas[i];
  const n = orden.length || ronda?.opciones.length || 4;

  const motor = useRef(null);
  const zonaRef = useRef(null);
  const suprimirClick = useRef(false);
  const cercaRef = useRef('lejos');
  const pausadoRef = useRef(false);
  const resueltaRef = useRef(false);
  const falloRonda = useRef(false);
  const seguidas = useRef(0); // aciertos seguidos a la primera (interno: no se muestra)
  const pendiente = useRef(null); // acción diferida que espera a que se quite la pausa
  const timers = useRef(new Set());
  const idEfecto = useRef(0);

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      if (pausadoRef.current) pendiente.current = fn;
      else fn();
    }, ms);
    timers.current.add(id);
  };
  const limpiarTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    pendiente.current = null;
  };

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      cerrarMotor(motor.current);
    },
    [],
  );

  // ---------- Rondas ----------
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    resueltaRef.current = false;
    falloRonda.current = false;
    setI(indice);
    setOrden(mezclar(r.opciones.map((_, k) => k)));
    setDescartadas([]);
    setSeleccion(null);
    setColocada(null);
    setRebote(null);
    setEstado('sonando');
    setAviso(null);
    cambiarPista(motor.current, indice);
    fijarDistorsion(motor.current, true);
  };

  const terminar = () => {
    limpiarTimers();
    cerrarMotor(motor.current);
    setFase('fin');
  };

  const siguiente = useRef(() => {});
  siguiente.current = (vidasActuales) => {
    if (vidasActuales <= 0 || i + 1 >= rondas.length) terminar();
    else prepararRonda(i + 1);
  };

  /** Intenta mezclar la carátula de la posición k. */
  const intentar = (k) => {
    if (fase !== 'juego' || pausadoRef.current || resueltaRef.current) return;
    if (k == null || k < 0 || k >= n || descartadas.includes(k)) return;
    const correcta = orden[k] === ronda.correcta;
    setSeleccion(null);
    const id = ++idEfecto.current;
    if (correcta) {
      resueltaRef.current = true;
      setAciertos((a) => a + 1);
      setColocada(k);
      setEstado('ok');
      fijarDistorsion(motor.current, false);
      sonar('correcto');
      vibrar([25, 20, 45]);
      seguidas.current = falloRonda.current ? 0 : seguidasTras(seguidas.current, true);
      const animo = animoPorSeguidas(seguidas.current);
      setAviso({ tipo: 'ok', texto: animo ? (ronda.explicacion ? `${animo} ${ronda.explicacion}` : animo) : ronda.explicacion || '¡Respuesta correcta!' });
      esperar(() => siguiente.current(vidas), ronda.explicacion ? ESPERA_EXPLICACION : ESPERA_ACIERTO);
    } else {
      falloRonda.current = true;
      seguidas.current = seguidasTras(seguidas.current, false);
      const v = vidas - 1;
      setVidas(v);
      setFallos((f) => f + 1);
      setDescartadas((d) => [...d, k]);
      setRebote({ k, id });
      if (!rasguno(motor.current)) sonar('incorrecto');
      vibrar([90, 50, 90]);
      const { texto } = separarEmoji(ronda.opciones[orden[k]]);
      if (v <= 0) {
        resueltaRef.current = true;
        setEstado('sinVidas');
        setAviso({ tipo: 'mal', texto: revelarCorrecta() ? `¡Sin vidas! Era «${separarEmoji(ronda.opciones[ronda.correcta]).texto}».` : '¡Sin vidas!' });
        esperar(terminar, ESPERA_FIN);
      } else {
        setAviso({ tipo: 'mal', texto: `«${texto}» no encaja. ¡Prueba con otra!` });
      }
    }
  };

  const elegir = (k) => {
    if (fase !== 'juego' || pausadoRef.current || resueltaRef.current || descartadas.includes(k)) return;
    if (seleccion === k) {
      intentar(k); // segundo toque sobre la misma carátula = mezclar
      return;
    }
    sonar('click');
    setSeleccion(k);
  };

  // ---------- Arrastre (useDrag de @use-gesture) ----------
  const zonaEn = (x, y) => zonaSoltar(x, y, zonaRef.current?.getBoundingClientRect());

  const volver = (el) => {
    if (!el) return;
    el.style.transition = sinMov ? 'none' : 'transform .38s cubic-bezier(.3,1.5,.5,1)';
    el.style.transform = '';
    const id = setTimeout(() => {
      timers.current.delete(id);
      el.style.zIndex = '';
      el.style.transition = '';
    }, 400);
    timers.current.add(id);
  };

  // Un solo controlador para todas las carátulas: `bindArrastre(k)` pasa el índice en `args`.
  // El estado del gesto vive en `memo` ({ el, bloqueado, movido }) y no provoca renders por cuadro.
  // Con `filterTaps` + `tapsThreshold`, un toque no se considera arrastre y deja pasar el clic.
  const bindArrastre = useDrag(
    ({ args: [k], currentTarget, xy: [x, y], initial: [x0, y0], last, tap, type, memo }) => {
      const a = memo ?? {
        el: currentTarget,
        // Mismas condiciones que antes en pointerdown: sin arrastre si está resuelta, en pausa o descartada
        bloqueado: resueltaRef.current || pausadoRef.current || descartadas.includes(k),
        movido: false,
      };
      if (last) {
        const cancelado = type !== 'pointerup'; // pointercancel / lostpointercapture
        if (!a.movido) {
          // Fue un toque: lo maneja onClick. Si use-gesture anuló el clic por un leve temblor del dedo
          // (sin llegar al umbral de arrastre), se elige igual, como hacía antes el navegador.
          if (!tap && !cancelado) elegir(k);
          return a;
        }
        suprimirClick.current = true;
        setArrastrando(null);
        cercaRef.current = 'lejos';
        setCerca('lejos');
        volver(a.el);
        if (!cancelado && zonaEn(x, y) === 'dentro') intentar(k);
        return a;
      }
      if (a.bloqueado) return a;
      const dx = x - x0;
      const dy = y - y0;
      if (!a.movido) {
        if (Math.hypot(dx, dy) < UMBRAL_ARRASTRE) return a;
        a.movido = true;
        a.el.style.transition = 'none';
        a.el.style.zIndex = '40';
        setArrastrando(k);
        setSeleccion(null);
      }
      // Imán: cerca del vinilo, la carátula se atrae hacia su centro (el soltar se decide por la posición del dedo)
      const im = imanSoltar(x, y, zonaRef.current?.getBoundingClientRect());
      a.el.style.transform = `translate3d(${dx + im.dx}px, ${dy + im.dy}px, 0) scale(1.06)`;
      const z = zonaEn(x, y);
      if (z !== cercaRef.current) {
        cercaRef.current = z;
        setCerca(z);
        if (z === 'dentro') vibrar(12);
      }
      return a;
    },
    // threshold 1: el handler recibe el gesto casi desde el principio; el umbral real (hypot) se mide arriba.
    { filterTaps: true, tapsThreshold: UMBRAL_ARRASTRE, threshold: 1, pointer: { capture: true, keys: false } },
  );

  const manejadoresArrastre = (k) => {
    const gesto = bindArrastre(k);
    return {
      ...gesto,
      onPointerDown: (e) => {
        suprimirClick.current = false;
        gesto.onPointerDown?.(e);
      },
    };
  };

  // ---------- Pausa ----------
  const pausar = (valor) => {
    if (fase !== 'juego' || pausadoRef.current === valor) return;
    pausadoRef.current = valor;
    setPausado(valor);
    const m = motor.current;
    if (valor) {
      detenerSecuenciador(m);
      try {
        m?.ctx?.suspend?.();
      } catch {
        /* sin audio */
      }
    } else {
      if (m?.ctx) Promise.resolve(m.ctx.resume?.()).then(() => arrancarSecuenciador(m)).catch(() => {});
      const fn = pendiente.current;
      pendiente.current = null;
      if (fn) esperar(fn, 600);
    }
  };

  // Pausa automática al ocultar la pestaña
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const vis = () => document.hidden && pausar(true);
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  });

  // Silencio de la música (el juego sigue igual)
  useEffect(() => {
    const m = motor.current;
    if (m?.ctx && m.maestro) m.maestro.gain.setTargetAtTime(musica ? VOLUMEN : 0, m.ctx.currentTime, 0.05);
  }, [musica]);

  // ---------- Teclado ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        pausar(!pausadoRef.current);
        return;
      }
      if (pausadoRef.current) return;
      const k = teclaAOpcion(e.key, n);
      if (k >= 0) {
        e.preventDefault();
        elegir(k);
        return;
      }
      // Enter sobre un botón ya lo resuelve el propio botón (onClick)
      if (e.key === 'Enter' && seleccion != null && !e.target.closest?.('button')) {
        e.preventDefault();
        intentar(seleccion);
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    limpiarTimers();
    cerrarMotor(motor.current);
    motor.current = crearMotor(musica);
    arrancarSecuenciador(motor.current);
    pausadoRef.current = false;
    seguidas.current = 0;
    setPausado(false);
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    setVidas(maxVidas);
    setAciertos(0);
    setFallos(0);
    setPartida((p) => p + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego requiereGesto="ios"
        icono={Disc3}
        titulo={actividad.titulo || 'DJ de mezclas'}
        instruccion={actividad.instruccion || 'La música suena rara. Arrastra al reproductor la carátula con la respuesta correcta y arregla la mezcla.'}
        color="#4338ca"
        reglas={[`${maxVidas} vidas`, tactil ? 'Arrastra el disco al reproductor, o tócalo dos veces' : 'Arrastra el disco al reproductor, o teclas 1–4 + Enter · Esc pausa']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se rayó el disco!' : '¡Fiesta completa!'}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { fallos, sinVidas: vidas <= 0 },
          })
        }
      />
    );

  const limpia = estado === 'ok';
  const datosCarta = (k) => {
    const op = ronda.opciones[orden[k]] ?? '';
    return { ...separarEmoji(op), ...caratula(i, k) };
  };
  const cartaColocada = colocada != null ? datosCarta(colocada) : null;
  const zonaActiva = arrastrando != null || seleccion != null;
  const girando = !sinMov; // en pausa se congela con animation-play-state

  return (
    <div className="tarjeta djm-tema" key={partida}>
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
      <h2 className="sr-only">{actividad.titulo || 'DJ de mezclas'}</h2>

      {/* Reproductor sobrio en azul violeta profundo; llena toda la pantalla */}
      <div className={`djm-app select-none ${pausado ? 'djm-pausa' : ''}`}>
        <div className="djm-izq">
          {/* Fila estándar: avance, música y pausa, vidas */}
          <div className="djm-hud">
            <FilaEstandar hechas={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} etiqueta={`Pregunta ${i + 1} de ${rondas.length}`}>
              <span className="djm-herr">
                <button type="button" onClick={() => setMusica((v) => !v)} className="djm-btn" aria-label={musica ? 'Silenciar música' : 'Activar música'} aria-pressed={!musica}>
                  {musica ? <Music2 className="size-5" aria-hidden="true" /> : <VolumeX className="size-5" aria-hidden="true" />}
                </button>
                <button type="button" onClick={() => pausar(!pausado)} className="djm-btn" aria-label={pausado ? 'Reanudar' : 'Pausar'}>
                  {pausado ? <Play className="size-5 fill-current" aria-hidden="true" /> : <Pause className="size-5 fill-current" aria-hidden="true" />}
                </button>
              </span>
            </FilaEstandar>
          </div>

          {/* Pregunta */}
          <div className="std-pregunta djm-pregunta">
            <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" className="std-oir" />
            <h2>{ronda.pregunta}</h2>
          </div>

          {/* Reproductor = zona de soltar */}
          <button
            ref={zonaRef}
            type="button"
            onClick={() => seleccion != null && intentar(seleccion)}
            aria-label={
              limpia
                ? `Reproductor: mezcla perfecta con «${cartaColocada?.texto}»`
                : seleccion != null
                  ? `Reproductor: mezclar «${datosCarta(seleccion).texto}»`
                  : 'Reproductor: arrastra aquí la carátula correcta'
            }
            className={`djm-reproductor ${aviso?.tipo === 'mal' ? 'djm-rasga' : ''} ${cartaColocada ? 'djm-puesta' : ''} ${limpia ? 'djm-limpia' : cerca === 'dentro' ? 'djm-encima' : cerca === 'cerca' ? 'djm-cerca' : zonaActiva ? 'djm-espera' : ''}`}
          >
            {/* Vinilo */}
            <span className="djm-tocadiscos">
              <span className="djm-ondas" aria-hidden="true"><i /><i /><i /></span>
              <span className="djm-brazo" aria-hidden="true"><i /></span>
              <span className={`djm-vinilo absolute inset-0 rounded-full ${girando ? 'djm-girar' : ''}`}>
                <span className="absolute inset-[30%] overflow-hidden rounded-full ring-2 ring-[#00000055]">
                  {cartaColocada ? (
                    <Arte id={`djm-v-${i}`} colores={cartaColocada.colores} motivo={cartaColocada.motivo} emoji={cartaColocada.emoji} className="size-full" fuente="clamp(1.1rem, 5vw, 1.7rem)" />
                  ) : (
                    <span className="flex size-full items-center justify-center bg-[#4338ca] text-xl font-black text-[#ffffff]">?</span>
                  )}
                </span>
                <span className="absolute top-1/2 left-1/2 size-2 -translate-1/2 rounded-full bg-[#1e1b4b]" />
              </span>
            </span>

            {/* Ecualizador: suena entrecortado y se limpia al acertar */}
            <span className="djm-info">
              <span className={`djm-eq ${limpia ? 'djm-eq-ok' : 'djm-eq-mal'}`} aria-hidden="true">
                {Array.from({ length: 10 }, (_, b) => (
                  <span key={b} className="djm-barra" style={{ animationDelay: `${-((b * 137) % 600) / 1000}s`, height: `${30 + ((b * 53) % 60)}%` }} />
                ))}
              </span>
            </span>

            {/* Resultado: flota sobre el reproductor y no ocupa espacio */}
            {aviso && <span className={`djm-aviso ${aviso.tipo === 'ok' ? 'djm-aviso-ok' : 'djm-aviso-mal'}`}>{aviso.texto}</span>}
          </button>
        </div>

        {/* Carátulas */}
        <ul className={`djm-discos djm-n${n}`} aria-label="Carátulas con las opciones">
          {Array.from({ length: n }, (_, k) => {
            const c = datosCarta(k);
            const fuera = descartadas.includes(k);
            const enVinilo = colocada === k;
            const revelar = estado === 'sinVidas' && orden[k] === ronda.correcta && revelarCorrecta();
            const elegida = seleccion === k;
            const bloqueada = fuera || estado !== 'sonando';
            return (
              <li key={`${i}-${k}`}>
                <button
                  type="button"
                  {...manejadoresArrastre(k)}
                  onClick={() => {
                    if (suprimirClick.current) {
                      suprimirClick.current = false;
                      return;
                    }
                    elegir(k);
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  disabled={bloqueada && !revelar}
                  aria-pressed={elegida}
                  aria-label={`${LETRAS[k]}: ${c.texto}${fuera ? ' (descartada)' : ''}`}
                  className={`djm-carta ${bloqueada ? '' : 'cursor-grab touch-none active:cursor-grabbing'} [&_*]:pointer-events-none ${revelar ? 'djm-revelar' : ''} ${arrastrando === k ? 'shadow-2xl' : ''}`}
                >
                  <span key={rebote?.k === k ? rebote.id : 0} className={`djm-carta-in ${rebote?.k === k ? 'djm-rebote' : ''}`}>
                    <span className="djm-arte-caja">
                      <span className={`djm-arte ${fuera ? 'opacity-35 grayscale' : ''} ${enVinilo ? 'opacity-40' : ''}`}>
                        <Arte id={`djm-c-${i}-${k}`} colores={c.colores} motivo={c.motivo} emoji={c.emoji} className="size-full" fuente="clamp(1.8rem, 46cqmin, 4.5rem)" />
                        {fuera && (
                          <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                            <X className="size-12 text-[#fecdd3]" strokeWidth={3} />
                          </span>
                        )}
                        {enVinilo && (
                          <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                            <Check className="size-12 text-[#ffffff]" strokeWidth={3} />
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="djm-nombre">{c.texto}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {/* Pausa */}
        {pausado && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 rounded-3xl bg-[#1e1b4bf2] text-center">
            <p className="text-3xl font-black text-[#ffffff]">En pausa</p>
            <Boton tamano="lg" onClick={() => pausar(false)} autoFocus>
              <Play className="size-5 fill-current" aria-hidden="true" /> Seguir
            </Boton>
          </div>
        )}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {aviso?.texto || ''}
      </p>
    </div>
  );
}

// Pantalla completa: la tarjeta llena el alto libre y el reproductor reparte todo el espacio:
// vertical = pregunta + reproductor arriba y discos abajo; horizontal = reproductor a la izquierda y discos a la derecha.
const ESTILOS = `
.tarjeta.djm-tema, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.djm-tema { background: #eef0fb !important; border: 2px solid #c7cdf0 !important; border-radius: 1.75rem; padding: .6rem; display: flex !important; flex-direction: column; justify-content: stretch !important; min-height: 0; max-width: none; overflow: hidden; }
:root.oscuro .tarjeta.djm-tema, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.djm-tema { background: #1d1f33 !important; border-color: #353a63 !important; }
.tarjeta.djm-tema { height: calc(100dvh - 8rem); }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.djm-tema, .ajuste-caja > .modo-juego > .tarjeta.djm-tema { height: 100%; }
.djm-app { --std-color: #a21caf; position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; gap: .5rem; padding: .55rem; border-radius: 1.5rem; color: #f8fafc; background: linear-gradient(165deg, #3b3a8f 0%, #2a2a73 100%); }
.djm-izq { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: .5rem; }
.djm-hud { flex: none; }
.djm-hud .std-fila { flex-wrap: wrap; row-gap: .25rem; }
.djm-hud .std-vidas { margin-left: 0; }
.djm-herr { margin-left: auto; display: inline-flex; gap: .4rem; }
.djm-app .std-prog .std-hecha { background: #f0abfc; }
.djm-app .std-prog .std-actual { background: #2a2a73; border-color: #f0abfc; }
.djm-app .std-prog i:not(.std-hecha):not(.std-actual) { background: #ffffff3d; }
.djm-btn { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: .9rem; background: #ffffff1f; color: #fff; flex: none; transition: background .15s, transform .12s; }
.djm-btn:hover { background: #ffffff33; } .djm-btn:active { transform: scale(.94); }
.djm-pregunta { flex: none; }
.djm-pregunta h2 { font-size: clamp(1rem, 3.2vmin, 1.5rem); text-wrap: auto; }
.djm-reproductor { position: relative; flex: 1; min-height: 7rem; container-type: size; display: flex; align-items: center; gap: clamp(.6rem, 3cqw, 1.5rem); padding: .4rem .8rem; overflow: hidden; border-radius: 1.4rem; border: 2px solid #ffffff33; background: #ffffff12; text-align: left; transition: transform .15s, box-shadow .15s, border-color .15s, background .15s; }
.djm-tocadiscos { position: relative; flex: none; height: min(100cqh - .8rem, 46cqw); aspect-ratio: 1; }
.djm-info { position: relative; flex: 1; min-width: 0; height: 100%; padding-left: .5rem; display: flex; flex-direction: column; justify-content: center; }
.djm-eq { display: flex; align-items: flex-end; gap: 4px; height: min(55cqh, 6rem); }
.djm-barra { width: 100%; border-radius: 3px 3px 0 0; transform-origin: bottom; background: #a5b4fc; }
.djm-eq-ok .djm-barra { background: #86efac; animation: djm-eq .55s ease-in-out infinite alternate; }
.djm-eq-mal .djm-barra { background: #818cf8; opacity: .75; animation: djm-eq-mal 1.3s steps(4) infinite; }
.djm-espera { border: 2px dashed #c7d2fe; background: #ffffff1c; }
.djm-cerca { border-color: #c7d2fe; background: #ffffff1f; box-shadow: 0 0 0 4px #c7d2fe33; }
.djm-encima { border-color: #fff; background: #ffffff2e; box-shadow: 0 0 0 6px #ffffff55; transform: scale(1.02); }
.djm-limpia { border-color: #4ade80; background: #4ade8022; box-shadow: 0 0 0 4px #4ade8033; }
.djm-aviso { position: absolute; left: .5rem; right: .5rem; bottom: .5rem; z-index: 5; padding: .35rem .6rem; border-radius: .8rem; text-align: center; font-size: clamp(.875rem, 2.6vmin, 1rem); font-weight: 800; line-height: 1.25; color: #fff; }
.djm-aviso-ok { background: #047857; } .djm-aviso-mal { background: #be123c; }
.djm-vinilo { background: radial-gradient(circle, transparent 29%, #1e1b4b 30%, #1e1b4b 31%, transparent 31%), repeating-radial-gradient(circle, #232356 0 2px, #2e2e6b 2px 3px); box-shadow: 0 6px 18px #0000004d, inset 0 0 0 3px #ffffff14; }
.djm-vinilo::after { content: ''; position: absolute; inset: 0; border-radius: 9999px; background: conic-gradient(from 30deg, transparent 0 12%, #ffffff1c 16%, transparent 22% 62%, #ffffff14 66%, transparent 72%); }
@keyframes djm-girar { to { transform: rotate(360deg) } }
.djm-girar { animation: djm-girar 2.6s linear infinite; }
@keyframes djm-eq { from { transform: scaleY(.25) } to { transform: scaleY(1) } }
@keyframes djm-eq-mal { 0% { transform: scaleY(.15) } 30% { transform: scaleY(.6) } 55% { transform: scaleY(.1) } 80% { transform: scaleY(.35) } 100% { transform: scaleY(.15) } }
.djm-pausa .djm-girar, .djm-pausa .djm-barra, .djm-pausa .djm-ondas i { animation-play-state: paused; }
.djm-tocadiscos { transition: transform .3s; }
.djm-ondas { position: absolute; inset: 0; pointer-events: none; }
.djm-ondas i { position: absolute; inset: 0; border-radius: 50%; border: 3px solid #86efac; opacity: 0; }
.djm-limpia .djm-ondas i { animation: djm-onda 1.4s ease-out infinite; }
.djm-limpia .djm-ondas i:nth-child(2) { animation-delay: .45s; } .djm-limpia .djm-ondas i:nth-child(3) { animation-delay: .9s; }
.djm-limpia .djm-tocadiscos { animation: djm-pulso .55s ease-in-out infinite alternate; }
.djm-limpia .djm-girar { animation-duration: 1.1s; }
.djm-brazo { position: absolute; z-index: 3; right: -4%; top: -3%; width: 48%; height: 10%; transform-origin: 92% 50%; transform: rotate(-32deg); transition: transform .5s cubic-bezier(.34,1.56,.64,1); pointer-events: none; }
.djm-brazo i { position: absolute; inset: 0; border-radius: 99px; background: linear-gradient(90deg, #e0e7ff, #a5b4fc); box-shadow: 0 3px 8px #0006; }
.djm-brazo i::before { content: ''; position: absolute; left: -6%; top: -30%; width: 18%; height: 160%; border-radius: 3px; background: #f0abfc; }
.djm-puesta .djm-brazo { transform: rotate(-4deg); }
.djm-rasga .djm-girar { animation: djm-rasga .55s ease-in-out; }
.djm-rasga .djm-brazo { animation: djm-brazo-salta .55s ease-out; }
.djm-rasga .djm-reproductor { animation: none; }
.djm-rasga { animation: djm-rebote .45s ease-out; }
.djm-aviso { animation: djm-aviso-in .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.djm-eq-ok .djm-barra { box-shadow: 0 0 10px #4ade8099; }
.djm-discos > li { animation: djm-entra .55s cubic-bezier(.34,1.56,.64,1) backwards; }
.djm-discos > li:nth-child(2) { animation-delay: .07s; } .djm-discos > li:nth-child(3) { animation-delay: .14s; } .djm-discos > li:nth-child(4) { animation-delay: .21s; }
.djm-carta:not(:disabled):hover .djm-arte { transform: rotate(-3deg) scale(1.04); }
.djm-arte { transition: opacity .2s, transform .25s cubic-bezier(.34,1.56,.64,1); }
.djm-carta[aria-pressed="true"] .djm-arte { transform: rotate(4deg) scale(1.06); }
@keyframes djm-onda { 0% { opacity: .8; transform: scale(.9); } 100% { opacity: 0; transform: scale(1.5); } }
@keyframes djm-pulso { from { transform: scale(1); } to { transform: scale(1.04); } }
@keyframes djm-rasga { 0% { transform: rotate(0); } 20% { transform: rotate(-50deg); } 40% { transform: rotate(30deg); } 60% { transform: rotate(-20deg); } 100% { transform: rotate(0); } }
@keyframes djm-brazo-salta { 0%, 100% { transform: rotate(-4deg); } 30% { transform: rotate(-16deg); } }
@keyframes djm-aviso-in { from { opacity: 0; transform: translateY(.6rem) scale(.85); } }
@keyframes djm-entra { from { opacity: 0; transform: translateY(1.4rem) scale(.8) rotate(-5deg); } }
@keyframes djm-rebote { 0% { transform: translateX(0) } 20% { transform: translateX(-10px) } 40% { transform: translateX(9px) } 60% { transform: translateX(-6px) } 80% { transform: translateX(3px) } 100% { transform: none } }
.djm-rebote { animation: djm-rebote .45s ease-out; }
.djm-reproductor:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }
.djm-discos { flex: 1.35 1 0; min-height: 0; display: grid; gap: .5rem; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(0, 1fr); list-style: none; margin: 0; padding: 0; }
.djm-discos.djm-n3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.djm-discos > li { min-height: 0; min-width: 0; --k: #f59e0b; }
.djm-discos > li:nth-child(4n+2) { --k: #22c55e; } .djm-discos > li:nth-child(4n+3) { --k: #38bdf8; } .djm-discos > li:nth-child(4n+4) { --k: #f472b6; }
.djm-carta { width: 100%; height: 100%; min-height: 3.5rem; padding: .35rem; border-radius: 1.1rem; text-align: center; outline-offset: 2px; background: color-mix(in srgb, var(--k) 16%, #2c2b7a); border: 2px solid color-mix(in srgb, var(--k) 65%, transparent); transition: transform .12s, background-color .15s; -webkit-touch-callout: none; }
.djm-carta:not(:disabled):hover { transform: translateY(-2px); }
.djm-carta:not(:disabled):active { transform: scale(.98); }
.djm-carta:focus-visible { outline: 3px solid #fff; }
.djm-carta[aria-pressed="true"] { background: color-mix(in srgb, var(--k) 40%, #2c2b7a); border-color: #fff; box-shadow: 0 0 0 3px #ffffff80; }
.djm-carta.djm-revelar { background: #15803d; border-color: #86efac; box-shadow: 0 0 0 3px #86efac80; }
.djm-carta-in { display: flex; flex-direction: column; gap: .25rem; width: 100%; height: 100%; }
.djm-arte-caja { flex: 1; min-height: 0; container-type: size; display: grid; place-items: center; }
.djm-arte { position: relative; display: block; width: min(100cqw, 100cqh); height: min(100cqw, 100cqh); overflow: hidden; border-radius: .9rem; transition: opacity .2s; }
.djm-nombre { flex: none; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; font-weight: 800; line-height: 1.15; color: #f8fafc; font-size: clamp(.875rem, 2.4vmin, 1.1rem); min-height: 1.15em; }
@media (orientation: landscape) and (min-width: 40rem) {
  .djm-app { flex-direction: row; }
  .djm-izq { flex: 1.15 1 0; min-width: 0; }
  .djm-discos { flex: 1 1 0; min-width: 0; }
  .djm-discos.djm-n3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .djm-discos.djm-n3 > li:last-child { grid-column: 1 / -1; }
}
@media (max-height: 520px) {
  .tarjeta.djm-tema, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.djm-tema { padding: .35rem; }
  .djm-app { padding: .35rem; gap: .35rem; }
  .djm-izq { gap: .35rem; }
  .djm-nombre { font-size: .875rem; -webkit-line-clamp: 1; }
}
@media (max-width: 640px) { .tarjeta.djm-tema, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.djm-tema { padding: .4rem; } }
@media (prefers-reduced-motion: reduce) {
  .djm-girar, .djm-rebote, .djm-eq-ok .djm-barra, .djm-eq-mal .djm-barra, .djm-ondas i, .djm-limpia .djm-tocadiscos, .djm-rasga, .djm-rasga .djm-brazo, .djm-aviso, .djm-discos > li { animation: none !important; }
  .djm-brazo { transition: none; }
  .djm-encima { transform: none; }
}
`;
