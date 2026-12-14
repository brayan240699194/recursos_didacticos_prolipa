import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Hand, Keyboard, Mic, MicOff, Sailboat, Undo2, Wind } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { BARCO, RIO, avanzarAtraque, bytesAMuestras, crearDetectorSoplido, muelleCercano, pasoBarco, periodicidad, posicionesMuelles, rmsDe, velocidadRegreso } from '../../dominio/juegos/soplido.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Sopla y navega (micrófono, 1.º de Básica)
// El niño SOPLA al micrófono para impulsar el barquito por el río. Al dejar de soplar, el barco se frena solo.
// Si se queda casi quieto ~1 s frente a un muelle, atraca y elige esa respuesta.
// Sin micrófono: botón «Mantén presionado para soplar» (o barra espaciadora / flecha → en PC).
//
// Decisión de UX: el río NO tiene corriente hacia atrás. Una corriente constante empujaría el barco
// mientras el niño intenta atracar (frustrante a los 5-6 años). En su lugar, si se pasa de largo llega a
// las boyas del final y la corriente lo devuelve, navegando suave, a la salida; además hay un botón
// «Volver a la salida» para recomenzar cuando quiera. Nunca hay teletransportes.
//
// { tipo: "sopla", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["⬆️ Avanzar", "🔄 Girar"], correcta: 0, explicacion? }] }

const W = 400;
const H = 300;
const RIO_ARRIBA = 100;
const RIO_ABAJO = 200;
const Y_BARCO = 152;
const TOLERANCIA = 20; // distancia (u) al centro del muelle para atracar
const VEL_ATRACAR = 14; // u/s: «casi quieto»
const ANILLO = 2 * Math.PI * 30;
// Color de cada cartel (texto blanco encima: contraste AA)
const COLORES = ['#1d4ed8', '#c2410c', '#7e22ce', '#be123c'];
const FUERZA_MANUAL = 0.72;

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

/** Por qué se juega con el botón en vez del micrófono. */
const MOTIVOS = {
  inseguro: 'El navegador solo deja usar el micrófono en páginas seguras (https).',
  denegado: 'No hay permiso para usar el micrófono. Puedes permitirlo tocando el candado junto a la dirección y luego «Probar micrófono».',
  sinmicro: 'No encontramos un micrófono en este equipo.',
  error: 'El micrófono no respondió.',
};

export default function SoplaAvanza({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio'); // inicio | preparando | juego | fin
  const [modo, setModo] = useState('boton'); // micro | boton
  const [motivo, setMotivo] = useState(null);
  const [calibrando, setCalibrando] = useState(false);
  const [hablando, setHablando] = useState(false); // se oye voz (no soplido): el barco no avanza
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('navegar'); // navegar | regreso | pausa
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [orden, setOrden] = useState([]); // orden[muelle] = índice de la opción
  const [probadas, setProbadas] = useState([]); // muelles ya probados (incorrectos) en esta ronda
  const [cerca, setCerca] = useState(-1); // muelle frente al barco
  const [celebra, setCelebra] = useState(null); // muelle donde se acertó
  const [confeti, setConfeti] = useState(0);
  const [presionado, setPresionado] = useState(false);

  const ronda = rondas[i];
  const n = ronda?.opciones.length || 2;
  const muelles = useMemo(() => posicionesMuelles(n), [n]);

  // Simulación en refs (60 fps sin re-renderizar React)
  const sim = useRef({ x: RIO.inicio, v: 0 });
  const estadoRef = useRef(estado);
  const modoRef = useRef(modo);
  modoRef.current = modo;
  const micro = useRef(null); // { ctx, stream, analyser, buf, bytes }
  const detector = useRef(crearDetectorSoplido());
  const calibRef = useRef(false);
  const vozRef = useRef(false);
  const manual = useRef({ boton: false, tecla: false, fuerza: 0 });
  const atraque = useRef({ idx: -1, p: 0 });
  const cercaRef = useRef(-1);
  const temporizadores = useRef([]);
  const montado = useRef(true);
  // Elementos SVG/HTML que el bucle actualiza directamente
  const barco = useRef(null);
  const vela = useRef(null);
  const viento = useRef(null);
  const estela = useRef(null);
  const anillo = useRef(null);
  const olas = useRef(null);
  const medidor = useRef(null);

  const cambiarEstado = (e) => {
    estadoRef.current = e;
    setEstado(e);
  };
  const despues = (ms, fn) => {
    temporizadores.current.push(setTimeout(fn, ms));
  };

  // ---------- Micrófono ----------
  const liberarMicro = useCallback(() => {
    const m = micro.current;
    micro.current = null;
    if (!m) return;
    try {
      m.stream.getTracks().forEach((t) => t.stop());
    } catch {
      /* ya detenido */
    }
    try {
      if (m.ctx.state !== 'closed') m.ctx.close();
    } catch {
      /* ya cerrado */
    }
  }, []);

  const usarBoton = useCallback(
    (razon) => {
      liberarMicro();
      setMotivo(razon);
      setModo('boton');
      calibRef.current = false;
      setCalibrando(false);
    },
    [liberarMicro],
  );

  /** Pide el micrófono. Debe llamarse directamente desde un clic (sin await previo): iOS lo exige. */
  const activarMicro = async () => {
    liberarMicro();
    if (typeof window === 'undefined') return usarBoton('sinmicro');
    if (window.isSecureContext === false) return usarBoton('inseguro');
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!navigator.mediaDevices?.getUserMedia || !AC) return usarBoton('sinmicro');
    let ctx;
    let promesa;
    try {
      ctx = new AC(); // dentro del gesto: el contexto nace «desbloqueado»
      promesa = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch {
      ctx?.close?.();
      return usarBoton('error');
    }
    let stream;
    try {
      stream = await promesa;
    } catch (e) {
      ctx.close?.();
      const nombre = e?.name || '';
      return usarBoton(nombre === 'NotAllowedError' || nombre === 'SecurityError' ? 'denegado' : nombre === 'NotFoundError' || nombre === 'OverconstrainedError' ? 'sinmicro' : 'error');
    }
    if (!montado.current) {
      stream.getTracks().forEach((t) => t.stop());
      ctx.close?.();
      return undefined;
    }
    try {
      if (ctx.state === 'suspended') await ctx.resume();
      const fuente = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048; // ~43 ms: alcanza para reconocer el tono de la voz
      analyser.smoothingTimeConstant = 0;
      fuente.connect(analyser); // no se conecta a los altavoces: sin eco
      micro.current = { ctx, stream, analyser, buf: new Float32Array(analyser.fftSize), bytes: new Uint8Array(analyser.fftSize) };
      // Si el micrófono se desconecta a mitad de partida, se pasa al botón.
      stream.getAudioTracks().forEach((t) => t.addEventListener('ended', () => montado.current && usarBoton('error')));
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      ctx.close?.();
      return usarBoton('error');
    }
    detector.current = crearDetectorSoplido();
    calibRef.current = true;
    setCalibrando(true);
    setMotivo(null);
    setModo('micro');
    return undefined;
  };

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      temporizadores.current.forEach(clearTimeout);
      liberarMicro();
    };
  }, [liberarMicro]);

  useEffect(() => {
    if (fase === 'fin') liberarMicro();
  }, [fase, liberarMicro]);

  // ---------- Rondas ----------
  const prepararRonda = (k) => {
    const r = rondas[k];
    setI(k);
    setOrden(mezclar(r.opciones.map((_, j) => j)));
    setProbadas([]);
    setCelebra(null);
    atraque.current = { idx: -1, p: 0 };
  };

  /** El barco vuelve navegando a la salida (sin teletransporte). */
  const iniciarRegreso = () => {
    sim.current = { x: sim.current.x, v: 0 };
    atraque.current = { idx: -1, p: 0 };
    cambiarEstado(sim.current.x <= RIO.inicio + 0.5 ? 'navegar' : 'regreso');
  };

  const resolver = useRef(() => {});
  resolver.current = (muelle) => {
    if (estadoRef.current !== 'navegar') return;
    cambiarEstado('pausa');
    const opcion = orden[muelle];
    if (opcion === ronda.correcta) {
      vibrar([60, 40, 120]);
      sonar('victoria');
      const nuevaRacha = racha + 1;
      const ganados = 100 + Math.min(3, nuevaRacha - 1) * 25 + (probadas.length === 0 ? 25 : 0);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setCelebra(muelle);
      setConfeti((c) => c + 1);
      setAviso({ tipo: 'ok', texto: `¡Muy bien!${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      despues(ronda.explicacion ? 2800 : 2000, () => {
        setAviso(null);
        if (i + 1 >= rondas.length) return setFase('fin');
        prepararRonda(i + 1);
        iniciarRegreso();
      });
    } else {
      vibrar([100, 50, 100]);
      sonar('incorrecto');
      setRacha(0);
      setFallos((f) => f + 1);
      setProbadas((p) => [...p, muelle]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? '¡Esa no era! Volvemos a la salida.' : '¡Se acabaron las vidas!' });
      despues(1300, () => {
        if (v <= 0) return setFase('fin');
        setAviso(null);
        iniciarRegreso();
      });
    }
  };

  const volverSalida = () => {
    if (estadoRef.current !== 'navegar') return;
    iniciarRegreso();
  };

  // ---------- Teclado: Espacio o → = soplar (accesibilidad en PC) ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const esSoplo = (e) => e.code === 'Space' || e.code === 'ArrowRight';
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (esSoplo(e)) {
        e.preventDefault();
        manual.current.tecla = true;
      } else if (e.code === 'Home' || e.code === 'Backspace') {
        e.preventDefault();
        volverSalida();
      }
    };
    const arriba = (e) => {
      if (esSoplo(e)) {
        e.preventDefault();
        manual.current.tecla = false;
      }
    };
    const soltar = () => {
      manual.current.tecla = false;
      manual.current.boton = false;
      setPresionado(false);
    };
    window.addEventListener('keydown', abajo);
    window.addEventListener('keyup', arriba);
    window.addEventListener('blur', soltar);
    return () => {
      window.removeEventListener('keydown', abajo);
      window.removeEventListener('keyup', arriba);
      window.removeEventListener('blur', soltar);
      soltar();
    };
  }, [fase]);

  // ---------- Bucle: micrófono → fuerza → física → dibujo ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const quieto = reducirMovimiento();
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      const dt = Math.min(0.032, (t - anterior) / 1000);
      anterior = t;

      // 1) Fuerza del soplido (0..1)
      let fuerza = 0;
      const m = micro.current;
      if (modoRef.current === 'micro' && m) {
        let muestras = m.buf;
        if (m.analyser.getFloatTimeDomainData) m.analyser.getFloatTimeDomainData(m.buf);
        else {
          m.analyser.getByteTimeDomainData(m.bytes);
          muestras = bytesAMuestras(m.bytes, m.buf);
        }
        const rms = rmsDe(muestras);
        // La voz (hablar, «aaa») es periódica y el soplido no: solo se mide si suena por encima del umbral.
        const periodo = rms > detector.current.umbral ? periodicidad(muestras, m.ctx.sampleRate) : 0;
        const r = detector.current.leer(rms, t, periodo);
        if (r.voz !== vozRef.current) {
          vozRef.current = r.voz;
          setHablando(r.voz);
        }
        if (r.calibrando !== calibRef.current) {
          calibRef.current = r.calibrando;
          setCalibrando(r.calibrando);
        }
        fuerza = r.fuerza;
      }
      const man = manual.current;
      const objetivo = man.boton || man.tecla ? FUERZA_MANUAL : 0;
      man.fuerza += (objetivo - man.fuerza) * Math.min(1, dt * 6); // el botón también sopla «suave»
      if (man.fuerza < 0.01) man.fuerza = 0;
      fuerza = Math.max(fuerza, man.fuerza);

      // 2) Física
      const e = estadoRef.current;
      let s = sim.current;
      if (e === 'navegar') {
        const r = pasoBarco(s, fuerza, dt);
        s = { x: r.x, v: r.v };
        if (r.alFinal) {
          sonar('choque');
          vibrar(80);
          setAviso({ tipo: 'info', texto: '¡Te pasaste! La corriente te lleva a la salida.' });
          sim.current = s;
          iniciarRegreso();
        } else {
          const idx = muelleCercano(s.x, muelles, TOLERANCIA);
          const a = atraque.current;
          if (idx !== a.idx) atraque.current = { idx, p: 0 };
          atraque.current.p = avanzarAtraque(atraque.current.p, idx >= 0 && Math.abs(s.v) < VEL_ATRACAR, dt);
          if (idx >= 0 && atraque.current.p >= 1) {
            sim.current = s;
            resolver.current(idx);
          }
        }
      } else if (e === 'regreso') {
        const x = s.x - velocidadRegreso(s.x) * dt;
        if (x <= RIO.inicio) {
          s = { x: RIO.inicio, v: 0 };
          cambiarEstado('navegar');
          setAviso((av) => (av?.tipo === 'info' ? null : av));
        } else s = { x, v: -velocidadRegreso(s.x) };
      } else {
        const r = pasoBarco(s, 0, dt);
        s = { x: r.x, v: r.v };
      }
      if (estadoRef.current !== 'navegar' && atraque.current.p) atraque.current = { idx: -1, p: 0 };
      sim.current = s;

      const idxCerca = estadoRef.current === 'regreso' ? -1 : muelleCercano(s.x, muelles, TOLERANCIA);
      if (idxCerca !== cercaRef.current) {
        cercaRef.current = idxCerca;
        setCerca(idxCerca);
      }

      // 3) Dibujo directo (sin React)
      const vel = Math.abs(s.v) / BARCO.velMax;
      const balanceo = quieto ? 0 : Math.sin(t / 420) * 1.6;
      const inclinacion = quieto ? 0 : Math.max(-6, Math.min(6, s.v * 0.035));
      barco.current?.setAttribute('transform', `translate(${s.x.toFixed(2)} ${(Y_BARCO + balanceo).toFixed(2)}) rotate(${inclinacion.toFixed(2)})`);
      const panza = 4 + fuerza * 14; // la vela se infla al soplar
      vela.current?.setAttribute('d', `M2 -44 L2 -6 L22 -6 Q${(14 + panza).toFixed(1)} -22 2 -44 Z`);
      if (viento.current) {
        viento.current.setAttribute('opacity', (fuerza * 0.95).toFixed(2));
        viento.current.setAttribute('stroke-dashoffset', quieto ? '0' : String(Math.round((t / 6) % 60)));
      }
      estela.current?.setAttribute('opacity', (Math.min(1, vel * 1.4) * 0.85).toFixed(2));
      if (anillo.current) {
        const a = atraque.current;
        if (a.idx >= 0 && a.p > 0.02) {
          anillo.current.setAttribute('transform', `translate(${muelles[a.idx]} ${Y_BARCO - 14})`);
          anillo.current.setAttribute('opacity', '1');
          anillo.current.lastChild.setAttribute('stroke-dashoffset', (ANILLO * (1 - a.p)).toFixed(1));
        } else anillo.current.setAttribute('opacity', '0');
      }
      if (olas.current && !quieto) olas.current.setAttribute('transform', `translate(${(-((t / 40) % 40)).toFixed(1)} 0)`);
      if (medidor.current) medidor.current.style.width = `${Math.round(fuerza * 100)}%`;

      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, muelles]);

  // ---------- Botón «mantén presionado» ----------
  const presionar = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    manual.current.boton = true;
    setPresionado(true);
  };
  const soltarBoton = () => {
    manual.current.boton = false;
    setPresionado(false);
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
    setCerca(-1);
    cercaRef.current = -1;
    sim.current = { x: RIO.inicio, v: 0 };
    manual.current = { boton: false, tecla: false, fuerza: 0 };
    cambiarEstado('navegar');
    prepararRonda(0);
  };

  const empezar = async () => {
    setFase('preparando');
    await activarMicro(); // getUserMedia se llama antes de cualquier await: conserva el gesto del clic
    if (!montado.current) return;
    reiniciarPartida();
    setFase('juego');
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Sailboat}
        titulo={actividad.titulo || 'Sopla y navega'}
        instruccion={actividad.instruccion || 'Sopla al micrófono para mover el barquito. Detente frente al muelle de la respuesta correcta.'}
        color="#0284c7"
        reglas={['3 vidas', 'Sopla para avanzar', 'Quédate quieto para atracar']}
        onJugar={empezar}
      />
    );

  if (fase === 'preparando')
    return (
      <div className="tarjeta text-center" role="status" aria-live="polite">
        <span className="mx-auto flex size-20 animate-pulse items-center justify-center rounded-3xl bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">
          <Mic className="size-10" aria-hidden="true" />
        </span>
        <p className="mt-4 text-xl font-black">Preparando el micrófono…</p>
        <p className="mt-1 font-bold text-suave">Si aparece un aviso, toca «Permitir».</p>
      </div>
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Atracaste en ${aciertos} ${aciertos === 1 ? 'muelle correcto' : 'muelles correctos'}!`}
        onRepetir={empezar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, modo, mejorRacha, fallos } })}
      />
    );

  const anchoCartel = n <= 2 ? 180 : 136;
  const textoMuelle = (k) => ronda.opciones[orden[k]] ?? '';
  const ayuda =
    modo === 'micro'
      ? calibrando
        ? 'Shhh… escuchando el silencio.'
        : 'Sopla para avanzar. Deja de soplar para frenar.'
      : tactil
        ? 'Mantén presionado el botón para soplar.'
        : 'Mantén Espacio (o →) para soplar.';

  return (
    <div className="tarjeta overflow-hidden inf-sopla">
      <style>{ESTILOS_INFANTIL}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="inf-cinta mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      {/* Modo de control activo */}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        {modo === 'micro' ? (
          <span className="chip bg-sky-100 text-sky-800">
            <Mic className="size-4" aria-hidden="true" /> Sopla al micrófono
          </span>
        ) : tactil ? (
          <span className="chip bg-violet-100 text-violet-800">
            <Hand className="size-4" aria-hidden="true" /> Mantén presionado para soplar
          </span>
        ) : (
          <span className="chip bg-violet-100 text-violet-800">
            <Keyboard className="size-4" aria-hidden="true" /> Espacio o → para soplar · Inicio para volver
          </span>
        )}
        {modo === 'micro' && (
          <>
            <button
              type="button"
              className="min-h-8 font-extrabold text-marca-700 underline"
              onClick={() => {
                detector.current.recalibrar();
                calibRef.current = true;
                setCalibrando(true);
              }}
            >
              Recalibrar
            </button>
            <button type="button" className="min-h-8 font-extrabold text-marca-700 underline" onClick={() => usarBoton(null)}>
              Usar botón
            </button>
          </>
        )}
        {modo === 'boton' && motivo !== 'inseguro' && motivo !== 'sinmicro' && (
          <button type="button" className="min-h-8 font-extrabold text-marca-700 underline" onClick={activarMicro}>
            Probar micrófono
          </button>
        )}
      </div>

      {modo === 'boton' && motivo && (
        <p className="mb-3 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm font-bold text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-800">
          <MicOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{MOTIVOS[motivo]} ¡No pasa nada! Juega con el botón grande.</span>
        </p>
      )}

      <div className="escenario relative [--ratio:1.33] [--reservado:23rem]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none rounded-3xl shadow-inner ring-4 ring-sky-900/15 select-none"
          role="img"
          aria-label={`Río con ${n} muelles: ${orden.map((o, k) => `muelle ${k + 1}, ${ronda.opciones[o]}`).join('; ')}.`}
        >
          <defs>
            <linearGradient id="sopla-agua" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#38bdf8" />
              <stop offset="1" stopColor="#0284c7" />
            </linearGradient>
          </defs>

          {/* Orillas con césped y río */}
          <rect x="0" y="0" width={W} height={RIO_ARRIBA} fill="#86efac" />
          <rect x="0" y={RIO_ABAJO} width={W} height={H - RIO_ABAJO} fill="#86efac" />
          <rect x="0" y={RIO_ARRIBA - 6} width={W} height="8" fill="#d6b77a" />
          <rect x="0" y={RIO_ABAJO - 2} width={W} height="8" fill="#d6b77a" />
          <rect x="0" y={RIO_ARRIBA} width={W} height={RIO_ABAJO - RIO_ARRIBA} fill="url(#sopla-agua)" />
          {/* Matitas decorativas */}
          {[[18, 30], [60, 70], [372, 40], [210, 290], [120, 282], [300, 278]].map(([x, y]) => (
            <path key={`${x}-${y}`} d={`M${x} ${y} q-4 -9 -8 -10 M${x} ${y} q0 -10 2 -13 M${x} ${y} q4 -8 8 -9`} stroke="#16a34a" strokeWidth="2" fill="none" strokeLinecap="round" />
          ))}
          {/* Olas que se desplazan */}
          <g ref={olas} stroke="#ffffff" strokeOpacity=".45" strokeWidth="2" fill="none" strokeLinecap="round">
            {[118, 142, 176, 190].map((y, f) => (
              <path key={y} d={Array.from({ length: 12 }, (_, k) => `M${k * 40 + (f % 2) * 20} ${y} q6 -4 12 0`).join(' ')} />
            ))}
          </g>

          {/* Salida */}
          <g transform={`translate(${RIO.inicio - 22} ${RIO_ABAJO + 14})`}>
            <rect x="0" y="0" width="3" height="34" fill="#78350f" />
            <path d="M3 1 L26 8 L3 15 Z" fill="#16a34a" />
            <text x="-2" y="52" fill="#14532d" fontSize="12" fontWeight="900">
              Salida
            </text>
          </g>

          {/* Boyas del final del río */}
          {[112, 132, 152, 172, 192].map((y, k) => (
            <g key={y} transform={`translate(${RIO.fin + 10} ${y})`}>
              <circle r="6" fill={k % 2 ? '#ffffff' : '#dc2626'} stroke="#7f1d1d" strokeWidth="1.2" />
            </g>
          ))}

          {/* Muelles con su cartel */}
          {muelles.map((mx, k) => {
            const arriba = k % 2 === 0;
            const texto = textoMuelle(k);
            const probada = probadas.includes(k);
            const ajuste = ajustarEtiqueta(texto, anchoCartel - 14, { altoMax: 50, max: 22, min: 10 });
            const altoCartel = Math.min(64, Math.max(40, ajuste.alto + 14));
            const cx = Math.min(W - anchoCartel / 2 - 4, Math.max(anchoCartel / 2 + 4, mx));
            const yCartel = arriba ? 80 - altoCartel : RIO_ABAJO + 22;
            const centroY = yCartel + altoCartel / 2;
            const interlinea = ajuste.tam * 1.12;
            const color = probada ? '#64748b' : COLORES[k % COLORES.length];
            const activo = cerca === k && estado === 'navegar';
            return (
              <g key={k} opacity={probada ? 0.6 : 1}>
                {/* Zona de atraque en el agua */}
                <rect x={mx - 24} y={RIO_ARRIBA + 22} width="48" height={RIO_ABAJO - RIO_ARRIBA - 44} rx="12" fill={color} fillOpacity={activo ? 0.35 : 0.18} stroke="#ffffff" strokeOpacity=".8" strokeWidth="2" strokeDasharray="6 5" />
                {/* Muelle de madera */}
                <g fill="#a16207" stroke="#713f12" strokeWidth="1.5">
                  <rect x={mx - 15} y={arriba ? RIO_ARRIBA - 12 : RIO_ABAJO - 18} width="30" height="30" rx="3" />
                  <line x1={mx - 15} y1={arriba ? RIO_ARRIBA - 2 : RIO_ABAJO - 8} x2={mx + 15} y2={arriba ? RIO_ARRIBA - 2 : RIO_ABAJO - 8} />
                  <line x1={mx - 15} y1={arriba ? RIO_ARRIBA + 8 : RIO_ABAJO + 2} x2={mx + 15} y2={arriba ? RIO_ARRIBA + 8 : RIO_ABAJO + 2} />
                </g>
                {/* Poste del cartel */}
                <line x1={mx} y1={arriba ? yCartel + altoCartel : RIO_ABAJO + 12} x2={mx} y2={arriba ? RIO_ARRIBA - 12 : yCartel} stroke="#713f12" strokeWidth="4" />
                {/* Cartel */}
                <g className={celebra === k ? 'gol-red' : undefined}>
                  <rect
                    x={cx - anchoCartel / 2}
                    y={yCartel}
                    width={anchoCartel}
                    height={altoCartel}
                    rx="12"
                    fill={color}
                    stroke={activo || celebra === k ? '#FACC15' : '#ffffff'}
                    strokeWidth={activo || celebra === k ? 4 : 2.5}
                  />
                  <text x={cx} y={centroY - ((ajuste.lineas.length - 1) * interlinea) / 2} textAnchor="middle" dominantBaseline="central" fill="#fff" fontWeight="900" fontSize={ajuste.tam} style={{ pointerEvents: 'none' }}>
                    {ajuste.lineas.map((l, j) => (
                      <tspan key={j} x={cx} dy={j ? interlinea : 0}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                </g>
                {probada && (
                  <text x={cx + anchoCartel / 2 - 10} y={yCartel + 4} textAnchor="middle" dominantBaseline="central" fontSize="18" aria-hidden="true">
                    ❌
                  </text>
                )}
              </g>
            );
          })}

          {/* Anillo de «atracando» (progreso ~1 s) */}
          <g ref={anillo} opacity="0" style={{ pointerEvents: 'none' }}>
            <circle r="30" fill="none" stroke="#ffffff" strokeOpacity=".6" strokeWidth="7" />
            <circle r="30" fill="none" stroke="#FACC15" strokeWidth="7" strokeLinecap="round" strokeDasharray={ANILLO} strokeDashoffset={ANILLO} transform="rotate(-90)" />
          </g>

          {/* Barquito de vela */}
          <g ref={barco} transform={`translate(${RIO.inicio} ${Y_BARCO})`}>
            {/* Estela */}
            <g ref={estela} opacity="0" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" fill="none">
              <path d="M-26 8 q-10 -3 -20 0" />
              <path d="M-28 13 q-12 3 -24 0" />
            </g>
            {/* Viento que sopla la vela */}
            <g ref={viento} opacity="0" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="10 8" fill="none">
              <path d="M-58 -34 h30" />
              <path d="M-64 -22 h36" />
              <path d="M-56 -10 h26" />
            </g>
            <ellipse cx="0" cy="13" rx="26" ry="4" fill="#0c4a6e" opacity=".3" />
            {/* Casco */}
            <path d="M-25 0 L25 0 L17 12 L-17 12 Z" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.5" strokeLinejoin="round" />
            <rect x="-22" y="2" width="44" height="3" fill="#ffffff" opacity=".85" />
            {/* Mástil, vela y banderín */}
            <rect x="-1" y="-48" width="3" height="48" fill="#78350f" />
            <path d="M-2 -42 L-20 -6 L-2 -6 Z" fill="#fde68a" stroke="#b45309" strokeWidth="1" />
            <path ref={vela} d="M2 -44 L2 -6 L22 -6 Q18 -22 2 -44 Z" fill="#ffffff" stroke="#94a3b8" strokeWidth="1" strokeLinejoin="round" />
            <path d="M2 -48 L12 -45 L2 -42 Z" fill="#2563eb" />
          </g>
        </svg>

        {celebra != null && (
          <div className="pointer-events-none absolute inset-x-0 top-[36%] flex justify-center" aria-hidden="true">
            <span className="gol-texto text-4xl font-black tracking-tight text-[#FACC15] sm:text-5xl">¡Llegaste!</span>
          </div>
        )}
      </div>

      {/* Medidor de la fuerza del soplido */}
      <div className="mt-3 flex items-center gap-2" aria-hidden="true">
        <Wind className={`size-6 shrink-0 ${calibrando ? 'text-suave' : 'text-sky-600'}`} />
        <div className="relative h-5 flex-1 overflow-hidden rounded-full bg-slate-200 ring-1 ring-slate-300 dark:bg-slate-700 dark:ring-slate-600">
          <div ref={medidor} className="h-full w-0 rounded-full bg-linear-to-r from-sky-400 via-emerald-400 to-amber-400" />
          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
            {calibrando ? 'Shhh… escuchando el silencio' : hablando ? 'Eso es tu voz: ¡sopla sin hablar!' : 'Fuerza del soplido'}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
        {modo === 'boton' && (
          <button
            type="button"
            className={`flex min-h-16 flex-1 touch-none items-center justify-center gap-2 rounded-2xl border-2 border-[#0F172A] px-5 text-lg font-black text-[#0F172A] transition select-none sm:text-xl ${presionado ? 'translate-y-[3px] bg-[#FDE047] shadow-none' : 'bg-[#FACC15] shadow-[0_4px_0_0_#0F172A]'}`}
            onPointerDown={presionar}
            onPointerUp={soltarBoton}
            onPointerCancel={soltarBoton}
            onLostPointerCapture={soltarBoton}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
              if (e.code === 'Enter') {
                e.preventDefault();
                manual.current.boton = true;
                setPresionado(true);
              }
            }}
            onKeyUp={(e) => e.code === 'Enter' && soltarBoton()}
            aria-pressed={presionado}
            aria-label="Mantén presionado para soplar"
          >
            <Wind className="size-6" aria-hidden="true" /> {presionado ? '¡Soplando!' : 'Mantén presionado para soplar'}
          </button>
        )}
        <Boton variante="secundario" onClick={volverSalida} disabled={estado !== 'navegar'} className={modo === 'boton' ? '' : 'sm:ml-auto'}>
          <Undo2 className="size-5" aria-hidden="true" /> Volver a la salida
        </Boton>
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : aviso?.tipo === 'info' ? 'text-amber-600' : 'text-suave'}`}
      >
        {aviso?.texto || (cerca >= 0 && estado === 'navegar' ? 'Atracando… ¡quédate quieto!' : ayuda)}
      </p>
    </div>
  );
}

const ESTILOS_INFANTIL = `
/* Estilo infantil (celeste): fondo suave, cinta de la pregunta de color fuerte, chips amarillos, escena con borde y botones que se hunden. */
.tarjeta.inf-sopla, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-sopla { background: linear-gradient(160deg, #e0f2fe 0%, #f0f9ff 60%, #ecfeff 100%) !important; border: 2px solid #bae6fd !important; }
:root.oscuro .tarjeta.inf-sopla, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-sopla { background: linear-gradient(160deg, #132433 0%, #16222e 60%, #11282e 100%) !important; border-color: #075985 !important; }
.inf-sopla .inf-cinta { align-items: center; background: #0369a1; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #075985; padding: .45rem .7rem; }
.inf-sopla .inf-cinta h2 { color: #fff; }
.inf-sopla .inf-cinta > button { background: #fff; color: #0284c7; }
.inf-sopla > .mb-3.space-y-2 .tabular-nums, .inf-sopla .chip:not(button) { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; font-weight: 900; }
.inf-sopla > .mb-3.space-y-2 .tabular-nums { padding: .05rem .6rem; }
.inf-sopla > .mb-3.space-y-2 > div > div:first-child { flex: 1 1 auto; white-space: normal; }
.inf-sopla > .mb-3.space-y-2 > div > div:first-child .chip { white-space: normal; }
.inf-sopla .chip:not(button) :is(span, svg) { color: inherit; }
.inf-sopla :is(button.underline, button.chip, .mb-3.space-y-2 button) { --k: #0284c7; display: inline-flex; align-items: center; gap: .3rem; padding: .25rem .7rem; border: 2px solid var(--k); border-radius: 999px; background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); color: var(--k); font-weight: 900; text-decoration: none; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); transition: transform .1s, box-shadow .1s; }
.inf-sopla .mb-3.space-y-2 button { padding: 0; justify-content: center; border-radius: .9rem; }
:root.oscuro .inf-sopla :is(button.underline, button.chip, .mb-3.space-y-2 button) { color: #7dd3fc; border-color: #7dd3fc; }
.inf-sopla :is(button.underline, button.chip, .mb-3.space-y-2 button):hover { transform: translateY(-1px); }
.inf-sopla :is(button.underline, button.chip, .mb-3.space-y-2 button):active { transform: translateY(2px); box-shadow: none; }
.inf-sopla .escenario { border: 2px solid #38bdf8; border-radius: 1.6rem; box-shadow: 0 11px 24px -9px #0369a1; }
:root.oscuro .inf-sopla .escenario { border-color: #0369a1; box-shadow: 0 11px 24px -9px #075985; }
.inf-sopla [role="status"].text-suave, .inf-sopla [role="status"] .text-suave { color: #0284c7; }
:root.oscuro .inf-sopla [role="status"].text-suave, :root.oscuro .inf-sopla [role="status"] .text-suave { color: #7dd3fc; }
@media (max-width: 640px) {
  .tarjeta.inf-sopla, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-sopla { padding: .5rem !important; border-width: 2px !important; }
  .inf-sopla .escenario { border-width: 2px; border-radius: 1.25rem; box-shadow: 0 9px 20px -7px #0369a1; }
  .inf-sopla .inf-cinta { padding: .35rem .5rem; }
}
`;
