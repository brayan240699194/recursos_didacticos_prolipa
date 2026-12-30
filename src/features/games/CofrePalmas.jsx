import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Mic, Music, RotateCcw } from 'lucide-react';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { bytesAMuestras, periodicidad, rmsDe } from '../../dominio/juegos/soplido.js';
import { frecuenciaDe, INTENTOS_PALMAS, PULSO_MS, REFRACTARIO_MS, SILENCIO_FIN_MS, compararPatron, configPalmas, crearDetectorGolpes, puntosPalmas } from '../../dominio/juegos/palmasLogica.js';

// Cofre de las palmas (micrófono)
// Cada ronda es un cofre con candado. Se abre dando palmas (o golpecitos en la mesa):
//   - sílabas: el juego dice la palabra y el estudiante da una palma por sílaba;
//   - ritmo:   el juego toca un patrón (los círculos se encienden) y el estudiante lo repite.
// Mientras el juego habla o toca, el micrófono no cuenta. La respuesta termina 1,5 s después del último golpe.
// 2 intentos por ronda; después se muestra la solución. Sin micrófono: botón «👏» o barra espaciadora.
//
// { tipo: 'ritmo-palmas', titulo?, instruccion?, modo: 'silabas'|'ritmo', nivel, rondas, palabras?: ['🦋 mariposa', …] }

const W = 400;
const H = 300;
const Y_CIRCULOS = 118;
const ESPERA_SIN_GOLPES_MS = 9000;

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

const COLOR_CIRCULO = {
  apagado: { fill: '#ffffff1f', stroke: '#ffffff80' },
  demo: { fill: '#38bdf8', stroke: '#e0f2fe' },
  golpe: { fill: '#facc15', stroke: '#fef9c3' },
  bien: { fill: '#22c55e', stroke: '#dcfce7' },
  mal: { fill: '#f43f5e', stroke: '#ffe4e6' },
};

/** x de `m` círculos repartidos por igual alrededor del centro. */
function parejos(m) {
  const gap = Math.min(58, 300 / Math.max(m - 1, 1));
  const inicio = W / 2 - (gap * (m - 1)) / 2;
  return { xs: Array.from({ length: m }, (_, k) => inicio + k * gap), r: Math.max(7, Math.min(17, gap / 2 - 3)) };
}

/** x de los golpes de un patrón: la distancia muestra el ritmo (juntos = rápido). */
function segunRitmo(tiempos) {
  const span = tiempos.at(-1) || 1;
  const ancho = Math.min(300, span * 72);
  const inicio = W / 2 - ancho / 2;
  return { xs: tiempos.map((t) => inicio + (t / span) * ancho), r: 13 };
}

export default function CofrePalmas({ actividad, onComplete }) {
  const [partida, setPartida] = useState(() => configPalmas(actividad));
  // Celular en vertical: la cueva crece hacia arriba y abajo (más cielo y piso) para llenar la pantalla.
  const [alto] = useState(() => (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches ? { arriba: 110, abajo: 60 } : { arriba: 0, abajo: 0 }));
  const { rondas } = partida;
  const total = rondas.length;
  const { hablar } = useSpeechSynthesis();
  const tactil = useMemo(esTactil, []);

  const [fase, setFase] = useState('inicio'); // inicio | preparando | juego | fin
  const [modo, setModo] = useState('micro'); // micro | boton
  const [motivo, setMotivo] = useState(null);
  const [calibrando, setCalibrando] = useState(false);
  const [i, setI] = useState(0);
  const [intento, setIntento] = useState(1);
  const [paso, setPasoEstado] = useState('demo'); // demo | turno | bien | mal | solucion
  const [golpes, setGolpes] = useState([]);
  const [demoIdx, setDemoIdx] = useState(-1);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [confeti, setConfeti] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok'|'mal'|'info', texto }

  const micro = useRef(null); // { ctx, stream, analyser, buf, bytes }
  const detector = useRef(crearDetectorGolpes());
  const calibRef = useRef(false);
  const modoRef = useRef(modo);
  modoRef.current = modo;
  const pasoRef = useRef('demo');
  const golpesRef = useRef([]);
  const rondaRef = useRef(0);
  const intentoRef = useRef(1);
  const rachaRef = useRef(0);
  const ultimoGolpe = useRef(-Infinity);
  const temporizadores = useRef([]);
  const finTimer = useRef(null);
  const montado = useRef(true);
  const medidor = useRef(null);

  const setPaso = (p) => {
    pasoRef.current = p;
    setPasoEstado(p);
  };
  const despues = (ms, fn) => {
    temporizadores.current.push(setTimeout(fn, ms));
  };
  const limpiarTemporizadores = () => {
    temporizadores.current.forEach(clearTimeout);
    temporizadores.current = [];
    clearTimeout(finTimer.current);
  };

  // ---------- Micrófono (como «Sopla y navega»: sin conectar a los altavoces, sin filtros del navegador) ----------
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
      ctx = new AC();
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
      analyser.fftSize = 1024; // ~21 ms: una palma entra entera en la ventana
      analyser.smoothingTimeConstant = 0;
      fuente.connect(analyser); // no se conecta a los altavoces: sin eco
      micro.current = { ctx, stream, analyser, buf: new Float32Array(analyser.fftSize), bytes: new Uint8Array(analyser.fftSize) };
      stream.getAudioTracks().forEach((t) => t.addEventListener('ended', () => montado.current && usarBoton('error')));
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      ctx.close?.();
      return usarBoton('error');
    }
    detector.current = crearDetectorGolpes();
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
      clearTimeout(finTimer.current);
      liberarMicro();
    };
  }, [liberarMicro]);

  // ---------- Flujo de cada ronda ----------
  const avanzar = () => {
    const idx = rondaRef.current;
    if (idx + 1 >= total) {
      sonar('victoria');
      setFase('fin');
      return;
    }
    empezarRonda(idx + 1, 1);
  };

  const turno = () => {
    setPaso('turno');
    setDemoIdx(-1);
    const ahora = performance.now();
    ultimoGolpe.current = ahora; // el final del sonido del juego no cuenta como palma
    detector.current.silenciar(ahora);
    const idx = rondaRef.current;
    const n = intentoRef.current;
    despues(ESPERA_SIN_GOLPES_MS, () => {
      if (pasoRef.current !== 'turno' || rondaRef.current !== idx || intentoRef.current !== n || golpesRef.current.length) return;
      setAviso({
        tipo: 'info',
        texto: modoRef.current === 'micro' ? 'No te escucho… aplaude más fuerte, cerca del micrófono.' : 'Toca el botón 👏 para dar cada palma.',
      });
    });
  };

  const demo = (idx) => {
    const ronda = rondas[idx];
    setPaso('demo');
    setDemoIdx(-1);
    if (ronda.tipo === 'ritmo') {
      ronda.tiempos.forEach((t, k) =>
        despues(450 + t * PULSO_MS, () => {
          setDemoIdx(k);
          sonar('click');
        }),
      );
      despues(450 + ronda.tiempos.at(-1) * PULSO_MS + 650, () => {
        if (rondaRef.current === idx && pasoRef.current === 'demo') turno();
      });
      return;
    }
    // Sílabas: el juego dice la palabra (sin marcar las sílabas: eso es lo que el estudiante descubre).
    let listo = false;
    const pasar = () => {
      if (listo || !montado.current || rondaRef.current !== idx || pasoRef.current !== 'demo') return;
      listo = true;
      despues(250, turno);
    };
    despues(350, () => {
      hablar(ronda.palabra, { lento: true }).then(pasar, pasar);
    });
    despues(4500, pasar); // por si la voz del navegador no avisa que terminó
  };

  const empezarRonda = (idx, nIntento) => {
    limpiarTemporizadores();
    rondaRef.current = idx;
    intentoRef.current = nIntento;
    golpesRef.current = [];
    setGolpes([]);
    setI(idx);
    setIntento(nIntento);
    setAviso(null);
    demo(idx);
  };

  /** Reproduce la solución encendiendo cada círculo con un golpe. */
  const mostrarSolucion = (ronda, alTerminar) => {
    ronda.tiempos.forEach((t, k) =>
      despues(500 + t * PULSO_MS, () => {
        setDemoIdx(k);
        sonar('click');
      }),
    );
    despues(500 + ronda.tiempos.at(-1) * PULSO_MS + 1800, alTerminar);
  };

  const evaluar = () => {
    if (pasoRef.current !== 'turno') return;
    limpiarTemporizadores();
    const ronda = rondas[rondaRef.current];
    const res = compararPatron(ronda.tiempos, golpesRef.current, { ritmo: ronda.tipo === 'ritmo' });
    if (res.ok) {
      const nuevaRacha = rachaRef.current + 1;
      rachaRef.current = nuevaRacha;
      const ganados = puntosPalmas(intentoRef.current, nuevaRacha);
      setPaso('bien');
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      if (nuevaRacha % 3 === 0) setConfeti((c) => c + 1);
      sonar(nuevaRacha >= 3 ? 'racha' : 'correcto');
      vibrar([90, 60, 160]);
      setAviso({ tipo: 'ok', texto: `¡Cofre abierto!` });
      despues(2300, avanzar);
      return;
    }
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    const palmas = (n) => `${n} ${n === 1 ? 'palma' : 'palmas'}`;
    if (intentoRef.current < INTENTOS_PALMAS) {
      setPaso('mal');
      setAviso({
        tipo: 'mal',
        texto:
          res.motivo === 'ritmo'
            ? 'Casi: el ritmo no era ese. ¡Escucha otra vez!'
            : `Diste ${palmas(res.cantidad)}. ¡Escucha y prueba otra vez!`,
      });
      const idx = rondaRef.current;
      despues(2000, () => empezarRonda(idx, intentoRef.current + 1));
      return;
    }
    rachaRef.current = 0;
    setRacha(0);
    setPaso('solucion');
    setAviso({
      tipo: 'mal',
      texto: ronda.tipo === 'silabas' ? `Eran ${palmas(ronda.silabas.length)}: ${ronda.silabas.join(' · ')}` : 'Así era el ritmo. ¡Escucha!',
    });
    if (ronda.tipo === 'silabas') hablar(ronda.silabas.join(', '), { lento: true });
    mostrarSolucion(ronda, avanzar);
  };

  const registrarGolpe = (t, desdeBoton = false) => {
    if (pasoRef.current !== 'turno') return;
    if (t - ultimoGolpe.current < REFRACTARIO_MS) return;
    ultimoGolpe.current = t;
    golpesRef.current = [...golpesRef.current, t];
    setGolpes(golpesRef.current);
    setAviso((a) => (a?.tipo === 'info' ? null : a));
    if (desdeBoton) sonar('click');
    vibrar(25);
    clearTimeout(finTimer.current);
    const esperado = rondas[rondaRef.current].tiempos.length;
    if (golpesRef.current.length >= esperado + 3) evaluar();
    else finTimer.current = setTimeout(() => evaluarRef.current(), SILENCIO_FIN_MS);
  };
  const registrarRef = useRef(registrarGolpe);
  registrarRef.current = registrarGolpe;
  const evaluarRef = useRef(evaluar);
  evaluarRef.current = evaluar;

  // ---------- Bucle del micrófono: energía → golpes ----------
  useEffect(() => {
    if (fase !== 'juego' || modo !== 'micro') return undefined;
    let raf;
    const cuadro = (t) => {
      raf = requestAnimationFrame(cuadro);
      const m = micro.current;
      if (!m) return;
      let muestras = m.buf;
      if (m.analyser.getFloatTimeDomainData) m.analyser.getFloatTimeDomainData(m.buf);
      else {
        m.analyser.getByteTimeDomainData(m.bytes);
        muestras = bytesAMuestras(m.bytes, m.buf);
      }
      const rms = rmsDe(muestras);
      // La voz tiene tono (es periódica); una palma no: solo se mide cuando suena fuerte.
      const fuerte = rms > detector.current.umbral;
      const periodo = fuerte ? periodicidad(muestras, m.ctx.sampleRate) : 0;
      // Una palma suena aguda (chasquido); la voz y un golpe en la mesa, graves.
      const r = detector.current.leer(rms, t, periodo, fuerte ? frecuenciaDe(muestras, m.ctx.sampleRate) : 0);
      if (r.calibrando !== calibRef.current) {
        calibRef.current = r.calibrando;
        setCalibrando(r.calibrando);
      }
      if (medidor.current) medidor.current.style.width = `${Math.round(r.nivel * 100)}%`;
      if (r.golpe) registrarRef.current(r.en ?? t);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase, modo]);

  // ---------- Teclado: espacio = una palma ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      if (e.code !== 'Space' || e.repeat) return;
      if (e.target instanceof HTMLElement && e.target.closest('button, input, textarea, select')) return;
      e.preventDefault();
      registrarRef.current(performance.now(), true);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fase]);

  const iniciarPartida = (nueva) => {
    limpiarTemporizadores();
    rachaRef.current = 0;
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setConfeti(0);
    if (nueva) setPartida(nueva);
    setFase('juego');
    // La primera ronda empieza en el siguiente cuadro (con las rondas nuevas ya montadas).
    rondaRef.current = -1;
  };

  // Arranca la ronda 0 cuando la partida (nueva o repetida) entra en juego.
  useEffect(() => {
    if (fase === 'juego' && rondaRef.current === -1) empezarRonda(0, 1);
  });

  const empezar = async () => {
    setFase('preparando');
    await activarMicro(); // getUserMedia se llama antes de cualquier await: conserva el gesto del clic
    if (!montado.current) return;
    iniciarPartida(null);
  };

  if (!total) return <p className="tarjeta text-center font-bold">Esta actividad no tiene palabras para jugar.</p>;

  const esRitmo = partida.modo === 'ritmo';

  if (fase === 'inicio')
    return (
      <InicioJuego requiereGesto="ios"
        icono={Music}
        titulo={actividad.titulo || 'Cofre de las palmas'}
        instruccion={
          actividad.instruccion ||
          (esRitmo ? 'Escucha el ritmo y repítelo con palmas para abrir cada cofre.' : 'Escucha la palabra y da una palma por cada sílaba para abrir el cofre.')
        }
        color="#b45309"
        reglas={[esRitmo ? 'Repite el ritmo' : 'Una palma por sílaba', `${INTENTOS_PALMAS} intentos por cofre`, 'Sin micrófono: botón 👏']}
        onJugar={empezar}
      />
    );

  if (fase === 'preparando')
    return (
      <div className="tarjeta text-center" role="status" aria-live="polite">
        <span className="mx-auto flex size-20 animate-pulse items-center justify-center rounded-3xl bg-amber-100 text-amber-700">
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
        total={total}
        puntos={puntos}
        mensaje={`¡Abriste ${aciertos} ${aciertos === 1 ? 'cofre' : 'cofres'}!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidos.` : ''}`}
        onRepetir={() => iniciarPartida(configPalmas(actividad))}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos, mejorRacha, modo: partida.modo, control: modo } })}
      />
    );

  const ronda = rondas[i];
  if (!ronda) return null;
  const abierto = paso === 'bien';
  const verSolucion = paso === 'bien' || paso === 'solucion';

  // Círculos: en ritmo, el patrón (la distancia muestra el ritmo); en sílabas, solo las palmas dadas
  // (no se adelanta cuántas son) y, al terminar, una por sílaba con su texto.
  let circulos = [];
  if (esRitmo || verSolucion) {
    const { xs, r } = esRitmo ? segunRitmo(ronda.tiempos) : parejos(ronda.tiempos.length);
    circulos = xs.map((x, k) => {
      let estado = 'apagado';
      if (paso === 'bien') estado = 'bien';
      else if (demoIdx >= k && (paso === 'solucion' || (paso === 'demo' && demoIdx === k))) estado = paso === 'solucion' ? 'golpe' : 'demo';
      else if (paso === 'turno' && k < golpes.length) estado = 'golpe';
      else if (paso === 'mal' && k < golpes.length) estado = 'mal';
      return { x, r, estado, texto: !esRitmo && verSolucion ? ronda.silabas[k] : null, pulso: (paso === 'demo' || paso === 'solucion') && demoIdx === k };
    });
  } else if (golpes.length) {
    const { xs, r } = parejos(golpes.length);
    circulos = xs.map((x) => ({ x, r, estado: paso === 'mal' ? 'mal' : 'golpe' }));
  }

  const ayuda =
    paso === 'demo'
      ? esRitmo
        ? 'Escucha el ritmo…'
        : 'Escucha la palabra…'
      : modo === 'micro' && calibrando
        ? 'Shhh… escuchando el silencio.'
        : esRitmo
          ? modo === 'micro'
            ? 'Repite el ritmo con palmas.'
            : 'Repite el ritmo con el botón 👏.'
          : modo === 'micro'
            ? 'Da una palma por cada sílaba.'
            : 'Toca 👏 una vez por cada sílaba.';
  const mensaje = aviso?.texto || ayuda;

  return (
    <div className="tarjeta overflow-hidden inf-palmas">
      <style>{ESTILOS_INFANTIL}</style>
      <style>{ESTILOS}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} combo={racha} progreso={`${i + 1}/${total}`} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className={`chip ${intento > 1 ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>
          Intento {intento} de {INTENTOS_PALMAS}
        </span>
        <span className="flex-1" />
        {paso === 'turno' && !golpes.length && (
          <button type="button" className="min-h-8 font-extrabold text-marca-700 underline" onClick={() => empezarRonda(i, intento)}>
            <RotateCcw className="mr-1 inline size-4" aria-hidden="true" />
            {esRitmo ? 'Oír otra vez' : 'Oír la palabra'}
          </button>
        )}
        {modo === 'micro' ? (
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
        ) : (
          motivo !== 'inseguro' &&
          motivo !== 'sinmicro' && (
            <button type="button" className="min-h-8 font-extrabold text-marca-700 underline" onClick={activarMicro}>
              Probar micrófono
            </button>
          )
        )}
      </div>

      <div className="escenario relative [--reservado:22rem]" style={{ '--ratio': (W / (H + alto.arriba + alto.abajo)).toFixed(3) }}>
        <svg
          viewBox={`0 ${-alto.arriba} ${W} ${H + alto.arriba + alto.abajo}`}
          className="block w-full touch-none rounded-3xl shadow-inner ring-4 ring-amber-900/20 select-none"
          role="img"
          aria-label={
            esRitmo
              ? `Cofre con candado. Ritmo de ${ronda.tiempos.length} golpes. Llevas ${golpes.length}.`
              : `Cofre con candado. Palabra: ${ronda.palabra}. Llevas ${golpes.length} ${golpes.length === 1 ? 'palma' : 'palmas'}.`
          }
        >
          <defs>
            <linearGradient id="cp-fondo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#312e81" />
              <stop offset="1" stopColor="#1e1b4b" />
            </linearGradient>
            <radialGradient id="cp-brillo">
              <stop offset="0" stopColor="#fde047" stopOpacity=".95" />
              <stop offset="1" stopColor="#fde047" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="cp-madera" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#b45309" />
              <stop offset="1" stopColor="#78350f" />
            </linearGradient>
          </defs>
          <rect y={-alto.arriba} width={W} height={H + alto.arriba + alto.abajo} fill="url(#cp-fondo)" />
          {/* Piso de piedra */}
          <rect y="262" width={W} height={38 + alto.abajo} fill="#1e1b4b" />
          <path d="M0 262 H400" stroke="#4338ca" strokeWidth="3" />
          {/* Antorchas */}
          {[30, 370].map((x) => (
            <g key={x} aria-hidden="true">
              <rect x={x - 3} y="150" width="6" height="30" rx="2" fill="#78350f" />
              <ellipse cx={x} cy="144" rx="8" ry="12" fill="#f97316" className="cp-llama" />
              <ellipse cx={x} cy="147" rx="4" ry="7" fill="#fde047" />
            </g>
          ))}

          {/* Palabra o consigna del ritmo */}
          {esRitmo ? (
            <text x={W / 2} y="58" textAnchor="middle" fontSize="28" fontWeight="900" fill="#fef3c7">
              🥁 Ritmo {i + 1}
            </text>
          ) : (
            <text x={W / 2} y="62" textAnchor="middle" fontSize="36" fontWeight="900" fill="#ffffff" stroke="#1e1b4b" strokeWidth="6" paintOrder="stroke">
              {ronda.emoji ? `${ronda.emoji} ` : ''}
              {ronda.palabra}
            </text>
          )}

          {/* Círculos de golpes */}
          {circulos.map((c, k) => {
            const col = COLOR_CIRCULO[c.estado];
            return (
              <g key={`${paso}-${k}-${c.pulso ? demoIdx : 'x'}`}>
                <circle cx={c.x} cy={Y_CIRCULOS} r={c.r} fill={col.fill} stroke={col.stroke} strokeWidth="3" className={c.pulso || c.estado === 'golpe' ? 'cp-pulso' : undefined} />
                {c.texto && (
                  <text x={c.x} y={Y_CIRCULOS + c.r + 18} textAnchor="middle" fontSize="16" fontWeight="900" fill="#fef3c7">
                    {c.texto}
                  </text>
                )}
              </g>
            );
          })}
          {!circulos.length && paso === 'turno' && (
            <text x={W / 2} y={Y_CIRCULOS + 8} textAnchor="middle" fontSize="26" className="cp-latido" aria-hidden="true">
              👏
            </text>
          )}

          {/* Cofre */}
          <g key={paso === 'mal' || paso === 'solucion' ? `s${i}-${intento}-${paso}` : `c${i}`} className={paso === 'mal' || paso === 'solucion' ? 'cp-sacude' : undefined}>
            {abierto && <ellipse cx="200" cy="200" rx="95" ry="55" fill="url(#cp-brillo)" />}
            {/* Cuerpo */}
            <rect x="128" y="200" width="144" height="64" rx="6" fill="url(#cp-madera)" stroke="#451a03" strokeWidth="3" />
            <rect x="128" y="226" width="144" height="8" fill="#facc15" opacity=".85" />
            <rect x="150" y="200" width="10" height="64" fill="#facc15" opacity=".85" />
            <rect x="240" y="200" width="10" height="64" fill="#facc15" opacity=".85" />
            {/* Tesoro (se ve al abrir) */}
            {abierto && (
              <g>
                <ellipse cx="200" cy="202" rx="62" ry="9" fill="#fbbf24" />
                {[-40, -18, 6, 30].map((dx, k) => (
                  <text key={dx} x={200 + dx} y="196" fontSize="18" className="cp-moneda" style={{ animationDelay: `${k * 120}ms` }}>
                    {k % 2 ? '💎' : '🪙'}
                  </text>
                ))}
              </g>
            )}
            {/* Tapa (gira hacia atrás al abrir) */}
            <g
              style={{
                transformBox: 'view-box',
                transformOrigin: '128px 200px',
                transform: abierto ? 'rotate(-32deg) translate(-6px, -10px)' : 'none',
                transition: 'transform .55s cubic-bezier(.3,1.5,.5,1)',
              }}
            >
              <path d="M128 200 L128 180 Q128 160 150 160 L250 160 Q272 160 272 180 L272 200 Z" fill="url(#cp-madera)" stroke="#451a03" strokeWidth="3" />
              <rect x="150" y="160" width="10" height="40" fill="#facc15" opacity=".85" />
              <rect x="240" y="160" width="10" height="40" fill="#facc15" opacity=".85" />
            </g>
            {/* Candado (cae al abrir) */}
            <g
              style={{
                transform: abierto ? 'translateY(70px)' : 'none',
                opacity: abierto ? 0 : 1,
                transition: 'transform .5s ease-in, opacity .5s ease-in',
              }}
            >
              <path d="M190 204 V194 A10 10 0 0 1 210 194 V204" fill="none" stroke="#e5e7eb" strokeWidth="5" />
              <rect x="184" y="202" width="32" height="26" rx="5" fill="#fbbf24" stroke="#92400e" strokeWidth="2.5" />
              <circle cx="200" cy="213" r="3.5" fill="#78350f" />
              <rect x="198.5" y="214" width="3" height="8" fill="#78350f" />
            </g>
          </g>
        </svg>
      </div>

      {/* Medidor del micrófono */}
      {modo === 'micro' && (
        <div className="mt-3 flex items-center gap-2" aria-hidden="true">
          <Mic className={`size-5 shrink-0 ${calibrando ? 'text-suave' : 'text-amber-600'}`} />
          <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-slate-200 ring-1 ring-slate-300">
            <div ref={medidor} className="h-full w-0 rounded-full bg-linear-to-r from-amber-300 to-orange-500 transition-[width] duration-75" />
          </div>
        </div>
      )}

      {modo === 'boton' && (
        <div className="mt-3 flex flex-col items-center gap-1">
          <button
            type="button"
            className="flex min-h-16 w-full max-w-sm touch-none items-center justify-center gap-2 rounded-2xl border-2 border-[#451a03] bg-[#facc15] px-5 text-2xl font-black text-[#451a03] shadow-[0_4px_0_0_#451a03] transition select-none active:translate-y-[3px] active:shadow-none disabled:opacity-50"
            disabled={paso !== 'turno'}
            onPointerDown={(e) => {
              e.preventDefault();
              registrarGolpe(performance.now(), true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                registrarGolpe(performance.now(), true);
              }
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            👏 Palma
          </button>
          {!tactil && (
            <span className="flex items-center gap-1 text-xs font-bold text-suave">
              <Keyboard className="size-4" aria-hidden="true" /> o la barra espaciadora
            </span>
          )}
        </div>
      )}

      <p
        role="status"
        aria-live="polite"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-700' : aviso?.tipo === 'mal' ? 'text-rose-700' : aviso?.tipo === 'info' ? 'text-amber-800' : 'text-suave'}`}
      >
        {mensaje}
      </p>
    </div>
  );
}

const ESTILOS = `
  @keyframes cp-sacude { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-8px) } 40% { transform: translateX(8px) } 60% { transform: translateX(-5px) } 80% { transform: translateX(5px) } }
  .cp-sacude { animation: cp-sacude .45s ease-in-out; }
  @keyframes cp-pulso { 0% { transform: scale(1) } 40% { transform: scale(1.35) } 100% { transform: scale(1) } }
  .cp-pulso { animation: cp-pulso .3s ease-out; transform-box: fill-box; transform-origin: center; }
  @keyframes cp-moneda { 0% { transform: translateY(0); opacity: 0 } 20% { opacity: 1 } 100% { transform: translateY(-70px); opacity: 0 } }
  .cp-moneda { animation: cp-moneda 1.1s ease-out forwards; opacity: 0; }
  @keyframes cp-llama { 0%, 100% { transform: scaleY(1) } 50% { transform: scaleY(1.15) } }
  .cp-llama { animation: cp-llama .6s ease-in-out infinite; transform-box: fill-box; transform-origin: bottom; }
  @keyframes cp-latido { 0%, 100% { opacity: .55 } 50% { opacity: 1 } }
  .cp-latido { animation: cp-latido 1.2s ease-in-out infinite; }
  @media (prefers-reduced-motion: reduce) { .cp-sacude, .cp-pulso, .cp-llama, .cp-latido { animation: none } .cp-moneda { animation: none; opacity: 1 } }
`;

const ESTILOS_INFANTIL = `
/* Estilo infantil (turquesa): fondo suave, cinta de la pregunta de color fuerte, chips amarillos, escena con borde y botones que se hunden. */
.tarjeta.inf-palmas, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-palmas { background: linear-gradient(160deg, #f0fdfa 0%, #fef9c3 60%, #ccfbf1 100%) !important; border: 2px solid #99f6e4 !important; }
:root.oscuro .tarjeta.inf-palmas, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-palmas { background: linear-gradient(160deg, #13262a 0%, #262414 60%, #11292b 100%) !important; border-color: #115e59 !important; }
.inf-palmas .inf-cinta { align-items: center; background: #0f766e; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #115e59; padding: .45rem .7rem; }
.inf-palmas .inf-cinta h2 { color: #fff; }
.inf-palmas .inf-cinta > button { background: #fff; color: #0d9488; }
.inf-palmas > .mb-3.space-y-2 .tabular-nums, .inf-palmas .chip:not(button) { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; font-weight: 900; }
.inf-palmas > .mb-3.space-y-2 .tabular-nums { padding: .05rem .6rem; }
.inf-palmas > .mb-3.space-y-2 > div > div:first-child { flex: 1 1 auto; white-space: normal; }
.inf-palmas > .mb-3.space-y-2 > div > div:first-child .chip { white-space: normal; }
.inf-palmas .chip:not(button) :is(span, svg) { color: inherit; }
.inf-palmas :is(button.underline, button.chip, .mb-3.space-y-2 button) { --k: #0d9488; display: inline-flex; align-items: center; gap: .3rem; padding: .25rem .7rem; border: 2px solid var(--k); border-radius: 999px; background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); color: var(--k); font-weight: 900; text-decoration: none; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); transition: transform .1s, box-shadow .1s; }
.inf-palmas .mb-3.space-y-2 button { padding: 0; justify-content: center; border-radius: .9rem; }
:root.oscuro .inf-palmas :is(button.underline, button.chip, .mb-3.space-y-2 button) { color: #5eead4; border-color: #5eead4; }
.inf-palmas :is(button.underline, button.chip, .mb-3.space-y-2 button):hover { transform: translateY(-1px); }
.inf-palmas :is(button.underline, button.chip, .mb-3.space-y-2 button):active { transform: translateY(2px); box-shadow: none; }
.inf-palmas .escenario > svg { border: 2px solid #2dd4bf; border-radius: 1.6rem; box-shadow: 0 11px 24px -9px #0f766e; }
:root.oscuro .inf-palmas .escenario > svg { border-color: #0f766e; box-shadow: 0 11px 24px -9px #115e59; }
.inf-palmas [role="status"].text-suave, .inf-palmas [role="status"] .text-suave { color: #0f766e; }
:root.oscuro .inf-palmas [role="status"].text-suave, :root.oscuro .inf-palmas [role="status"] .text-suave { color: #5eead4; }
@media (max-width: 640px) {
  .tarjeta.inf-palmas, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.inf-palmas { padding: .5rem !important; border-width: 2px !important; }
  .inf-palmas .escenario > svg { border-width: 2px; border-radius: 1.25rem; box-shadow: 0 9px 20px -7px #0f766e; }
  .inf-palmas .inf-cinta { padding: .35rem .5rem; }
}
`;
