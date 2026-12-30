import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Hand, Mic, RotateCcw, Undo2, Wind } from 'lucide-react';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { Aviso, AvisoMotivo, BotonHerramienta, Cabecera, MarcoSensor, esTactil, iniciarBucle, mensajeAcierto, useMedidaEscena, vibrar } from './SensorUI.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { BARCO, RIO, avanzarAtraque, bytesAMuestras, crearDetectorSoplido, muelleCercano, pasoBarco, periodicidad, posicionesMuelles, puntoRio, rmsDe, tableroRio, velocidadRegreso } from '../../dominio/juegos/soplido.js';
import { limitar, mezclar } from '../../dominio/comun/utilidades.js';
import { seguidasTras } from '../../dominio/comun/animo.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Sopla y navega (micrófono, 1.º de Básica)
// El niño SOPLA al micrófono para impulsar el barquito por el río. Al dejar de soplar, el barco se frena solo.
// Si se queda casi quieto ~1 s frente a un muelle, atraca y elige esa respuesta.
// Sin micrófono: botón «Soplar» (o barra espaciadora / flecha → en PC).
// El río ocupa toda la pantalla: corre en horizontal (PC, celular girado) o en vertical (celular de pie, salida abajo).
//
// Decisión de UX: el río NO tiene corriente hacia atrás. Una corriente constante empujaría el barco
// mientras el niño intenta atracar (frustrante a los 5-6 años). En su lugar, si se pasa de largo llega a
// las boyas del final y la corriente lo devuelve, navegando suave, a la salida; además hay un botón
// «Volver a la salida» para recomenzar cuando quiera. Nunca hay teletransportes.
//
// { tipo: "sopla", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["Avanzar", "Girar"], correcta: 0, explicacion? }] }

const TOLERANCIA = 20; // distancia (u) al centro del muelle para atracar
const ZONA_AVISO = 42; // distancia (u) a la que el muelle se resalta al acercarse el barco
const VEL_ATRACAR = 14; // u/s: «casi quieto»
const ANILLO = 2 * Math.PI * 30;
// Color de cada cartel (texto blanco encima: contraste AA)
const COLORES = ['#1d4ed8', '#c2410c', '#7e22ce', '#be123c'];
const FUERZA_MANUAL = 0.72;
const EMPUJE_MINIMO = 280; // ms: un toque breve en el botón empuja al menos este tiempo y el barco sigue deslizándose
const ATAQUE_MANUAL = 14; // 1/s: el botón empuja casi de inmediato, así un toque breve da un buen empujón
const BOYAS = [0.12, 0.31, 0.5, 0.69, 0.88];
const TABLERO_INICIAL = tableroRio(0, 0);

/** Por qué se juega con el botón en vez del micrófono. */
const MOTIVOS = {
  inseguro: 'El micrófono necesita una página segura (https). Usa el botón.',
  denegado: 'Sin permiso para el micrófono. Permítelo en el candado de la dirección. Usa el botón.',
  sinmicro: 'No hay micrófono en este equipo. Usa el botón.',
  error: 'El micrófono no respondió. Usa el botón.',
};

/** Rectángulo del dibujo entre dos esquinas dadas como (posición a lo largo, posición a lo ancho). */
function caja(t, u0, v0, u1, v1) {
  const a = puntoRio(t, u0, v0);
  const b = puntoRio(t, u1, v1);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}

/** Pequeñas olas que se desplazan con el río (trazos cortos sobre el agua). */
function trazoOlas(t) {
  const { v0, v1 } = t.rio;
  const lineas = [0.18, 0.4, 0.62, 0.82].map((f) => v0 + (v1 - v0) * f);
  const partes = [];
  lineas.forEach((v, fila) => {
    for (let u = -40 - (fila % 2) * 20; u < t.largo + 80; u += 40) {
      const a = puntoRio(t, u, v);
      const b = puntoRio(t, u + 12, v);
      const m = puntoRio(t, u + 6, v - 4);
      partes.push(`M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${m.x.toFixed(1)} ${m.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
    }
  });
  return partes.join('');
}

export default function SoplaAvanza({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio'); // inicio | preparando | juego | fin
  const [modo, setModo] = useState('boton'); // micro | boton
  const [motivo, setMotivo] = useState(null);
  const [calibrando, setCalibrando] = useState(false);
  const [hablando, setHablando] = useState(false); // se oye voz (no soplido): el barco no avanza
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('navegar'); // navegar | regreso | pausa
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [orden, setOrden] = useState([]); // orden[muelle] = índice de la opción
  const [probadas, setProbadas] = useState([]); // muelles ya probados (incorrectos) en esta ronda
  const [cerca, setCerca] = useState(-1); // muelle frente al barco
  const [celebra, setCelebra] = useState(null); // muelle donde se acertó
  const [presionado, setPresionado] = useState(false);

  const ronda = rondas[i];
  const n = ronda?.opciones.length || 2;
  const escena = useRef(null);
  // El río se arma a la medida real de la escena (horizontal o vertical) y se vuelve a armar si cambia de forma.
  const { dim, tab } = useMedidaEscena(escena, fase === 'juego', tableroRio, TABLERO_INICIAL);
  const muelles = useMemo(() => posicionesMuelles(n), [n]);
  const olas = useMemo(() => trazoOlas(tab), [tab]);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  // Simulación en refs (60 fps sin re-renderizar React)
  const sim = useRef({ x: RIO.inicio, v: 0 });
  const estadoRef = useRef(estado);
  const modoRef = useRef(modo);
  modoRef.current = modo;
  const micro = useRef(null); // { ctx, stream, analyser, buf, bytes }
  const detector = useRef(crearDetectorSoplido());
  const calibRef = useRef(false);
  const vozRef = useRef(false);
  const manual = useRef({ boton: false, tecla: false, fuerza: 0, minimo: 0 });
  const atraque = useRef({ idx: -1, p: 0 });
  const cercaRef = useRef(-1);
  const temporizadores = useRef([]);
  const montado = useRef(true);
  const seguidas = useRef(0); // aciertos seguidos (solo para la frase de ánimo; nunca se muestra)
  // Elementos SVG/HTML que el bucle actualiza directamente
  const barco = useRef(null);
  const vela = useRef(null);
  const viento = useRef(null);
  const estela = useRef(null);
  const anillo = useRef(null);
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
      setAciertos((a) => a + 1);
      setCelebra(muelle);
      seguidas.current = seguidasTras(seguidas.current, true);
      setAviso({ tipo: 'ok', texto: mensajeAcierto(seguidas.current, ronda.explicacion) });
      despues(ronda.explicacion ? 2600 : 1800, () => {
        setAviso(null);
        if (i + 1 >= rondas.length) return setFase('fin');
        prepararRonda(i + 1);
        iniciarRegreso();
      });
    } else {
      vibrar([100, 50, 100]);
      sonar('incorrecto');
      setFallos((f) => f + 1);
      seguidas.current = 0;
      setProbadas((p) => [...p, muelle]);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? 'Esa no era.' : 'Se acabaron las vidas.' });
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
    if (fase !== 'juego' || !dim) return undefined;
    return iniciarBucle((t, dt) => {
      const T = tabRef.current;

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
      const objetivo = man.boton || man.tecla || t < man.minimo ? FUERZA_MANUAL : 0;
      man.fuerza += (objetivo - man.fuerza) * Math.min(1, dt * (objetivo > man.fuerza ? ATAQUE_MANUAL : 6)); // sube casi al instante y baja suave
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
          setAviso({ tipo: 'info', texto: 'Te pasaste. Volvemos a la salida.' });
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

      const idxCerca = estadoRef.current === 'regreso' ? -1 : muelleCercano(s.x, muelles, ZONA_AVISO);
      if (idxCerca !== cercaRef.current) {
        cercaRef.current = idxCerca;
        setCerca(idxCerca);
      }

      // 3) Dibujo directo (sin React): solo transform, opacity y variables CSS (no provocan reflujo)
      const vel = Math.abs(s.v) / BARCO.velMax;
      const p = puntoRio(T, s.x, T.cruce / 2);
      const escala = limitar(T.rio.ancho / 92, 0.7, 1.15);
      barco.current?.setAttribute('transform', `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${T.vertical ? -90 : 0}) scale(${escala.toFixed(2)})`);
      const panza = 3 + fuerza * 11; // la vela se infla al soplar
      vela.current?.setAttribute('d', `M3 0Q-9 ${(-panza).toFixed(1)} -25 -1.5Q-9 -.5 3 0Z`);
      if (viento.current) {
        viento.current.setAttribute('opacity', (fuerza * 0.95).toFixed(2));
        viento.current.setAttribute('stroke-dashoffset', String(Math.round((t / 6) % 60)));
      }
      estela.current?.setAttribute('opacity', (Math.min(1, vel * 1.4) * 0.85).toFixed(2));
      if (anillo.current) {
        const a = atraque.current;
        if (a.idx >= 0 && a.p > 0.02) {
          const c = puntoRio(T, muelles[a.idx], T.cruce / 2);
          anillo.current.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)})`);
          anillo.current.setAttribute('opacity', '1');
          anillo.current.lastChild.setAttribute('stroke-dashoffset', (ANILLO * (1 - a.p)).toFixed(1));
        } else anillo.current.setAttribute('opacity', '0');
      }
      medidor.current?.style.setProperty('--f', fuerza.toFixed(2));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, dim, muelles]);

  // ---------- Botón «mantén presionado» ----------
  const presionar = (e) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* puntero sin captura */
    }
    manual.current.boton = true;
    manual.current.minimo = performance.now() + EMPUJE_MINIMO;
    setPresionado(true);
  };
  const soltarBoton = () => {
    manual.current.boton = false;
    setPresionado(false);
  };

  const reiniciarPartida = () => {
    temporizadores.current.forEach(clearTimeout);
    temporizadores.current = [];
    setVidas(maxVidas);
    setAciertos(0);
    setFallos(0);
    setAviso(null);
    setCerca(-1);
    cercaRef.current = -1;
    sim.current = { x: RIO.inicio, v: 0 };
    manual.current = { boton: false, tecla: false, fuerza: 0, minimo: 0 };
    seguidas.current = 0;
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
        requiereGesto="ios"
        icono={Wind}
        titulo={actividad.titulo || 'Sopla y navega'}
        instruccion={actividad.instruccion || 'Sopla al micrófono para mover el barquito y quédate quieto frente al muelle de la respuesta correcta.'}
        color="#0284c7"
        reglas={[
          `${maxVidas} vidas`,
          'Sopla (sin hablar) para avanzar; al dejar de soplar el barco se frena',
          tactil ? 'Sin micrófono: mantén presionado el botón «Soplar»' : 'Sin micrófono: mantén Espacio o → para soplar (Inicio vuelve a la salida)',
          'Quédate quieto frente a un muelle para elegir esa respuesta',
        ]}
        onJugar={empezar}
      />
    );

  if (fase === 'preparando')
    return (
      <div className="tarjeta text-center" role="status" aria-live="polite">
        <span className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-sky-100 text-sky-700">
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
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Llegaste a ${aciertos} ${aciertos === 1 ? 'muelle correcto' : 'muelles correctos'}!`}
        onRepetir={empezar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { modo, fallos } })}
      />
    );

  const { vertical, ancho: W, alto: H, rio, k } = tab;
  const { v0, v1 } = rio;
  const orilla = v0;
  const anchoCartel = vertical ? Math.max(48, orilla - 8) : n <= 2 ? 180 : 136;
  const altoCartel = vertical ? 52 : limitar(orilla - 14, 36, 64);
  const textoMuelle = (j) => ronda.opciones[orden[j]] ?? '';
  const estadoMic = calibrando ? { texto: 'Silencio un momento…' } : hablando ? { tipo: 'info', texto: 'Sopla, sin hablar.' } : null;

  return (
    <MarcoSensor clase="sx-sopla">
      <style>{ESTILOS_SOPLA}</style>
      <Cabecera actual={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} pregunta={ronda.pregunta}>
        <BotonHerramienta Icono={Undo2} etiqueta="Volver a la salida" onClick={volverSalida} />
        {modo === 'micro' && (
          <BotonHerramienta
            Icono={RotateCcw}
            etiqueta="Recalibrar"
            onClick={() => {
              detector.current.recalibrar();
              calibRef.current = true;
              setCalibrando(true);
            }}
          />
        )}
        {modo === 'micro' && <BotonHerramienta Icono={Hand} etiqueta="Usar botón" onClick={() => usarBoton(null)} />}
        {modo === 'boton' && motivo !== 'inseguro' && motivo !== 'sinmicro' && <BotonHerramienta Icono={Mic} etiqueta="Probar micrófono" onClick={activarMicro} />}
      </Cabecera>

      <div className="sp-cuerpo">
        <div ref={escena} className="sx-escena sp-rio">
          {dim && (
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="sx-lienzo"
              role="img"
              aria-label={`Río con ${n} muelles: ${orden.map((o, j) => `muelle ${j + 1}, ${ronda.opciones[o]}`).join('; ')}.`}
            >
              <defs>
                <linearGradient id="sopla-agua" x1="0" y1="0" x2={vertical ? 1 : 0} y2={vertical ? 0 : 1}>
                  <stop offset="0" stopColor="#7dd3fc" />
                  <stop offset="1" stopColor="#0ea5e9" />
                </linearGradient>
              </defs>

              {/* Orillas con césped, borde de arena y río */}
              <rect width={W} height={H} fill="#86efac" />
              <rect {...caja(tab, -10, v0 - 7, tab.largo / k + 10, v1 + 7)} fill="#e7cf98" />
              <rect {...caja(tab, -10, v0, tab.largo / k + 10, v1)} fill="url(#sopla-agua)" />
              {/* Olas que se desplazan */}
              <path className={vertical ? 'sp-olas sp-olas-v' : 'sp-olas'} style={{ '--p': `${(40 * k).toFixed(1)}px` }} d={olas} stroke="#ffffff" strokeOpacity=".3" strokeWidth="2" fill="none" strokeLinecap="round" />

              {/* Línea de salida y boyas del final del río */}
              <path d={`M${puntoRio(tab, RIO.inicio - 14, v0 + 3).x} ${puntoRio(tab, RIO.inicio - 14, v0 + 3).y}L${puntoRio(tab, RIO.inicio - 14, v1 - 3).x} ${puntoRio(tab, RIO.inicio - 14, v1 - 3).y}`} stroke="#ffffff" strokeOpacity=".8" strokeWidth="3" strokeDasharray="7 6" />
              {BOYAS.map((f, j) => {
                const c = puntoRio(tab, RIO.fin + 12, v0 + (v1 - v0) * f);
                return <circle key={f} cx={c.x} cy={c.y} r="5.5" fill={j % 2 ? '#ffffff' : '#ef4444'} stroke="#7f1d1d" strokeWidth="1" />;
              })}

              {/* Muelles con su cartel */}
              {muelles.map((mx, j) => {
                const arriba = j % 2 === 0;
                const texto = textoMuelle(j);
                const probada = probadas.includes(j);
                const color = probada ? '#64748b' : COLORES[j % COLORES.length];
                const activo = cerca === j && estado === 'navegar' && !probada;
                const ajuste = ajustarEtiqueta(texto, anchoCartel - 14, { altoMax: altoCartel - 12, max: 22, min: 9 });
                const vCartel = arriba ? orilla / 2 - 4 : tab.cruce - orilla / 2 + 4;
                const c0 = puntoRio(tab, mx, vCartel);
                const cx = limitar(c0.x, anchoCartel / 2 + 3, W - anchoCartel / 2 - 3);
                const cy = limitar(c0.y, altoCartel / 2 + 3, H - altoCartel / 2 - 3);
                const interlinea = ajuste.tam * 1.12;
                const muelle = arriba ? caja(tab, mx - 15, v0 - 10, mx + 15, v0 + 9) : caja(tab, mx - 15, v1 - 9, mx + 15, v1 + 10);
                const poste0 = puntoRio(tab, mx, arriba ? v0 - 4 : v1 + 4);
                const zona = caja(tab, mx - 24, v0 + 14, mx + 24, v1 - 14);
                return (
                  <g key={j} opacity={probada ? 0.6 : 1}>
                    {/* Zona de atraque en el agua */}
                    <rect {...zona} rx="12" fill={color} fillOpacity={activo ? 0.38 : 0.16} stroke="#ffffff" strokeOpacity={activo ? 0.95 : 0.55} strokeWidth="2" />
                    {celebra === j && (
                      <g aria-hidden="true">
                        {[0, 1, 2].map((q) => (
                          <circle key={q} className="sp-anillo" cx={zona.x + zona.width / 2} cy={zona.y + zona.height / 2} r="26" fill="none" stroke="#ffffff" strokeWidth="3" style={{ animationDelay: `${q * 170}ms` }} />
                        ))}
                        {Array.from({ length: 12 }, (_, q) => {
                          const ang = (q / 12) * Math.PI * 2;
                          const d = 40 + (q % 3) * 16;
                          return (
                            <circle
                              key={q}
                              className="sp-gota"
                              cx={zona.x + zona.width / 2}
                              cy={zona.y + zona.height / 2}
                              r={q % 2 ? 4 : 3}
                              fill={q % 3 ? '#e0f2fe' : '#fde047'}
                              style={{ '--dx': `${(Math.cos(ang) * d).toFixed(0)}px`, '--dy': `${(Math.sin(ang) * d).toFixed(0)}px` }}
                            />
                          );
                        })}
                      </g>
                    )}
                    {/* Muelle de madera y poste del cartel */}
                    <line x1={poste0.x} y1={poste0.y} x2={cx} y2={cy} stroke="#713f12" strokeWidth="4" strokeLinecap="round" />
                    <rect {...muelle} rx="3" fill="#b45309" stroke="#713f12" strokeWidth="1.5" />
                    {/* Cartel */}
                    <g className={celebra === j ? 'gol-red sp-cartel-ok' : probada ? 'sp-cartel-mal' : undefined}>
                      <rect
                        x={cx - anchoCartel / 2}
                        y={cy - altoCartel / 2}
                        width={anchoCartel}
                        height={altoCartel}
                        rx="12"
                        fill={activo ? '#fef9c3' : color}
                        stroke={activo || celebra === j ? '#facc15' : '#ffffff'}
                        strokeWidth={activo || celebra === j ? 4 : 2.5}
                      />
                      <text x={cx} y={cy - ((ajuste.lineas.length - 1) * interlinea) / 2} textAnchor="middle" dominantBaseline="central" fill={activo ? '#0f172a' : '#fff'} fontWeight="900" fontSize={ajuste.tam} style={{ pointerEvents: 'none' }}>
                        {ajuste.lineas.map((l, q) => (
                          <tspan key={q} x={cx} dy={q ? interlinea : 0}>
                            {l}
                          </tspan>
                        ))}
                      </text>
                    </g>
                  </g>
                );
              })}

              {/* Anillo de «atracando» (progreso ~1 s) */}
              <g ref={anillo} opacity="0" style={{ pointerEvents: 'none' }}>
                <circle r="30" fill="none" stroke="#ffffff" strokeOpacity=".6" strokeWidth="7" />
                <circle r="30" fill="none" stroke="#FACC15" strokeWidth="7" strokeLinecap="round" strokeDasharray={ANILLO} strokeDashoffset={ANILLO} transform="rotate(-90)" />
              </g>

              {/* Barquito visto desde arriba (apunta hacia donde avanza el río) */}
              <g ref={barco} transform={`translate(${puntoRio(tab, RIO.inicio, tab.cruce / 2).x} ${puntoRio(tab, RIO.inicio, tab.cruce / 2).y}) rotate(${vertical ? -90 : 0})`}>
                <g ref={estela} opacity="0" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" fill="none">
                  <path d="M-28 -6 L-52 -15" />
                  <path d="M-28 6 L-52 15" />
                  <ellipse className="sp-rizo" cx="-44" rx="9" ry="12" strokeWidth="2" />
                  <ellipse className="sp-rizo sp-rizo2" cx="-44" rx="9" ry="12" strokeWidth="2" />
                </g>
                <g ref={viento} opacity="0" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="10 8" fill="none">
                  <path d="M-58 -9 h26" />
                  <path d="M-66 0 h34" />
                  <path d="M-58 9 h26" />
                </g>
                <ellipse cy="4" rx="29" ry="12" fill="#0c4a6e" opacity=".25" />
                <g className="sp-cabeceo">
                  <path d="M-26 0C-20 -12 10 -12 28 0C10 12 -20 12 -26 0Z" fill="#ef4444" stroke="#991b1b" strokeWidth="1.5" strokeLinejoin="round" />
                  <path d="M-17 0C-11 -6.5 6 -6.5 17 0C6 6.5 -11 6.5 -17 0Z" fill="#fcd34d" />
                  <path ref={vela} d="M3 0Q-9 -3 -25 -1.5Q-9 -.5 3 0Z" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.2" strokeLinejoin="round" />
                  <circle cx="3" r="3" fill="#78350f" />
                  <path d="M26 0L19 -4V4Z" fill="#2563eb" />
                </g>
              </g>
            </svg>
          )}

          {modo === 'boton' && motivo && <AvisoMotivo texto={MOTIVOS[motivo]} />}

          <Aviso aviso={aviso || estadoMic} />
        </div>

        {/* Mando: medidor del soplido (micrófono) o botón «Soplar» (sin micrófono) */}
        <div className="sp-mando">
          {modo === 'boton' ? (
            <button
              type="button"
              className={`sx-redondo sp-soplar${presionado ? ' sp-soplar-on' : ''}`}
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
              <Wind className="size-9" aria-hidden="true" />
              <span>Soplar</span>
            </button>
          ) : (
            <div className="sp-medidor-caja" aria-hidden="true">
              <Wind className={`size-6 shrink-0 ${calibrando ? 'text-slate-400' : 'text-sky-600'}`} />
              <div className="sp-medidor">
                <div ref={medidor} className="sp-relleno" />
              </div>
            </div>
          )}
        </div>
      </div>
    </MarcoSensor>
  );
}

const ESTILOS_SOPLA = `
.sp-cuerpo { flex: 1 1 0; min-height: 0; display: flex; flex-direction: column; gap: .45rem; }
.sp-rio { background: #86efac; }
.sp-olas { animation: sp-olas-h 3.2s linear infinite; }
.sp-olas-v { animation-name: sp-olas-v; }
.sp-cabeceo { animation: sp-cabeceo 2.2s ease-in-out infinite alternate; }
.sp-rizo { transform-box: fill-box; transform-origin: center; animation: sp-rizo .9s ease-out infinite; }
.sp-rizo2 { animation-delay: .45s; }
.sp-anillo { transform-box: fill-box; transform-origin: center; animation: sp-anillo .7s ease-out both; }
.sp-gota { transform-box: fill-box; transform-origin: center; animation: sp-gota .65s cubic-bezier(.2,.7,.4,1) both; }
.sp-cartel-ok { animation-name: gol-red, sp-brilla; animation-duration: .8s, .7s; }
.sp-cartel-ok rect { filter: drop-shadow(0 0 7px #86efac); }
.sp-cartel-mal { animation: sp-sacude .5s ease-in-out both; }
@keyframes sp-olas-h { to { transform: translateX(var(--p)); } }
@keyframes sp-olas-v { to { transform: translateY(calc(var(--p) * -1)); } }
@keyframes sp-cabeceo { from { transform: rotate(-2.2deg) translateY(-.6px); } to { transform: rotate(2.2deg) translateY(.6px); } }
@keyframes sp-rizo { from { transform: scale(.4); opacity: .9; } to { transform: scale(1.9); opacity: 0; } }
@keyframes sp-anillo { from { transform: scale(.4); opacity: .95; } to { transform: scale(2.8); opacity: 0; } }
@keyframes sp-gota { from { transform: translate(0, 0) scale(1); opacity: 1; } to { transform: translate(var(--dx), var(--dy)) scale(.3); opacity: 0; } }
@keyframes sp-brilla { 50% { filter: brightness(1.25); } }
@keyframes sp-sacude { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-7px); } 40% { transform: translateX(6px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
@media (prefers-reduced-motion: reduce) { .sp-olas, .sp-cabeceo, .sp-rizo, .sp-anillo, .sp-gota, .sp-cartel-ok, .sp-cartel-mal { animation: none; } .sp-anillo, .sp-gota { opacity: 0; } }
.sp-mando { flex: none; display: flex; align-items: center; justify-content: center; gap: .75rem; }
.sp-soplar { flex-direction: column; gap: .1rem; width: 5rem; height: 5rem; touch-action: none; user-select: none; -webkit-user-select: none; font-weight: 800; font-size: .875rem; }
.sp-soplar-on { background: #1e3a8a; transform: scale(.95); }
.sp-medidor-caja { display: flex; align-items: center; gap: .5rem; width: 100%; padding: .1rem .4rem; }
.sp-medidor { flex: 1; height: .8rem; border-radius: 999px; background: #dbe4ef; overflow: hidden; box-shadow: inset 0 1px 2px rgb(16 24 40 / .18); }
.sp-relleno { --f: 0; width: 100%; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #38bdf8, #34d399, #fbbf24); transform-origin: left center; transform: scaleX(var(--f)); will-change: transform; }
@container (min-width: 560px) {
  .sp-cuerpo { flex-direction: row; }
  .sp-mando { width: 5.5rem; }
  .sp-medidor-caja { flex-direction: column-reverse; height: 100%; padding: .3rem 0; }
  .sp-medidor { width: 1rem; height: auto; }
  .sp-relleno { background: linear-gradient(0deg, #38bdf8, #34d399, #fbbf24); transform-origin: center bottom; transform: scaleY(var(--f)); }
}
`;
