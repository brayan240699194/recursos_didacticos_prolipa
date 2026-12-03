import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CloudRain, Flame, Hand, House, Keyboard } from 'lucide-react';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import Confetti from '../../components/ui/Confetti.jsx';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from './etiquetas.js';
import {
  CENTRO,
  DURACION_TORMENTA,
  LADO,
  NOMBRE_ESQUINA,
  RADIO_INICIO,
  alcanzado,
  asignarEsquinas,
  dentroDelMapa,
  moverDireccion,
  moverHacia,
  normalizarRondas,
  puntoExpulsion,
  puntosRefugio,
  radioTormenta,
  refugioEn,
  refugios,
  sacarDe,
  tiempoMedio,
  tiempoRestante,
} from './zonaLogica.js';

// Zona segura (estilo «battle royale», sin violencia)
// Un personaje cae en paracaídas al centro de una isla. En las esquinas hay refugios con las respuestas
// y una tormenta mágica se va cerrando desde el borde. Muévete (flechas/WASD, tocar/arrastrar o los
// botones) y entra al refugio correcto antes de que la tormenta te empape.
//
// Decisiones:
// · Refugio equivocado: −1 vida, el refugio se cierra con candado y el personaje sale despedido hacia el
//   centro; puede seguir intentando con el tiempo que quede (la tormenta se detiene solo durante el rebote).
// · La tormenta te alcanza (o se acaba el tiempo): −1 vida y se REPITE la misma pregunta con los
//   refugios mezclados (así se practica la respuesta; las vidas evitan un bucle infinito).
//
// { tipo: "zona-segura", titulo?, instruccion?, segundos? (15-18 recomendado),
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }   (acepta `preguntas`)

const RECTS = refugios();
// Colores de cada refugio: pared, techo y techo claro (texto oscuro sobre cartel blanco: contraste AA)
const ESTILO = [
  { pared: '#c2410c', techo: '#f97316', claro: '#fdba74' },
  { pared: '#1d4ed8', techo: '#3b82f6', claro: '#93c5fd' },
  { pared: '#047857', techo: '#10b981', claro: '#6ee7b7' },
  { pared: '#a21caf', techo: '#d946ef', claro: '#f0abfc' },
];
const PARTICULAS = 22;
const MS_CAIDA = 1000;
const MS_REBOTE = 650;
const ARBOLES = [
  [180, 34, 15],
  [150, 48, 10],
  [34, 182, 14],
  [326, 176, 15],
  [310, 205, 10],
  [180, 330, 14],
  [212, 318, 10],
  [128, 196, 8],
];
const ROCAS = [
  [234, 136, 9],
  [120, 238, 7],
  [262, 260, 6],
  [100, 128, 6],
];
// Árboles extra para las esquinas sin refugio
const BOSQUE = [
  [-24, -22, 16],
  [18, -10, 13],
  [-6, 22, 14],
  [26, 24, 10],
];

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
const reduceMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Camino del anillo de tormenta: todo el mapa menos un círculo de radio r (regla evenodd). */
function caminoTormenta(r) {
  const R = Math.max(0.5, r);
  const { x, y } = CENTRO;
  return `M-30 -30H${LADO + 30}V${LADO + 30}H-30Z M${(x + R).toFixed(1)} ${y} A${R.toFixed(1)} ${R.toFixed(1)} 0 1 0 ${(x - R).toFixed(1)} ${y} A${R.toFixed(1)} ${R.toFixed(1)} 0 1 0 ${(x + R).toFixed(1)} ${y}Z`;
}

export default function ZonaSegura({ actividad, onComplete }) {
  const rondas = useMemo(() => normalizarRondas(actividad), [actividad]);
  const duracion = Math.min(40, Math.max(8, Number(actividad.segundos) || DURACION_TORMENTA));
  const uid = useId().replace(/:/g, '');
  const tactil = useMemo(esTactil, []);
  const reducir = useMemo(reduceMovimiento, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('cayendo'); // cayendo | mover | rebote | pausa
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [tormentas, setTormentas] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [cartel, setCartel] = useState(null); // { tipo, texto } gran letrero sobre el mapa
  const [confeti, setConfeti] = useState(0);
  const [asignacion, setAsignacion] = useState([null, null, null, null]);
  const [cerrados, setCerrados] = useState([]);
  const [salvo, setSalvo] = useState(null); // esquina donde quedó a salvo
  const [sacudir, setSacudir] = useState(null); // { esquina, n }
  const [mojado, setMojado] = useState(false); // la tormenta lo alcanzó (gotas)
  const [intento, setIntento] = useState(0); // reinicia la animación del paracaídas
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];

  // Simulación en refs (60 fps sin re-renderizar React)
  const pos = useRef({ ...CENTRO });
  const objetivo = useRef(null); // destino del dedo/ratón
  const teclas = useRef(new Set());
  const botones = useRef(new Set());
  const tTormenta = useRef(0);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const asigRef = useRef(asignacion);
  asigRef.current = asignacion;
  const cerradosRef = useRef(cerrados);
  cerradosRef.current = cerrados;
  const rebote = useRef(null); // { desde, hasta, t0 }
  const paso = useRef(null); // { t0, r0 } la tormenta pasa tras ponerse a salvo
  const tiempos = useRef([]);
  const svg = useRef(null);
  const jugador = useRef(null);
  const cuerpo = useRef(null);
  const tormenta = useRef(null);
  const lluvia = useRef(null);
  const borde = useRef(null);
  const halo = useRef(null);
  const capaTormenta = useRef(null);
  const chispas = useRef([]);
  const reloj = useRef(null);
  const barra = useRef(null);
  const relojTexto = useRef(null);
  const timers = useRef(new Set());

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const cambiarEstado = (e) => {
    estadoRef.current = e;
    setEstado(e);
  };

  /** Prepara una ronda (nueva o repetida): refugios mezclados, tormenta abierta y caída en paracaídas. */
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    const a = asignarEsquinas(r.opciones.length);
    asigRef.current = a;
    cerradosRef.current = [];
    setAsignacion(a);
    setCerrados([]);
    setSalvo(null);
    setSacudir(null);
    setCartel(null);
    setMojado(false);
    pos.current = { ...CENTRO };
    objetivo.current = null;
    tTormenta.current = 0;
    rebote.current = null;
    paso.current = null;
    setIntento((n) => n + 1);
    cambiarEstado('cayendo');
    if (!reducir) esperar(() => sonar('silbato'), MS_CAIDA - 150);
    esperar(() => cambiarEstado('mover'), reducir ? 250 : MS_CAIDA);
  };

  /** Entró a un refugio. */
  const resolver = useRef(() => {});
  resolver.current = (esquina) => {
    if (estadoRef.current !== 'mover') return;
    const opcion = asigRef.current[esquina];
    objetivo.current = null;
    if (opcion === ronda.correcta) {
      cambiarEstado('pausa');
      const restante = tiempoRestante(tTormenta.current, duracion);
      const nuevaRacha = racha + 1;
      const ganados = puntosRefugio({ fraccionRestante: restante / duracion, racha: nuevaRacha });
      tiempos.current.push(tTormenta.current);
      paso.current = { t0: performance.now(), r0: radioTormenta(tTormenta.current, duracion) };
      setSalvo(esquina);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setConfeti((c) => c + 1);
      setCartel({ tipo: 'ok', texto: '¡A salvo!' });
      sonar('correcto');
      esperar(() => sonar('victoria'), 250);
      vibrar([40, 30, 80]);
      const extra = [restante > duracion * 0.6 && '¡rapidísimo!', nuevaRacha > 1 && `${nuevaRacha} seguidos`].filter(Boolean);
      setAviso({ tipo: 'ok', texto: `¡A salvo! +${ganados}${extra.length ? ` · ${extra.join(' · ')}` : ''}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      esperar(() => {
        setAviso(null);
        if (i + 1 >= rondas.length) setFase('fin');
        else {
          setI(i + 1);
          prepararRonda(i + 1);
        }
      }, ronda.explicacion ? 3000 : 2200);
    } else {
      // Refugio equivocado: se cierra con candado y el personaje sale rebotado hacia el centro
      const v = vidas - 1;
      setVidas(v);
      setRacha(0);
      setFallos((f) => f + 1);
      const nuevos = [...cerradosRef.current, esquina];
      cerradosRef.current = nuevos;
      setCerrados(nuevos);
      setSacudir({ esquina, n: Date.now() });
      setCartel({ tipo: 'mal', texto: '¡Refugio equivocado!' });
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : '¡Refugio equivocado! Ese no era. Busca otro antes de que llegue la tormenta.' });
      if (v <= 0) {
        cambiarEstado('pausa');
        esperar(() => setFase('fin'), 1600);
        return;
      }
      rebote.current = { desde: { ...pos.current }, hasta: puntoExpulsion(RECTS[esquina]), t0: performance.now() };
      cambiarEstado('rebote');
      esperar(() => setCartel(null), 1200);
    }
  };

  /** La tormenta alcanzó al personaje (o se acabó el tiempo). */
  const atrapado = useRef(() => {});
  atrapado.current = () => {
    if (estadoRef.current !== 'mover') return;
    cambiarEstado('pausa');
    objetivo.current = null;
    const v = vidas - 1;
    setVidas(v);
    setRacha(0);
    setTormentas((n) => n + 1);
    setMojado(true);
    setCartel({ tipo: 'mal', texto: '¡La tormenta te alcanzó!' });
    sonar('choque');
    vibrar([60, 40, 60, 40, 60]);
    setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : '¡Quedaste empapado! Vamos otra vez con la misma pregunta.' });
    esperar(() => {
      if (v <= 0) return setFase('fin');
      setAviso(null);
      prepararRonda(i);
    }, 1900);
  };

  // ---------- Bucle de animación ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    let ultimoSeg = -1;
    let ultimoPaso = 0;
    const cuadro = (t) => {
      const dt = Math.min(0.033, (t - anterior) / 1000);
      anterior = t;
      const st = estadoRef.current;
      let movido = false;
      let dirX = 0;

      if (st === 'mover') {
        tTormenta.current += dt;
        const k = teclas.current;
        const b = botones.current;
        const dir = {
          x: (k.has('r') || b.has('r') ? 1 : 0) - (k.has('l') || b.has('l') ? 1 : 0),
          y: (k.has('d') || b.has('d') ? 1 : 0) - (k.has('u') || b.has('u') ? 1 : 0),
        };
        const antes = pos.current;
        let p = antes;
        if (dir.x || dir.y) {
          objetivo.current = null;
          p = moverDireccion(p, dir, dt);
        } else if (objetivo.current) {
          p = moverHacia(p, objetivo.current, dt);
          if (p.x === objetivo.current.x && p.y === objetivo.current.y) objetivo.current = null;
        }
        p = dentroDelMapa(p);
        for (const c of cerradosRef.current) p = sacarDe(p, RECTS[c]);
        pos.current = p;
        dirX = p.x - antes.x;
        movido = Math.hypot(p.x - antes.x, p.y - antes.y) > 0.01;
        if (movido && t - ultimoPaso > 260) {
          ultimoPaso = t;
          sonar('paso');
        }
        const k2 = refugioEn(p, asigRef.current, cerradosRef.current, RECTS);
        if (k2 >= 0) resolver.current(k2);
        else if (tiempoRestante(tTormenta.current, duracion) <= 0 || alcanzado(p, radioTormenta(tTormenta.current, duracion))) atrapado.current();
      } else if (st === 'rebote' && rebote.current) {
        const { desde, hasta, t0 } = rebote.current;
        const f = Math.min(1, (t - t0) / MS_REBOTE);
        const e = 1 - (1 - f) ** 3;
        pos.current = { x: desde.x + (hasta.x - desde.x) * e, y: desde.y + (hasta.y - desde.y) * e - Math.sin(f * Math.PI) * 26 };
        movido = true;
        if (f >= 1) {
          pos.current = { ...hasta };
          rebote.current = null;
          cambiarEstado('mover');
        }
      }

      // Tormenta: radio, borde brillante y chispas
      let r = st === 'cayendo' ? RADIO_INICIO : radioTormenta(tTormenta.current, duracion);
      let opacidad = 1;
      if (paso.current) {
        const s = (t - paso.current.t0) / 1000;
        if (reducir) opacidad = 0;
        else {
          r = paso.current.r0 * Math.max(0, 1 - s / 0.7);
          opacidad = s < 0.7 ? 1 : Math.max(0, 1 - (s - 0.7) / 0.8);
        }
      }
      const d = caminoTormenta(r);
      tormenta.current?.setAttribute('d', d);
      lluvia.current?.setAttribute('d', d);
      borde.current?.setAttribute('r', Math.max(0.5, r).toFixed(1));
      halo.current?.setAttribute('r', Math.max(0.5, r).toFixed(1));
      if (capaTormenta.current) capaTormenta.current.style.opacity = String(opacidad);
      chispas.current.forEach((nodo, n) => {
        if (!nodo) return;
        const vel = reducir ? 0 : (n % 2 ? 0.00035 : -0.00025) * (1 + (n % 3) * 0.3);
        const ang = (n / PARTICULAS) * Math.PI * 2 + t * vel;
        const rr = Math.max(0, r) + 8 + ((n * 37) % 80);
        nodo.setAttribute('transform', `translate(${(CENTRO.x + Math.cos(ang) * rr).toFixed(1)} ${(CENTRO.y + Math.sin(ang) * rr).toFixed(1)})`);
      });

      // Reloj
      const restante = st === 'cayendo' ? duracion : tiempoRestante(tTormenta.current, duracion);
      const seg = Math.ceil(restante);
      if (seg !== ultimoSeg) {
        ultimoSeg = seg;
        if (reloj.current) {
          reloj.current.textContent = `${seg} s`;
          reloj.current.setAttribute('fill', seg <= 5 ? '#fde047' : '#ffffff');
        }
        if (relojTexto.current) relojTexto.current.textContent = `${seg} s`;
        if (seg <= 3 && seg > 0 && st === 'mover') sonar('click');
      }
      barra.current?.setAttribute('width', ((restante / duracion) * 84).toFixed(1));

      // Personaje: posición, balanceo al caminar y se esconde dentro del refugio
      const p = pos.current;
      if (jugador.current) {
        jugador.current.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
        jugador.current.style.opacity = paso.current ? '0' : '1';
      }
      if (cuerpo.current) {
        const bob = movido && !reducir ? Math.abs(Math.sin(t / 75)) * 2.2 : 0;
        const incl = movido && !reducir ? Math.max(-8, Math.min(8, dirX * 6)) : 0;
        cuerpo.current.setAttribute('transform', `translate(0 ${(-bob).toFixed(1)}) rotate(${incl.toFixed(1)} 0 10)`);
      }
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase, duracion, reducir]);

  // ---------- Teclado ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const MAPA_TECLAS = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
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
    const soltar = () => {
      teclas.current.clear();
      botones.current.clear();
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

  // ---------- Tocar / arrastrar: el personaje sigue al dedo (velocidad limitada) ----------
  const puntoSvg = (e) => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const q = pt.matrixTransform(m.inverse());
    return dentroDelMapa({ x: q.x, y: q.y });
  };
  const arrastrando = useRef(false);
  const tocarInicio = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    arrastrando.current = true;
    objetivo.current = puntoSvg(e);
  };
  const tocarMover = (e) => {
    if (arrastrando.current) objetivo.current = puntoSvg(e);
  };
  // Al soltar, el personaje sigue hasta el último punto tocado (tocar = «ir allí»).
  const tocarFin = () => {
    arrastrando.current = false;
  };

  const pulsar = (d) => (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    botones.current.add(d);
  };
  const soltarBoton = (d) => () => botones.current.delete(d);

  const empezar = () => {
    tiempos.current = [];
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setTormentas(0);
    setAviso(null);
    setPartida((n) => n + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={House}
        titulo={actividad.titulo || 'Zona segura'}
        instruccion={actividad.instruccion || 'Llega al refugio con la respuesta correcta antes de que la tormenta te empape. ¡Muévete con el dedo o con las flechas!'}
        color="#7c3aed"
        reglas={['3 vidas', `${duracion} s por pregunta`, 'Rápido = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Sobreviviste a todas las tormentas!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, fallos, tormentas, tiempoMedio: tiempoMedio(tiempos.current) } })
        }
      />
    );

  const descripcion = asignacion
    .map((o, k) => (o == null ? null : `${NOMBRE_ESQUINA[k]}: ${ronda.opciones[o]}${cerrados.includes(k) ? ' (cerrado)' : ''}`))
    .filter(Boolean)
    .join('; ');
  const botonDir = 'flex size-14 items-center justify-center rounded-2xl bg-violet-600 text-white shadow-[0_4px_0_0_#4c1d95] transition select-none active:translate-y-1 active:shadow-none touch-none';

  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-violet-100 text-violet-800 tabular-nums">
          <CloudRain className="size-4" aria-hidden="true" /> Tormenta en <span ref={relojTexto}>{`${duracion} s`}</span>
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        <span className="chip bg-sky-100 text-sky-800">
          {tactil ? <Hand className="size-4" aria-hidden="true" /> : <Keyboard className="size-4" aria-hidden="true" />}
          {tactil ? 'Toca o arrastra para moverte' : 'Flechas o WASD · o haz clic y arrastra'}
        </span>
      </div>

      <div className="escenario relative [--ratio:1] [--reservado:18rem] pointer-coarse:[--reservado:27rem]">
        <svg
          ref={svg}
          viewBox={`0 0 ${LADO} ${LADO}`}
          className="block w-full touch-none rounded-3xl shadow-inner ring-4 ring-violet-900/20 select-none"
          role="img"
          aria-label={`Isla vista desde arriba con refugios: ${descripcion}. La tormenta se cierra desde el borde.`}
          onPointerDown={tocarInicio}
          onPointerMove={tocarMover}
          onPointerUp={tocarFin}
          onPointerCancel={tocarFin}
        >
          <defs>
            <clipPath id={`${uid}-isla`}>
              <rect width={LADO} height={LADO} rx="22" />
            </clipPath>
            <radialGradient id={`${uid}-tormenta`} gradientUnits="userSpaceOnUse" cx={CENTRO.x} cy={CENTRO.y} r={RADIO_INICIO + 20}>
              <stop offset="0" stopColor="#818cf8" />
              <stop offset=".5" stopColor="#6d28d9" />
              <stop offset="1" stopColor="#3b0764" />
            </radialGradient>
            <pattern id={`${uid}-lluvia`} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(20)">
              <path d="M3 0 V7" stroke="#e0e7ff" strokeOpacity=".35" strokeWidth="1.6" strokeLinecap="round" />
            </pattern>
            <radialGradient id={`${uid}-cesped`} cx=".5" cy=".5" r=".7">
              <stop offset="0" stopColor="#86efac" />
              <stop offset="1" stopColor="#22c55e" />
            </radialGradient>
          </defs>

          <g clipPath={`url(#${uid}-isla)`}>
            {/* Agua, arena y césped */}
            <rect width={LADO} height={LADO} fill="#38bdf8" />
            <g stroke="#e0f2fe" strokeOpacity=".7" strokeWidth="2" fill="none" strokeLinecap="round" aria-hidden="true">
              <path d="M30 8 q6 -4 12 0 M300 352 q6 -4 12 0 M4 300 q6 -4 12 0 M346 60 q6 -4 12 0" />
            </g>
            <rect x="6" y="6" width={LADO - 12} height={LADO - 12} rx="40" fill="#fde68a" />
            <rect x="14" y="14" width={LADO - 28} height={LADO - 28} rx="34" fill={`url(#${uid}-cesped)`} />
            {/* Caminos del centro a cada esquina */}
            <g stroke="#fcd34d" strokeOpacity=".85" strokeWidth="20" strokeLinecap="round" fill="none" aria-hidden="true">
              {RECTS.map((r, k) => (
                <line key={k} x1={CENTRO.x} y1={CENTRO.y} x2={r.interior.x + (r.izquierda ? -10 : 10)} y2={r.interior.y + (r.arriba ? -10 : 10)} />
              ))}
            </g>
            {/* Zona de aterrizaje */}
            <circle cx={CENTRO.x} cy={CENTRO.y} r="26" fill="#fef3c7" stroke="#f59e0b" strokeWidth="3" strokeDasharray="7 6" />
            <circle cx={CENTRO.x} cy={CENTRO.y} r="6" fill="#f59e0b" />
            {/* Árboles y rocas */}
            {ROCAS.map(([x, y, r], n) => (
              <g key={`r${n}`} aria-hidden="true">
                <ellipse cx={x + 2} cy={y + 3} rx={r} ry={r * 0.7} fill="#000" opacity=".15" />
                <ellipse cx={x} cy={y} rx={r} ry={r * 0.75} fill="#94a3b8" />
                <ellipse cx={x - r * 0.3} cy={y - r * 0.25} rx={r * 0.4} ry={r * 0.25} fill="#cbd5e1" />
              </g>
            ))}
            {ARBOLES.map(([x, y, r], n) => (
              <Arbol key={`a${n}`} x={x} y={y} r={r} />
            ))}
            {/* Esquinas sin refugio: un bosquecito */}
            {RECTS.map((q, k) =>
              asignacion[k] == null ? (
                <g key={`b${k}`} aria-hidden="true">
                  {BOSQUE.map(([dx, dy, r], n) => (
                    <Arbol key={n} x={q.x + q.w / 2 + dx} y={q.y + q.h / 2 + dy} r={r} />
                  ))}
                </g>
              ) : null,
            )}

            {/* Refugios (estructura: debajo de la tormenta) */}
            {RECTS.map((q, k) => {
              if (asignacion[k] == null) return null;
              const est = ESTILO[k];
              const cerrado = cerrados.includes(k);
              const puerta = { x: q.izquierda ? q.x + q.w - 42 : q.x + 12, y: q.arriba ? q.y + q.h - 8 : q.y - 4, w: 30, h: 12 };
              const cx = q.x + q.w / 2;
              const cy = q.y + q.h / 2;
              return (
                <g key={`h${k}-${intento}`} className={sacudir?.esquina === k ? 'zns-sacude' : undefined} style={{ transformOrigin: `${cx}px ${cy}px` }}>
                  <rect x={q.x + 4} y={q.y + 6} width={q.w} height={q.h} rx="10" fill="#000" opacity=".2" />
                  <rect x={q.x} y={q.y} width={q.w} height={q.h} rx="10" fill={cerrado ? '#64748b' : est.pared} />
                  {/* Techo a cuatro aguas visto desde arriba */}
                  <polygon points={`${q.x + 6},${q.y + 6} ${q.x + q.w - 6},${q.y + 6} ${cx},${cy}`} fill={cerrado ? '#94a3b8' : est.claro} />
                  <polygon points={`${q.x + q.w - 6},${q.y + 6} ${q.x + q.w - 6},${q.y + q.h - 6} ${cx},${cy}`} fill={cerrado ? '#64748b' : est.techo} />
                  <polygon points={`${q.x + 6},${q.y + q.h - 6} ${q.x + q.w - 6},${q.y + q.h - 6} ${cx},${cy}`} fill={cerrado ? '#475569' : est.pared} opacity=".85" />
                  <polygon points={`${q.x + 6},${q.y + 6} ${q.x + 6},${q.y + q.h - 6} ${cx},${cy}`} fill={cerrado ? '#94a3b8' : est.techo} opacity=".9" />
                  {/* Puerta (abierta = hueco oscuro) */}
                  <rect x={puerta.x - 3} y={puerta.y - 2} width={puerta.w + 6} height={puerta.h + 4} rx="4" fill="#fef3c7" />
                  <rect x={puerta.x} y={puerta.y} width={puerta.w} height={puerta.h} rx="3" fill="#3b2a1a" />
                  {(salvo === k || cerrado) && (
                    <rect
                      x={puerta.x}
                      y={puerta.y}
                      width={puerta.w}
                      height={puerta.h}
                      rx="3"
                      fill={salvo === k ? '#16a34a' : '#475569'}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                      className="zns-puerta"
                      style={{ transformOrigin: `${puerta.x}px ${puerta.y}px` }}
                    />
                  )}
                </g>
              );
            })}

            {/* Tormenta: anillo que se cierra (todo lo de fuera del círculo) */}
            <g ref={capaTormenta} aria-hidden="true" style={{ pointerEvents: 'none' }}>
              <path ref={tormenta} d={caminoTormenta(RADIO_INICIO)} fill={`url(#${uid}-tormenta)`} fillRule="evenodd" opacity=".8" />
              <path ref={lluvia} d={caminoTormenta(RADIO_INICIO)} fill={`url(#${uid}-lluvia)`} fillRule="evenodd" />
              <circle ref={halo} cx={CENTRO.x} cy={CENTRO.y} r={RADIO_INICIO} fill="none" stroke="#e879f9" strokeWidth="12" className="zns-brillo" />
              <circle ref={borde} cx={CENTRO.x} cy={CENTRO.y} r={RADIO_INICIO} fill="none" stroke="#ede9fe" strokeWidth="3" />
              {Array.from({ length: PARTICULAS }, (_, n) => (
                <g key={n} ref={(nodo) => (chispas.current[n] = nodo)}>
                  {n % 3 === 0 ? (
                    <path d="M0 -4 L1.2 -1.2 L4 0 L1.2 1.2 L0 4 L-1.2 1.2 L-4 0 L-1.2 -1.2 Z" fill="#f5d0fe" />
                  ) : (
                    <circle r={n % 2 ? 2 : 1.4} fill="#c7d2fe" opacity=".85" />
                  )}
                </g>
              ))}
            </g>

            {/* Carteles (encima de la tormenta: siempre legibles) */}
            {RECTS.map((q, k) => {
              const o = asignacion[k];
              if (o == null) return null;
              const est = ESTILO[k];
              const cerrado = cerrados.includes(k);
              const ancho = 92;
              const alto = 56;
              const cx = q.x + q.w / 2;
              const cy = q.y + q.h / 2 + (q.arriba ? -8 : 8);
              const aj = ajustarEtiqueta(ronda.opciones[o], ancho - 10, { altoMax: alto - 10, max: 20, min: 9 });
              const inter = aj.tam * 1.12;
              return (
                <g key={`c${k}`} style={{ pointerEvents: 'none' }} opacity={cerrado ? 0.75 : 1}>
                  <rect x={cx - ancho / 2} y={cy - alto / 2 + 3} width={ancho} height={alto} rx="11" fill="#000" opacity=".22" />
                  <rect
                    x={cx - ancho / 2}
                    y={cy - alto / 2}
                    width={ancho}
                    height={alto}
                    rx="11"
                    fill={cerrado ? '#e2e8f0' : '#ffffff'}
                    stroke={salvo === k ? '#16a34a' : cerrado ? '#64748b' : est.pared}
                    strokeWidth={salvo === k ? 5 : 3.5}
                  />
                  <text x={cx} y={cy - ((aj.lineas.length - 1) * inter) / 2} textAnchor="middle" dominantBaseline="central" fill="#0f172a" fontWeight="900" fontSize={aj.tam}>
                    {aj.lineas.map((l, n) => (
                      <tspan key={n} x={cx} dy={n ? inter : 0}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                  {cerrado && (
                    <g transform={`translate(${cx + ancho / 2 - 6} ${cy - alto / 2 + 4})`}>
                      <circle r="12" fill="#e11d48" stroke="#ffffff" strokeWidth="2.5" />
                      <text textAnchor="middle" dominantBaseline="central" fontSize="13">
                        🔒
                      </text>
                    </g>
                  )}
                  {salvo === k && (
                    <g transform={`translate(${cx + ancho / 2 - 6} ${cy - alto / 2 + 4})`} className="zns-pop">
                      <circle r="12" fill="#16a34a" stroke="#ffffff" strokeWidth="2.5" />
                      <path d="M-5 0 L-1.5 4 L5.5 -4" stroke="#ffffff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Personaje */}
            <g ref={jugador} transform={`translate(${CENTRO.x} ${CENTRO.y})`}>
              <g key={`p-${intento}`} className={estado === 'cayendo' && !reducir ? 'zns-caida' : undefined}>
                <ellipse cx="0" cy="15" rx="12" ry="4.5" fill="#000" opacity=".25" />
                {estado === 'cayendo' && !reducir && <Paracaidas />}
                <g transform="scale(1.15)">
                  <g ref={cuerpo}>
                    <Personaje />
                  </g>
                </g>
                {mojado && (
                  <g aria-hidden="true">
                    <ellipse cx="0" cy="-4" rx="17" ry="22" fill="#60a5fa" opacity=".35" />
                    {[-12, -4, 6, 13].map((x, n) => (
                      <path key={n} d={`M${x} ${-34 + (n % 2) * 6} q-3 5 0 7 q3 -2 0 -7 Z`} fill="#bfdbfe" stroke="#2563eb" strokeWidth=".8" className="zns-gota" style={{ animationDelay: `${n * 0.12}s` }} />
                    ))}
                  </g>
                )}
              </g>
            </g>

            {/* Reloj de la tormenta */}
            <g transform={`translate(${CENTRO.x - 52} 6)`} style={{ pointerEvents: 'none' }}>
              <rect width="104" height="34" rx="17" fill="#1e1b4b" opacity=".82" />
              <text x="20" y="13" textAnchor="middle" dominantBaseline="central" fontSize="13">
                🌀
              </text>
              <text ref={reloj} x="62" y="13" textAnchor="middle" dominantBaseline="central" fill="#ffffff" fontSize="15" fontWeight="900">
                {`${duracion} s`}
              </text>
              <rect x="10" y="24" width="84" height="5" rx="2.5" fill="#ffffff" opacity=".25" />
              <rect ref={barra} x="10" y="24" width="84" height="5" rx="2.5" fill="#e879f9" />
            </g>
            {estado === 'cayendo' && (
              <text x={CENTRO.x} y={CENTRO.y + 70} textAnchor="middle" fontSize="24" fontWeight="900" fill="#ffffff" stroke="#4c1d95" strokeWidth="5" paintOrder="stroke" className="zns-pop">
                ¡Prepárate!
              </text>
            )}
          </g>
        </svg>

        {cartel && (
          <div className="pointer-events-none absolute inset-x-0 top-[40%] flex justify-center px-4" aria-hidden="true">
            <span
              key={cartel.texto + intento + cerrados.length}
              className={`zns-sello rounded-2xl px-4 py-2 text-center text-2xl font-black text-white shadow-lg sm:text-3xl ${cartel.tipo === 'ok' ? 'bg-emerald-600' : 'bg-rose-600'}`}
            >
              {cartel.texto}
            </span>
          </div>
        )}
      </div>

      {/* Cruceta: mantener pulsado para caminar (alternativa al arrastre y al teclado) */}
      <div className="mx-auto mt-3 grid w-fit grid-cols-3 gap-1.5 pointer-fine:hidden" role="group" aria-label="Mover al personaje">
        <span />
        <button type="button" className={botonDir} aria-label="Arriba" onPointerDown={pulsar('u')} onPointerUp={soltarBoton('u')} onPointerCancel={soltarBoton('u')} onLostPointerCapture={soltarBoton('u')} onContextMenu={(e) => e.preventDefault()}>
          <ArrowUp className="size-7" aria-hidden="true" />
        </button>
        <span />
        <button type="button" className={botonDir} aria-label="Izquierda" onPointerDown={pulsar('l')} onPointerUp={soltarBoton('l')} onPointerCancel={soltarBoton('l')} onLostPointerCapture={soltarBoton('l')} onContextMenu={(e) => e.preventDefault()}>
          <ArrowLeft className="size-7" aria-hidden="true" />
        </button>
        <span className="flex size-14 items-center justify-center rounded-2xl bg-violet-100 text-violet-800" aria-hidden="true">
          <House className="size-6" />
        </span>
        <button type="button" className={botonDir} aria-label="Derecha" onPointerDown={pulsar('r')} onPointerUp={soltarBoton('r')} onPointerCancel={soltarBoton('r')} onLostPointerCapture={soltarBoton('r')} onContextMenu={(e) => e.preventDefault()}>
          <ArrowRight className="size-7" aria-hidden="true" />
        </button>
        <span />
        <button type="button" className={botonDir} aria-label="Abajo" onPointerDown={pulsar('d')} onPointerUp={soltarBoton('d')} onPointerCancel={soltarBoton('d')} onLostPointerCapture={soltarBoton('d')} onContextMenu={(e) => e.preventDefault()}>
          <ArrowDown className="size-7" aria-hidden="true" />
        </button>
        <span />
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || (estado === 'cayendo' ? '¡Aterrizando! Lee la pregunta.' : 'Entra al refugio con la respuesta correcta.')}
      </p>
      <p className="sr-only">Refugios: {descripcion}.</p>

      <style>{`
        @keyframes zns-caida { 0% { transform: translateY(-70px) scale(2.6) } 75% { transform: translateY(0) scale(1.08) } 100% { transform: translateY(0) scale(1) } }
        .zns-caida { transform-box: fill-box; transform-origin: center bottom; animation: zns-caida 1s cubic-bezier(.2,.7,.3,1) both }
        @keyframes zns-plegar { 0%,60% { transform: scale(1,1); opacity: 1 } 100% { transform: scale(.25,0); opacity: 0 } }
        .zns-plegar { transform-box: fill-box; transform-origin: center bottom; animation: zns-plegar 1s ease-in forwards }
        @keyframes zns-puerta { from { transform: scaleX(0) } to { transform: scaleX(1) } }
        .zns-puerta { animation: zns-puerta .35s ease-out both }
        @keyframes zns-sacude { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-6px) rotate(-2deg) } 45% { transform: translateX(5px) rotate(2deg) } 70% { transform: translateX(-3px) } }
        .zns-sacude { animation: zns-sacude .5s ease-in-out }
        @keyframes zns-brillo { 0%,100% { stroke-opacity: .25 } 50% { stroke-opacity: .6 } }
        .zns-brillo { animation: zns-brillo 1.4s ease-in-out infinite; stroke-opacity: .4 }
        @keyframes zns-gota { 0% { transform: translateY(-6px); opacity: 0 } 30% { opacity: 1 } 100% { transform: translateY(26px); opacity: 0 } }
        .zns-gota { animation: zns-gota .8s ease-in infinite }
        @keyframes zns-sello { 0% { transform: scale(1.8) rotate(-6deg); opacity: 0 } 60% { transform: scale(.95) rotate(-3deg); opacity: 1 } 100% { transform: scale(1) rotate(-3deg); opacity: 1 } }
        .zns-sello { display: inline-block; animation: zns-sello .4s ease-out both }
        @keyframes zns-pop { 0% { transform: scale(.4); opacity: 0 } 70% { transform: scale(1.1) } 100% { transform: scale(1); opacity: 1 } }
        .zns-pop { transform-box: fill-box; transform-origin: center; animation: zns-pop .35s ease-out both }
        @media (prefers-reduced-motion: reduce) {
          .zns-caida, .zns-plegar, .zns-puerta, .zns-sacude, .zns-brillo, .zns-gota, .zns-sello, .zns-pop { animation: none }
          .zns-gota { opacity: 0 }
        }
      `}</style>
    </div>
  );
}

/** Árbol visto desde arriba: copa redonda con brillo. */
function Arbol({ x, y, r }) {
  return (
    <g aria-hidden="true">
      <circle cx={x + 3} cy={y + 4} r={r} fill="#000" opacity=".15" />
      <circle cx={x} cy={y} r={r} fill="#15803d" />
      <circle cx={x - r * 0.25} cy={y - r * 0.25} r={r * 0.6} fill="#22c55e" />
      <circle cx={x - r * 0.4} cy={y - r * 0.4} r={r * 0.22} fill="#86efac" />
    </g>
  );
}

/** Paracaídas de colores que se pliega al aterrizar. */
function Paracaidas() {
  const colores = ['#f43f5e', '#facc15', '#22c55e', '#3b82f6'];
  return (
    <g className="zns-plegar" aria-hidden="true">
      {[-24, -8, 8, 24].map((x, n) => (
        <line key={`l${n}`} x1={x * 1.2} y1="-50" x2={x < 0 ? -9 : 9} y2="-6" stroke="#475569" strokeWidth="1" />
      ))}
      {colores.map((c, n) => {
        const x0 = -32 + n * 16;
        return <path key={n} d={`M${x0} -50 Q${x0 + 8} ${n === 0 || n === 3 ? -74 : -82} ${x0 + 16} -50 Q${x0 + 8} -45 ${x0} -50 Z`} fill={c} stroke="#ffffff" strokeWidth="1" />;
      })}
    </g>
  );
}

/** Personaje original: sudadera turquesa con capucha, gorra naranja y zapatillas. */
function Personaje() {
  return (
    <g>
      {/* Piernas y zapatillas */}
      <rect x="-7" y="3" width="5.5" height="9" rx="2.5" fill="#1e3a8a" />
      <rect x="1.5" y="3" width="5.5" height="9" rx="2.5" fill="#1e3a8a" />
      <ellipse cx="-4.5" cy="12.5" rx="4.2" ry="2.3" fill="#f43f5e" />
      <ellipse cx="4.5" cy="12.5" rx="4.2" ry="2.3" fill="#f43f5e" />
      {/* Brazos */}
      <rect x="-14" y="-7" width="5.5" height="12" rx="2.75" fill="#0d9488" />
      <rect x="8.5" y="-7" width="5.5" height="12" rx="2.75" fill="#0d9488" />
      <circle cx="-11.2" cy="5.5" r="2.7" fill="#c68642" />
      <circle cx="11.2" cy="5.5" r="2.7" fill="#c68642" />
      {/* Sudadera con bolsillo y cordones */}
      <rect x="-10" y="-9" width="20" height="15" rx="6" fill="#14b8a6" />
      <rect x="-6" y="0" width="12" height="4.5" rx="2" fill="#0f766e" />
      <path d="M-2.5 -8 v5 M2.5 -8 v5" stroke="#f8fafc" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M-8 -9 Q0 -4 8 -9" fill="none" stroke="#0f766e" strokeWidth="2" />
      {/* Cabeza, pelo, cara y gorra */}
      <circle cx="0" cy="-16" r="9" fill="#c68642" />
      <path d="M-9 -17 Q-9 -24 0 -25 Q9 -24 9 -17 Q4 -20 0 -20 Q-4 -20 -9 -17 Z" fill="#3f2a1d" />
      <path d="M-9.5 -18 A9.5 9.5 0 0 1 9.5 -18 Z" fill="#f97316" />
      <ellipse cx="2" cy="-18" rx="11" ry="2.6" fill="#ea580c" />
      <circle cx="0" cy="-24" r="1.6" fill="#fdba74" />
      <circle cx="-3.3" cy="-14" r="1.5" fill="#0f172a" />
      <circle cx="3.3" cy="-14" r="1.5" fill="#0f172a" />
      <circle cx="-2.8" cy="-14.5" r=".5" fill="#ffffff" />
      <circle cx="3.8" cy="-14.5" r=".5" fill="#ffffff" />
      <path d="M-3 -10.5 Q0 -8 3 -10.5" fill="none" stroke="#7c2d12" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="-6" cy="-11.5" r="1.5" fill="#fb7185" opacity=".5" />
      <circle cx="6" cy="-11.5" r="1.5" fill="#fb7185" opacity=".5" />
    </g>
  );
}
