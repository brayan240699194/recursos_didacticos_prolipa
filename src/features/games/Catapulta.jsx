import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Flame, Hand, Keyboard, Minus, Plus, Send, Target } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { mezclar } from '../../dominio/comun/texto.js';
import { sonar } from '../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import {
  ANCLA,
  ANG_MAX,
  ANG_MIN,
  ESCENA,
  FUERZA_MIN,
  RADIO_PIEDRA,
  alturasTorres,
  avanzar,
  construirObjetivos,
  guia,
  posicionTensada,
  puntosTiro,
  tiroDesdeArrastre,
  velocidadDeTiro,
} from '../../dominio/juegos/resortera.js';

// Lanza y acierta (resortera, 1.º de Básica)
// Estira la resortera arrastrando hacia atrás, mira la guía punteada y suelta: la piedra brillante vuela
// con gravedad. Derriba la torre cuyo cartel tiene la respuesta correcta.
// Teclado: ↑/↓ ángulo, ←/→ fuerza, Espacio o Enter para lanzar. También hay botones grandes en pantalla.
//
// { tipo: "catapulta", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["🍎 Manzana", "🚗 Carro"], correcta: 0, explicacion? }] }

const { ancho: W, alto: H, suelo: SUELO } = ESCENA;
// Borde del cartel de cada torre (solo decorativo: no delata la respuesta)
const COLORES = ['#2563eb', '#ea580c', '#9333ea', '#db2777'];
// Puntas de la horquilla donde se atan las ligas
const PUNTA_IZQ = { x: ANCLA.x - 13, y: ANCLA.y - 2 };
const PUNTA_DER = { x: ANCLA.x + 13, y: ANCLA.y - 2 };
const PASO_ANGULO = 2;
const PASO_FUERZA = 0.04;
const RASTRO = 14; // puntos de la estela durante el vuelo

const CSS = `
@keyframes cat-cae {
  0% { transform: translate(0, 0) rotate(0) }
  25% { transform: translate(calc(var(--dx) * .25), -10px) rotate(calc(var(--rot) * .2)) }
  100% { transform: translate(var(--dx), var(--dy)) rotate(var(--rot)) }
}
.cat-cae { transform-box: fill-box; transform-origin: center; animation: cat-cae .95s cubic-bezier(.45,0,.8,1) forwards }
@keyframes cat-tambalea {
  0%, 100% { transform: rotate(0) }
  20% { transform: rotate(-7deg) }
  45% { transform: rotate(6deg) }
  70% { transform: rotate(-3deg) }
  85% { transform: rotate(2deg) }
}
.cat-tambalea { transform-box: fill-box; transform-origin: center bottom; animation: cat-tambalea .7s ease-in-out }
@keyframes cat-brillo { 0%,100% { opacity: .9 } 50% { opacity: .35 } }
.cat-brillo { animation: cat-brillo 1.2s ease-in-out infinite }
@keyframes cat-nube { from { transform: translateX(0) } to { transform: translateX(26px) } }
.cat-nube { animation: cat-nube 9s ease-in-out infinite alternate }
@media (prefers-reduced-motion: reduce) { .cat-brillo, .cat-nube, .cat-tambalea { animation: none } }
`;

/** Feedback háptico: solo si el navegador lo soporta (Android/Chrome; iOS lo ignora). */
function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const esTactil = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

const limitar = (v, min, max) => Math.max(min, Math.min(max, v));
const trasladar = (p) => `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`;

export default function Catapulta({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const tactil = useMemo(esTactil, []);
  const uid = useId().replace(/:/g, '');
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('apuntar'); // apuntar | volar | pausa
  const [tiro, setTiroEstado] = useState({ angulo: 45, fuerza: 0 });
  const [apuntando, setApuntando] = useState(false);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [orden, setOrden] = useState([]); // opción que muestra cada torre
  const [alturas, setAlturas] = useState([1, 2, 3, 4]);
  const [derribada, setDerribada] = useState(null); // torre que se derrumba
  const [tambalea, setTambalea] = useState(null); // { indice, n }
  const [efectos, setEfectos] = useState([]);
  const [confeti, setConfeti] = useState(0);
  const [partida, setPartida] = useState(0);
  const [stats, setStats] = useState({ lanzamientos: 0, fallos: 0, modo: tactil ? 'arrastre' : 'teclado' });

  const ronda = rondas[i];
  const n = ronda?.opciones.length || 2;
  const objetivos = useMemo(() => construirObjetivos(n, alturas.slice(0, n)), [n, alturas]);

  const sim = useRef({ pos: { ...ANCLA }, vel: { x: 0, y: 0 } });
  const tiroRef = useRef(tiro);
  const inicioArrastre = useRef(null);
  const piedraNodo = useRef(null);
  const estelaNodo = useRef(null);
  const rastro = useRef([]);
  const intentos = useRef(0);
  const svg = useRef(null);
  const timers = useRef(new Set());
  const siguienteId = useRef(1);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;

  const setTiro = (t) => {
    tiroRef.current = t;
    setTiroEstado(t);
  };
  const ponerEstado = (e) => {
    estadoRef.current = e;
    setEstado(e);
  };

  const programar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  const cancelarTodo = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
  };
  useEffect(() => () => cancelarTodo(), []);

  const chispa = (x, y, color, texto) => {
    const id = siguienteId.current++;
    setEfectos((l) => [...l, { id, x, y, color, texto }]);
    programar(() => setEfectos((l) => l.filter((e) => e.id !== id)), 900);
  };

  /** Devuelve la piedra a la resortera (por refs: durante el vuelo React no la mueve). */
  const recargar = (conservarTiro) => {
    sim.current = { pos: { ...ANCLA }, vel: { x: 0, y: 0 } };
    rastro.current = [];
    estelaNodo.current?.setAttribute('points', '');
    const t = conservarTiro ? tiroRef.current : { ...tiroRef.current, fuerza: 0 };
    setTiro(t);
    piedraNodo.current?.setAttribute('transform', trasladar(t.fuerza > 0 ? posicionTensada(t) : ANCLA));
    ponerEstado('apuntar');
  };

  const iniciarRonda = (idx) => {
    const r = rondas[idx];
    const cuantas = r?.opciones.length || 2;
    setOrden(mezclar(Array.from({ length: cuantas }, (_, k) => k)));
    setAlturas(alturasTorres(cuantas));
    setDerribada(null);
    setTambalea(null);
    intentos.current = 0;
    recargar(false);
  };

  const lanzar = (modo) => {
    let t = tiroRef.current;
    if (estadoRef.current !== 'apuntar') return;
    if (t.fuerza < FUERZA_MIN) {
      if (modo === 'arrastre') {
        setAviso({ tipo: 'info', texto: '¡Estira un poco más la resortera!' });
        return;
      }
      // Botón «¡Lanzar!» sin haber ajustado la fuerza: tiro medio, para que siempre pase algo.
      t = { ...t, fuerza: 0.6 };
      setTiro(t);
    }
    intentos.current += 1;
    setStats((s) => ({ ...s, lanzamientos: s.lanzamientos + 1, modo }));
    sim.current = { pos: { ...ANCLA }, vel: velocidadDeTiro(t) };
    rastro.current = [];
    sonar('patada');
    vibrar(30);
    setAviso(null);
    setApuntando(false);
    ponerEstado('volar');
  };

  // Resultado del vuelo (se reasigna en cada render para leer el estado más reciente)
  const terminar = useRef(() => {});
  terminar.current = (fin, pos) => {
    ponerEstado('pausa');
    const conservar = stats.modo !== 'arrastre'; // con teclado o botones se conserva el tiro para ajustarlo
    if (fin.tipo === 'objetivo') {
      const opcion = orden[fin.indice];
      const o = objetivos[fin.indice];
      if (opcion === ronda.correcta) {
        const nuevaRacha = racha + 1;
        const ganados = puntosTiro({ intentos: intentos.current, racha: nuevaRacha });
        sonar('choque');
        programar(() => sonar('correcto'), 180);
        vibrar([60, 40, 120]);
        setDerribada(fin.indice);
        setRacha(nuevaRacha);
        setMejorRacha((m) => Math.max(m, nuevaRacha));
        setPuntos((p) => p + ganados);
        setAciertos((a) => a + 1);
        setConfeti((c) => c + 1);
        chispa(o.x, o.diana.y, '#22c55e', `+${ganados}`);
        const extra = [intentos.current === 1 && '¡al primer tiro!', nuevaRacha > 1 && `racha ×${Math.min(3, 1 + (nuevaRacha - 1) * 0.5)}`].filter(Boolean);
        setAviso({
          tipo: 'ok',
          texto: `¡Derribaste la torre! +${ganados}${extra.length ? ` · ${extra.join(' · ')}` : ''}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}`,
        });
        programar(
          () => {
            setAviso(null);
            if (i + 1 >= rondas.length) setFase('fin');
            else {
              setI(i + 1);
              iniciarRonda(i + 1);
            }
          },
          ronda.explicacion ? 3000 : 2200,
        );
      } else {
        sonar('choque');
        programar(() => sonar('incorrecto'), 140);
        vibrar([100, 50, 100]);
        setTambalea((tb) => ({ indice: fin.indice, n: (tb?.n || 0) + 1 }));
        setRacha(0);
        setStats((s) => ({ ...s, fallos: s.fallos + 1 }));
        chispa(pos.x, pos.y, '#ef4444');
        const v = vidas - 1;
        setVidas(v);
        setAviso({ tipo: 'mal', texto: v > 0 ? '¡Uy! Esa no era. ¡Prueba otra torre!' : '¡Se acabaron las vidas!' });
        programar(() => {
          if (v <= 0) return setFase('fin');
          recargar(conservar);
        }, 1200);
      }
    } else {
      // Tiro al suelo o fuera de la pantalla: sin castigo
      sonar('paso');
      chispa(limitar(pos.x, 10, W - 10), limitar(pos.y, 10, SUELO), '#a16207');
      setAviso({ tipo: 'info', texto: '¡Casi! Vuelve a intentarlo.' });
      programar(() => recargar(conservar), 800);
    }
  };

  // ---------- Vuelo de la piedra ----------
  useEffect(() => {
    if (estado !== 'volar') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      const dt = Math.min(0.032, (t - anterior) / 1000);
      anterior = t;
      const r = avanzar(sim.current, dt, objetivos);
      sim.current = { pos: r.pos, vel: r.vel };
      piedraNodo.current?.setAttribute('transform', trasladar(r.pos));
      rastro.current = [...rastro.current.slice(-(RASTRO - 1)), r.pos];
      estelaNodo.current?.setAttribute('points', rastro.current.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
      if (r.fin) {
        terminar.current(r.fin, r.pos);
        return;
      }
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [estado, objetivos]);

  // ---------- Teclado: ↑/↓ ángulo, ←/→ fuerza, Espacio/Enter lanza ----------
  const ajustar = (dAngulo, dFuerza) => {
    if (estadoRef.current !== 'apuntar') return;
    const t = tiroRef.current;
    const fuerzaBase = t.fuerza < FUERZA_MIN ? 0.5 : t.fuerza; // primera pulsación: tiro medio listo
    setTiro({
      angulo: limitar(t.angulo + dAngulo, ANG_MIN, ANG_MAX),
      fuerza: limitar(fuerzaBase + (t.fuerza < FUERZA_MIN ? 0 : dFuerza), FUERZA_MIN, 1),
    });
    setStats((s) => (s.modo === 'teclado' ? s : { ...s, modo: 'teclado' }));
  };
  const ajustarRef = useRef(ajustar);
  ajustarRef.current = ajustar;
  const lanzarRef = useRef(lanzar);
  lanzarRef.current = lanzar;

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const TECLAS = {
      ArrowUp: [PASO_ANGULO, 0],
      KeyW: [PASO_ANGULO, 0],
      ArrowDown: [-PASO_ANGULO, 0],
      KeyS: [-PASO_ANGULO, 0],
      ArrowRight: [0, PASO_FUERZA],
      KeyD: [0, PASO_FUERZA],
      ArrowLeft: [0, -PASO_FUERZA],
      KeyA: [0, -PASO_FUERZA],
    };
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        if (e.target.closest?.('button, a')) return; // que el botón enfocado haga lo suyo
        e.preventDefault();
        if (!e.repeat) lanzarRef.current('teclado');
        return;
      }
      const d = TECLAS[e.code];
      if (d) {
        e.preventDefault();
        ajustarRef.current(d[0], d[1]);
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  }, [fase]);

  // ---------- Arrastre: estirar la liga desde cualquier punto de la escena ----------
  const puntoSvg = (e) => {
    const s = svg.current;
    const m = s?.getScreenCTM();
    if (!m) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  // `e` es { clientX, clientY } (lo arma useDrag con las coordenadas del puntero)
  const tocarInicio = (e) => {
    if (estadoRef.current !== 'apuntar') return;
    inicioArrastre.current = puntoSvg(e);
  };
  const tocarMover = (e) => {
    const ini = inicioArrastre.current;
    const p = ini && puntoSvg(e);
    if (!p) return;
    const dx = ini.x - p.x;
    const dy = ini.y - p.y;
    if (!apuntando && Math.hypot(dx, dy) < 6) return; // un toque no es un estirón
    if (!apuntando) {
      setApuntando(true);
      setAviso(null);
    }
    const anterior = tiroRef.current;
    const nuevo = tiroDesdeArrastre(dx, dy);
    // Clic de «tensión» al cruzar cada cuarto de la fuerza
    if (Math.floor(nuevo.fuerza * 4) > Math.floor(anterior.fuerza * 4)) sonar('click');
    setTiro(nuevo);
  };
  const tocarFin = () => {
    const ini = inicioArrastre.current;
    inicioArrastre.current = null;
    if (!ini || estadoRef.current !== 'apuntar') return;
    if (!apuntando) {
      setAviso({ tipo: 'info', texto: 'Arrastra hacia atrás y suelta para lanzar.' });
      return;
    }
    setApuntando(false);
    if (tiroRef.current.fuerza >= FUERZA_MIN) lanzar('arrastre');
    else {
      setTiro({ ...tiroRef.current, fuerza: 0 });
      setAviso({ tipo: 'info', texto: '¡Estira un poco más la resortera!' });
    }
  };
  // Gesto con @use-gesture: captura del puntero y un solo dedo a la vez. use-gesture captura en el elemento
  // tocado (event.target); por eso los hijos del SVG llevan pointer-events: none: el blanco es siempre el
  // propio SVG y la captura no se pierde si desaparece el aro o un punto de la guía. El umbral de «toque»
  // (6 unidades de la escena) lo decide tocarMover, como antes; sin flechas de use-gesture (teclado en window).
  const bind = useDrag(
    ({ first, last, xy: [x, y] }) => {
      const p = { clientX: x, clientY: y };
      if (first) tocarInicio(p);
      if (last) tocarFin();
      else if (!first) tocarMover(p);
    },
    { pointer: { capture: true, keys: false } },
  );

  const empezar = () => {
    setFase('juego');
    iniciarRonda(0);
  };

  const reiniciar = () => {
    cancelarTodo();
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setAviso(null);
    setEfectos([]);
    setStats((s) => ({ ...s, lanzamientos: 0, fallos: 0 }));
    setPartida((p) => p + 1);
    setFase('juego');
    iniciarRonda(0);
  };

  // Escena fija (cielo, colinas, suelo): no cambia al apuntar → se memoriza
  const fondo = useMemo(
    () => (
      <>
        <rect width={W} height={H} fill={`url(#${uid}-cielo)`} />
        <circle cx={W - 48} cy={44} r={22} fill="#fde047" />
        <circle cx={W - 48} cy={44} r={30} fill="#fde047" opacity=".25" />
        <g className="cat-nube" fill="#ffffff" opacity=".9">
          <ellipse cx="120" cy="52" rx="30" ry="12" />
          <ellipse cx="140" cy="44" rx="20" ry="12" />
          <ellipse cx="270" cy="80" rx="24" ry="9" />
          <ellipse cx="286" cy="74" rx="15" ry="9" />
        </g>
        <path d={`M0 ${SUELO - 40} Q 90 ${SUELO - 95} 190 ${SUELO - 45} T ${W} ${SUELO - 60} V ${SUELO} H 0 Z`} fill="#86efac" />
        <path d={`M0 ${SUELO - 18} Q 120 ${SUELO - 50} 240 ${SUELO - 20} T ${W} ${SUELO - 26} V ${SUELO} H 0 Z`} fill="#4ade80" />
        <rect x="0" y={SUELO} width={W} height={H - SUELO} fill="#a16207" />
        <rect x="0" y={SUELO} width={W} height="7" fill="#65a30d" />
        {Array.from({ length: 14 }, (_, k) => (
          <circle key={k} cx={k * 31 + 12} cy={SUELO + 18 + (k % 3) * 5} r={2 + (k % 2)} fill="#854d0e" />
        ))}
      </>
    ),
    [uid],
  );

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Target}
        titulo={actividad.titulo || 'Lanza y acierta'}
        instruccion={actividad.instruccion || 'Estira la resortera hacia atrás, apunta y suelta. ¡Derriba la torre con la respuesta correcta!'}
        color="#d97706"
        reglas={['3 vidas', 'Fallar el tiro no resta', 'Mira la guía punteada']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Derribaste ${aciertos} ${aciertos === 1 ? 'torre' : 'torres'}!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, lanzamientos: stats.lanzamientos, fallos: stats.fallos, modo: stats.modo } })
        }
      />
    );

  const listo = estado === 'apuntar';
  const tenso = listo && tiro.fuerza > 0;
  const piedra = tenso ? posicionTensada(tiro) : ANCLA;
  const puntosGuia = tenso ? guia(tiro) : [];
  const ligaHasta = listo ? piedra : ANCLA;
  const pct = Math.round(tiro.fuerza * 100);

  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <style>{CSS}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      <div className="mb-3 flex items-start gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
        <h2 className="flex-1 text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        {tactil ? (
          <span className="chip bg-violet-100 text-violet-800">
            <Hand className="size-4" aria-hidden="true" /> Arrastra hacia atrás y suelta
          </span>
        ) : (
          <span className="chip bg-violet-100 text-violet-800">
            <Keyboard className="size-4" aria-hidden="true" /> ↑ ↓ ángulo · ← → fuerza · Espacio lanza · o arrastra con el ratón
          </span>
        )}
      </div>

      <div className="escenario relative touch-none select-none [--ratio:1.235] [--reservado:25rem]">
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className={`block w-full touch-none rounded-3xl shadow-inner ring-4 ring-amber-900/20 select-none dark:ring-amber-200/20 [&_*]:pointer-events-none ${listo ? 'cursor-grab active:cursor-grabbing' : ''}`}
          role="img"
          aria-label={`Resortera a la izquierda y ${objetivos.length} torres con carteles: ${orden.map((k) => ronda.opciones[k]).join(', ')}.`}
          {...bind()}
        >
          <defs>
            <linearGradient id={`${uid}-cielo`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7dd3fc" />
              <stop offset="1" stopColor="#e0f2fe" />
            </linearGradient>
            <radialGradient id={`${uid}-piedra`} cx=".35" cy=".3" r=".8">
              <stop offset="0" stopColor="#fef9c3" />
              <stop offset=".45" stopColor="#facc15" />
              <stop offset="1" stopColor="#d97706" />
            </radialGradient>
          </defs>

          {fondo}

          {/* Torres de bloques con su cartel y su diana */}
          {objetivos.map((o, k) => {
            const opcion = orden[k];
            const texto = opcion == null ? '' : ronda.opciones[opcion];
            const cae = derribada === k;
            const sacude = tambalea?.indice === k;
            const ajuste = ajustarEtiqueta(texto, o.cartel.w - 18, { altoMax: o.cartel.h - 6, min: 9, max: 17 });
            const interlinea = ajuste.tam * 1.12;
            const color = COLORES[k % COLORES.length];
            const caida = (yCentro, j, giro) =>
              cae ? { className: 'cat-cae', style: { '--dx': `${(j % 2 ? 1 : -1) * (12 + j * 9)}px`, '--dy': `${SUELO - 8 - yCentro}px`, '--rot': `${(j % 2 ? 1 : -1) * giro}deg` } } : {};
            return (
              <g key={`${k}-${sacude ? tambalea.n : 0}`} className={sacude ? 'cat-tambalea' : undefined}>
                {o.bloques.map((b, j) => (
                  <g key={j} {...caida(b.y + b.h / 2, j, 40 + j * 30)}>
                    <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="3" fill={j % 2 ? '#f59e0b' : '#d97706'} stroke="#78350f" strokeWidth="2" />
                    <path d={`M${b.x + 5} ${b.y + 7} H${b.x + b.w - 8} M${b.x + 9} ${b.y + 13} H${b.x + b.w - 5}`} stroke="#92400e" strokeWidth="1.5" strokeLinecap="round" opacity=".6" />
                  </g>
                ))}
                <g {...caida(o.cartel.y + o.cartel.h / 2, o.bloques.length + 1, 110)}>
                  <rect x={o.cartel.x} y={o.cartel.y} width={o.cartel.w} height={o.cartel.h} rx="9" fill="#ffffff" stroke={sacude ? '#e11d48' : color} strokeWidth="3" />
                  <text
                    x={o.x}
                    y={o.cartel.y + o.cartel.h / 2 - ((ajuste.lineas.length - 1) * interlinea) / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#0f172a"
                    fontWeight="900"
                    fontSize={ajuste.tam}
                    style={{ pointerEvents: 'none' }}
                  >
                    {ajuste.lineas.map((l, j) => (
                      <tspan key={j} x={o.x} dy={j ? interlinea : 0}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                </g>
                <g {...caida(o.diana.y, o.bloques.length + 2, 200)}>
                  <circle cx={o.diana.x} cy={o.diana.y} r={o.diana.r} fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.5" />
                  <circle cx={o.diana.x} cy={o.diana.y} r={o.diana.r * 0.66} fill="#ffffff" />
                  <circle cx={o.diana.x} cy={o.diana.y} r={o.diana.r * 0.33} fill="#ef4444" />
                </g>
              </g>
            );
          })}

          {/* Resortera: liga de atrás, horquilla, piedra, liga de adelante */}
          <line x1={PUNTA_DER.x} y1={PUNTA_DER.y} x2={ligaHasta.x} y2={ligaHasta.y} stroke="#7c2d12" strokeWidth="4" strokeLinecap="round" />
          <g stroke="#78350f" strokeLinecap="round" fill="none">
            <path d={`M${ANCLA.x} ${SUELO + 2} V${ANCLA.y + 34}`} strokeWidth="10" />
            <path d={`M${ANCLA.x} ${ANCLA.y + 36} Q${ANCLA.x - 2} ${ANCLA.y + 14} ${PUNTA_IZQ.x} ${PUNTA_IZQ.y}`} strokeWidth="8" />
            <path d={`M${ANCLA.x} ${ANCLA.y + 36} Q${ANCLA.x + 2} ${ANCLA.y + 14} ${PUNTA_DER.x} ${PUNTA_DER.y}`} strokeWidth="8" />
          </g>
          <path d={`M${ANCLA.x - 3} ${SUELO - 30} H${ANCLA.x + 3}`} stroke="#a16207" strokeWidth="2" />

          {/* Guía corta de la trayectoria */}
          {puntosGuia.map((p, k) => (
            <circle key={k} cx={p.x} cy={p.y} r={4.2 - k * 0.45} fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" opacity={1 - k * 0.13} />
          ))}

          <polyline ref={estelaNodo} points="" fill="none" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 7" opacity=".85" />
          <g ref={piedraNodo} transform={trasladar(piedra)}>
            <circle r={RADIO_PIEDRA + 5} fill="#fde047" opacity=".35" className="cat-brillo" />
            <circle r={RADIO_PIEDRA} fill={`url(#${uid}-piedra)`} stroke="#b45309" strokeWidth="1.5" />
            <path d="M-3 -4 L-1 -1 L-3 2 L-5 -1 Z" fill="#ffffff" opacity=".9" />
          </g>
          <line x1={PUNTA_IZQ.x} y1={PUNTA_IZQ.y} x2={ligaHasta.x} y2={ligaHasta.y} stroke="#9a3412" strokeWidth="4" strokeLinecap="round" />

          {/* Aro de ayuda: dónde tocar para empezar a estirar */}
          {listo && !tenso && <circle cx={ANCLA.x} cy={ANCLA.y} r="24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="5 5" className="cat-brillo" />}
        </svg>

        {efectos.map((e) => (
          <Chispas key={e.id} x={`${(e.x / W) * 100}%`} y={`${(e.y / H) * 100}%`} color={e.color} texto={e.texto} />
        ))}

        {derribada != null && (
          <div className="pointer-events-none absolute inset-x-0 top-[22%] flex justify-center" aria-hidden="true">
            <span className="gol-texto text-5xl font-black tracking-tight text-[#FACC15] sm:text-6xl">¡Pum!</span>
          </div>
        )}
      </div>

      {/* Indicadores y controles accesibles: ángulo y fuerza (también con teclado) */}
      <div className="mx-auto mt-3 grid max-w-xl grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        <div className="flex items-center gap-1.5 rounded-2xl bg-sky-50 p-1.5 ring-1 ring-sky-200 dark:bg-sky-950/40 dark:ring-sky-800">
          <button
            type="button"
            className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#ffffff] text-sky-800 shadow-sm disabled:opacity-40"
            onClick={() => ajustar(-PASO_ANGULO * 2, 0)}
            disabled={!listo}
            aria-label="Bajar el ángulo"
          >
            <Minus className="size-5" aria-hidden="true" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col items-center" aria-live="off">
            <span className="text-[11px] font-extrabold text-sky-800 uppercase dark:text-sky-200">Ángulo</span>
            <span className="flex items-center gap-1 text-lg font-black text-sky-900 tabular-nums dark:text-sky-100">
              <svg viewBox="-12 -12 24 24" className="size-5" aria-hidden="true">
                <line x1="-9" y1="9" x2="9" y2="9" stroke="currentColor" strokeWidth="2" opacity=".4" />
                <line x1="-9" y1="9" x2={-9 + Math.cos((tiro.angulo * Math.PI) / 180) * 18} y2={9 - Math.sin((tiro.angulo * Math.PI) / 180) * 18} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
              {tiro.angulo}°
            </span>
          </div>
          <button
            type="button"
            className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#ffffff] text-sky-800 shadow-sm disabled:opacity-40"
            onClick={() => ajustar(PASO_ANGULO * 2, 0)}
            disabled={!listo}
            aria-label="Subir el ángulo"
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex items-center gap-1.5 rounded-2xl bg-amber-50 p-1.5 ring-1 ring-amber-200 dark:bg-amber-950/40 dark:ring-amber-800">
          <button
            type="button"
            className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#ffffff] text-amber-800 shadow-sm disabled:opacity-40"
            onClick={() => ajustar(0, -PASO_FUERZA * 2)}
            disabled={!listo}
            aria-label="Menos fuerza"
          >
            <Minus className="size-5" aria-hidden="true" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="text-[11px] font-extrabold text-amber-800 uppercase dark:text-amber-200">Fuerza</span>
            <div
              className="h-3 w-full overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-900/60"
              role="meter"
              aria-label="Fuerza"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <div className={`h-full rounded-full ${pct >= 75 ? 'bg-rose-500' : pct >= 40 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
          <button
            type="button"
            className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#ffffff] text-amber-800 shadow-sm disabled:opacity-40"
            onClick={() => ajustar(0, PASO_FUERZA * 2)}
            disabled={!listo}
            aria-label="Más fuerza"
          >
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="mt-2 flex justify-center">
        <Boton variante="cta" onClick={() => lanzar(stats.modo === 'teclado' ? 'teclado' : 'botones')} disabled={!listo} sonido={false}>
          <Send className="size-5" aria-hidden="true" /> ¡Lanzar!{!tactil && ' (Espacio)'}
        </Boton>
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : aviso?.tipo === 'info' ? 'text-amber-600' : 'text-suave'}`}
      >
        {aviso?.texto || (estado === 'volar' ? '¡Allá va!' : 'Apunta a la torre con la respuesta correcta.')}
      </p>
    </div>
  );
}
