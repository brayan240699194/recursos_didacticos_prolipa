import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Dices, Flame, Goal, Hand, Keyboard, ShieldAlert, Smartphone } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { GROSOR_POSTE, MAPAS, TABLERO, crearDetectorSacudida, golEn, inclinacionAEntrada, paso, postesDeArcos, puntosGol, suavizarLectura, zonasRespuesta } from '../../dominio/juegos/fisica.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Fútbol del saber (laberinto sensorial, 1.º de Básica)
// Lleva el balón inclinando el dispositivo (giroscopio · deviceorientation) hasta el arco de la respuesta
// correcta, esquivando a los defensas. Agita el dispositivo (acelerómetro · devicemotion) para mezclar los arcos.
// Sin sensores (PC): flechas / WASD para mover, barra espaciadora para "agitar", o arrastrar la esfera.
//
// { tipo: "laberinto-sensor", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["⬆️ Avanzar", "🔄 Girar"], correcta: 0, explicacion? }] }

const { ancho: W, alto: H, radio: R } = TABLERO;
const INICIO = { x: W / 2, y: H - 34 }; // punto penal
// Color de la franja de cada arco (texto blanco encima: contraste AA)
const COLORES = ['#1d4ed8', '#c2410c', '#7e22ce', '#be123c'];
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
  const uid = useId().replace(/:/g, '');
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('mezclar'); // mezclar | mover | pausa
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok'|'mal', texto }
  const [orden, setOrden] = useState([]); // índices de opciones en el orden en que se muestran
  const [mapa, setMapa] = useState(0);
  const [partida, setPartida] = useState(0);
  const [racha, setRacha] = useState(0); // goles seguidos sin fallar
  const [mejorRacha, setMejorRacha] = useState(0);
  const [gol, setGol] = useState(null); // índice del arco donde se marcó (animación)
  const [confeti, setConfeti] = useState(0);

  const ronda = rondas[i];
  const zonas = useMemo(() => zonasRespuesta(ronda?.opciones.length || 2), [ronda]);
  const paredes = MAPAS[mapa % MAPAS.length];
  const solidos = useMemo(() => [...paredes, ...postesDeArcos(zonas)], [paredes, zonas]);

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
  const inicioJugada = useRef(0); // cuándo empezó a moverse el balón (bonus por rapidez)
  const giro = useRef(0); // rotación del balón al rodar
  const bola = useRef(null);
  const balon = useRef(null);
  const svg = useRef(null);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;

  const reiniciarBola = () => {
    sim.current = { pos: { ...INICIO }, vel: { x: 0, y: 0 } };
    toques.current = 0;
    inicioJugada.current = performance.now();
  };

  /** "Agitar": mezcla y revela los bloques (inicio de ronda) o los vuelve a mezclar. */
  const agitar = useCallback(() => {
    const ahora = performance.now();
    if (ahora - ultimaSacudida.current < 700 || estadoRef.current === 'pausa' || !ronda) return;
    ultimaSacudida.current = ahora;
    sonar('silbato');
    vibrar(VIBRA_OK);
    setOrden(mezclar(ronda.opciones.map((_, k) => k)));
    if (estadoRef.current === 'mezclar') {
      inicioJugada.current = ahora;
      setEstado('mover');
      setAviso(null);
    }
  }, [ronda]);

  const nuevaRonda = (siguiente) => {
    setI(siguiente);
    setEstado('mezclar');
    setOrden([]);
    setMapa((m) => m + 1);
    setGol(null);
    reiniciarBola();
  };

  /** La esfera entró en un bloque: comprueba la respuesta. */
  const resolver = useRef(() => {});
  resolver.current = (zona) => {
    if (estadoRef.current !== 'mover') return;
    const opcion = orden[zona];
    setEstado('pausa');
    if (opcion === ronda.correcta) {
      vibrar([60, 40, 60, 40, 120]);
      sonar('gol');
      const nuevaRacha = racha + 1;
      const segundos = (performance.now() - inicioJugada.current) / 1000;
      const ganados = puntosGol({ toques: toques.current, segundos, racha: nuevaRacha });
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setGol(zona);
      setConfeti((c) => c + 1);
      const extra = [
        toques.current === 0 && '¡sin tocar defensas!',
        segundos < 5 && '¡rapidísimo!',
        nuevaRacha > 1 && `racha ×${Math.min(3, 1 + (nuevaRacha - 1) * 0.5)}`,
      ].filter(Boolean);
      setAviso({ tipo: 'ok', texto: `+${ganados}${extra.length ? ` · ${extra.join(' · ')}` : ''}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      setTimeout(() => {
        setAviso(null);
        if (i + 1 >= rondas.length) setFase('fin');
        else nuevaRonda(i + 1);
      }, 2000);
    } else {
      vibrar(VIBRA_FALLO);
      sonar('incorrecto');
      setRacha(0);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? '¡Uy, ese no era el arco! Vuelve a intentarlo.' : '¡Se acabaron las vidas!' });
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

      const r = paso(sim.current, entrada, dt, solidos);
      sim.current = { pos: r.pos, vel: r.vel };
      if (r.impacto > 90 && t - ultimoRoce.current > 160) {
        ultimoRoce.current = t;
        if (estadoRef.current === 'mover') toques.current += 1;
        vibrar(VIBRA_ROCE);
        sonar('patada');
      }
      // El balón gira al rodar (sentido según la dirección horizontal)
      const rodado = ((Math.hypot(r.vel.x, r.vel.y) * dt) / R) * (180 / Math.PI);
      giro.current = (giro.current + rodado * (r.vel.x < 0 ? -1 : 1)) % 360;
      if (bola.current) bola.current.setAttribute('transform', `translate(${r.pos.x} ${r.pos.y})`);
      if (balon.current) balon.current.setAttribute('transform', `rotate(${giro.current})`);
      if (estadoRef.current === 'mover') {
        const z = golEn(r.pos, zonas);
        if (z >= 0) resolver.current(z);
      }
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase, solidos, zonas]);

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
  // useDrag con umbral 0 (se activa ya en pointerdown): el balón rueda hacia el dedo mientras toca.
  // Solo actúa si no hay inclinación (lo decide el bucle rAF, que lee `arrastre`).
  const bindArrastre = useDrag(
    ({ event, first, last }) => {
      if (last) arrastre.current = null;
      else if (first) arrastre.current = puntoSvg(event);
      else if (arrastre.current) arrastre.current = puntoSvg(event);
    },
    { pointer: { capture: true, keys: false } },
  );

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
    setRacha(0);
    setMejorRacha(0);
    setGol(null);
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
        icono={Goal}
        titulo={actividad.titulo || 'Fútbol del saber'}
        instruccion={actividad.instruccion || 'Inclina la tablet para llevar el balón al arco de la respuesta correcta. ¡Agítala para mezclar los arcos!'}
        color="#16a34a"
        reglas={['3 vidas', 'Esquiva a los defensas', 'Racha = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Marcaste ${aciertos} ${aciertos === 1 ? 'gol' : 'goles'}!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidos.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, modo, mejorRacha } })}
      />
    );

  const oculto = estado === 'mezclar';
  const etiqueta = (n) => {
    const k = orden[n];
    return oculto || k == null ? '❓' : ronda.opciones[k];
  };
  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      {/* Modo de control activo */}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-emerald-100 text-emerald-800 tabular-nums" aria-label={`${aciertos} goles`}>
          ⚽ {aciertos} {aciertos === 1 ? 'gol' : 'goles'}
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        {modo === 'sensor' ? (
          <span className="chip bg-sky-100 text-sky-800">
            <Smartphone className="size-4" aria-hidden="true" /> Inclina para mover · agita para mezclar
          </span>
        ) : tactil ? (
          <span className="chip bg-violet-100 text-violet-800">
            <Hand className="size-4" aria-hidden="true" /> Arrastra el balón con el dedo
          </span>
        ) : (
          <span className="chip bg-violet-100 text-violet-800">
            <Keyboard className="size-4" aria-hidden="true" /> Flechas o WASD · Espacio para mezclar · o arrastra el balón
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
            {MOTIVOS[motivo]} Mientras tanto, puedes jugar arrastrando el balón.
            {detalle && <span className="mt-1 block text-xs font-semibold opacity-70">Detalle: {detalle}</span>}
          </span>
        </p>
      )}

      <div className="escenario relative [--ratio:0.783] [--reservado:18rem]">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none rounded-3xl shadow-inner ring-4 ring-emerald-900/20 select-none [&_*]:pointer-events-none"
          role="img"
          aria-label={`Cancha de fútbol. ${oculto ? 'Los arcos están escondidos: agita para mezclarlos.' : `Arcos: ${orden.map((k) => ronda.opciones[k]).join(', ')}.`}`}
          {...bindArrastre()}
        >
          <defs>
            <pattern id={`${uid}-red`} width="7" height="7" patternUnits="userSpaceOnUse">
              <path d="M0 0 L7 7 M7 0 L0 7" stroke="#ffffff" strokeOpacity=".55" strokeWidth="1" />
            </pattern>
            <clipPath id={`${uid}-balon`}>
              <circle r={R} />
            </clipPath>
          </defs>

          {/* Césped a franjas */}
          {Array.from({ length: Math.ceil(H / 46) }, (_, n) => (
            <rect key={n} x="0" y={n * 46} width={W} height="46" fill={n % 2 ? '#1f9d48' : '#23ad51'} />
          ))}
          {/* Líneas de la cancha */}
          <g fill="none" stroke="#ffffff" strokeOpacity=".8" strokeWidth="2.5">
            <rect x="4" y="4" width={W - 8} height={H - 8} rx="6" />
            <rect x="30" y="4" width={W - 60} height="150" />
            <path d={`M${W / 2 - 46} 154 A 52 52 0 0 0 ${W / 2 + 46} 154`} />
            <circle cx={W / 2} cy={H + 6} r="64" />
          </g>
          <circle cx={INICIO.x} cy={INICIO.y} r="3.5" fill="#ffffff" opacity=".9" />

          {/* Arcos: red, postes y franja con la respuesta */}
          {zonas.map((z, n) => {
            const texto = etiqueta(n);
            const anchoCaja = z.w - 2 * GROSOR_POSTE - 6;
            const ajuste = oculto ? { lineas: ['❓'], tam: 24, alto: 27 } : ajustarEtiqueta(texto, anchoCaja - 8, { altoMax: 52, min: 9 });
            const altoCaja = Math.min(64, Math.max(40, ajuste.alto + 12));
            const centroY = z.y + 6 + altoCaja / 2;
            const interlinea = ajuste.tam * 1.12;
            const fondo = oculto ? '#475569' : COLORES[n % COLORES.length];
            const linea = z.y + z.h;
            return (
              <g key={n} className={gol === n ? 'gol-red' : undefined}>
                <rect x={z.x} y="0" width={z.w} height={linea} fill={fondo} opacity=".35" />
                <rect x={z.x} y="0" width={z.w} height={linea} fill={`url(#${uid}-red)`} />
                {/* postes laterales y fondo del arco */}
                <rect x={z.x} y="0" width={GROSOR_POSTE} height={linea} rx="2" fill="#ffffff" />
                <rect x={z.x + z.w - GROSOR_POSTE} y="0" width={GROSOR_POSTE} height={linea} rx="2" fill="#ffffff" />
                <rect x={z.x} y="0" width={z.w} height="5" fill="#ffffff" />
                <circle cx={z.x + GROSOR_POSTE / 2} cy={linea} r="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
                <circle cx={z.x + z.w - GROSOR_POSTE / 2} cy={linea} r="5" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
                {/* respuesta */}
                <rect x={z.x + GROSOR_POSTE + 3} y={z.y + 6} width={anchoCaja} height={altoCaja} rx="10" fill={fondo} stroke="#ffffff" strokeWidth="2" />
                <text
                  x={z.x + z.w / 2}
                  y={centroY - ((ajuste.lineas.length - 1) * interlinea) / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#fff"
                  fontWeight="900"
                  fontSize={ajuste.tam}
                  style={{ pointerEvents: 'none' }}
                >
                  {ajuste.lineas.map((l, k) => (
                    <tspan key={k} x={z.x + z.w / 2} dy={k ? interlinea : 0}>
                      {l}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}

          {/* Defensas (las paredes del laberinto) */}
          {paredes.map((p, n) => {
            const horizontal = p.w >= p.h;
            const largo = horizontal ? p.w : p.h;
            const cuantos = Math.max(1, Math.round(largo / 30));
            const sep = largo / cuantos;
            return (
              <g key={n}>
                <rect x={p.x} y={p.y} width={p.w} height={p.h} rx="8" fill="#052e16" opacity=".22" />
                {Array.from({ length: cuantos }, (_, k) => {
                  const cx = horizontal ? p.x + sep * (k + 0.5) : p.x + p.w / 2;
                  const cy = horizontal ? p.y + p.h / 2 : p.y + sep * (k + 0.5);
                  return (
                    // Jugador visto desde arriba: hombros con camiseta, brazos y cabeza con pelo
                    <g key={k} transform={`translate(${cx} ${cy})${horizontal ? '' : ' rotate(90)'}`}>
                      <ellipse cy="1.5" rx="11" ry="6.5" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
                      <circle cx="-10" cy="2" r="2.6" fill="#c68642" />
                      <circle cx="10" cy="2" r="2.6" fill="#c68642" />
                      <circle r="5" fill="#c68642" />
                      <path d="M-5 0 A5 5 0 0 1 5 0 Q0 -2 -5 0 Z" fill="#1f2937" />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Balón */}
          <g ref={bola} transform={`translate(${INICIO.x} ${INICIO.y})`}>
            <ellipse cx="3" cy={R - 1} rx={R * 0.9} ry={R * 0.35} fill="#052e16" opacity=".3" />
            <g ref={balon}>
              <circle r={R} fill="#ffffff" />
              <g clipPath={`url(#${uid}-balon)`} fill="#0f172a">
                <polygon points={pentagono(0, 0, R * 0.36)} />
                {[0, 72, 144, 216, 288].map((a) => {
                  const rad = ((a - 90) * Math.PI) / 180;
                  return <polygon key={a} points={pentagono(Math.cos(rad) * R * 0.98, Math.sin(rad) * R * 0.98, R * 0.32)} />;
                })}
              </g>
              <circle r={R} fill="none" stroke="#0f172a" strokeWidth="1.5" />
            </g>
          </g>
        </svg>

        {gol != null && (
          <div className="pointer-events-none absolute inset-x-0 top-[38%] flex justify-center" aria-hidden="true">
            <span className="gol-texto text-5xl font-black tracking-tight text-[#FACC15] sm:text-6xl">¡GOOOL!</span>
          </div>
        )}

        {oculto && (
          <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center">
            <span className="pointer-events-auto animate-pop">
              <Boton variante="cta" onClick={agitar}>
                <Dices className="size-5" aria-hidden="true" /> {modo === 'sensor' ? '¡Agita o toca para mezclar!' : tactil ? 'Mezclar arcos' : 'Mezclar arcos (Espacio)'}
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
        {aviso?.tipo === 'ok' ? `¡Gol! ${aviso.texto}` : aviso?.texto || (oculto ? 'Agita para mezclar los arcos y empezar.' : 'Lleva el balón al arco de la respuesta correcta.')}
      </p>
    </div>
  );
}

/** Puntos de un pentágono regular (parches del balón). */
function pentagono(cx, cy, r) {
  return [0, 72, 144, 216, 288]
    .map((a) => {
      const rad = ((a - 90) * Math.PI) / 180;
      return `${(cx + Math.cos(rad) * r).toFixed(2)},${(cy + Math.sin(rad) * r).toFixed(2)}`;
    })
    .join(' ');
}
