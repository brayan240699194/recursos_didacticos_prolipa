import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Hand, Keyboard, Orbit, ShieldAlert, Smartphone } from 'lucide-react';
import Boton from '../../components/ui/Boton.jsx';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { MAPAS, TABLERO, crearDetectorSacudida, inclinacionAEntrada, paso, suavizarLectura, zonaTocada, zonasRespuesta } from './fisica.js';

// Laberinto sensorial (programación, 1.º de Básica)
// Guía la esfera inclinando el dispositivo (giroscopio · deviceorientation) hasta el bloque correcto.
// Agita el dispositivo (acelerómetro · devicemotion) para mezclar y revelar los bloques de código.
// Sin sensores (PC): flechas / WASD para mover, barra espaciadora para "agitar", o arrastrar la esfera.
//
// { tipo: "laberinto-sensor", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["⬆️ Avanzar", "🔄 Girar"], correcta: 0, explicacion? }] }

const { ancho: W, alto: H, radio: R } = TABLERO;
const INICIO = { x: W / 2, y: H - 34 };
const COLORES = ['#0284c7', '#d97706', '#9333ea', '#16a34a'];
const VIBRA_OK = 50;
const VIBRA_ROCE = 50;
const VIBRA_FALLO = [100, 50, 100];
const PAUSA_SACUDIDA = 600; // ms sin leer la inclinación tras cada pico de la sacudida
const ESPERA_CALIBRAR = 250; // ms de lecturas estables antes de fijar la posición «plana»

/** Feedback háptico: solo si el navegador lo soporta (Android/Chrome; iOS lo ignora). */
function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

/** ¿Es un celular o tablet? (pantalla táctil como entrada principal o disponible). */
const esTactil = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

/**
 * iOS 13+ exige pedir permiso a los sensores dentro de un gesto del usuario (clic).
 * Se llama UNA sola vez y sin ningún await previo: en iOS orientación y movimiento son el mismo
 * permiso («Movimiento y orientación»), y una segunda solicitud puede anular la primera.
 * Devuelve { estado: 'ok' | 'denegado' | 'gesto' | 'inseguro', detalle? }.
 */
function pedirPermisoSensores() {
  if (typeof window === 'undefined') return Promise.resolve({ estado: 'denegado' });
  if (window.isSecureContext === false) return Promise.resolve({ estado: 'inseguro' });
  const O = window.DeviceOrientationEvent;
  const M = window.DeviceMotionEvent;
  const C = O && typeof O.requestPermission === 'function' ? O : M && typeof M.requestPermission === 'function' ? M : null;
  if (!C) return Promise.resolve({ estado: 'ok' }); // Android y otros: no piden permiso
  try {
    return C.requestPermission().then(
      (r) => ({ estado: r === 'granted' ? 'ok' : 'denegado' }),
      // NotAllowedError: Safari no consideró el toque como gesto del usuario
      (e) => ({ estado: 'gesto', detalle: e?.message || String(e) }),
    );
  } catch (e) {
    return Promise.resolve({ estado: 'gesto', detalle: e?.message || String(e) });
  }
}

/** Comprueba que el giroscopio envía lecturas reales (algunos equipos tardan en emitir la primera). */
function detectarSensores(espera = 2500) {
  return new Promise((resolver) => {
    if (!esTactil() || !('DeviceOrientationEvent' in window)) return resolver(false);
    let listo = false;
    const fin = (v) => {
      if (listo) return;
      listo = true;
      window.removeEventListener('deviceorientation', oir);
      window.removeEventListener('devicemotion', oirMov);
      resolver(v);
    };
    const oir = (e) => e.beta != null && e.gamma != null && fin(true);
    // Si llega el acelerómetro pero aún no la orientación, se espera un poco más a esta.
    const oirMov = (e) => e.accelerationIncludingGravity?.x != null && setTimeout(() => fin(false), 1500);
    window.addEventListener('deviceorientation', oir);
    window.addEventListener('devicemotion', oirMov);
    setTimeout(() => fin(false), espera);
  });
}

/** Brave bloquea los sensores de movimiento con sus escudos (protección anti-rastreo). */
const esBrave = () => typeof navigator !== 'undefined' && !!navigator.brave;

/** Explica por qué no se usan los sensores en un celular/tablet. */
const MOTIVOS = {
  inseguro: 'Tu navegador bloquea el giroscopio porque la página no es segura (http). Ábrela con https para inclinar.',
  denegado:
    'El navegador no dio permiso para los sensores de movimiento. En iPhone/iPad: cierra Safari por completo (desliza la app hacia arriba en el selector), vuelve a abrir la página y toca «Activar giroscopio» → «Permitir». Si no aparece el aviso: Ajustes › Apps › Safari › Avanzado › Datos de sitios web, borra este sitio y vuelve a intentar.',
  brave:
    'Brave bloquea el giroscopio con sus escudos. Toca el ícono del león (Shields) junto a la dirección, desactiva los escudos para este sitio, recarga la página y toca «Activar giroscopio». En Android también puedes ir a Configuración › Configuración de sitios › Sensores de movimiento › Permitir. O abre la página en Chrome o Safari.',
  gesto: 'El navegador no mostró el aviso de permiso. Toca «Activar giroscopio» y elige «Permitir».',
  sinsensor: 'No se recibieron lecturas del giroscopio en este equipo.',
};

const anguloPantalla = () => (typeof screen !== 'undefined' && screen.orientation ? screen.orientation.angle : Number(window.orientation) || 0);

export default function SensorMaze({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [fase, setFase] = useState('inicio'); // inicio | detectando | juego | fin
  const [modo, setModo] = useState('teclado'); // sensor | teclado
  const [motivo, setMotivo] = useState(null); // por qué no hay sensores (solo en táctil)
  const [detalle, setDetalle] = useState(null); // mensaje técnico del navegador (diagnóstico)
  const tactil = useMemo(esTactil, []);
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('mezclar'); // mezclar | mover | pausa
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok'|'mal', texto }
  const [orden, setOrden] = useState([]); // índices de opciones en el orden en que se muestran
  const [mapa, setMapa] = useState(0);
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const zonas = useMemo(() => zonasRespuesta(ronda?.opciones.length || 2), [ronda]);
  const paredes = MAPAS[mapa % MAPAS.length];

  // Estado de la simulación en refs (se actualiza 60 veces por segundo sin re-renderizar React)
  const sim = useRef({ pos: { ...INICIO }, vel: { x: 0, y: 0 } });
  const entradaTilt = useRef({ ax: 0, ay: 0 });
  const teclas = useRef(new Set());
  const arrastre = useRef(null); // { x, y } destino del puntero
  const base = useRef(null); // calibración del giroscopio (posición «plana»)
  const lectura = useRef(null); // inclinación suavizada
  const inicioCalib = useRef(0);
  const pausaSensor = useRef(0); // hasta cuándo se ignora la inclinación (durante una sacudida)
  const ultimoRoce = useRef(0);
  const ultimaSacudida = useRef(0);
  const toques = useRef(0);
  const bola = useRef(null);
  const svg = useRef(null);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;

  const reiniciarBola = () => {
    sim.current = { pos: { ...INICIO }, vel: { x: 0, y: 0 } };
    toques.current = 0;
  };

  /** "Agitar": mezcla y revela los bloques (inicio de ronda) o los vuelve a mezclar. */
  const agitar = useCallback(() => {
    const ahora = performance.now();
    if (ahora - ultimaSacudida.current < 700 || estadoRef.current === 'pausa' || !ronda) return;
    ultimaSacudida.current = ahora;
    sonar('moneda');
    vibrar(VIBRA_OK);
    setOrden(mezclar(ronda.opciones.map((_, k) => k)));
    if (estadoRef.current === 'mezclar') {
      setEstado('mover');
      setAviso(null);
    }
  }, [ronda]);

  const nuevaRonda = (siguiente) => {
    setI(siguiente);
    setEstado('mezclar');
    setOrden([]);
    setMapa((m) => m + 1);
    reiniciarBola();
  };

  /** La esfera entró en un bloque: comprueba la respuesta. */
  const resolver = useRef(() => {});
  resolver.current = (zona) => {
    if (estadoRef.current !== 'mover') return;
    const opcion = orden[zona];
    setEstado('pausa');
    if (opcion === ronda.correcta) {
      vibrar(VIBRA_OK);
      sonar('correcto');
      const ganados = 100 + Math.max(0, 50 - toques.current * 5);
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setAviso({ tipo: 'ok', texto: `¡Correcto! +${ganados}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      setTimeout(() => {
        setAviso(null);
        if (i + 1 >= rondas.length) setFase('fin');
        else nuevaRonda(i + 1);
      }, 1300);
    } else {
      vibrar(VIBRA_FALLO);
      sonar('incorrecto');
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? '¡Ups! Ese no es. Inténtalo otra vez.' : '¡Se acabaron las vidas!' });
      setTimeout(() => {
        if (v <= 0) return setFase('fin');
        reiniciarBola();
        setAviso(null);
        setEstado('mover');
      }, 1100);
    }
  };

  // ---------- Sensores: giroscopio (inclinar) y acelerómetro (agitar) ----------
  useEffect(() => {
    if (fase !== 'juego' || modo !== 'sensor') return undefined;
    const quieta = () => {
      entradaTilt.current = { ax: 0, ay: 0 };
    };
    const orientar = (e) => {
      if (e.beta == null || e.gamma == null) return;
      const ahora = performance.now();
      // Durante una sacudida las lecturas son violentas: se ignoran por completo.
      if (ahora < pausaSensor.current) {
        lectura.current = null;
        return quieta();
      }
      lectura.current = suavizarLectura(lectura.current, e);
      if (!base.current) {
        // Calibra con la postura en que el niño sostiene el equipo, cuando ya está estable.
        if (!inicioCalib.current) inicioCalib.current = ahora;
        if (ahora - inicioCalib.current < ESPERA_CALIBRAR) return quieta();
        base.current = { ...lectura.current };
        inicioCalib.current = 0;
      }
      entradaTilt.current = inclinacionAEntrada(lectura.current, base.current, anguloPantalla());
    };
    const sacudida = crearDetectorSacudida();
    const mover = (e) => {
      if (!sacudida(e)) return;
      // Congela la esfera, olvida la calibración y vuelve a calibrar cuando termine de agitar.
      pausaSensor.current = performance.now() + PAUSA_SACUDIDA;
      base.current = null;
      inicioCalib.current = 0;
      sim.current = { pos: sim.current.pos, vel: { x: 0, y: 0 } };
      quieta();
      agitar();
    };
    window.addEventListener('deviceorientation', orientar);
    window.addEventListener('devicemotion', mover);
    return () => {
      window.removeEventListener('deviceorientation', orientar);
      window.removeEventListener('devicemotion', mover);
      entradaTilt.current = { ax: 0, ay: 0 };
    };
  }, [fase, modo, agitar]);

  // ---------- Teclado (siempre activo: accesibilidad en PC) ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const MAPA_TECLAS = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) agitar();
        return;
      }
      const t = MAPA_TECLAS[e.code];
      if (t) {
        e.preventDefault();
        teclas.current.add(t);
      }
    };
    const arriba = (e) => {
      const t = MAPA_TECLAS[e.code];
      if (t) teclas.current.delete(t);
    };
    const soltarTodo = () => teclas.current.clear();
    window.addEventListener('keydown', abajo);
    window.addEventListener('keyup', arriba);
    window.addEventListener('blur', soltarTodo);
    return () => {
      window.removeEventListener('keydown', abajo);
      window.removeEventListener('keyup', arriba);
      window.removeEventListener('blur', soltarTodo);
      soltarTodo();
    };
  }, [fase, agitar]);

  // ---------- Bucle de física ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      const dt = Math.min(0.032, (t - anterior) / 1000); // limita saltos si la pestaña estuvo en segundo plano
      anterior = t;
      const k = teclas.current;
      let entrada = { ax: (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), ay: (k.has('d') ? 1 : 0) - (k.has('u') ? 1 : 0) };
      if (!entrada.ax && !entrada.ay && arrastre.current) {
        // Arrastre: la esfera acelera hacia el dedo/ratón (respeta las paredes)
        const { pos } = sim.current;
        entrada = { ax: (arrastre.current.x - pos.x) / 60, ay: (arrastre.current.y - pos.y) / 60 };
      }
      if (!entrada.ax && !entrada.ay) entrada = entradaTilt.current;
      if (estadoRef.current === 'pausa') entrada = { ax: 0, ay: 0 };
      if (estadoRef.current === 'mezclar') {
        // Bloques ocultos: la esfera espera en la salida hasta que se mezclen.
        sim.current = { pos: { ...INICIO }, vel: { x: 0, y: 0 } };
        entrada = { ax: 0, ay: 0 };
      }

      const r = paso(sim.current, entrada, dt, paredes);
      sim.current = { pos: r.pos, vel: r.vel };
      if (r.impacto > 90 && t - ultimoRoce.current > 160) {
        ultimoRoce.current = t;
        toques.current += 1;
        vibrar(VIBRA_ROCE);
      }
      if (bola.current) bola.current.setAttribute('transform', `translate(${r.pos.x} ${r.pos.y})`);
      if (estadoRef.current === 'mover') {
        const z = zonaTocada(r.pos, zonas);
        if (z >= 0) resolver.current(z);
      }
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase, paredes, zonas]);

  // ---------- Arrastre con mouse / táctil ----------
  const puntoSvg = (e) => {
    const s = svg.current;
    if (!s) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = s.getScreenCTM();
    if (!m) return null;
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const tocarInicio = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    arrastre.current = puntoSvg(e);
  };
  const tocarMover = (e) => {
    if (arrastre.current) arrastre.current = puntoSvg(e);
  };
  const tocarFin = () => {
    arrastre.current = null;
  };

  /** Pide permiso y detecta el giroscopio. Debe llamarse directamente desde un clic. */
  const activarSensores = async () => {
    const permiso = pedirPermisoSensores(); // primero, para no perder el gesto del usuario
    setFase((f) => (f === 'inicio' ? 'detectando' : f));
    const { estado: r, detalle: d } = await permiso;
    const hay = r === 'ok' && (await detectarSensores());
    base.current = null;
    lectura.current = null;
    inicioCalib.current = 0;
    entradaTilt.current = { ax: 0, ay: 0 };
    setMotivo(hay ? null : r === 'inseguro' ? r : esBrave() ? 'brave' : r === 'ok' ? 'sinsensor' : r);
    setDetalle(hay ? null : d || null);
    setModo(hay ? 'sensor' : 'teclado');
    return hay;
  };

  const empezar = async () => {
    await activarSensores();
    reiniciarBola();
    setFase('juego');
  };

  const reiniciar = () => {
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setAviso(null);
    setEstado('mezclar');
    setOrden([]);
    setPartida((n) => n + 1);
    reiniciarBola();
    setFase('juego');
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio' || fase === 'detectando')
    return (
      <InicioJuego
        icono={Orbit}
        titulo={actividad.titulo || 'Laberinto mágico'}
        instruccion={actividad.instruccion || 'Inclina la tablet para llevar la esfera al bloque correcto. ¡Agítala para mezclar los bloques!'}
        color="#0ea5e9"
        reglas={['3 vidas', 'Giroscopio o teclado', 'Agita para mezclar']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, modo } })}
      />
    );

  const oculto = estado === 'mezclar';
  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} />

      <div className="mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      {/* Modo de control activo */}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        {modo === 'sensor' ? (
          <span className="chip bg-sky-100 text-sky-800">
            <Smartphone className="size-4" aria-hidden="true" /> Inclina el dispositivo · agítalo para mezclar
          </span>
        ) : tactil ? (
          <span className="chip bg-violet-100 text-violet-800">
            <Hand className="size-4" aria-hidden="true" /> Arrastra la esfera con el dedo · toca «Mezclar»
          </span>
        ) : (
          <span className="chip bg-violet-100 text-violet-800">
            <Keyboard className="size-4" aria-hidden="true" /> Flechas o WASD · Espacio para agitar · o arrastra la esfera
          </span>
        )}
        {modo === 'sensor' && (
          <button type="button" className="font-extrabold text-marca-700 underline" onClick={() => setModo('teclado')}>
            Usar el dedo
          </button>
        )}
        {modo === 'sensor' && (
          <button
            type="button"
            className="font-extrabold text-marca-700 underline"
            onClick={() => {
              base.current = null; // la postura actual será la nueva posición «plana»
              inicioCalib.current = 0;
            }}
          >
            Recalibrar
          </button>
        )}
        {modo !== 'sensor' && tactil && motivo !== 'inseguro' && (
          <button type="button" className="font-extrabold text-marca-700 underline" onClick={activarSensores}>
            Activar giroscopio
          </button>
        )}
      </div>

      {modo !== 'sensor' && tactil && motivo && (
        <p className="mb-3 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm font-bold text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-800">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {MOTIVOS[motivo]} Mientras tanto, puedes jugar arrastrando la esfera.
            {detalle && <span className="mt-1 block text-xs font-semibold opacity-70">Detalle: {detalle}</span>}
          </span>
        </p>
      )}

      <div className="relative mx-auto w-full max-w-sm">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none rounded-3xl bg-linear-to-b from-sky-50 to-indigo-100 shadow-inner select-none dark:from-slate-800 dark:to-slate-900"
          role="img"
          aria-label={`Laberinto. ${oculto ? 'Los bloques están escondidos: agita para mezclarlos.' : `Bloques: ${orden.map((k) => ronda.opciones[k]).join(', ')}.`}`}
          onPointerDown={tocarInicio}
          onPointerMove={tocarMover}
          onPointerUp={tocarFin}
          onPointerCancel={tocarFin}
        >
          {/* Bloques de respuesta */}
          {zonas.map((z, n) => {
            const k = orden[n];
            const texto = oculto || k == null ? '❓' : ronda.opciones[k];
            const largo = [...texto].length;
            return (
              <g key={n}>
                <rect x={z.x} y={z.y} width={z.w} height={z.h} rx="16" fill={oculto ? '#94a3b8' : COLORES[n % COLORES.length]} stroke="#0f172a" strokeOpacity=".15" strokeWidth="3" />
                <text
                  x={z.x + z.w / 2}
                  y={z.y + z.h / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#fff"
                  fontWeight="900"
                  fontSize={oculto ? 34 : largo <= 3 ? 30 : largo <= 11 ? 19 : 14}
                  style={{ pointerEvents: 'none' }}
                >
                  {texto}
                </text>
              </g>
            );
          })}
          {/* Paredes del laberinto */}
          {paredes.map((p, n) => (
            <rect key={n} x={p.x} y={p.y} width={p.w} height={p.h} rx="8" fill="#334155" />
          ))}
          {/* Salida */}
          <circle cx={INICIO.x} cy={INICIO.y} r={R + 8} fill="none" stroke="#64748b" strokeDasharray="6 6" strokeWidth="2" opacity=".6" />
          {/* Esfera */}
          <g ref={bola} transform={`translate(${INICIO.x} ${INICIO.y})`}>
            <circle r={R} fill="#f43f5e" />
            <circle r={R * 0.35} cx={-R * 0.35} cy={-R * 0.35} fill="#fff" opacity=".7" />
          </g>
        </svg>

        {oculto && (
          <div className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center">
            <span className="pointer-events-auto animate-pop">
              <Boton variante="cta" onClick={agitar}>
                <Dices className="size-5" aria-hidden="true" /> {modo === 'sensor' ? '¡Agita o toca para mezclar!' : tactil ? 'Mezclar' : 'Mezclar (Espacio)'}
              </Boton>
            </span>
          </div>
        )}
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || (oculto ? 'Agita para mezclar y revelar los bloques de código.' : 'Lleva la esfera al bloque correcto.')}
      </p>
    </div>
  );
}
