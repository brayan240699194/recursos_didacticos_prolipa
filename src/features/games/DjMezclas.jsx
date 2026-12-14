import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Disc3, Hand, Keyboard, Pause, Play, Volume2, VolumeX, X, Zap } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import {
  caratula,
  formatoTiempo,
  inicial,
  midiAFrecuencia,
  normalizarRondas,
  pasoPista,
  pistaRonda,
  pistaVisible,
  puntosAcierto,
  segundosValidos,
  separarEmoji,
  siguienteRacha,
  teclaAOpcion,
  tiempoMedio,
  zonaSoltar,
} from '../../dominio/juegos/djLogica.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// DJ de mezclas
// Una app de música inventada («Ondita») reproduce una pista sintetizada que suena DISTORSIONADA
// (filtro paso bajo muy cerrado + vaivén de afinación + siseo). Abajo hay 2-4 carátulas con las
// opciones: el estudiante ARRASTRA la correcta al reproductor (dedo o ratón) y la música se limpia.
//  · Alternativas: tocar una carátula y luego el reproductor (o tocarla dos veces), teclas 1-4 / A-D + Enter.
//  · Carátula incorrecta: scratch, rebota y se tacha, una vida menos; se puede reintentar con las demás.
//  · Tiempo suave por ronda (constante, 20 s por defecto): es la barra de progreso de la «canción».
//    Decisión: SOLO da bonus por rapidez (nunca quita vidas) para no agobiar a quien lee despacio; la
//    música sigue en bucle hasta resolver.
//  · Puntos: 100 a la primera (50 tras fallar) + hasta 50 por rapidez + racha (+10 por ronda seguida).
//
// { tipo: "dj-mezclas", titulo?, instruccion?, segundos? (8-60, por defecto 20), nombreApp? ("Ondita"),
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
function LogoApp({ nombre }) {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <defs>
          <linearGradient id="djm-logo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#a78bfa" />
            <stop offset="1" stopColor="#fb923c" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="10" fill="url(#djm-logo)" />
        <path d="M6 18c2.5 0 2.5-6 5-6s2.5 9 5 9 2.5-12 5-12 2.5 9 5 9" fill="none" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="text-lg font-black tracking-tight text-[#ffffff]">{nombre}</span>
    </span>
  );
}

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

/** Carátula cuadrada generada: degradado + motivo + emoji (o inicial). */
function Arte({ id, colores, motivo, emoji, texto, className = '', fuente }) {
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
      <span
        className="absolute inset-0 flex items-center justify-center font-black text-[#ffffff]"
        style={{ fontSize: fuente || (emoji ? 'clamp(1.8rem, 9vw, 3.2rem)' : 'clamp(1.6rem, 8vw, 2.8rem)'), textShadow: '0 2px 10px #00000066' }}
        aria-hidden="true"
      >
        {emoji || inicial(texto)}
      </span>
    </span>
  );
}

export default function DjMezclas({ actividad, onComplete }) {
  const rondas = useMemo(() => normalizarRondas(actividad), [actividad]);
  const limite = segundosValidos(actividad.segundos);
  const nombreApp = (typeof actividad.nombreApp === 'string' && actividad.nombreApp.trim()) || 'Ondita';

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [pausado, setPausado] = useState(false);
  const [i, setI] = useState(0);
  const [orden, setOrden] = useState([]); // orden[k] = índice de la opción en la posición k
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [tiempos, setTiempos] = useState([]);
  const [descartadas, setDescartadas] = useState([]); // posiciones falladas en la ronda
  const [seleccion, setSeleccion] = useState(null); // posición elegida (toque/teclado)
  const [estado, setEstado] = useState('sonando'); // sonando | ok | sinVidas
  const [colocada, setColocada] = useState(null); // posición en el reproductor (acierto)
  const [rebote, setRebote] = useState(null); // { k, id }
  const [arrastrando, setArrastrando] = useState(null);
  const [cerca, setCerca] = useState('lejos');
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [ganado, setGanado] = useState(null); // { id, texto }
  const [confeti, setConfeti] = useState(0);
  const [musica, setMusica] = useState(true);
  const [segundos, setSegundos] = useState(0);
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
  const reloj = useRef({ inicio: 0, pausa: 0, desde: null, final: null });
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

  // ---------- Reloj de la ronda (se congela en pausa y al resolver) ----------
  const transcurrido = () => {
    const r = reloj.current;
    if (r.final != null) return r.final;
    const ahora = r.desde ?? performance.now();
    return Math.max(0, (ahora - r.inicio - r.pausa) / 1000);
  };

  useEffect(() => {
    if (fase !== 'juego' || pausado || estado !== 'sonando') return undefined;
    const id = setInterval(() => setSegundos(transcurrido()), 250);
    return () => clearInterval(id);
  }, [fase, pausado, estado, i, partida]);

  // ---------- Rondas ----------
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    resueltaRef.current = false;
    falloRonda.current = false;
    reloj.current = { inicio: performance.now(), pausa: 0, desde: null, final: null };
    setI(indice);
    setOrden(mezclar(r.opciones.map((_, k) => k)));
    setDescartadas([]);
    setSeleccion(null);
    setColocada(null);
    setRebote(null);
    setEstado('sonando');
    setSegundos(0);
    setAviso(null);
    setGanado(null);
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
      const seg = transcurrido();
      reloj.current.final = seg;
      setSegundos(seg);
      const conFallos = falloRonda.current;
      const nuevaRacha = siguienteRacha(racha, conFallos);
      const p = puntosAcierto({ segundos: seg, limite, racha: nuevaRacha, conFallos });
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((x) => x + p.total);
      setAciertos((a) => a + 1);
      setTiempos((t) => [...t, seg]);
      setColocada(k);
      setEstado('ok');
      setConfeti((c) => c + 1);
      fijarDistorsion(motor.current, false);
      sonar('correcto');
      vibrar([25, 20, 45]);
      setGanado({ id, texto: '¡Bien!' });
      setAviso({ tipo: 'ok', texto: ronda.explicacion || '¡Respuesta correcta!' });
      esperar(() => siguiente.current(vidas), ronda.explicacion ? ESPERA_EXPLICACION : ESPERA_ACIERTO);
    } else {
      falloRonda.current = true;
      const v = vidas - 1;
      setVidas(v);
      setRacha(0);
      setFallos((f) => f + 1);
      setDescartadas((d) => [...d, k]);
      setRebote({ k, id });
      if (!rasguno(motor.current)) sonar('incorrecto');
      vibrar([90, 50, 90]);
      const { texto } = separarEmoji(ronda.opciones[orden[k]]);
      if (v <= 0) {
        resueltaRef.current = true;
        reloj.current.final = transcurrido();
        setEstado('sinVidas');
        setAviso({ tipo: 'mal', texto: `¡Sin vidas! Era «${separarEmoji(ronda.opciones[ronda.correcta]).texto}».` });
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
    setAviso({ tipo: 'info', texto: tactil ? 'Ahora toca el reproductor (o arrástrala).' : 'Pulsa Enter o haz clic en el reproductor.' });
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
      a.el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.06) rotate(${sinMov ? 0 : Math.max(-8, Math.min(8, dx * 0.04))}deg)`;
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
    const r = reloj.current;
    if (valor) {
      r.desde = performance.now();
      detenerSecuenciador(m);
      try {
        m?.ctx?.suspend?.();
      } catch {
        /* sin audio */
      }
    } else {
      if (r.desde != null) r.pausa += performance.now() - r.desde;
      r.desde = null;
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
    setPausado(false);
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setTiempos([]);
    setConfeti(0);
    setPartida((p) => p + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Disc3}
        titulo={actividad.titulo || 'DJ de mezclas'}
        instruccion={actividad.instruccion || 'La música suena rara. Arrastra al reproductor la carátula con la respuesta correcta y arregla la mezcla.'}
        color="linear-gradient(135deg,#7c3aed,#f97316)"
        reglas={['3 vidas', tactil ? 'Arrastra o toca dos veces' : 'Arrastra o usa 1-4 + Enter', `Bonus en ${limite} s`, 'Sube la racha']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se rayó el disco!' : `¡Fiesta completa!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha}.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { puntos, mejorRacha, fallos, tiempoMedio: tiempoMedio(tiempos), sinVidas: vidas <= 0, segundosBonus: limite },
          })
        }
      />
    );

  const pista = pistaVisible(i);
  const limpia = estado === 'ok';
  const progreso = Math.min(1, segundos / limite);
  const conBonus = segundos < limite;
  const datosCarta = (k) => {
    const op = ronda.opciones[orden[k]] ?? '';
    return { ...separarEmoji(op), ...caratula(i, k) };
  };
  const cartaColocada = colocada != null ? datosCarta(colocada) : null;
  const zonaActiva = arrastrando != null || seleccion != null;
  const columnas = n === 4 ? 'grid-cols-2 sm:grid-cols-4 djm-cuatro' : n === 3 ? 'grid-cols-3' : 'grid-cols-2';
  const girando = !sinMov; // en pausa se congela con animation-play-state

  return (
    <div className="tarjeta djm-tema overflow-hidden" key={partida}>
      <style>{ESTILOS}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`${i + 1}/${rondas.length}`} />

      {/* La «app» de música: oscura en ambos temas */}
      <div className={`djm-app relative rounded-3xl p-3 text-[#f8fafc] select-none sm:p-4 ${pausado ? 'djm-pausa' : ''}`}>
        {/* Cabecera */}
        <div className="mb-3 flex items-center gap-2">
          <LogoApp nombre={nombreApp} />
          <span className="hidden rounded-full bg-[#ffffff1a] px-2.5 py-1 text-xs font-extrabold text-[#e9d5ff] sm:inline">Mezcla en vivo</span>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => setMusica((v) => !v)}
            className="flex size-12 items-center justify-center rounded-2xl bg-[#ffffff1a] text-[#ffffff] transition hover:bg-[#ffffff2e]"
            aria-label={musica ? 'Silenciar música' : 'Activar música'}
            aria-pressed={!musica}
          >
            {musica ? <Volume2 className="size-6" aria-hidden="true" /> : <VolumeX className="size-6" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => pausar(!pausado)}
            className="flex size-12 items-center justify-center rounded-2xl bg-[#ffffff1a] text-[#ffffff] transition hover:bg-[#ffffff2e]"
            aria-label={pausado ? 'Reanudar' : 'Pausar'}
          >
            {pausado ? <Play className="size-6 fill-current" aria-hidden="true" /> : <Pause className="size-6 fill-current" aria-hidden="true" />}
          </button>
        </div>

        <div className="djm-principal">
        {/* Pregunta */}
        <div className="mb-3 flex items-start gap-2">
          <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" className="size-12!" />
          <h2 className="flex-1 pt-1 text-lg leading-snug font-black text-[#ffffff] sm:text-2xl">{ronda.pregunta}</h2>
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
          className={`djm-reproductor relative flex w-full items-center gap-3 overflow-hidden rounded-3xl border-2 p-3 text-left transition sm:gap-5 sm:p-4 ${
            limpia ? 'border-[#fbbf24] djm-limpia' : cerca === 'dentro' ? 'border-[#f0abfc] djm-encima' : zonaActiva ? 'border-dashed border-[#c4b5fd] djm-espera' : 'border-[#ffffff1f]'
          }`}
        >
          {limpia && !sinMov && <span className="djm-luces pointer-events-none absolute inset-0" aria-hidden="true" />}

          {/* Tocadiscos */}
          <span className="relative block size-28 shrink-0 sm:size-40">
            <span className={`djm-vinilo absolute inset-0 rounded-full ${girando ? (limpia ? 'djm-girar' : 'djm-girar djm-tambalear') : ''}`}>
              <span className="absolute inset-[30%] overflow-hidden rounded-full ring-2 ring-[#00000066]">
                {cartaColocada ? (
                  <Arte id={`djm-v-${i}`} colores={cartaColocada.colores} motivo={cartaColocada.motivo} emoji={cartaColocada.emoji} texto={cartaColocada.texto} className="size-full" fuente="clamp(1.1rem, 5vw, 1.7rem)" />
                ) : (
                  <span className="flex size-full items-center justify-center bg-[linear-gradient(135deg,#7c3aed,#f97316)] text-xl font-black text-[#ffffff]">?</span>
                )}
              </span>
              <span className="absolute top-1/2 left-1/2 size-2 -translate-1/2 rounded-full bg-[#0b0a1a]" />
            </span>
            {/* Brazo */}
            <svg viewBox="0 0 40 80" className={`djm-brazo absolute -top-1 -right-2 h-[70%] ${limpia ? 'djm-brazo-on' : ''}`} aria-hidden="true">
              <circle cx="30" cy="8" r="6" fill="#cbd5e1" />
              <path d="M30 8 L30 56 L18 72" stroke="#e2e8f0" strokeWidth="4" fill="none" strokeLinecap="round" />
              <rect x="12" y="68" width="10" height="8" rx="2" fill="#f472b6" />
            </svg>
          </span>

          {/* Información de la pista */}
          <span className="relative flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-[11px] font-extrabold tracking-wider text-[#d8b4fe] uppercase">{limpia ? 'Sonando limpio' : 'Señal con ruido'}</span>
            <span className="truncate text-base leading-tight font-black text-[#ffffff] sm:text-xl">{pista.titulo}</span>
            <span className="truncate text-xs font-bold text-[#cbd5e1] sm:text-sm">{pista.artista}</span>
            {/* Ecualizador */}
            <span className={`flex h-7 items-end gap-[3px] ${limpia ? 'djm-eq-ok' : 'djm-eq-mal'}`} aria-hidden="true">
              {Array.from({ length: 12 }, (_, b) => (
                <span key={b} className="djm-barra w-full rounded-t-sm" style={{ animationDelay: `${-((b * 137) % 600) / 1000}s`, height: `${30 + ((b * 53) % 60)}%` }} />
              ))}
            </span>
            {/* Barra de progreso = tiempo de bonus */}
            <span className="block h-1.5 overflow-hidden rounded-full bg-[#ffffff26]">
              <span className="block h-full rounded-full bg-[linear-gradient(90deg,#a78bfa,#f472b6,#fbbf24)] transition-[width] duration-200 ease-linear" style={{ width: `${progreso * 100}%` }} />
            </span>
            <span className="flex items-center justify-between text-[11px] font-bold text-[#cbd5e1] tabular-nums">
              <span>{formatoTiempo(Math.min(segundos, limite))}</span>
              {estado === 'sonando' && (
                <span className={`flex items-center gap-0.5 ${conBonus ? 'text-[#fde68a]' : 'text-[#cbd5e1]'}`}>
                  <Zap className="size-3" aria-hidden="true" /> {conBonus ? 'bonus' : 'sin bonus'}
                </span>
              )}
              <span>{formatoTiempo(limite)}</span>
            </span>
          </span>

          {/* Indicaciones sobre el reproductor */}
          {zonaActiva && !limpia && (
            <span className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-xs font-black text-[#f5d0fe]" aria-hidden="true">
              {cerca === 'dentro' ? '¡Suelta!' : arrastrando != null ? 'Suelta aquí' : 'Toca aquí para mezclar'}
            </span>
          )}
          {limpia && ganado && (
            <span key={ganado.id} className="djm-ganado pointer-events-none absolute top-2 right-3 text-right" aria-hidden="true">
              <span className="block text-2xl font-black text-[#fde047]" style={{ textShadow: '0 2px 10px #000000aa' }}>
                {ganado.texto}
              </span>
              {ganado.extras && <span className="block text-[11px] font-extrabold text-[#fef3c7]">{ganado.extras}</span>}
            </span>
          )}
        </button>

        {/* Mensaje grande al acertar */}
        {limpia && (
          <p className="djm-titular mt-3 text-center text-2xl font-black text-[#fde047]" style={{ textShadow: '0 0 18px #f472b688' }}>
            ¡Mezcla perfecta!
          </p>
        )}

        </div>

        <div className="djm-discos">
        {/* Carátulas */}
        <p className="mt-4 mb-2 text-xs font-extrabold tracking-wider text-[#d8b4fe] uppercase">Elige el disco</p>
        <ul className={`grid gap-2.5 sm:gap-3 ${columnas}`} aria-label="Carátulas con las opciones">
          {Array.from({ length: n }, (_, k) => {
            const c = datosCarta(k);
            const fuera = descartadas.includes(k);
            const enVinilo = colocada === k;
            const revelar = estado === 'sinVidas' && orden[k] === ronda.correcta;
            const elegida = seleccion === k;
            const bloqueada = fuera || estado !== 'sonando';
            return (
              <li key={`${i}-${k}`} className="flex justify-center">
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
                  className={`djm-carta relative w-full max-w-[150px] rounded-2xl p-1.5 text-center outline-offset-2 ${bloqueada ? '' : 'cursor-grab touch-none active:cursor-grabbing'} [&_*]:pointer-events-none ${
                    elegida ? 'bg-[#ffffff2e] ring-3 ring-[#f0abfc]' : 'bg-[#ffffff12]'
                  } ${revelar ? 'djm-revelar ring-3 ring-[#fde047]' : ''} ${arrastrando === k ? 'shadow-2xl' : ''}`}
                >
                  <span key={rebote?.k === k ? rebote.id : 0} className={`block ${rebote?.k === k ? 'djm-rebote' : ''}`}>
                    <span className={`relative block overflow-hidden rounded-xl shadow-lg transition ${fuera ? 'opacity-35 grayscale' : ''} ${enVinilo ? 'opacity-40' : ''}`}>
                      <Arte id={`djm-c-${i}-${k}`} colores={c.colores} motivo={c.motivo} emoji={c.emoji} texto={c.texto} />
                      <span className="absolute top-1 left-1 flex size-6 items-center justify-center rounded-lg bg-[#0b0a1acc] text-xs font-black text-[#ffffff]" aria-hidden="true">
                        {tactil ? LETRAS[k] : k + 1}
                      </span>
                      {fuera && (
                        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                          <X className="size-12 text-[#fecdd3]" strokeWidth={3} />
                        </span>
                      )}
                      {enVinilo && (
                        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                          <Check className="size-12 text-[#fef08a]" strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <span className="mt-1.5 line-clamp-2 block min-h-[2.5em] text-sm leading-tight font-extrabold break-words text-[#f8fafc] sm:text-base">{c.texto}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs font-bold text-[#cbd5e1]">
          {tactil ? <Hand className="size-4" aria-hidden="true" /> : <Keyboard className="size-4" aria-hidden="true" />}
          {tactil ? 'Arrastra el disco al reproductor o tócalo dos veces' : `Arrastra el disco · o teclas 1-${n} / A-${LETRAS[n - 1]} + Enter · Esc para pausar`}
        </p>
        </div>

        {/* Pausa */}
        {pausado && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 rounded-3xl bg-[#0b0a1ae6] text-center">
            <p className="text-3xl font-black text-[#ffffff]">En pausa</p>
            <Boton tamano="lg" onClick={() => pausar(false)} autoFocus>
              <Play className="size-5 fill-current" aria-hidden="true" /> Seguir
            </Boton>
          </div>
        )}
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`mt-3 min-h-7 text-center text-base font-black sm:text-lg ${aviso?.tipo === 'ok' ? 'text-emerald-700' : aviso?.tipo === 'mal' ? 'text-rose-700' : 'text-suave'}`}
      >
        {aviso?.texto || (pausado ? 'Juego en pausa.' : 'La música suena rara… ¿qué disco la arregla?')}
      </p>

      <style>{`
        .djm-app { background: radial-gradient(120% 80% at 0% 0%, #3b1d6e 0%, transparent 60%), radial-gradient(90% 70% at 100% 100%, #5b1a3f 0%, transparent 60%), #120d26; }
        .djm-reproductor { background: linear-gradient(135deg, #ffffff14, #ffffff06); }
        .djm-espera { box-shadow: 0 0 0 4px #c4b5fd22; }
        .djm-encima { box-shadow: 0 0 0 6px #f0abfc55, 0 0 30px #f0abfc66; transform: scale(1.02); }
        .djm-limpia { box-shadow: 0 0 0 4px #fbbf2433, 0 0 36px #f472b655; }
        .djm-vinilo {
          background: radial-gradient(circle, transparent 29%, #000 30%, #000 31%, transparent 31%),
            repeating-radial-gradient(circle, #16131f 0 2px, #26222f 2px 3px);
          box-shadow: 0 8px 24px #00000080, inset 0 0 0 3px #ffffff10;
        }
        .djm-vinilo::after { content: ''; position: absolute; inset: 0; border-radius: 9999px; background: conic-gradient(from 30deg, transparent 0 12%, #ffffff1c 16%, transparent 22% 62%, #ffffff14 66%, transparent 72%); }
        @keyframes djm-girar { to { transform: rotate(360deg) } }
        .djm-girar { animation: djm-girar 2.2s linear infinite; }
        @keyframes djm-tambalear { 0%,100% { transform: rotate(0deg) } 25% { transform: rotate(80deg) } 50% { transform: rotate(150deg) } 75% { transform: rotate(290deg) } }
        .djm-tambalear { animation: djm-tambalear 2.8s cubic-bezier(.6,0,.4,1) infinite; }
        .djm-brazo { transform-origin: 75% 10%; transform: rotate(-22deg); transition: transform .5s ease; }
        .djm-brazo-on { transform: rotate(0deg); }
        .djm-barra { background: linear-gradient(0deg, #a78bfa, #f472b6); }
        .djm-eq-ok .djm-barra { background: linear-gradient(0deg, #f472b6, #fbbf24); animation: djm-eq .55s ease-in-out infinite alternate; }
        .djm-eq-mal .djm-barra { background: linear-gradient(0deg, #6b5b95, #a78bfa); opacity: .8; animation: djm-eq-mal 1.3s steps(4) infinite; }
        @keyframes djm-eq { from { transform: scaleY(.25) } to { transform: scaleY(1) } }
        @keyframes djm-eq-mal { 0% { transform: scaleY(.15) } 30% { transform: scaleY(.6) } 55% { transform: scaleY(.1) } 80% { transform: scaleY(.35) } 100% { transform: scaleY(.15) } }
        .djm-barra { transform-origin: bottom; }
        .djm-pausa .djm-girar, .djm-pausa .djm-barra, .djm-pausa .djm-luces { animation-play-state: paused; }
        @keyframes djm-luces { 0% { opacity: .2; background-position: 0% 50% } 50% { opacity: .55 } 100% { opacity: .2; background-position: 100% 50% } }
        .djm-luces { background: linear-gradient(110deg, #f472b633, transparent 30%, #fbbf2433 50%, transparent 70%, #a78bfa33); background-size: 220% 100%; animation: djm-luces 1.1s ease-in-out infinite alternate; }
        @keyframes djm-rebote { 0% { transform: translateX(0) } 20% { transform: translateX(-10px) rotate(-4deg) } 40% { transform: translateX(9px) rotate(3deg) } 60% { transform: translateX(-6px) } 80% { transform: translateX(3px) } 100% { transform: none } }
        .djm-rebote { animation: djm-rebote .45s ease-out; }
        @keyframes djm-titular { from { transform: scale(.6); opacity: 0 } 60% { transform: scale(1.12); opacity: 1 } to { transform: scale(1) } }
        .djm-titular { animation: djm-titular .45s ease-out; }
        @keyframes djm-ganado { from { transform: translateY(10px); opacity: 0 } 25% { transform: translateY(0); opacity: 1 } to { opacity: 1 } }
        .djm-ganado { animation: djm-ganado 1s ease-out forwards; }
        .djm-carta { transition: background-color .15s ease, box-shadow .15s ease; -webkit-touch-callout: none; }
        .djm-carta:focus-visible { outline: 3px solid #f0abfc; }
        .djm-reproductor:focus-visible { outline: 3px solid #f0abfc; outline-offset: 3px; }
        /* Pantallas horizontales: reproductor a la izquierda y discos a la derecha (sin scroll). */
        @media (orientation: landscape) and (min-width: 56rem) {
          .djm-app { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); column-gap: 1.5rem; align-items: center; }
          .djm-app > :first-child { grid-column: 1 / -1; }
          .djm-discos > p:first-child { margin-top: 0; }
          .djm-discos .djm-cuatro { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .djm-discos .djm-carta { max-width: 130px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .djm-girar, .djm-tambalear, .djm-luces, .djm-rebote, .djm-titular, .djm-ganado, .djm-eq-ok .djm-barra, .djm-eq-mal .djm-barra { animation: none !important; }
          .djm-encima { transform: none; }
          .djm-brazo { transition: none; }
        }
      `}</style>
    </div>
  );
}

// Tema infantil (naranja): tarjeta con degradado cálido, la «app» de música en colores vivos con borde y sombra sólida,
// y discos con borde de color que se hunden al tocarlos.
const ESTILOS = `
.tarjeta.djm-tema { background: linear-gradient(160deg, #ffedd5 0%, #fdf4ff 55%, #fef9c3 100%); border: 2px solid #fed7aa; }
:root.oscuro .tarjeta.djm-tema { background: linear-gradient(160deg, #2a1d14 0%, #221a2e 60%, #2a2418 100%); border-color: #9a3412; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.djm-tema { background: linear-gradient(160deg, #ffedd5 0%, #fdf4ff 55%, #fef9c3 100%) !important; border: 2px solid #fed7aa !important; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.djm-tema { background: linear-gradient(160deg, #2a1d14 0%, #221a2e 60%, #2a2418 100%) !important; border-color: #9a3412 !important; }
.djm-tema .djm-app { background: radial-gradient(120% 90% at 0% 0%, #7c3aed 0%, transparent 60%), radial-gradient(90% 80% at 100% 100%, #db2777 0%, transparent 65%), #4c1d95; border: 2px solid #fb923c; box-shadow: 0 11px 24px -9px #c2410c; }
:root.oscuro .djm-tema .djm-app { border-color: #c2410c; box-shadow: 0 11px 24px -9px #7c2d12; }
.djm-tema .djm-reproductor { background: #ffffff1f; border-width: 2px; box-shadow: 0 9px 20px -7px #2e1065; }
.djm-tema .djm-carta { --k: #f97316; background: color-mix(in srgb, var(--k) 30%, #2e1065); border: 2px solid var(--k); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 60%, #000); transition: transform .08s, box-shadow .08s; }
.djm-tema li:nth-child(4n+2) .djm-carta { --k: #22c55e; } .djm-tema li:nth-child(4n+3) .djm-carta { --k: #38bdf8; } .djm-tema li:nth-child(4n+4) .djm-carta { --k: #facc15; }
.djm-tema .djm-carta:active { transform: translateY(4px); box-shadow: none; }
.djm-tema .djm-carta[aria-pressed="true"] { background: color-mix(in srgb, var(--k) 55%, #2e1065); box-shadow: 0 0 0 4px #fde047, 0 8px 18px -6px color-mix(in srgb, var(--k) 60%, #000); }
.djm-tema .djm-carta.djm-revelar { background: #22c55e; border-color: #15803d; box-shadow: 0 0 0 4px #fde047, 0 8px 18px -6px #15803d; }
.djm-tema .djm-titular { color: #fde047; }
@media (max-width: 640px) { .tarjeta.djm-tema { padding: .5rem; border-width: 2px; } .djm-tema .djm-app { border-width: 2px; } }
`;
