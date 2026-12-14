import { useCallback, useEffect, useRef, useState } from 'react';
import { useGesture } from '@use-gesture/react';
import { ChevronLeft, ChevronRight, Flame, Hand, Keyboard, Radio } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { DIAL, anguloDesde, deltaAngulo, frecuenciaDe, girarDial, posicionesEmisoras, senal, volumenRuido } from '../../dominio/juegos/dial.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Sintoniza la radio (dial, 1.º de Básica)
// Cada opción es una «emisora» escondida en el dial. El niño gira la perilla con el dedo (arrastre circular),
// con las flechas/rueda del ratón o con los botones ◀ ▶. Cerca de una emisora el ruido estático baja y la
// onda se vuelve limpia; sintonizada, la pantalla muestra su texto. «📻 ¡Sintonizar!» confirma la respuesta.
// Todas las emisoras suenan y se ven igual de limpias: la señal no delata la respuesta correcta.
//
// { tipo: "sintonizador", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["🐶 Perro", "🐱 Gato"], correcta: 0, explicacion? }] }

const VALOR_INICIAL = 0;
const PUNTOS_ONDA = 64;
const VEL_BOTON = 14; // unidades del dial por segundo con ◀ ▶ presionados
const MELODIA = [523, 659, 784, 659, 587, 698, 880, 698];
const TONO_EMISORA = [1, 1.122, 0.891, 1.26]; // cada emisora con su propia «canción» (según su lugar, no si es correcta)

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

const reducirMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Ruido estático real: buffer de ruido blanco en bucle → pasa banda → volumen. Debe crearse en un clic. */
function crearRadio() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  try {
    const ctx = new AC();
    const maestro = ctx.createGain();
    maestro.gain.value = 1;
    maestro.connect(ctx.destination);
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const datos = buffer.getChannelData(0);
    for (let k = 0; k < datos.length; k++) datos[k] = Math.random() * 2 - 1;
    const fuente = ctx.createBufferSource();
    fuente.buffer = buffer;
    fuente.loop = true;
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.frequency.value = 1700;
    filtro.Q.value = 0.6;
    const ruido = ctx.createGain();
    ruido.gain.value = 0.0001;
    fuente.connect(filtro).connect(ruido).connect(maestro);
    fuente.start();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return { ctx, maestro, fuente, ruido, siguienteNota: 0, nota: 0 };
  } catch {
    return null;
  }
}

/** Nota corta de la «canción» de la emisora (tono limpio, volumen según la claridad). */
function tocarNota(radio, frecuencia, cuando, volumen) {
  const { ctx, maestro } = radio;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(frecuencia, cuando);
  g.gain.setValueAtTime(0.0001, cuando);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volumen), cuando + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + 0.24);
  osc.connect(g).connect(maestro);
  osc.start(cuando);
  osc.stop(cuando + 0.3);
}

export default function Sintonizador({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [tactil] = useState(esTactil);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('jugar'); // jugar | pausa
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [posiciones, setPosiciones] = useState([]); // posiciones[k] = lugar de la emisora k en el dial
  const [orden, setOrden] = useState([]); // orden[k] = índice de la opción que transmite la emisora k
  const [probadas, setProbadas] = useState([]);
  const [sintonia, setSintonia] = useState(-1); // emisora sintonizada o -1
  const [celebra, setCelebra] = useState(false);
  const [confeti, setConfeti] = useState(0);

  const ronda = rondas[i];

  const valor = useRef(VALOR_INICIAL);
  const iman = useRef(null); // valor hacia el que se desliza la perilla al soltarla cerca de una emisora
  const arrastre = useRef(false); // true mientras el dedo gira la perilla (lo lee el bucle de animación)
  const finRueda = useRef(null);
  const direccion = useRef(0); // -1 | 0 | 1 con los botones ◀ ▶
  const sintoniaRef = useRef(-1);
  const estadoRef = useRef(estado);
  const posRef = useRef(posiciones);
  posRef.current = posiciones;
  const radio = useRef(null);
  const temporizadores = useRef([]);
  // Elementos que el bucle actualiza directamente
  const perilla = useRef(null);
  const slider = useRef(null);
  const aguja = useRef(null);
  const onda = useRef(null);
  const frecuencia = useRef(null);
  const brillo = useRef(null);

  const cambiarEstado = (e) => {
    estadoRef.current = e;
    setEstado(e);
  };
  const despues = (ms, fn) => {
    temporizadores.current.push(setTimeout(fn, ms));
  };

  // ---------- Audio ----------
  const apagarRadio = useCallback(() => {
    const r = radio.current;
    radio.current = null;
    if (!r) return;
    try {
      r.fuente.stop();
    } catch {
      /* ya detenida */
    }
    try {
      if (r.ctx.state !== 'closed') r.ctx.close();
    } catch {
      /* ya cerrado */
    }
  }, []);

  useEffect(
    () => () => {
      temporizadores.current.forEach(clearTimeout);
      apagarRadio();
    },
    [apagarRadio],
  );

  useEffect(() => {
    if (fase !== 'juego') {
      apagarRadio();
      return undefined;
    }
    // Pestaña oculta → silencio; al volver, sigue sonando.
    const visible = () => {
      const r = radio.current;
      if (!r) return;
      if (document.hidden) r.ctx.suspend?.().catch(() => {});
      else r.ctx.resume?.().catch(() => {});
    };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [fase, apagarRadio]);

  // ---------- Rondas ----------
  const prepararRonda = (k) => {
    const r = rondas[k];
    setI(k);
    setPosiciones(posicionesEmisoras(r.opciones.length));
    setOrden(mezclar(r.opciones.map((_, j) => j)));
    setProbadas([]);
    setCelebra(false);
    iman.current = null;
  };

  /** Si la perilla quedó cerca de una emisora, se desliza suave hasta su centro (ayuda motriz, igual para todas). */
  const imantar = () => {
    const s = senal(valor.current, posRef.current, { umbral: 0.05 });
    iman.current = s.claridad > 0.05 ? posRef.current[s.cercana] : null;
  };

  const mover = (unidades) => {
    iman.current = null;
    valor.current = girarDial(valor.current, unidades * DIAL.gradosPorUnidad);
  };

  const confirmar = useRef(() => {});
  confirmar.current = () => {
    const k = sintoniaRef.current;
    if (estadoRef.current !== 'jugar' || k < 0 || probadas.includes(k)) return;
    cambiarEstado('pausa');
    if (orden[k] === ronda.correcta) {
      vibrar([60, 40, 120]);
      sonar('victoria');
      const nuevaRacha = racha + 1;
      const ganados = 100 + Math.min(3, nuevaRacha - 1) * 25 + (probadas.length === 0 ? 25 : 0);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setCelebra(true);
      setConfeti((c) => c + 1);
      setAviso({ tipo: 'ok', texto: `¡Muy bien!${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      despues(ronda.explicacion ? 2800 : 2000, () => {
        setAviso(null);
        if (i + 1 >= rondas.length) return setFase('fin');
        prepararRonda(i + 1);
        cambiarEstado('jugar');
      });
    } else {
      vibrar([100, 50, 100]);
      sonar('incorrecto');
      setRacha(0);
      setFallos((f) => f + 1);
      setProbadas((p) => [...p, k]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? '¡Esa emisora no era! Gira y busca otra.' : '¡Se acabaron las vidas!' });
      despues(1300, () => {
        if (v <= 0) return setFase('fin');
        setAviso(null);
        cambiarEstado('jugar');
      });
    }
  };

  // ---------- Bucle: perilla → señal → dibujo y sonido ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const quieto = reducirMovimiento();
    let raf;
    let anterior = performance.now();
    let ultimoRuido = 0;
    let ruidoOnda = Array.from({ length: PUNTOS_ONDA }, () => Math.random() - 0.5);
    const cuadro = (t) => {
      const dt = Math.min(0.05, (t - anterior) / 1000);
      anterior = t;

      if (direccion.current) valor.current = girarDial(valor.current, direccion.current * VEL_BOTON * dt * DIAL.gradosPorUnidad);
      else if (!arrastre.current && iman.current != null) {
        valor.current += (iman.current - valor.current) * Math.min(1, dt * 9);
        if (Math.abs(iman.current - valor.current) < 0.02) {
          valor.current = iman.current;
          iman.current = null;
        }
      }
      const v = valor.current;
      const s = senal(v, posRef.current);
      const c = s.claridad;

      if (s.indice !== sintoniaRef.current) {
        sintoniaRef.current = s.indice;
        setSintonia(s.indice);
        if (s.indice >= 0) {
          vibrar(15);
          sonar('luz');
        }
      }

      // Dibujo directo
      const frec = frecuenciaDe(v);
      perilla.current?.setAttribute('transform', `rotate(${(v * DIAL.gradosPorUnidad).toFixed(1)})`);
      aguja.current?.setAttribute('transform', `translate(${(14 + (v / DIAL.max) * 272).toFixed(1)} 0)`);
      if (frecuencia.current) frecuencia.current.textContent = `${frec.toFixed(1)} FM`;
      if (brillo.current) brillo.current.style.opacity = (0.25 + c * 0.75).toFixed(2);
      if (slider.current) {
        slider.current.setAttribute('aria-valuenow', frec.toFixed(1));
        slider.current.setAttribute('aria-valuetext', `${frec.toFixed(1)} FM${s.indice >= 0 ? ', emisora sintonizada' : c > 0.05 ? ', se escucha algo cerca' : ', solo ruido'}`);
      }
      if (onda.current) {
        if (t - ultimoRuido > (quieto ? 280 : 45)) {
          ultimoRuido = t;
          ruidoOnda = ruidoOnda.map(() => Math.random() - 0.5);
        }
        const fase2 = quieto ? 0 : t * 0.006;
        let d = '';
        for (let k = 0; k < PUNTOS_ONDA; k++) {
          const x = (k / (PUNTOS_ONDA - 1)) * 300;
          const y = 50 + c * 26 * Math.sin((x / 300) * Math.PI * 6 + fase2) + (1 - c) * ruidoOnda[k] * 78;
          d += `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
        }
        onda.current.setAttribute('d', d);
      }

      // Sonido: estático según la distancia; melodía limpia al acercarse a una emisora
      const r = radio.current;
      if (r && r.ctx.state === 'running') {
        const ahora = r.ctx.currentTime;
        r.ruido.gain.setTargetAtTime(volumenRuido(c), ahora, 0.04);
        if (c > 0.45) {
          if (r.siguienteNota < ahora) r.siguienteNota = ahora + 0.02;
          if (r.siguienteNota - ahora < 0.08) {
            const base = TONO_EMISORA[s.cercana % TONO_EMISORA.length];
            tocarNota(r, MELODIA[r.nota % MELODIA.length] * base, r.siguienteNota, 0.05 * c);
            r.nota += 1;
            r.siguienteNota += 0.26;
          }
        } else r.nota = 0;
      }

      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase]);

  // ---------- Perilla: arrastre circular (dedo / ratón) y rueda del ratón con @use-gesture ----------
  // Se enlaza en modo `target` con oyentes nativos no pasivos: así la rueda puede cancelar el desplazamiento
  // de la página. El centro y el ángulo previo del giro viajan en `memo` (sin re-render por cuadro).
  useEffect(() => () => clearTimeout(finRueda.current), [fase]);
  useGesture(
    {
      onDrag: ({ first, last, xy: [x, y], event, memo }) => {
        const el = slider.current;
        if (first) {
          if (!el) return undefined;
          event.preventDefault();
          el.focus({ preventScroll: true });
          const caja = el.getBoundingClientRect();
          const cx = caja.left + caja.width / 2;
          const cy = caja.top + caja.height / 2;
          arrastre.current = true;
          iman.current = null;
          return { cx, cy, angulo: anguloDesde(0, 0, x - cx, y - cy) };
        }
        if (!memo || !arrastre.current) return memo;
        if (last) {
          arrastre.current = false;
          imantar();
          return memo;
        }
        const dx = x - memo.cx;
        const dy = y - memo.cy;
        if (Math.hypot(dx, dy) < 14) return memo; // junto al centro el ángulo es inestable
        const angulo = anguloDesde(0, 0, dx, dy);
        // Delta corto (sin saltos al cruzar ±180°) y limitado por evento
        const d = Math.max(-60, Math.min(60, deltaAngulo(memo.angulo, angulo)));
        valor.current = girarDial(valor.current, d);
        return { ...memo, angulo };
      },
      onWheel: ({ event, last }) => {
        if (last || !event) return; // el cierre del gesto llega sin evento nuevo
        event.preventDefault();
        const paso = Math.max(-3, Math.min(3, -event.deltaY / 60));
        mover(paso);
        clearTimeout(finRueda.current);
        finRueda.current = setTimeout(imantar, 180);
      },
    },
    {
      target: slider,
      enabled: fase === 'juego',
      eventOptions: { passive: false },
      drag: { pointer: { capture: true, keys: false } }, // el teclado lo maneja `teclas`
    },
  );

  const teclas = (e) => {
    const pasos = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };
    if (e.key in pasos) {
      e.preventDefault();
      mover(pasos[e.key] * (e.shiftKey ? 5 : 1));
      imantar();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      iman.current = null;
      valor.current = e.key === 'Home' ? DIAL.min : DIAL.max;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      confirmar.current();
    }
  };

  // Botones ◀ ▶ (mantener presionado = girar)
  const flechaInicio = (dir) => (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    iman.current = null;
    direccion.current = dir;
  };
  const flechaFin = () => {
    if (!direccion.current) return;
    direccion.current = 0;
    imantar();
  };

  const reiniciarPartida = () => {
    temporizadores.current.forEach(clearTimeout);
    temporizadores.current = [];
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setAviso(null);
    valor.current = VALOR_INICIAL;
    iman.current = null;
    sintoniaRef.current = -1;
    setSintonia(-1);
    cambiarEstado('jugar');
    prepararRonda(0);
  };

  const empezar = () => {
    apagarRadio();
    radio.current = crearRadio(); // dentro del clic: el audio arranca desbloqueado (iOS)
    reiniciarPartida();
    setFase('juego');
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Radio}
        titulo={actividad.titulo || 'Sintoniza la radio'}
        instruccion={actividad.instruccion || 'Gira la perilla para buscar las emisoras. Cuando escuches la respuesta correcta, toca ¡Sintonizar!'}
        color="#b45309"
        reglas={['3 vidas', 'Gira la perilla', 'Escucha cuando el ruido baja']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Sintonizaste ${aciertos} ${aciertos === 1 ? 'emisora correcta' : 'emisoras correctas'}!`}
        onRepetir={empezar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, fallos } })}
      />
    );

  const textoEmisora = sintonia >= 0 ? ronda.opciones[orden[sintonia]] : null;
  const yaProbada = sintonia >= 0 && probadas.includes(sintonia);
  const puedeConfirmar = estado === 'jugar' && sintonia >= 0 && !yaProbada;

  return (
    <div className="tarjeta overflow-hidden inf-radio">
      <style>{ESTILOS_INFANTIL}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="inf-cinta mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        {tactil ? (
          <span className="chip bg-amber-100 text-amber-800">
            <Hand className="size-4" aria-hidden="true" /> Gira la perilla con el dedo
          </span>
        ) : (
          <span className="chip bg-amber-100 text-amber-800">
            <Keyboard className="size-4" aria-hidden="true" /> Arrastra en círculo · flechas ← → · rueda del ratón · Enter
          </span>
        )}
        <span className="chip bg-slate-100 text-suave">📻 {ronda.opciones.length} emisoras escondidas</span>
      </div>

      {/* Radio retro */}
      <div className="escenario [--ratio:0.62] [@media(orientation:landscape)_and_(max-height:820px)]:[--ratio:0.78] [--reservado:16rem] [--max:28rem] rounded-[2rem] bg-linear-to-b from-[#c2410c] to-[#7c2d12] p-3 shadow-lg ring-4 ring-[#431407]/30 sm:p-4">
        {/* Asa y parlante decorativo */}
        <div className="mb-2 flex items-center justify-between px-2" aria-hidden="true">
          <div className="grid grid-cols-6 gap-1">
            {Array.from({ length: 12 }, (_, k) => (
              <span key={k} className="size-1.5 rounded-full bg-[#431407]/60" />
            ))}
          </div>
          <span className="text-xs font-black tracking-[0.25em] text-[#fed7aa]">RADIO SABER</span>
        </div>

        {/* Pantalla */}
        <div className="relative h-36 overflow-hidden rounded-2xl bg-[#052e16] ring-4 ring-[#1c1917] sm:h-40 [@media(orientation:landscape)_and_(max-height:820px)]:h-28">
          <div ref={brillo} className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,#22c55e55,transparent_70%)] opacity-25" aria-hidden="true" />
          <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <path d="M0 50 H300" stroke="#166534" strokeWidth="1" />
            <path ref={onda} d="M0 50 H300" fill="none" stroke="#4ade80" strokeWidth="2.2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity=".75" />
          </svg>
          <span ref={frecuencia} className="absolute top-2 left-3 font-mono text-sm font-black text-[#86efac] tabular-nums" aria-hidden="true">
            88.0 FM
          </span>
          {sintonia >= 0 && (
            <span className="absolute top-2 right-3 rounded-full bg-[#22c55e] px-2 py-0.5 text-[11px] font-black text-[#052e16]" aria-hidden="true">
              ● EN EL AIRE
            </span>
          )}
          <div className="absolute inset-0 flex items-center justify-center px-4 pt-5 text-center">
            {textoEmisora ? (
              <span
                key={`${i}-${sintonia}`}
                className={`animate-pop text-2xl leading-tight font-black break-words text-[#dcfce7] [text-shadow:0_0_12px_#22c55e,0_2px_0_#052e16] sm:text-3xl ${yaProbada ? 'line-through opacity-50' : ''} ${celebra ? 'gol-texto text-[#FACC15]' : ''}`}
              >
                {textoEmisora}
              </span>
            ) : (
              <span className="text-4xl font-black tracking-widest text-[#4ade80]/70" aria-hidden="true">
                …
              </span>
            )}
          </div>
        </div>

        {/* Escala de frecuencias con la aguja */}
        <svg viewBox="0 0 300 46" className="mt-3 block w-full rounded-xl bg-[#fef3c7] ring-2 ring-[#431407]/40" aria-hidden="true">
          {Array.from({ length: 21 }, (_, k) => {
            const x = 14 + (k / 20) * 272;
            const grande = k % 4 === 0;
            return <line key={k} x1={x} x2={x} y1="4" y2={grande ? 18 : 11} stroke="#78350f" strokeWidth={grande ? 2 : 1} />;
          })}
          {[88, 92, 96, 100, 104, 108].map((f, k) => (
            <text key={f} x={14 + (k / 5) * 272} y="31" textAnchor="middle" fontSize="10" fontWeight="800" fill="#78350f">
              {f}
            </text>
          ))}
          {/* Marcas de emisoras (todas iguales; las ya probadas se tachan) */}
          {posiciones.map((p, k) => {
            const x = 14 + (p / DIAL.max) * 272;
            return probadas.includes(k) ? (
              <text key={k} x={x} y="42" textAnchor="middle" fontSize="10" fontWeight="900" fill="#94a3b8">
                ✕
              </text>
            ) : (
              <circle key={k} cx={x} cy="39" r="3.2" fill="#15803d" />
            );
          })}
          <g ref={aguja} transform="translate(14 0)">
            <rect x="-1.5" y="1" width="3" height="40" rx="1.5" fill="#dc2626" />
            <circle cy="3" r="3" fill="#dc2626" />
          </g>
        </svg>

        {/* Perilla y botones de ajuste fino */}
        <div className="mt-4 flex items-center justify-center gap-2 sm:gap-4 [@media(orientation:landscape)_and_(max-height:820px)]:mt-2">
          <button
            type="button"
            className="flex size-14 shrink-0 touch-none items-center justify-center rounded-full bg-[#fed7aa] text-[#7c2d12] shadow-[0_3px_0_0_#431407] select-none active:translate-y-[2px] active:shadow-none"
            aria-label="Bajar frecuencia"
            onPointerDown={flechaInicio(-1)}
            onPointerUp={flechaFin}
            onPointerCancel={flechaFin}
            onLostPointerCapture={flechaFin}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                mover(-1);
                imantar();
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <ChevronLeft className="size-8" aria-hidden="true" />
          </button>

          <div
            ref={slider}
            role="slider"
            tabIndex={0}
            aria-label="Perilla del dial: gira para buscar emisoras"
            aria-valuemin={88}
            aria-valuemax={108}
            aria-valuenow={88}
            aria-valuetext="88.0 FM, solo ruido"
            aria-orientation="horizontal"
            className="relative size-40 [@media(orientation:landscape)_and_(max-height:820px)]:size-32 shrink-0 cursor-grab touch-none rounded-full select-none focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-[#FACC15] active:cursor-grabbing sm:size-48"
            onKeyDown={teclas}
            onContextMenu={(e) => e.preventDefault()}
          >
            <svg viewBox="-100 -100 200 200" className="block h-full w-full" aria-hidden="true">
              <defs>
                <radialGradient id="perilla-tapa" cx="40%" cy="35%" r="70%">
                  <stop offset="0" stopColor="#f5f5f4" />
                  <stop offset="1" stopColor="#a8a29e" />
                </radialGradient>
              </defs>
              {/* Flechas de «gira» alrededor */}
              <g fill="none" stroke="#fed7aa" strokeWidth="5" strokeLinecap="round" opacity=".85">
                <path d="M-70 -70 A99 99 0 0 1 70 -70" />
                <path d="M62 -78 L72 -68 L58 -64" strokeLinejoin="round" />
              </g>
              <circle r="84" fill="#1c1917" />
              <g ref={perilla}>
                {Array.from({ length: 24 }, (_, k) => (
                  <rect key={k} x="-4" y="-84" width="8" height="14" rx="3" fill="#44403c" transform={`rotate(${k * 15})`} />
                ))}
                <circle r="68" fill="url(#perilla-tapa)" stroke="#57534e" strokeWidth="3" />
                <circle r="50" fill="none" stroke="#d6d3d1" strokeWidth="2" />
                <circle cy="-50" r="9" fill="#dc2626" stroke="#7f1d1d" strokeWidth="2" />
              </g>
              <circle r="14" fill="#78716c" opacity=".35" />
            </svg>
          </div>

          <button
            type="button"
            className="flex size-14 shrink-0 touch-none items-center justify-center rounded-full bg-[#fed7aa] text-[#7c2d12] shadow-[0_3px_0_0_#431407] select-none active:translate-y-[2px] active:shadow-none"
            aria-label="Subir frecuencia"
            onPointerDown={flechaInicio(1)}
            onPointerUp={flechaFin}
            onPointerCancel={flechaFin}
            onLostPointerCapture={flechaFin}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                mover(1);
                imantar();
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <ChevronRight className="size-8" aria-hidden="true" />
          </button>
        </div>

        <Boton variante="cta" tamano="xl" className="mt-4 w-full [@media(orientation:landscape)_and_(max-height:820px)]:mt-2" disabled={!puedeConfirmar} onClick={() => confirmar.current()}>
          📻 ¡Sintonizar!
        </Boton>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto ||
          (yaProbada
            ? 'Esa emisora ya la probaste. ¡Busca otra!'
            : textoEmisora
              ? '¿Es la respuesta? ¡Toca Sintonizar!'
              : 'Gira la perilla para buscar una emisora.')}
      </p>
    </div>
  );
}

const ESTILOS_INFANTIL = `
/* Estilo infantil (rosa): fondo suave, cinta de la pregunta de color fuerte, chips amarillos, escena con borde y botones que se hunden. */
.tarjeta.inf-radio, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-radio { background: linear-gradient(160deg, #fdf2f8 0%, #fef9c3 60%, #fce7f3 100%) !important; border: 2px solid #fbcfe8 !important; }
:root.oscuro .tarjeta.inf-radio, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-radio { background: linear-gradient(160deg, #2c1825 0%, #2a2418 60%, #2e1a26 100%) !important; border-color: #831843 !important; }
.inf-radio .inf-cinta { align-items: center; background: #be185d; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #9d174d; padding: .45rem .7rem; }
.inf-radio .inf-cinta h2 { color: #fff; }
.inf-radio .inf-cinta > button { background: #fff; color: #db2777; }
.inf-radio > .mb-3.space-y-2 .tabular-nums, .inf-radio .chip:not(button) { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; font-weight: 900; }
.inf-radio > .mb-3.space-y-2 .tabular-nums { padding: .05rem .6rem; }
.inf-radio > .mb-3.space-y-2 > div > div:first-child { flex: 1 1 auto; white-space: normal; }
.inf-radio > .mb-3.space-y-2 > div > div:first-child .chip { white-space: normal; }
.inf-radio .chip:not(button) :is(span, svg) { color: inherit; }
.inf-radio :is(button.underline, button.chip, .mb-3.space-y-2 button) { --k: #db2777; display: inline-flex; align-items: center; gap: .3rem; padding: .25rem .7rem; border: 2px solid var(--k); border-radius: 999px; background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); color: var(--k); font-weight: 900; text-decoration: none; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); transition: transform .1s, box-shadow .1s; }
.inf-radio .mb-3.space-y-2 button { padding: 0; justify-content: center; border-radius: .9rem; }
:root.oscuro .inf-radio :is(button.underline, button.chip, .mb-3.space-y-2 button) { color: #f9a8d4; border-color: #f9a8d4; }
.inf-radio :is(button.underline, button.chip, .mb-3.space-y-2 button):hover { transform: translateY(-1px); }
.inf-radio :is(button.underline, button.chip, .mb-3.space-y-2 button):active { transform: translateY(2px); box-shadow: none; }
.inf-radio .escenario { border: 2px solid #f472b6; border-radius: 1.6rem; box-shadow: 0 11px 24px -9px #be185d; }
:root.oscuro .inf-radio .escenario { border-color: #be185d; box-shadow: 0 11px 24px -9px #831843; }
.inf-radio [role="status"].text-suave, .inf-radio [role="status"] .text-suave { color: #be185d; }
:root.oscuro .inf-radio [role="status"].text-suave, :root.oscuro .inf-radio [role="status"] .text-suave { color: #f9a8d4; }
@media (max-width: 640px) {
  .tarjeta.inf-radio, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-radio { padding: .5rem !important; border-width: 2px !important; }
  .inf-radio .escenario { border-width: 2px; border-radius: 1.25rem; box-shadow: 0 9px 20px -7px #be185d; }
  .inf-radio .inf-cinta { padding: .35rem .5rem; }
}
`;
