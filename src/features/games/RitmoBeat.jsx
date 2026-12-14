import { useEffect, useRef, useState } from 'react';
import { Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from './comun.jsx';
import {
  LETRAS,
  LINEA_IMPACTO,
  NOMBRE_TECLA,
  TIEMPOS_CAIDA,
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
  puntosGolpe,
} from '../../dominio/juegos/ritmoLogica.js';

// Beat del saber (juego de ritmo)
// Suena una pista electrónica sintetizada (bombo, palmas, hi-hat y bajo a ~96 BPM). En cada ronda
// aparece la pregunta y, tras un compás de lectura, baja UNA FILA de notas: una por carril (A-D), cada
// una con su opción escrita. La fila cruza la línea brillante justo en el primer tiempo de un compás:
// en ese momento se toca SOLO el carril correcto; las demás notas se dejan pasar.
//  · ±110 ms = «¡Perfecto!», ±250 ms = «¡Bien!» (ventanas generosas). Toques muy anticipados no castigan.
//  · Carril incorrecto cerca de la línea o nota correcta perdida = una vida menos (una sola por ronda),
//    se muestra la respuesta correcta y la música sigue con la próxima pregunta.
//  · Combo = rondas seguidas acertadas; multiplica los puntos hasta ×2.
// Controles: tocar el carril (toda la columna, con un botón grande abajo), teclas A S D F o D F J K
// (se elige el esquema automáticamente al pulsar J/K o A/S) y 1-4. Espacio/Esc/P = pausa.
//
// { tipo: "ritmo", titulo?, instruccion?, bpm? (88-124, por defecto 96),
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const COLORES = ['#22d3ee', '#f472b6', '#a3e635', '#fbbf24'];
const TINTA_NOTA = '#0b1020';
const ALTO_NOTA = 76;
const VOLUMEN_MUSICA = 0.2;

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
  const rondas = actividad.rondas || actividad.preguntas || [];
  const bpm = bpmValido(actividad.bpm);
  const tiempo = duracionTiempo(bpm);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [pausado, setPausado] = useState(false);
  const [i, setI] = useState(0);
  const [carriles, setCarriles] = useState([]); // carriles[k] = índice de la opción en el carril k
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mejorCombo, setMejorCombo] = useState(0);
  const [conteo, setConteo] = useState({ perfectos: 0, bienes: 0, fallos: 0 });
  const [resultado, setResultado] = useState(null); // null | { tipo: 'ok' | 'mal', carril, correcto }
  const [juicio, setJuicio] = useState(null); // { id, texto, tipo, carril }
  const [chispas, setChispas] = useState([]);
  const [pulsado, setPulsado] = useState({}); // carril → id del último toque (destello del botón)
  const [aviso, setAviso] = useState(null);
  const [confeti, setConfeti] = useState(0);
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
  const cuentaRef = useRef(null);
  const altoPista = useRef(400);
  const pausadoRef = useRef(false);
  const idEfecto = useRef(0);
  const timers = useRef(new Set());
  const sinMovimiento = useRef(reducirMovimiento());

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      cerrarMotor(motor.current);
    },
    [],
  );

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
    setJuicio(null);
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

  const efecto = (carril, color) => {
    if (sinMovimiento.current) return;
    const id = ++idEfecto.current;
    setChispas((c) => [...c, { id, carril, color }]);
    esperar(() => setChispas((c) => c.filter((x) => x.id !== id)), 650);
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
      const nuevoCombo = combo + 1;
      const ganados = puntosGolpe(tipo, nuevoCombo);
      setCombo(nuevoCombo);
      setMejorCombo((m) => Math.max(m, nuevoCombo));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setConteo((c) => ({ ...c, [tipo === 'perfecto' ? 'perfectos' : 'bienes']: c[tipo === 'perfecto' ? 'perfectos' : 'bienes'] + 1 }));
      setResultado({ tipo: 'ok', carril, correcto: r.correcto });
      setJuicio({ id, tipo, carril, texto: `${tipo === 'perfecto' ? '¡Perfecto!' : '¡Bien!'}` });
      efecto(carril, COLORES[carril]);
      if (nuevoCombo >= 3 && nuevoCombo % 3 === 0) setConfeti((c) => c + 1);
      sonar(tipo === 'perfecto' ? 'racha' : 'luz');
      vibrar(tipo === 'perfecto' ? [25, 20, 45] : 30);
      setAviso({ tipo: 'ok', texto: `${nuevoCombo > 1 ? `Combo ×${nuevoCombo}. ` : ''}${ronda.explicacion || '¡Respuesta correcta!'}` });
      r.siguienteEn = Math.max(t, r.golpe) + TIEMPOS_TRAS_RONDA * tiempo;
    } else {
      const v = vidas - 1;
      setCombo(0);
      setVidas(v);
      setConteo((c) => ({ ...c, fallos: c.fallos + 1 }));
      setResultado({ tipo: 'mal', carril, correcto: r.correcto });
      setJuicio({ id, tipo: 'mal', carril: carril ?? r.correcto, texto: tipo === 'perdida' ? '¡Casi! Se pasó' : '¡Casi! 💪' });
      sonar('incorrecto');
      vibrar([90, 50, 90]);
      const correctaTxt = `${LETRAS[r.correcto]}: «${ronda.opciones[ronda.correcta]}»`;
      setAviso({
        tipo: 'mal',
        texto: v <= 0 ? `¡Sin vidas! Era ${correctaTxt}.` : `Era ${correctaTxt}.${ronda.explicacion ? ` ${ronda.explicacion}` : ''}`,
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
      setJuicio({ id: ++idEfecto.current, tipo: 'info', carril, texto: res === 'pronto' ? '¡Muy pronto!' : 'Espera la línea' });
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

  // Altura de la pista (para convertir la posición de la fila a píxeles)
  useEffect(() => {
    if (fase !== 'juego' || !pistaRef.current) return undefined;
    const el = pistaRef.current;
    altoPista.current = el.clientHeight;
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => (altoPista.current = el.clientHeight));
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
      if (!r || pausadoRef.current) return;
      const t = ahora();
      const H = altoPista.current;
      const pos = posicionFila(t, r.golpe, bpm);
      if (filaRef.current) {
        const y = pos == null ? -ALTO_NOTA : pos * H - ALTO_NOTA / 2;
        filaRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
        filaRef.current.style.opacity = pos == null ? '0' : String(Math.max(0, Math.min(1, (1.08 - pos) / 0.18)));
      }
      // Cuenta regresiva antes de que aparezca la fila
      if (cuentaRef.current) {
        const faltan = Math.ceil((r.golpe - TIEMPOS_CAIDA * tiempo - t) / tiempo);
        const txt = pos == null && faltan >= 1 && faltan <= 3 ? String(faltan) : '';
        if (cuentaRef.current.textContent !== txt) cuentaRef.current.textContent = txt;
      }
      // Pulso de la línea al ritmo (variable CSS)
      if (pistaRef.current && !sinMovimiento.current) {
        const fase01 = (((t / tiempo) % 1) + 1) % 1;
        pistaRef.current.style.setProperty('--rit-pulso', (1 - fase01) ** 2 + '');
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
    setPausado(false);
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setCombo(0);
    setMejorCombo(0);
    setConteo({ perfectos: 0, bienes: 0, fallos: 0 });
    setChispas([]);
    setConfeti(0);
    setPartida((p) => p + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Music2}
        titulo={actividad.titulo || 'Beat del saber'}
        instruccion={
          actividad.instruccion ||
          'Las notas bajan al ritmo de la música. Cuando la fila cruce la línea brillante, toca SOLO el carril con la respuesta correcta y deja pasar las demás.'
        }
        color="linear-gradient(135deg,#7c3aed,#db2777)"
        reglas={['3 vidas', 'Toca justo en la línea', tactil ? 'Toca el carril' : 'Teclas A S D F o 1-4', 'Sube el combo']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se cortó la música!' : `¡Tema completo!${mejorCombo > 1 ? ` Mejor combo: ×${mejorCombo}.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorCombo, ...conteo, bpm } })}
      />
    );

  const teclas = NOMBRE_TECLA[esquema];
  const opcionDe = (k) => ronda.opciones[carriles[k]] ?? '';

  return (
    <div className="tarjeta overflow-hidden inf-beat" key={partida}>
      <style>{ESTILOS_INFANTIL}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={combo} progreso={`${i + 1}/${rondas.length}`}>
        <button
          type="button"
          onClick={() => setMusica((v) => !v)}
          className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-borde bg-superficie text-tinta transition hover:brightness-95"
          aria-label={musica ? 'Silenciar música' : 'Activar música'}
          aria-pressed={!musica}
        >
          {musica ? <Music2 className="size-5" aria-hidden="true" /> : <VolumeX className="size-5" aria-hidden="true" />}
        </button>
        <button
          type="button"
          onClick={() => pausar(!pausado)}
          className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-borde bg-superficie text-tinta transition hover:brightness-95"
          aria-label={pausado ? 'Reanudar' : 'Pausar'}
        >
          {pausado ? <Play className="size-5 fill-current" aria-hidden="true" /> : <Pause className="size-5 fill-current" aria-hidden="true" />}
        </button>
      </Marcador>

      <div className="inf-cinta mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      {/* Pista de neón (oscura en ambos temas) */}
      <div
        ref={pistaRef}
        className="rit-pista escenario relative touch-none overflow-hidden rounded-3xl bg-[#070a16] select-none [--ratio:1.3] [--reservado:12rem]"
        style={{ aspectRatio: 'var(--ratio)', '--rit-pulso': 0 }}
      >
        {/* Rejilla de fondo */}
        <div className="rit-rejilla pointer-events-none absolute inset-0" aria-hidden="true" />

        {/* Carriles (toda la columna es zona de toque) */}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {Array.from({ length: n }, (_, k) => (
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
              className="relative h-full border-x border-[#ffffff14] outline-none"
              style={{ background: `linear-gradient(180deg, transparent 0%, ${COLORES[k]}10 55%, ${COLORES[k]}26 100%)` }}
            >
              {/* Botón de impacto */}
              <span
                key={pulsado[k] || 0}
                className={`absolute inset-x-2 bottom-2 flex h-[13%] min-h-12 flex-col items-center justify-center rounded-2xl border-2 ${pulsado[k] ? 'rit-pulsar' : ''}`}
                style={{ borderColor: COLORES[k], background: `${COLORES[k]}22`, boxShadow: `0 0 18px ${COLORES[k]}55 inset` }}
              >
                <span className="text-2xl leading-none font-black" style={{ color: COLORES[k] }}>
                  {LETRAS[k]}
                </span>
                {!tactil && <span className="mt-0.5 text-[11px] font-extrabold text-[#cbd5e1]">tecla {teclas[k]}</span>}
              </span>
            </button>
          ))}
        </div>

        {/* Línea de impacto */}
        <div className="rit-linea pointer-events-none absolute inset-x-0 h-1.5 rounded-full" style={{ top: `calc(${LINEA_IMPACTO * 100}% - 3px)` }} aria-hidden="true" />

        {/* Fila de notas (se mueve con transform desde el bucle) */}
        <div ref={filaRef} className="pointer-events-none absolute inset-x-0 top-0 grid will-change-transform" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, opacity: 0 }} aria-hidden="true">
          {Array.from({ length: n }, (_, k) => {
            const esCorrecta = resultado && k === resultado.correcto;
            const oculta = resultado?.tipo === 'ok' && k === resultado.carril;
            const marcadaMal = resultado?.tipo === 'mal' && k === resultado.carril;
            return (
              <div key={`${i}-${k}`} className="px-1 sm:px-1.5" style={{ height: ALTO_NOTA }}>
                <div
                  className={`flex h-full flex-col items-center justify-center rounded-2xl px-1 text-center transition-[opacity,transform] duration-200 ${oculta ? 'scale-125 opacity-0' : ''} ${resultado && !esCorrecta && !marcadaMal ? 'opacity-40' : ''} ${resultado?.tipo === 'mal' && esCorrecta ? 'rit-revelar' : ''}`}
                  style={{
                    background: marcadaMal ? '#fb7185' : COLORES[k],
                    color: TINTA_NOTA,
                    boxShadow: `0 0 16px ${COLORES[k]}aa, inset 0 -4px 0 #00000033`,
                    outline: resultado?.tipo === 'mal' && esCorrecta ? '3px solid #ffffff' : 'none',
                  }}
                >
                  <span className="text-sm leading-none font-black">{LETRAS[k]}</span>
                  <span className="mt-0.5 line-clamp-3 w-full text-[13px] leading-tight font-extrabold break-words sm:text-base">{opcionDe(k)}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Chispas en la línea */}
        {chispas.map((c) => (
          <Chispas key={c.id} x={`${((c.carril + 0.5) / n) * 100}%`} y={`${LINEA_IMPACTO * 100}%`} color={c.color} />
        ))}

        {/* Juicio («¡Perfecto!», «¡Casi!»…) */}
        {juicio && (
          <span
            key={juicio.id}
            className="rit-juicio pointer-events-none absolute z-20 -translate-x-1/2 text-xl font-black whitespace-nowrap sm:text-2xl"
            style={{
              left: `${Math.min(80, Math.max(20, ((juicio.carril + 0.5) / n) * 100))}%`,
              top: `${LINEA_IMPACTO * 100 - 16}%`,
              color: juicio.tipo === 'mal' ? '#fda4af' : juicio.tipo === 'info' ? '#e2e8f0' : juicio.tipo === 'perfecto' ? '#fde047' : '#86efac',
              textShadow: '0 2px 10px #000000cc',
            }}
            aria-hidden="true"
          >
            {juicio.texto}
          </span>
        )}

        {/* Combo grande al fondo */}
        {combo > 1 && (
          <span key={`c-${combo}`} className="rit-combo pointer-events-none absolute inset-x-0 top-[30%] text-center text-5xl font-black text-[#ffffff1f]" aria-hidden="true">
            ×{combo}
          </span>
        )}

        {/* Cuenta regresiva antes de cada fila */}
        <span ref={cuentaRef} className="pointer-events-none absolute inset-x-0 top-[22%] text-center text-6xl font-black text-[#e0e7ff]" style={{ textShadow: '0 0 24px #a78bfa' }} aria-hidden="true" />

        {/* Pausa */}
        {pausado && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[#070a16e6] text-center">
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
        className={`mt-2 min-h-7 text-center text-base font-black sm:text-lg ${aviso?.tipo === 'ok' ? 'text-emerald-700' : aviso?.tipo === 'mal' ? 'text-rose-700' : 'text-suave'}`}
      >
        {aviso?.texto || (pausado ? 'Juego en pausa.' : tactil ? 'Toca el carril cuando la nota cruce la línea.' : `Teclas ${teclas.slice(0, n).join(' ')} o 1-${n} cuando la nota cruce la línea · Espacio pausa`)}
      </p>

      <style>{`
        .rit-rejilla {
          background-image: linear-gradient(#ffffff0a 1px, transparent 1px);
          background-size: 100% 36px;
          mask-image: linear-gradient(180deg, transparent, #000 30%, #000 85%, transparent);
        }
        .rit-linea {
          background: linear-gradient(90deg, #22d3ee, #f472b6, #a3e635, #fbbf24);
          box-shadow: 0 0 calc(8px + 18px * var(--rit-pulso)) #f0abfc, 0 0 4px #ffffff;
          opacity: calc(.7 + .3 * var(--rit-pulso));
        }
        @keyframes rit-pulsar { from { transform: scale(.92); filter: brightness(1.8) } to { transform: scale(1); filter: none } }
        .rit-pulsar { animation: rit-pulsar .18s ease-out }
        @keyframes rit-juicio { 0% { opacity: 0; transform: translate(-50%, 8px) scale(.7) } 20% { opacity: 1; transform: translate(-50%, 0) scale(1.1) } 70% { opacity: 1 } 100% { opacity: 0; transform: translate(-50%, -18px) scale(1) } }
        .rit-juicio { animation: rit-juicio .9s ease-out forwards }
        @keyframes rit-combo { from { transform: scale(1.5); opacity: 0 } to { transform: scale(1); opacity: 1 } }
        .rit-combo { animation: rit-combo .3s ease-out }
        @keyframes rit-revelar { 0%,100% { filter: none } 50% { filter: brightness(1.35) drop-shadow(0 0 10px #fff) } }
        .rit-revelar { animation: rit-revelar .5s ease-in-out 3 }
        @media (prefers-reduced-motion: reduce) {
          .rit-pulsar, .rit-juicio, .rit-combo, .rit-revelar { animation: none }
          .rit-juicio { transform: translate(-50%, 0) }
        }
      `}</style>
    </div>
  );
}

const ESTILOS_INFANTIL = `
/* Estilo infantil (violeta): fondo suave, cinta de la pregunta de color fuerte, chips amarillos, escena con borde y botones que se hunden. */
.tarjeta.inf-beat, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-beat { background: linear-gradient(160deg, #f5f3ff 0%, #fce7f3 60%, #ede9fe 100%) !important; border: 2px solid #ddd6fe !important; }
:root.oscuro .tarjeta.inf-beat, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-beat { background: linear-gradient(160deg, #1f1a33 0%, #2a1a2c 60%, #1e1b3a 100%) !important; border-color: #4c1d95 !important; }
.inf-beat .inf-cinta { align-items: center; background: #7c3aed; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #5b21b6; padding: .45rem .7rem; }
.inf-beat .inf-cinta h2 { color: #fff; }
.inf-beat .inf-cinta > button { background: #fff; color: #7c3aed; }
.inf-beat > .mb-3.space-y-2 .tabular-nums, .inf-beat .chip:not(button) { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; font-weight: 900; }
.inf-beat > .mb-3.space-y-2 .tabular-nums { padding: .05rem .6rem; }
.inf-beat > .mb-3.space-y-2 > div > div:first-child { flex: 1 1 auto; white-space: normal; }
.inf-beat > .mb-3.space-y-2 > div > div:first-child .chip { white-space: normal; }
.inf-beat .chip:not(button) :is(span, svg) { color: inherit; }
.inf-beat :is(button.underline, button.chip, .mb-3.space-y-2 button) { --k: #7c3aed; display: inline-flex; align-items: center; gap: .3rem; padding: .25rem .7rem; border: 2px solid var(--k); border-radius: 999px; background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); color: var(--k); font-weight: 900; text-decoration: none; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); transition: transform .1s, box-shadow .1s; }
.inf-beat .mb-3.space-y-2 button { padding: 0; justify-content: center; border-radius: .9rem; }
:root.oscuro .inf-beat :is(button.underline, button.chip, .mb-3.space-y-2 button) { color: #c4b5fd; border-color: #c4b5fd; }
.inf-beat :is(button.underline, button.chip, .mb-3.space-y-2 button):hover { transform: translateY(-1px); }
.inf-beat :is(button.underline, button.chip, .mb-3.space-y-2 button):active { transform: translateY(2px); box-shadow: none; }
.inf-beat .escenario { border: 2px solid #a78bfa; border-radius: 1.6rem; box-shadow: 0 11px 24px -9px #6d28d9; }
:root.oscuro .inf-beat .escenario { border-color: #6d28d9; box-shadow: 0 11px 24px -9px #4c1d95; }
.inf-beat [role="status"].text-suave, .inf-beat [role="status"] .text-suave { color: #6d28d9; }
:root.oscuro .inf-beat [role="status"].text-suave, :root.oscuro .inf-beat [role="status"] .text-suave { color: #c4b5fd; }
@media (max-width: 640px) {
  .tarjeta.inf-beat, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-beat { padding: .5rem !important; border-width: 2px !important; }
  .inf-beat .escenario { border-width: 2px; border-radius: 1.25rem; box-shadow: 0 9px 20px -7px #6d28d9; }
  .inf-beat .inf-cinta { padding: .35rem .5rem; }
}
`;
