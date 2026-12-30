import { useEffect, useRef, useState } from 'react';
import { Circle, Diamond, Music2, Pause, Play, Square, Triangle, VolumeX } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';
import {
  LETRAS,
  LINEA_IMPACTO,
  TIEMPOS_TRAS_RONDA,
  asignarCarriles,
  bpmValido,
  carrilDeTecla,
  duracionTiempo,
  esquemaPorTecla,
  evaluarToque,
  instanteGolpe,
  notaPerdida,
  patronPista,
  posicionFila,
} from '../../dominio/juegos/ritmoLogica.js';

// Beat del saber (juego de ritmo)
// Suena una pista electrónica sintetizada (bombo, palmas, hi-hat y bajo a ~96 BPM). En cada ronda
// aparece la pregunta y, tras un compás de lectura, baja UNA FILA de notas: una por carril (A-D), cada
// una con su opción escrita. La fila cruza la línea brillante justo en el primer tiempo de un compás:
// en ese momento se toca SOLO el carril correcto; las demás notas se dejan pasar.
//  · ±130 ms = «perfecto» (doble borde dorado), ±300 ms = «bien» (borde verde): se distinguen solo por color y borde.
//    Toques muy anticipados no castigan. Un aro se contrae sobre la línea para anticipar el golpe.
//  · Cada carril tiene letra, color y forma propia (círculo, cuadrado, triángulo, rombo).
//  · Carril incorrecto cerca de la línea o nota correcta perdida = una vida menos (una sola por ronda),
//    se muestra la respuesta correcta y la música sigue con la próxima pregunta.
// Controles: tocar el carril (toda la columna, con un botón grande abajo), teclas A S D F o D F J K
// (se elige el esquema automáticamente al pulsar J/K o A/S) y 1-4. Espacio/Esc/P = pausa.
//
// { tipo: "ritmo", titulo?, instruccion?, bpm? (88-124, por defecto 96),
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const COLORES = ['#67e8f9', '#f9a8d4', '#bef264', '#fcd34d'];
const FORMAS = [Circle, Square, Triangle, Diamond];
const TINTA_NOTA = '#111827';
const VOLUMEN_MUSICA = 0.2;
const TIEMPOS_ARO = 2; // el aro empieza a contraerse 2 tiempos antes del golpe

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

// ---------- Motor de audio (pista + reloj del juego) ----------
// El reloj del juego es el del AudioContext: así las notas caen exactamente al ritmo que se oye y,
// al suspender el contexto (pausa), el tiempo del juego también se congela.
function crearMotor(bpm, conMusica) {
  const motor = { ctx: null, maestro: null, ruido: null, inicio: 0, siguiente: 0, paso: 0, intervalo: null, latencia: 0, base: performance.now(), pausaDesde: null, acumulado: 0 };
  const AC = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
  if (!AC) return motor; // sin Web Audio: reloj de respaldo con performance.now()
  try {
    const ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    const maestro = ctx.createGain();
    maestro.gain.value = conMusica ? VOLUMEN_MUSICA : 0;
    maestro.connect(comp);
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.3), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
    Object.assign(motor, { ctx, maestro, ruido: buf, latencia: ctx.outputLatency || ctx.baseLatency || 0 });
    motor.inicio = ctx.currentTime + 0.15;
    motor.siguiente = motor.inicio;
    motor.semicorchea = duracionTiempo(bpm) / 4;
  } catch {
    motor.ctx = null;
  }
  return motor;
}

function programarPaso(m, paso, t) {
  const { ctx, maestro } = m;
  const p = patronPista(paso);
  if (p.bombo) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(maestro);
    o.start(t);
    o.stop(t + 0.32);
  }
  const ruido = (tipo, frec, vol, dur) => {
    const f = ctx.createBufferSource();
    f.buffer = m.ruido;
    const filtro = ctx.createBiquadFilter();
    filtro.type = tipo;
    filtro.frequency.value = frec;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    f.connect(filtro).connect(g).connect(maestro);
    f.start(t);
    f.stop(t + dur + 0.02);
  };
  if (p.palmada) ruido('bandpass', 1500, 0.4, 0.14);
  if (p.hihat === 'cerrado') ruido('highpass', 7500, 0.08, 0.04);
  if (p.hihat === 'abierto') ruido('highpass', 7000, 0.16, 0.12);
  if (p.bajo) {
    const o = ctx.createOscillator();
    const filtro = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(p.bajo, t);
    filtro.type = 'lowpass';
    filtro.frequency.value = 520;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(filtro).connect(g).connect(maestro);
    o.start(t);
    o.stop(t + 0.22);
  }
}

function arrancarSecuenciador(m) {
  if (!m.ctx || m.intervalo) return;
  m.intervalo = setInterval(() => {
    if (!m.ctx || m.ctx.state !== 'running') return;
    // Si el contexto se retrasó (pestaña en segundo plano), salta hasta el presente sin amontonar sonidos.
    if (m.siguiente < m.ctx.currentTime - 0.05) {
      const saltar = Math.ceil((m.ctx.currentTime - m.siguiente) / m.semicorchea);
      m.siguiente += saltar * m.semicorchea;
      m.paso += saltar;
    }
    while (m.siguiente < m.ctx.currentTime + 0.12) {
      try {
        programarPaso(m, m.paso, m.siguiente);
      } catch {
        /* el audio nunca debe romper el juego */
      }
      m.siguiente += m.semicorchea;
      m.paso += 1;
    }
  }, 25);
}

function detenerSecuenciador(m) {
  if (m?.intervalo) clearInterval(m.intervalo);
  if (m) m.intervalo = null;
}

/** Segundos del juego (0 = primer compás de la pista). */
function ahoraMotor(m) {
  if (!m) return 0;
  if (m.ctx) return m.ctx.currentTime - m.inicio - m.latencia;
  const pausa = m.pausaDesde != null ? performance.now() - m.pausaDesde : 0;
  return (performance.now() - m.base - m.acumulado - pausa) / 1000 - 0.15;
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

export default function RitmoBeat({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const bpm = bpmValido(actividad.bpm);
  const tiempo = duracionTiempo(bpm);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [pausado, setPausado] = useState(false);
  const [i, setI] = useState(0);
  const [carriles, setCarriles] = useState([]); // carriles[k] = índice de la opción en el carril k
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [conteo, setConteo] = useState({ perfectos: 0, bienes: 0, fallos: 0 });
  const [resultado, setResultado] = useState(null); // null | { tipo: 'ok' | 'mal', carril, correcto }
  const [flash, setFlash] = useState(null); // { id, tipo: 'perfecto' | 'bien' | 'mal' | 'pronto', carril }: aro de resultado en la línea
  const [pulsado, setPulsado] = useState({}); // carril → id del último toque (destello del botón)
  const [aviso, setAviso] = useState(null);
  const [musica, setMusica] = useState(true);
  const [esquema, setEsquema] = useState('asdf');
  const [partida, setPartida] = useState(0);
  const [tactil] = useState(esTactil);

  const ronda = rondas[i];
  const n = Math.min(4, carriles.length || ronda?.opciones?.length || 4);

  const motor = useRef(null);
  const rondaRef = useRef(null); // { indice, correcto, golpe, resuelta, siguienteEn, avanzando }
  const pistaRef = useRef(null);
  const filaRef = useRef(null);
  const aros = useRef([]); // aro que se contrae sobre la línea, uno por carril
  const altoPista = useRef(400);
  const altoNota = useRef(64);
  const seguidas = useRef(0); // aciertos seguidos (interno: no se muestra)
  const pausadoRef = useRef(false);
  const idEfecto = useRef(0);
  const sinMovimiento = useRef(reducirMovimiento());

  useEffect(() => () => cerrarMotor(motor.current), []);

  const ahora = () => ahoraMotor(motor.current);

  // ---------- Rondas ----------
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    const orden = asignarCarriles(Math.min(4, r.opciones.length));
    rondaRef.current = { indice, correcto: orden.indexOf(r.correcta), golpe: instanteGolpe(ahora(), bpm), resuelta: false, siguienteEn: Infinity, avanzando: false };
    setI(indice);
    setCarriles(orden);
    setResultado(null);
    setFlash(null);
    setAviso(null);
  };

  const terminar = () => {
    cerrarMotor(motor.current);
    setFase('fin');
  };

  const avanzar = useRef(() => {});
  avanzar.current = () => {
    if (vidas <= 0 || i + 1 >= rondas.length) terminar();
    else prepararRonda(i + 1);
  };

  /** Resuelve la ronda una sola vez (acierto o error). */
  const resolver = useRef(() => {});
  resolver.current = (tipo, carril) => {
    const r = rondaRef.current;
    if (!r || r.resuelta) return;
    r.resuelta = true;
    const t = ahora();
    const id = ++idEfecto.current;
    if (tipo === 'perfecto' || tipo === 'bien') {
      setAciertos((a) => a + 1);
      setConteo((c) => ({ ...c, [tipo === 'perfecto' ? 'perfectos' : 'bienes']: c[tipo === 'perfecto' ? 'perfectos' : 'bienes'] + 1 }));
      setResultado({ tipo: 'ok', carril, correcto: r.correcto });
      setFlash({ id, tipo, carril });
      sonar(tipo === 'perfecto' ? 'correcto' : 'luz');
      vibrar(tipo === 'perfecto' ? [25, 20, 45] : 30);
      seguidas.current = seguidasTras(seguidas.current, true);
      const animo = animoPorSeguidas(seguidas.current);
      setAviso({ tipo: 'ok', texto: animo ? (ronda.explicacion ? `${animo} ${ronda.explicacion}` : animo) : ronda.explicacion || '¡Respuesta correcta!' });
      r.siguienteEn = Math.max(t, r.golpe) + TIEMPOS_TRAS_RONDA * tiempo;
    } else {
      const v = vidas - 1;
      setVidas(v);
      setConteo((c) => ({ ...c, fallos: c.fallos + 1 }));
      setResultado({ tipo: 'mal', carril, correcto: r.correcto });
      if (carril != null || revelarCorrecta()) setFlash({ id, tipo: 'mal', carril: carril ?? r.correcto });
      seguidas.current = seguidasTras(seguidas.current, false);
      sonar('incorrecto');
      vibrar([90, 50, 90]);
      const correctaTxt = `${LETRAS[r.correcto]}: «${ronda.opciones[ronda.correcta]}»`;
      setAviso({
        tipo: 'mal',
        texto: !revelarCorrecta() ? (v <= 0 ? '¡Sin vidas!' : 'Esa no era.') : v <= 0 ? `¡Sin vidas! Era ${correctaTxt}.` : `Era ${correctaTxt}.${ronda.explicacion ? ` ${ronda.explicacion}` : ''}`,
      });
      r.siguienteEn = Math.max(t, r.golpe) + (v <= 0 ? 2.5 : TIEMPOS_TRAS_RONDA + 2) * tiempo;
    }
  };

  // ---------- Toques ----------
  const tocar = (carril) => {
    if (fase !== 'juego' || pausadoRef.current) return;
    setPulsado((p) => ({ ...p, [carril]: (p[carril] || 0) + 1 }));
    const r = rondaRef.current;
    if (!r || r.resuelta || carril >= n) return;
    const res = evaluarToque({ carril, correcto: r.correcto, dt: ahora() - r.golpe });
    if (res === 'perfecto' || res === 'bien') resolver.current(res, carril);
    else if (res === 'error') resolver.current('error', carril);
    else if (res === 'pronto' || ahora() < r.golpe) {
      sonar('paso');
      setFlash({ id: ++idEfecto.current, tipo: 'pronto', carril });
    }
  };

  // ---------- Pausa ----------
  const pausar = (valor) => {
    const m = motor.current;
    if (fase !== 'juego' || pausadoRef.current === valor) return;
    pausadoRef.current = valor;
    setPausado(valor);
    if (!m) return;
    if (valor) {
      detenerSecuenciador(m);
      if (m.ctx) m.ctx.suspend?.();
      else m.pausaDesde = performance.now();
    } else if (m.ctx) {
      Promise.resolve(m.ctx.resume?.()).then(() => arrancarSecuenciador(m));
    } else if (m.pausaDesde != null) {
      m.acumulado += performance.now() - m.pausaDesde;
      m.pausaDesde = null;
    }
  };

  // Pausa automática al cambiar de pestaña
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const vis = () => document.hidden && pausar(true);
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  });

  // Música activada/desactivada (el reloj sigue corriendo igual)
  useEffect(() => {
    const m = motor.current;
    if (m?.ctx && m.maestro) m.maestro.gain.setTargetAtTime(musica ? VOLUMEN_MUSICA : 0, m.ctx.currentTime, 0.05);
  }, [musica]);

  // Medidas de la pista y de la fila de notas (para convertir la posición a píxeles; la nota usa unidades relativas)
  useEffect(() => {
    if (fase !== 'juego' || !pistaRef.current) return undefined;
    const el = pistaRef.current;
    const medir = () => {
      altoPista.current = el.clientHeight;
      altoNota.current = filaRef.current?.offsetHeight || altoNota.current;
    };
    medir();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fase]);

  // ---------- Bucle de animación (sin re-render por cuadro) ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    const cuadro = () => {
      raf = requestAnimationFrame(cuadro);
      const r = rondaRef.current;
      if (!r || pausadoRef.current || document.hidden) return;
      const t = ahora();
      const H = altoPista.current;
      const alto = altoNota.current;
      const pos = posicionFila(t, r.golpe, bpm);
      if (filaRef.current) {
        const y = pos == null ? -alto : pos * H - alto / 2;
        filaRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        filaRef.current.style.opacity = pos == null ? '0' : String(Math.max(0, Math.min(1, (1.08 - pos) / 0.18)));
      }
      // Aro que se contrae sobre la línea: anticipa el golpe en todos los carriles por igual (no revela la respuesta)
      const falta = (r.golpe - t) / tiempo; // tiempos que faltan para el golpe
      const visible = !r.resuelta && falta > -0.3 && falta < TIEMPOS_ARO;
      const avance = Math.max(0, Math.min(1, 1 - falta / TIEMPOS_ARO));
      for (const aro of aros.current) {
        if (!aro) continue;
        if (visible) {
          aro.style.opacity = String((0.25 + 0.75 * avance).toFixed(2));
          aro.style.transform = `translate(-50%, -50%) scale(${(sinMovimiento.current ? 1 : 1 + (1 - avance) * 1.1).toFixed(3)})`;
        } else if (aro.style.opacity !== '0') aro.style.opacity = '0';
      }
      if (!r.resuelta && notaPerdida(t, r.golpe)) resolver.current('perdida', null);
      if (r.resuelta && !r.avanzando && t >= r.siguienteEn) {
        r.avanzando = true;
        avanzar.current();
      }
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, partida]);

  // ---------- Teclado ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP' || (e.code === 'Space' && !e.target.closest?.('button'))) {
        e.preventDefault();
        pausar(!pausadoRef.current);
        return;
      }
      const nuevo = esquemaPorTecla(e.code, esquema);
      if (nuevo !== esquema) setEsquema(nuevo);
      const k = carrilDeTecla(e.code, nuevo, n);
      if (k >= 0) {
        e.preventDefault();
        tocar(k);
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    cerrarMotor(motor.current);
    motor.current = crearMotor(bpm, musica);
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
    setConteo({ perfectos: 0, bienes: 0, fallos: 0 });
    setPartida((p) => p + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego requiereGesto="ios"
        icono={Music2}
        titulo={actividad.titulo || 'Beat del saber'}
        instruccion={
          actividad.instruccion ||
          'Las notas bajan al ritmo de la música. Cuando la fila cruce la línea brillante, toca SOLO el carril con la respuesta correcta y deja pasar las demás.'
        }
        color="#4f46e5"
        reglas={[`${maxVidas} vidas`, 'Toca justo en la línea', tactil ? 'Toca el carril de la respuesta' : 'Teclas A S D F (o D F J K) o 1–4 · Espacio pausa']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se cortó la música!' : '¡Tema completo!'}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { ...conteo, bpm } })}
      />
    );

  const opcionDe = (k) => ronda.opciones[carriles[k]] ?? '';

  return (
    <div className="tarjeta inf-beat" key={partida}>
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS_INFANTIL}</style>
      <h2 className="sr-only">{actividad.titulo || 'Beat del saber'}</h2>

      {/* Fila estándar: avance, música y pausa, vidas */}
      <div className="rit-hud">
        <FilaEstandar hechas={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} etiqueta={`Pregunta ${i + 1} de ${rondas.length}`}>
          <span className="rit-herr">
            <button type="button" onClick={() => setMusica((v) => !v)} className="rit-btn" aria-label={musica ? 'Silenciar música' : 'Activar música'} aria-pressed={!musica}>
              {musica ? <Music2 className="size-5" aria-hidden="true" /> : <VolumeX className="size-5" aria-hidden="true" />}
            </button>
            <button type="button" onClick={() => pausar(!pausado)} className="rit-btn" aria-label={pausado ? 'Reanudar' : 'Pausar'}>
              {pausado ? <Play className="size-5 fill-current" aria-hidden="true" /> : <Pause className="size-5 fill-current" aria-hidden="true" />}
            </button>
          </span>
        </FilaEstandar>
      </div>

      <div className="std-pregunta inf-cinta">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" className="std-oir" />
        <h2>{ronda.pregunta}</h2>
      </div>

      {/* Pista: llena todo el espacio que sobra */}
      <div ref={pistaRef} className={`rit-pista touch-none select-none${aviso?.tipo === 'ok' ? ' rit-brilla' : aviso?.tipo === 'mal' ? ' rit-tiembla' : ''}`} style={{ '--rit-n': n }}>
        {/* Carriles (toda la columna es zona de toque) */}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {Array.from({ length: n }, (_, k) => {
            const Forma = FORMAS[k];
            return (
              <button
                key={k}
                type="button"
                tabIndex={-1}
                aria-label={`Carril ${LETRAS[k]}: ${opcionDe(k)}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  tocar(k);
                }}
                onContextMenu={(e) => e.preventDefault()}
                className="relative h-full border-x border-[#ffffff1a] outline-none"
                style={{ background: `linear-gradient(180deg, transparent 0%, ${COLORES[k]}0d 55%, ${COLORES[k]}22 100%)` }}
              >
                {/* Botón de impacto: letra y forma del carril */}
                <span
                  key={pulsado[k] || 0}
                  className={`rit-impacto ${pulsado[k] ? 'rit-pulsar' : ''}`}
                  style={{ borderColor: COLORES[k], background: `${COLORES[k]}22`, color: COLORES[k] }}
                >
                  <Forma className="rit-forma" aria-hidden="true" strokeWidth={2.5} />
                  <span className="rit-letra">{LETRAS[k]}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Línea de impacto */}
        <div className="rit-linea pointer-events-none absolute inset-x-0 h-1 rounded-full" style={{ top: `calc(${LINEA_IMPACTO * 100}% - 2px)` }} aria-hidden="true" />

        {/* Fila de notas (se mueve con transform desde el bucle) */}
        <div ref={filaRef} className="rit-fila pointer-events-none absolute inset-x-0 top-0 grid will-change-transform" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, opacity: 0 }} aria-hidden="true">
          {Array.from({ length: n }, (_, k) => {
            const Forma = FORMAS[k];
            const esCorrecta = resultado && k === resultado.correcto && (resultado.tipo === 'ok' || revelarCorrecta());
            const oculta = resultado?.tipo === 'ok' && k === resultado.carril;
            const marcadaMal = resultado?.tipo === 'mal' && k === resultado.carril;
            return (
              <div key={`${i}-${k}`} className="rit-celda">
                <div
                  className={`rit-nota ${oculta ? 'scale-110 opacity-0' : ''} ${resultado && !esCorrecta && !marcadaMal ? 'opacity-40' : ''} ${resultado?.tipo === 'mal' && esCorrecta ? 'rit-revelar' : ''}`}
                  style={{
                    background: marcadaMal ? '#fda4af' : COLORES[k],
                    color: TINTA_NOTA,
                    outline: resultado?.tipo === 'mal' && esCorrecta ? '3px solid #ffffff' : 'none',
                  }}
                >
                  <span className="rit-nota-ins">
                    <Forma className="size-3.5" aria-hidden="true" strokeWidth={3} />
                    {LETRAS[k]}
                  </span>
                  <span className="rit-nota-txt line-clamp-3 w-full font-extrabold break-words">{opcionDe(k)}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Aros que se contraen sobre la línea (anticipan el golpe) y aro de resultado */}
        {Array.from({ length: n }, (_, k) => (
          <span
            key={`aro-${k}`}
            ref={(el) => (aros.current[k] = el)}
            className="rit-aro pointer-events-none"
            style={{ left: `${((k + 0.5) / n) * 100}%`, top: `${LINEA_IMPACTO * 100}%`, borderColor: COLORES[k], opacity: 0 }}
            aria-hidden="true"
          />
        ))}
        {flash && (
          <span
            key={flash.id}
            className={`rit-res rit-res-${flash.tipo} pointer-events-none`}
            style={{ left: `${((flash.carril + 0.5) / n) * 100}%`, top: `${LINEA_IMPACTO * 100}%`, '--c': COLORES[flash.carril] }}
            aria-hidden="true"
          >
            {(flash.tipo === 'perfecto' || flash.tipo === 'bien') &&
              [0, 1, 2, 3, 4, 5, 6, 7].map((p) => <i key={p} style={{ '--a': `${p * 45}deg` }} />)}
          </span>
        )}

        {/* Resultado de la ronda: flota sobre la pista, no ocupa espacio */}
        {aviso && <p className={`rit-aviso ${aviso.tipo === 'ok' ? 'rit-aviso-ok' : 'rit-aviso-mal'}`}>{aviso.texto}</p>}

        {/* Pausa */}
        {pausado && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[#1b2033f2] text-center">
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

const ESTILOS_INFANTIL = `
/* Pantalla completa: la tarjeta llena el alto libre; la pista ocupa todo lo que sobra. */
.tarjeta.inf-beat, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-beat { --std-color: #be185d; background: #f1f3f9 !important; border: 2px solid #d5d9ea !important; border-radius: 1.75rem; padding: .6rem; display: flex !important; flex-direction: column; justify-content: stretch !important; gap: .5rem; min-height: 0; max-width: none; overflow: hidden; }
:root.oscuro .tarjeta.inf-beat, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-beat { background: #1d2030 !important; border-color: #33385a !important; }
.tarjeta.inf-beat { height: calc(100dvh - 8rem); }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-beat, .ajuste-caja > .modo-juego > .tarjeta.inf-beat { height: 100%; }
.rit-hud { flex: none; }
.rit-hud .std-fila { flex-wrap: wrap; row-gap: .25rem; }
.rit-hud .std-vidas { margin-left: 0; }
.rit-herr { margin-left: auto; display: inline-flex; gap: .4rem; }
.rit-btn { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; border-radius: .9rem; background: #fff; color: var(--std-color); box-shadow: inset 0 0 0 2px #d5d9ea; transition: transform .12s; }
:root.oscuro .rit-btn { background: #ffffff14; color: #c7d2fe; box-shadow: inset 0 0 0 2px #3f4570; }
.rit-btn:active { transform: scale(.94); }
.inf-cinta { flex: none; }
.inf-cinta h2 { font-size: clamp(1rem, 3.2vmin, 1.45rem); text-wrap: auto; }
.rit-pista { position: relative; flex: 1; min-height: 8rem; overflow: hidden; container-type: size; border-radius: 1.4rem; background: #1f2740; box-shadow: 0 0 0 2px #5b6396; }
:root.oscuro .rit-pista { box-shadow: 0 0 0 2px #3f4570; }
.rit-linea { background: #e2e8f0; opacity: .9; }
/* Medidas relativas al tamaño de la pista (cqmin): nota, aro y botón de impacto */
.rit-fila { height: clamp(3.75rem, 19cqmin, 6rem); }
.rit-celda { padding: 0 clamp(.2rem, .8cqw, .4rem); height: 100%; }
.rit-nota { position: relative; display: flex; height: 100%; flex-direction: column; align-items: center; justify-content: center; gap: .1rem; border-radius: 1rem; padding: 0 .3rem; text-align: center; transition: opacity .2s, transform .2s; }
.rit-nota-ins { position: absolute; top: .2rem; left: .35rem; display: inline-flex; align-items: center; gap: .15rem; font-size: .875rem; font-weight: 900; opacity: .85; }
.rit-nota-txt { font-size: clamp(.875rem, 4.6cqmin, 1.2rem); line-height: 1.15; padding-top: .55rem; }
.rit-impacto { position: absolute; inset-inline: .35rem; bottom: .35rem; display: flex; height: 13%; min-height: 3.5rem; align-items: center; justify-content: center; gap: .4rem; border-radius: 1rem; border: 2px solid; }
.rit-forma { width: 1.25rem; height: 1.25rem; }
.rit-letra { font-size: 1.4rem; line-height: 1; font-weight: 900; }
.rit-aro { position: absolute; width: min(calc(86cqw / var(--rit-n)), 30cqh, 5.5rem); aspect-ratio: 1; border: 3px solid; border-radius: 9999px; transform: translate(-50%, -50%); will-change: transform, opacity; }
.rit-res { position: absolute; width: min(calc(86cqw / var(--rit-n)), 30cqh, 5.5rem); aspect-ratio: 1; border-radius: 9999px; translate: -50% -50%; animation: rit-res .7s ease-out forwards; }
.rit-res i { position: absolute; left: 50%; top: 50%; width: .55rem; height: .55rem; margin: -.275rem; border-radius: 50%; background: var(--c, #fbbf24); box-shadow: 0 0 8px var(--c, #fbbf24); animation: rit-chispa .6s ease-out forwards; }
.rit-res-perfecto { border: 4px solid #fbbf24; box-shadow: 0 0 0 4px #1f2740, 0 0 0 7px #fff; }
.rit-res-bien { border: 4px solid #4ade80; }
.rit-res-mal { border: 4px solid #fb7185; }
.rit-res-pronto { border: 3px dashed #94a3b8; }
@keyframes rit-pulsar { from { transform: scale(.94); background-color: #ffffff40 } to { transform: scale(1) } }
.rit-pulsar { animation: rit-pulsar .18s ease-out }
@keyframes rit-res { 0% { opacity: 0; transform: scale(.6) } 15% { opacity: 1 } 100% { opacity: 0; transform: scale(1.9) } }
@keyframes rit-chispa { from { opacity: 1; transform: rotate(var(--a)) translateY(0) scale(1.1) } to { opacity: 0; transform: rotate(var(--a)) translateY(-3.2rem) scale(.2) } }
@keyframes rit-pulsar2 { 0% { transform: scale(.9); box-shadow: 0 0 0 0 currentColor } 45% { transform: scale(1.08); box-shadow: 0 0 26px 2px currentColor } 100% { transform: scale(1); box-shadow: 0 0 0 0 transparent } }
@keyframes rit-haz { from { opacity: .85; transform: scaleY(.3) } to { opacity: 0; transform: scaleY(1) } }
@keyframes rit-latido { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.035) } }
@keyframes rit-linea { from { opacity: .6 } to { opacity: 1 } }
@keyframes rit-flash { 0% { opacity: 0 } 25% { opacity: 1 } 100% { opacity: 0 } }
@keyframes rit-tiembla { 0%, 100% { transform: none } 20% { transform: translateX(-7px) } 40% { transform: translateX(6px) } 60% { transform: translateX(-4px) } 80% { transform: translateX(2px) } }
@keyframes rit-aviso-in { from { opacity: 0; transform: translateY(.7rem) scale(.8) } }
.rit-impacto { position: absolute; }
.rit-pulsar { animation: rit-pulsar2 .38s ease-out !important }
.rit-pulsar::after { content: ""; position: absolute; left: 12%; right: 12%; bottom: 100%; height: 9rem; border-radius: 1rem 1rem 0 0; background: linear-gradient(to top, currentColor, transparent); transform-origin: bottom; animation: rit-haz .4s ease-out forwards; pointer-events: none; opacity: 0; }
.rit-nota { animation: rit-latido .9s ease-in-out infinite; box-shadow: 0 0 14px -2px currentColor; }
.rit-linea { animation: rit-linea .5s ease-in-out infinite alternate; }
.rit-brilla::after { content: ""; position: absolute; inset: 0; z-index: 20; pointer-events: none; background: radial-gradient(circle at 50% 70%, #4ade8077, transparent 65%); animation: rit-flash .7s ease-out forwards; }
.rit-tiembla { animation: rit-tiembla .45s ease-in-out; }
.rit-aviso { animation: rit-aviso-in .45s cubic-bezier(.34,1.56,.64,1) backwards; }
@keyframes rit-revelar { 0%,100% { opacity: 1 } 50% { opacity: .6 } }
.rit-revelar { animation: rit-revelar .5s ease-in-out 3 }
.rit-aviso { position: absolute; left: .6rem; right: .6rem; top: 36%; z-index: 25; margin: 0; padding: .5rem .8rem; border-radius: .9rem; text-align: center; font-size: clamp(.9rem, 2.6vmin, 1.1rem); font-weight: 800; line-height: 1.25; color: #fff; }
.rit-aviso-ok { background: #047857; } .rit-aviso-mal { background: #be123c; }
@media (max-width: 640px) { .tarjeta.inf-beat, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-beat { padding: .4rem; } .rit-pista { border-radius: 1.2rem; } }
/* Celular girado: la pregunta y la barra a la izquierda; la pista, con todo el alto, a la derecha */
@media (orientation: landscape) and (max-height: 520px) and (min-width: 36rem) {
  .tarjeta.inf-beat, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-beat { display: grid !important; grid-template-columns: minmax(14rem, 34%) minmax(0, 1fr); grid-template-rows: auto 1fr; column-gap: .5rem; row-gap: .4rem; padding: .35rem; }
  .inf-beat .rit-hud { grid-column: 1; grid-row: 1; }
  .inf-beat .inf-cinta { grid-column: 1; grid-row: 2; align-self: start; }
  .inf-beat .rit-pista { grid-column: 2; grid-row: 1 / span 2; min-height: 0; }
  .rit-impacto { min-height: 2.75rem; height: 18%; }
}
@media (prefers-reduced-motion: reduce) {
  .rit-pulsar, .rit-revelar, .rit-res, .rit-res i, .rit-pulsar::after, .rit-nota, .rit-linea, .rit-brilla::after, .rit-tiembla, .rit-aviso { animation: none !important }
  .rit-res { opacity: 1; }
}
`;
