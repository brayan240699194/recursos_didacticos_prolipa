import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Minus, Plus, Send, Target } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { CSS_ESTANDAR, ProgresoSeg, VidasCorazones } from './Estandar.jsx';
import { sonar } from '../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego } from './comun.jsx';
import { PALETAS, cssMarcoInfantil } from './marcoInfantil.js';
import useAreaJuego, { iniciarBucle, puntoEnCaja, pxPorUnidad } from './useAreaJuego.js';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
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
  holguraPorFallos,
  mundoResortera,
  posicionTensada,
  tiroDesdeArrastre,
  trayectoria,
  velocidadDeTiro,
} from '../../dominio/juegos/resortera.js';
import { limitar, mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Lanza y acierta (resortera, 1.º de Básica)
// Estira la resortera arrastrando hacia atrás, mira la guía punteada y suelta: la piedra vuela
// con gravedad. Derriba la torre cuyo cartel tiene la respuesta correcta.
// Teclado: ↑/↓ ángulo, ←/→ fuerza, Espacio o Enter para lanzar. También hay botones grandes en pantalla.
// Diseño «full page»: una franja delgada arriba (avance, pregunta, vidas), la escena ocupa todo el resto y una
// barra de controles abajo. La escena se adapta a la proporción del área libre (`mundoResortera`) y el decorado se
// dibuja más allá de la escena, así nunca quedan bandas vacías. La instrucción vive en la franja de ayuda de la
// plataforma (`InicioJuego` la publica con sus reglas, incluidos los controles); dentro de la escena no hay textos de aviso.
// Ayudas silenciosas: el tiro anterior queda como una línea de puntos tenue que se desvanece (para corregir) y, si dos
// tiros seguidos no tocan ninguna torre, el área de impacto de las torres crece un poco (`holguraPorFallos`).
//
// { tipo: "catapulta", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["Manzana", "Carro"], correcta: 0, explicacion? }] }

const { alto: H, suelo: SUELO } = ESCENA;
// Borde del cartel de cada torre (solo decorativo: no delata la respuesta)
const COLORES = ['#2563eb', '#ea580c', '#9333ea', '#db2777'];
// Puntas de la horquilla donde se atan las ligas
const PUNTA_IZQ = { x: ANCLA.x - 13, y: ANCLA.y - 2 };
const PUNTA_DER = { x: ANCLA.x + 13, y: ANCLA.y - 2 };
const PASO_ANGULO = 2;
const PASO_FUERZA = 0.04;
const RASTRO = 14; // puntos de la estela durante el vuelo
const EXTRA = 1400; // lo que se extiende el decorado a los lados y hacia arriba
const LETRA_MIN_PX = 14; // letra mínima efectiva en pantalla del cartel de cada torre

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
@keyframes cat-aviso { from { opacity: 0; transform: translateY(-6px) scale(.96) } }
.cat-aviso { animation: cat-aviso .25s ease-out }
@keyframes cat-gira { to { transform: rotate(360deg) } }
.cat-gira { transform-origin: 0 0; animation: cat-gira .45s linear infinite }
@keyframes cat-onda { from { transform: scale(.4); opacity: .9 } to { transform: scale(3.4); opacity: 0 } }
.cat-onda { transform-box: fill-box; transform-origin: center; animation: cat-onda .55s ease-out both }
@keyframes cat-polvo { from { transform: translate(0, 0) scale(.5); opacity: .8 } to { transform: translate(var(--dx), var(--dy)) scale(1.7); opacity: 0 } }
.cat-polvo { transform-box: fill-box; transform-origin: center; animation: cat-polvo .8s ease-out both; animation-delay: var(--ret, 0s) }
@keyframes cat-huella { from { opacity: .6 } to { opacity: .22 } }
.cat-huella { animation: cat-huella 12s ease-out forwards }
/* Tarjeta a pantalla completa: columna (franja, escena, controles) en cualquier tamaño, con poco relleno. */
.modo-juego > .tarjeta.ki-catapulta:has(> .esc-camara) { display: flex !important; flex-direction: column; padding: .4rem !important; gap: .4rem }
.modo-juego > .tarjeta.ki-catapulta > .esc-camara { grid-column: auto; grid-row: auto }
.cat-barra { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .5rem }
.cat-barra .cat-consigna { order: 3; flex: 1 1 100%; min-width: 0; margin: 0 }
.modo-juego .tarjeta.ki-catapulta .cat-barra .cat-consigna h2 { font-size: clamp(.95rem, 4.2vw, 1.3rem) !important; line-height: 1.15 }
.cat-prog { order: 1; display: flex }
.cat-vidas { order: 2; margin-left: auto; display: flex }
@media (min-width: 640px) {
  .cat-barra .cat-consigna { order: 2; flex: 1 1 0 }
  .cat-vidas { order: 3; margin-left: 0 }
  .modo-juego .tarjeta.ki-catapulta .cat-barra .cat-consigna h2 { font-size: clamp(1rem, 2.6vh + .3rem, 1.5rem) !important }
}
.cat-escena { background: #8fd0fb }
.cat-aviso-caja { position: absolute; z-index: 10; left: 0; right: 0; top: .6rem; display: flex; justify-content: center; pointer-events: none; padding-inline: .6rem }
.cat-aviso-caja > span { max-width: 36rem; border-radius: 999px; padding: .35rem .9rem; font-weight: 900; font-size: clamp(.95rem, 3.6vw, 1.15rem); line-height: 1.2; text-align: center; color: #fff; box-shadow: 0 8px 20px -10px #0f172a }
.cat-ctrl { display: grid; gap: .4rem; grid-template-columns: 1fr 1fr auto; align-items: stretch; width: 100%; max-width: 44rem; margin-inline: auto }
.cat-ctrl .ki-panel { backdrop-filter: none; display: flex; align-items: center; gap: .3rem; padding: .2rem; border-radius: 1.1rem }
.cat-lanza { display: flex; align-items: center; justify-content: center; gap: .4rem; min-height: 3rem; min-width: 3.4rem; padding-inline: .8rem; border-radius: 1.1rem; font-weight: 900; font-size: 1.05rem }
.cat-lanza:disabled { opacity: .45 }
@media (max-width: 480px) { .cat-lanza span { display: none } }
/* Celular en horizontal (poco alto): los controles flotan en las esquinas de arriba de la escena (sobre el cielo) y así
   la escena usa todo el alto. Todos los botones miden al menos 44 px. */
@media (max-height: 520px) and (orientation: landscape) {
  .ki-catapulta { position: relative }
  .cat-ctrl { position: absolute; left: .6rem; right: .6rem; top: 3.9rem; z-index: 12; display: flex; align-items: flex-start; gap: .35rem; max-width: none; width: auto; pointer-events: none }
  .cat-ctrl > * { pointer-events: auto }
  .cat-ctrl > :first-child { margin-right: auto }
  .cat-ctrl .ki-panel { padding: .15rem; gap: .15rem; border-radius: .9rem }
  .cat-ctrl .ki-tecla { width: 2.75rem; height: 2.75rem }
  .cat-ctrl .ki-panel > div:nth-child(2) { min-width: 3.2rem; flex: 0 0 auto }
  .cat-ctrl .ki-panel:nth-child(2) > div:nth-child(2) { width: 3.6rem }
  .cat-lanza { min-height: 2.75rem; min-width: 2.75rem }
  .cat-lanza span { display: none }
}
@media (prefers-reduced-motion: reduce) { .cat-tambalea, .cat-aviso, .cat-huella, .cat-gira, .cat-onda, .cat-polvo { animation: none } .cat-huella { opacity: .3 } .cat-onda, .cat-polvo { opacity: 0 } }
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

const trasladar = (p) => `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`;

/** Colina larga (se extiende más allá de la escena a ambos lados). */
function colina(base, amp, per, fase, desde, hasta) {
  let d = `M${desde} ${SUELO} L${desde} ${base}`;
  for (let x = desde, k = 0; x < hasta; x += per, k += 1) {
    const a = amp * (0.55 + 0.45 * Math.abs(Math.sin(k * 1.9 + fase)));
    d += ` Q${x + per / 2} ${base - a} ${x + per} ${base}`;
  }
  return `${d} L${hasta + per} ${SUELO} Z`;
}

export default function Catapulta({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const tactil = useMemo(esTactil, []);
  const uid = useId().replace(/:/g, '');
  const { ref: areaRef, tam, inicial } = useAreaJuego(fase === 'juego');
  const mundo = useMemo(() => mundoResortera(inicial ? inicial.w / inicial.h : undefined), [inicial]);
  const W = mundo.ancho;
  const escenaVuelo = useMemo(() => ({ ...mundo, ancho: mundo.ancho + 160 }), [mundo]); // la piedra se pierde un poco más allá
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('apuntar'); // apuntar | volar | pausa
  const [tiro, setTiroEstado] = useState({ angulo: 45, fuerza: 0 });
  const [apuntando, setApuntando] = useState(false);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }: solo el de acierto se ve; el otro es para el lector de pantalla
  const [orden, setOrden] = useState([]); // opción que muestra cada torre
  const [alturas, setAlturas] = useState([1, 2, 3, 4]);
  const [derribada, setDerribada] = useState(null); // torre que se derrumba
  const [tambalea, setTambalea] = useState(null); // { indice, n }
  const [efectos, setEfectos] = useState([]);
  const [impacto, setImpacto] = useState(null); // { k, x, y, tipo: 'ok' | 'mal' | 'suelo' } onda y polvo del golpe
  const [huella, setHuella] = useState(null); // { id, puntos } del tiro anterior (línea de puntos que se desvanece)
  const [partida, setPartida] = useState(0);
  const [stats, setStats] = useState({ lanzamientos: 0, fallos: 0, modo: tactil ? 'arrastre' : 'teclado' });

  const ronda = rondas[i];
  const n = ronda?.opciones.length || 2;
  const objetivos = useMemo(() => construirObjetivos(n, alturas.slice(0, n), mundo), [n, alturas, mundo]);
  const letraMax = useMemo(() => limitar(Math.ceil(LETRA_MIN_PX / pxPorUnidad(tam, W, H)), 17, 24), [tam, W]);

  const sim = useRef({ pos: { ...ANCLA }, vel: { x: 0, y: 0 } });
  const tiroRef = useRef(tiro);
  const inicioArrastre = useRef(null);
  const piedraNodo = useRef(null);
  const estelaNodo = useRef(null);
  const rastro = useRef([]);
  const intentos = useRef(0);
  const sinTorre = useRef(0); // tiros seguidos de esta pregunta que no tocaron ninguna torre
  const holguraVuelo = useRef(0);
  const seguidas = useRef(0); // aciertos seguidos (interno: solo decide la frase de ánimo)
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

  const chispa = (x, y, color) => {
    const id = siguienteId.current++;
    setEfectos((l) => [...l, { id, x, y, color }]);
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
    setImpacto(null);
    setHuella(null);
    intentos.current = 0;
    sinTorre.current = 0;
    recargar(false);
  };

  const lanzar = (modo) => {
    let t = tiroRef.current;
    if (estadoRef.current !== 'apuntar') return;
    if (t.fuerza < FUERZA_MIN) {
      if (modo === 'arrastre') return; // un estirón muy corto no lanza
      // Botón de lanzar sin haber ajustado la fuerza: tiro medio, para que siempre pase algo.
      t = { ...t, fuerza: 0.6 };
      setTiro(t);
    }
    intentos.current += 1;
    holguraVuelo.current = holguraPorFallos(sinTorre.current);
    setStats((s) => ({ ...s, lanzamientos: s.lanzamientos + 1, modo }));
    sim.current = { pos: { ...ANCLA }, vel: velocidadDeTiro(t) };
    rastro.current = [];
    sonar('patada');
    vibrar(30);
    setAviso(null);
    setHuella(null);
    setApuntando(false);
    ponerEstado('volar');
  };

  // Resultado del vuelo (se reasigna en cada render para leer el estado más reciente)
  const terminar = useRef(() => {});
  terminar.current = (fin, pos) => {
    ponerEstado('pausa');
    const conservar = stats.modo !== 'arrastre'; // con teclado o botones se conserva el tiro para ajustarlo
    setHuella({ id: Date.now(), puntos: trayectoria(tiroRef.current, objetivos, escenaVuelo, { holgura: holguraVuelo.current }) });
    if (fin.tipo === 'objetivo') {
      const opcion = orden[fin.indice];
      const o = objetivos[fin.indice];
      if (opcion === ronda.correcta) {
        sonar('choque');
        programar(() => { sonar('whoosh'); sonar('correcto'); }, 180);
        vibrar([60, 40, 120]);
        seguidas.current = seguidasTras(seguidas.current, true);
        setDerribada(fin.indice);
        setImpacto({ k: Date.now(), x: o.diana.x, y: o.diana.y, tipo: 'ok' });
        setAciertos((a) => a + 1);
        chispa(o.x, o.diana.y, '#22c55e');
        const explicacion = ronda.explicacion ? ` · ${ronda.explicacion}` : '';
        setAviso({ tipo: 'ok', texto: `${animoPorSeguidas(seguidas.current) || '¡Correcto!'}${explicacion}` });
        programar(
          () => {
            setAviso(null);
            if (i + 1 >= rondas.length) setFase('fin');
            else {
              setI(i + 1);
              iniciarRonda(i + 1);
            }
          },
          ronda.explicacion ? 2600 : 1500,
        );
      } else {
        sonar('choque');
        programar(() => sonar('incorrecto'), 140);
        vibrar([100, 50, 100]);
        seguidas.current = 0;
        setTambalea((tb) => ({ indice: fin.indice, n: (tb?.n || 0) + 1 }));
        setStats((s) => ({ ...s, fallos: s.fallos + 1 }));
        chispa(pos.x, pos.y, '#ef4444');
        setImpacto({ k: Date.now(), x: pos.x, y: pos.y, tipo: 'mal' });
        const v = vidas - 1;
        setVidas(v);
        setAviso({ tipo: 'mal', texto: v > 0 ? 'Esa no era la respuesta.' : 'Se acabaron las vidas.' });
        programar(() => {
          if (v <= 0) return setFase('fin');
          recargar(conservar);
        }, 1200);
      }
    } else {
      // Tiro al suelo o fuera de la pantalla: sin castigo; dos seguidos amplían un poco el área de impacto.
      sinTorre.current += 1;
      sonar('paso');
      chispa(limitar(pos.x, 10, W - 10), limitar(pos.y, 10, SUELO), '#a16207');
      setImpacto({ k: Date.now(), x: limitar(pos.x, 10, W - 10), y: limitar(pos.y, 10, SUELO), tipo: 'suelo' });
      programar(() => recargar(conservar), 800);
    }
  };

  // ---------- Vuelo de la piedra ----------
  useEffect(() => {
    if (estado !== 'volar') return undefined;
    let anterior = performance.now();
    return iniciarBucle(
      (t) => {
        const dt = Math.min(0.032, (t - anterior) / 1000);
        anterior = t;
        const r = avanzar(sim.current, dt, objetivos, escenaVuelo, RADIO_PIEDRA, holguraVuelo.current);
        sim.current = { pos: r.pos, vel: r.vel };
        piedraNodo.current?.setAttribute('transform', trasladar(r.pos));
        rastro.current = [...rastro.current.slice(-(RASTRO - 1)), r.pos];
        estelaNodo.current?.setAttribute('points', rastro.current.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
        if (r.fin) {
          terminar.current(r.fin, r.pos);
          return false;
        }
        return true;
      },
      () => {
        anterior = performance.now();
      },
    );
  }, [estado, objetivos, escenaVuelo]);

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
    if (!apuntando) setApuntando(true);
    const anterior = tiroRef.current;
    const nuevo = tiroDesdeArrastre(dx, dy);
    // Clic de «tensión» al cruzar cada cuarto de la fuerza
    if (Math.floor(nuevo.fuerza * 4) > Math.floor(anterior.fuerza * 4)) sonar('click');
    setTiro(nuevo);
  };
  const tocarFin = () => {
    const ini = inicioArrastre.current;
    inicioArrastre.current = null;
    if (!ini || estadoRef.current !== 'apuntar' || !apuntando) return;
    setApuntando(false);
    if (tiroRef.current.fuerza >= FUERZA_MIN) lanzar('arrastre');
    else setTiro({ ...tiroRef.current, fuerza: 0 });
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
    setVidas(maxVidas);
    setAciertos(0);
    setAviso(null);
    setEfectos([]);
    seguidas.current = 0;
    setStats((s) => ({ ...s, lanzamientos: 0, fallos: 0 }));
    setPartida((p) => p + 1);
    setFase('juego');
    iniciarRonda(0);
  };

  // Escena fija (cielo, colinas, suelo): no cambia al apuntar → se memoriza. Todo se extiende más allá de la escena.
  const fondo = useMemo(
    () => (
      <>
        <rect x={-EXTRA} y={-EXTRA} width={W + EXTRA * 2} height={SUELO + EXTRA} fill={`url(#${uid}-cielo)`} />
        <path d={colina(SUELO - 56, 70, 170, 0.4, -EXTRA, W + EXTRA)} fill="#b7e4a4" />
        <path d={colina(SUELO - 28, 38, 150, 2.1, -EXTRA, W + EXTRA)} fill="#86d281" />
        <rect x={-EXTRA} y={SUELO} width={W + EXTRA * 2} height={EXTRA} fill="#a26a35" />
        <rect x={-EXTRA} y={SUELO} width={W + EXTRA * 2} height="8" fill="#5fb84a" />
        <rect x={-EXTRA} y={SUELO + 8} width={W + EXTRA * 2} height="4" fill="#4b9a3a" opacity=".55" />
      </>
    ),
    [uid, W],
  );

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Target}
        titulo={actividad.titulo || 'Lanza y acierta'}
        instruccion={actividad.instruccion || 'Estira la resortera hacia atrás, apunta y suelta. Derriba la torre con la respuesta correcta.'}
        color="#d97706"
        reglas={[
          `${maxVidas} vidas`,
          'Fallar el tiro no resta',
          'Mira la guía punteada; la línea tenue es tu tiro anterior',
          tactil ? 'Arrastra hacia atrás y suelta' : 'Arrastra con el ratón, o ↑ ↓ ángulo · ← → fuerza · Espacio lanza',
        ]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? 'Se acabaron las vidas.' : `Derribaste ${aciertos} ${aciertos === 1 ? 'torre' : 'torres'}.`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos, total: rondas.length, detalle: { lanzamientos: stats.lanzamientos, fallos: stats.fallos, modo: stats.modo } })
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
    <div className="tarjeta overflow-hidden ki-catapulta" key={partida}>
      <style>{CSS_ESTANDAR}</style>
      <style>{cssMarcoInfantil('ki-catapulta', PALETAS.verde)}</style>
      <style>{CSS}</style>

      <div className="cat-barra" style={{ '--std-color': '#15803d' }}>
        <span className="cat-prog">
          <ProgresoSeg hechas={i} total={rondas.length} etiqueta={`Pregunta ${i + 1} de ${rondas.length}`} />
        </span>
        <div className="std-pregunta cat-consigna">
          <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" className="std-oir" />
          <h2>{ronda.pregunta}</h2>
        </div>
        <span className="cat-vidas">
          <VidasCorazones vidas={vidas} maxVidas={maxVidas} />
        </span>
      </div>

      <div className="esc-camara">
        <div className="esc-area" ref={areaRef}>
          <div className="escenario cat-escena relative touch-none overflow-hidden rounded-3xl select-none" style={{ width: '100cqw', height: '100cqh', aspectRatio: 'auto' }}>
            <svg
              ref={svg}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="xMidYMax meet"
              className={`block size-full touch-none select-none [&_*]:pointer-events-none ${listo ? 'cursor-grab active:cursor-grabbing' : ''}`}
              role="img"
              aria-label={`Resortera a la izquierda y ${objetivos.length} torres con carteles: ${orden.map((k) => ronda.opciones[k]).join(', ')}.`}
              {...bind()}
            >
              <defs>
                <linearGradient id={`${uid}-cielo`} gradientUnits="userSpaceOnUse" x1="0" y1={SUELO - 330} x2="0" y2={SUELO}>
                  <stop offset="0" stopColor="#8fd0fb" />
                  <stop offset="1" stopColor="#e6f6ff" />
                </linearGradient>
                <radialGradient id={`${uid}-piedra`} cx=".35" cy=".3" r=".8">
                  <stop offset="0" stopColor="#fef9c3" />
                  <stop offset=".45" stopColor="#facc15" />
                  <stop offset="1" stopColor="#d97706" />
                </radialGradient>
              </defs>

              {fondo}

              {/* Tiro anterior: línea de puntos tenue que se desvanece (sirve para corregir el siguiente) */}
              {huella && (
                <polyline
                  key={huella.id}
                  className="cat-huella"
                  points={huella.puntos.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke="#1e3a5f"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray="1 9"
                />
              )}

              {/* Torres de bloques con su cartel y su diana */}
              {objetivos.map((o, k) => {
                const opcion = orden[k];
                const texto = opcion == null ? '' : ronda.opciones[opcion];
                const cae = derribada === k;
                const sacude = tambalea?.indice === k;
                const ajuste = ajustarEtiqueta(texto, o.cartel.w - 12, { altoMax: o.cartel.h - 4, min: 9, max: letraMax });
                const interlinea = ajuste.tam * 1.12;
                const color = COLORES[k % COLORES.length];
                const caida = (yCentro, j, giro) =>
                  cae ? { className: 'cat-cae', style: { '--dx': `${(j % 2 ? 1 : -1) * (12 + j * 9)}px`, '--dy': `${SUELO - 8 - yCentro}px`, '--rot': `${(j % 2 ? 1 : -1) * giro}deg` } } : {};
                return (
                  <g key={`${k}-${sacude ? tambalea.n : 0}`} className={sacude ? 'cat-tambalea' : undefined}>
                    <ellipse cx={o.x} cy={SUELO + 1} rx={o.torre.w * 0.75} ry="4" fill="#3f2a10" opacity=".25" />
                    {o.bloques.map((b, j) => (
                      <g key={j} {...caida(b.y + b.h / 2, j, 40 + j * 30)}>
                        <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="4" fill={j % 2 ? '#f0b862' : '#e6a64a'} stroke="#8a5a24" strokeWidth="2" />
                        <path d={`M${b.x + 6} ${b.y + 7} H${b.x + b.w - 9} M${b.x + 10} ${b.y + 13} H${b.x + b.w - 6}`} stroke="#b9772e" strokeWidth="1.5" strokeLinecap="round" opacity=".55" />
                      </g>
                    ))}
                    <g {...caida(o.cartel.y + o.cartel.h / 2, o.bloques.length + 1, 110)}>
                      <rect x={o.cartel.x} y={o.cartel.y} width={o.cartel.w} height={o.cartel.h} rx="10" fill="#ffffff" stroke={sacude ? '#e11d48' : color} strokeWidth={sacude ? 5 : 3} />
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
                    {cae &&
                      Array.from({ length: 7 }, (_, j) => (
                        <circle
                          key={j}
                          className="cat-polvo"
                          cx={o.x + (j - 3) * 9}
                          cy={SUELO - 6}
                          r={8 + (j % 3) * 3}
                          fill={j % 2 ? '#e7d3a8' : '#cdb78a'}
                          style={{ '--dx': `${(j - 3) * 14}px`, '--dy': `${-14 - (j % 3) * 9}px`, '--ret': `${0.5 + (j % 3) * 0.06}s` }}
                        />
                      ))}
                    <g {...caida(o.diana.y, o.bloques.length + 2, 200)}>
                      <circle cx={o.diana.x} cy={o.diana.y} r={o.diana.r} fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
                      <circle cx={o.diana.x} cy={o.diana.y} r={o.diana.r * 0.62} fill="#ffffff" />
                      <circle cx={o.diana.x} cy={o.diana.y} r={o.diana.r * 0.3} fill="#ef4444" />
                    </g>
                  </g>
                );
              })}

              {/* Resortera: liga de atrás, horquilla, piedra, liga de adelante */}
              <line x1={PUNTA_DER.x} y1={PUNTA_DER.y} x2={ligaHasta.x} y2={ligaHasta.y} stroke="#7c2d12" strokeWidth="4" strokeLinecap="round" />
              <g stroke="#7a4a1e" strokeLinecap="round" fill="none">
                <path d={`M${ANCLA.x} ${SUELO + 2} V${ANCLA.y + 34}`} strokeWidth="11" />
                <path d={`M${ANCLA.x} ${ANCLA.y + 36} Q${ANCLA.x - 2} ${ANCLA.y + 14} ${PUNTA_IZQ.x} ${PUNTA_IZQ.y}`} strokeWidth="8" />
                <path d={`M${ANCLA.x} ${ANCLA.y + 36} Q${ANCLA.x + 2} ${ANCLA.y + 14} ${PUNTA_DER.x} ${PUNTA_DER.y}`} strokeWidth="8" />
              </g>
              <path d={`M${ANCLA.x - 2} ${SUELO - 4} V${ANCLA.y + 38}`} stroke="#a8692b" strokeLinecap="round" strokeWidth="3" opacity=".75" />

              {/* Guía corta de la trayectoria */}
              {puntosGuia.map((p, k) => (
                <circle key={k} cx={p.x} cy={p.y} r={4.2 - k * 0.45} fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" opacity={1 - k * 0.13} />
              ))}

              <polyline ref={estelaNodo} points="" fill="none" stroke="#fbbf24" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 7" opacity=".85" />
              <g ref={piedraNodo} transform={trasladar(piedra)}>
                <g className={estado === 'volar' ? 'cat-gira' : undefined}>
                  <circle r={RADIO_PIEDRA} fill={`url(#${uid}-piedra)`} stroke="#b45309" strokeWidth="1.5" />
                  <path d={`M${-RADIO_PIEDRA * 0.6} ${-RADIO_PIEDRA * 0.15} Q0 ${-RADIO_PIEDRA * 0.55} ${RADIO_PIEDRA * 0.6} ${-RADIO_PIEDRA * 0.15}`} fill="none" stroke="#b45309" strokeWidth="1.6" strokeLinecap="round" />
                </g>
              </g>
              {impacto && (
                <g key={impacto.k} transform={`translate(${impacto.x.toFixed(1)} ${impacto.y.toFixed(1)})`} aria-hidden="true">
                  <circle className="cat-onda" r="14" fill="none" stroke={impacto.tipo === 'ok' ? '#22c55e' : impacto.tipo === 'mal' ? '#ef4444' : '#a16207'} strokeWidth="4" />
                  {Array.from({ length: 6 }, (_, j) => {
                    const ang = (j / 6) * Math.PI * 2;
                    return <circle key={j} className="cat-polvo" r={5 + (j % 2) * 2} fill={impacto.tipo === 'suelo' ? '#cdb78a' : impacto.tipo === 'ok' ? '#bbf7d0' : '#fecaca'} style={{ '--dx': `${(Math.cos(ang) * 30).toFixed(0)}px`, '--dy': `${(Math.sin(ang) * 30).toFixed(0)}px` }} />;
                  })}
                </g>
              )}
              <line x1={PUNTA_IZQ.x} y1={PUNTA_IZQ.y} x2={ligaHasta.x} y2={ligaHasta.y} stroke="#9a3412" strokeWidth="4" strokeLinecap="round" />

              {/* Aro de ayuda: dónde tocar para empezar a estirar */}
              {listo && !tenso && <circle cx={ANCLA.x} cy={ANCLA.y} r="25" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeDasharray="5 5" opacity=".9" />}
            </svg>

            {efectos.map((e) => {
              const p = puntoEnCaja(e.x, e.y, W, H, tam);
              return <Chispas key={e.id} x={p.x} y={p.y} color={e.color} />;
            })}

            <div className="cat-aviso-caja" role="status" aria-live="polite">
              {aviso && (
                <span key={aviso.texto} className={aviso.tipo === 'ok' ? 'cat-aviso' : 'sr-only'} style={{ background: '#047857' }}>
                  {aviso.texto}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="cat-ctrl">
        <div className="ki-panel" aria-live="off">
          <button type="button" className="ki-tecla flex size-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-40" onClick={() => ajustar(-PASO_ANGULO * 2, 0)} disabled={!listo} aria-label="Bajar el ángulo">
            <Minus className="size-5" aria-hidden="true" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col items-center leading-none">
            <span className="text-[10px] font-extrabold text-suave uppercase">Ángulo</span>
            <span className="flex items-center gap-1 text-lg font-black tabular-nums">
              <svg viewBox="-12 -12 24 24" className="size-4" aria-hidden="true">
                <line x1="-9" y1="9" x2="9" y2="9" stroke="currentColor" strokeWidth="2" opacity=".4" />
                <line x1="-9" y1="9" x2={-9 + Math.cos((tiro.angulo * Math.PI) / 180) * 18} y2={9 - Math.sin((tiro.angulo * Math.PI) / 180) * 18} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
              {tiro.angulo}°
            </span>
          </div>
          <button type="button" className="ki-tecla flex size-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-40" onClick={() => ajustar(PASO_ANGULO * 2, 0)} disabled={!listo} aria-label="Subir el ángulo">
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="ki-panel">
          <button type="button" className="ki-tecla flex size-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-40" onClick={() => ajustar(0, -PASO_FUERZA * 2)} disabled={!listo} aria-label="Menos fuerza">
            <Minus className="size-5" aria-hidden="true" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 leading-none">
            <span className="text-[10px] font-extrabold text-suave uppercase">Fuerza</span>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-900/60" role="meter" aria-label="Fuerza" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <div className={`h-full rounded-full transition-[width] duration-100 ${pct >= 75 ? 'bg-rose-500' : pct >= 40 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
          <button type="button" className="ki-tecla flex size-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-40" onClick={() => ajustar(0, PASO_FUERZA * 2)} disabled={!listo} aria-label="Más fuerza">
            <Plus className="size-5" aria-hidden="true" />
          </button>
        </div>
        <button type="button" className="cat-lanza ki-tecla-llena" onClick={() => lanzar(stats.modo === 'teclado' ? 'teclado' : 'botones')} disabled={!listo} aria-label="Lanzar la piedra">
          <Send className="size-5" aria-hidden="true" /> <span>Lanzar</span>
        </button>
      </div>
    </div>
  );
}
