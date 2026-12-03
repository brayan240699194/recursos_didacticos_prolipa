import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Cookie, Flame, Hand, Keyboard } from 'lucide-react';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import Confetti from '../../components/ui/Confetti.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { ajustarEtiqueta } from './etiquetas.js';
import { ESCENA_MONSTRUO, acercar, anchoEtiqueta, aperturaBoca, dentroDeBoca, enArco, esToque, lugaresComida, mirada, puntosComida } from './alimenta.js';

// Alimenta al monstruo (1.º de Básica)
// Un monstruo hambriento hace la pregunta; abajo hay comidas con las respuestas.
// Arrastra (o toca, o Tab + Enter) la comida correcta hasta su boca. Correcta → ñam ñam;
// incorrecta → cara de asco, la escupe de vuelta y se pierde una vida.
//
// { tipo: "alimenta", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["🍎 Manzana", "🧦 Media"], correcta: 0, explicacion? }] }

const { ancho: W, alto: H, boca: BOCA } = ESCENA_MONSTRUO;
const OJOS = [
  { x: 136, y: 128 },
  { x: 224, y: 128 },
];
const DUR_A_BOCA = 380;
const DUR_ESCUPIR = 760;
const DUR_REGRESO = 340;
const VIBRA_OK = [50, 40, 50, 40, 120];
const VIBRA_FALLO = [100, 50, 100];

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

const suave = (p) => {
  const q = Math.max(0, Math.min(1, p));
  return q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
};

const ESTILOS = `
@keyframes alm-respira { 0%,100% { transform: scale(1,1) } 50% { transform: scale(1.015,1.03) } }
@keyframes alm-parpadeo { 0%,90%,100% { transform: scaleY(0) } 94% { transform: scaleY(1) } }
@keyframes alm-mastica { 0%,100% { transform: scaleY(1) } 50% { transform: scaleY(.35) } }
@keyframes alm-salta { 0%,100% { transform: translateY(0) } 25% { transform: translateY(-14px) } 50% { transform: translateY(0) } 70% { transform: translateY(-6px) } }
@keyframes alm-tiembla { 0%,100% { transform: translateX(0) rotate(0) } 20%,60% { transform: translateX(-7px) rotate(-2deg) } 40%,80% { transform: translateX(7px) rotate(2deg) } }
@keyframes alm-flota { 0% { transform: translateY(0) scale(.4); opacity: 0 } 25% { opacity: 1 } 100% { transform: translateY(-70px) scale(1.1); opacity: 0 } }
@keyframes alm-pop { 0% { transform: scale(.3); opacity: 0 } 30% { transform: scale(1.15); opacity: 1 } 85% { transform: scale(1); opacity: 1 } 100% { transform: scale(1); opacity: 0 } }
@keyframes alm-babas { 0%,100% { transform: scaleY(1) } 50% { transform: scaleY(1.6) } }
.alm-respira { transform-box: fill-box; transform-origin: 50% 100%; animation: alm-respira 3.2s ease-in-out infinite }
.alm-parpadeo { transform-box: fill-box; transform-origin: 50% 0%; animation: alm-parpadeo 4.6s ease-in-out infinite }
.alm-mastica { transform-box: fill-box; transform-origin: 50% 50%; animation: alm-mastica .32s ease-in-out infinite }
.alm-salta { animation: alm-salta .9s ease-out }
.alm-tiembla { animation: alm-tiembla .5s ease-in-out }
.alm-flota { transform-box: fill-box; transform-origin: center; animation: alm-flota 1.6s ease-out forwards; animation-delay: var(--r, 0s); opacity: 0 }
.alm-pop { transform-box: fill-box; transform-origin: center; animation: alm-pop 1.4s ease-out forwards }
.alm-babas { transform-box: fill-box; transform-origin: 50% 0%; animation: alm-babas 2.4s ease-in-out infinite }
.globo-zona { --globo-fondo: #ffffff; --globo-borde: #0f766e; --globo-texto: #0f172a; --globo-titulo: #0f766e; }
:root.oscuro .globo-zona { --globo-fondo: #10233a; --globo-borde: #2dd4bf; --globo-texto: #f8fafc; --globo-titulo: #5eead4; }
.globo-monstruo { background-color: var(--globo-fondo); border-color: var(--globo-borde); color: var(--globo-texto); }
.globo-monstruo-titulo { color: var(--globo-titulo); }
@media (prefers-reduced-motion: reduce) {
  .alm-respira, .alm-parpadeo, .alm-mastica, .alm-salta, .alm-tiembla, .alm-babas { animation: none }
  .alm-flota, .alm-pop { animation: none; opacity: 1 }
}
`;

// ---------- Arte de las comidas (centrado en 0,0; ~60 px) ----------
const COMIDAS = [
  // galleta con chispas
  () => (
    <g>
      <circle r="27" fill="#d6a064" stroke="#92591f" strokeWidth="3" />
      <circle r="21" fill="#e2b47c" />
      {[
        [-10, -8],
        [8, -12],
        [12, 6],
        [-4, 10],
        [-14, 6],
        [2, -1],
      ].map(([x, y], k) => (
        <circle key={k} cx={x} cy={y} r="3.6" fill="#5b3415" />
      ))}
    </g>
  ),
  // manzana
  () => (
    <g>
      <path d="M0 -16 C -14 -28 -32 -18 -28 2 C -25 20 -12 30 0 24 C 12 30 25 20 28 2 C 32 -18 14 -28 0 -16 Z" fill="#ef4444" stroke="#991b1b" strokeWidth="3" />
      <ellipse cx="-12" cy="-6" rx="5" ry="8" fill="#fca5a5" opacity=".8" />
      <path d="M0 -16 Q 2 -26 6 -30" stroke="#78350f" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M5 -26 Q 18 -34 22 -22 Q 10 -18 5 -26 Z" fill="#22c55e" stroke="#15803d" strokeWidth="1.5" />
    </g>
  ),
  // poción burbujeante
  () => (
    <g>
      <rect x="-7" y="-32" width="14" height="10" rx="3" fill="#a16207" stroke="#713f12" strokeWidth="2" />
      <path d="M-8 -22 H 8 V -12 C 22 -6 26 6 22 16 C 18 28 -18 28 -22 16 C -26 6 -22 -6 -8 -12 Z" fill="#e0f2fe" stroke="#475569" strokeWidth="3" />
      <path d="M-22 6 C -10 0 10 12 22 6 C 22 18 16 25 0 25 C -16 25 -22 18 -22 6 Z" fill="#a855f7" />
      <circle cx="-6" cy="12" r="3" fill="#f5d0fe" />
      <circle cx="7" cy="16" r="2" fill="#f5d0fe" />
      <circle cx="2" cy="6" r="2.5" fill="#f5d0fe" />
    </g>
  ),
  // pastelito con cereza
  () => (
    <g>
      <path d="M-20 2 H 20 L 14 28 H -14 Z" fill="#38bdf8" stroke="#0369a1" strokeWidth="3" strokeLinejoin="round" />
      <path d="M-8 4 L -6 27 M 0 4 V 27 M 8 4 L 6 27" stroke="#0369a1" strokeWidth="2" />
      <path d="M-24 4 C -30 -8 -18 -14 -12 -12 C -10 -24 10 -24 12 -12 C 18 -14 30 -8 24 4 Z" fill="#f9a8d4" stroke="#be185d" strokeWidth="3" strokeLinejoin="round" />
      <circle cy="-21" r="7" fill="#dc2626" stroke="#7f1d1d" strokeWidth="2" />
      <circle cx="-2" cy="-23" r="2" fill="#fecaca" />
    </g>
  ),
  // rodaja de sandía
  () => (
    <g>
      <path d="M-30 -6 A 30 30 0 0 0 30 -6 Z" fill="#22c55e" stroke="#15803d" strokeWidth="3" strokeLinejoin="round" transform="translate(0 4)" />
      <path d="M-25 -2 A 25 25 0 0 0 25 -2 Z" fill="#f87171" />
      {[
        [-12, 4],
        [0, 9],
        [12, 4],
        [-5, 15],
        [6, 15],
      ].map(([x, y], k) => (
        <ellipse key={k} cx={x} cy={y} rx="1.8" ry="3" fill="#1f2937" />
      ))}
    </g>
  ),
  // dona con chispitas
  () => (
    <g>
      <circle r="27" fill="#d6a064" stroke="#92591f" strokeWidth="3" />
      <path d="M-24 -4 C -26 -20 -10 -26 0 -25 C 14 -25 26 -16 24 -2 C 26 8 18 4 16 10 C 12 16 6 12 2 18 C -4 22 -8 14 -14 16 C -22 18 -20 6 -24 -4 Z" fill="#f472b6" />
      <circle r="9" fill="#fff7ed" stroke="#92591f" strokeWidth="2.5" />
      {[
        [-14, -12, 30],
        [10, -16, -20],
        [16, 0, 60],
        [-16, 4, -40],
        [0, -20, 80],
      ].map(([x, y, r], k) => (
        <rect key={k} x={x - 4} y={y - 1.5} width="8" height="3" rx="1.5" fill={['#facc15', '#60a5fa', '#a3e635', '#ffffff', '#c084fc'][k]} transform={`rotate(${r} ${x} ${y})`} />
      ))}
    </g>
  ),
];

export default function AlimentaMonstruo({ actividad, onComplete }) {
  const rondas = actividad.rondas || actividad.preguntas || [];
  const uid = useId().replace(/:/g, '');
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [cara, setCara] = useState('normal'); // normal | ñam | asco
  const [probadas, setProbadas] = useState([]); // comidas que escupió en esta ronda
  const [comida, setComida] = useState(null); // comida que se comió (se oculta)
  const [encima, setEncima] = useState(null); // comida que se dibuja por encima (la arrastrada)
  const [foco, setFoco] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [confeti, setConfeti] = useState(0);
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const n = Math.min(4, Math.max(2, ronda?.opciones?.length || 2));
  const lugares = useMemo(() => lugaresComida(n), [n]);
  const anchoCartel = anchoEtiqueta(n);
  const { orden, artes } = useMemo(
    () => ({ orden: mezclar(Array.from({ length: n }, (_, k) => k)), artes: mezclar(COMIDAS.map((_, k) => k)).slice(0, n) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i, n, partida],
  );

  // Estado de la animación en refs (sin re-render por cuadro)
  const pos = useRef([]); // [{ x, y, s, r }] de cada comida
  const anim = useRef([]); // tween activo de cada comida
  const arrastre = useRef(null); // { k, id, inicio, t0, dx, dy }
  const estado = useRef('jugar'); // jugar | ocupado
  const caraRef = useRef('normal');
  caraRef.current = cara;
  const focoRef = useRef(null);
  focoRef.current = foco;
  const apertura = useRef(0.15);
  const pupilas = useRef(OJOS.map(() => ({ x: 0, y: 0 })));
  const refsComida = useRef([]);
  const refsPupila = useRef([]);
  const bocaInterior = useRef(null);
  const bocaLengua = useRef(null);
  const bocaDientes = useRef(null);
  const svg = useRef(null);
  const temporizadores = useRef([]);
  const despues = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  // Ronda nueva: todas las comidas a su sitio.
  useEffect(() => {
    pos.current = lugares.map((l) => ({ x: l.x, y: l.y, s: 1, r: 0 }));
    anim.current = [];
    arrastre.current = null;
    estado.current = 'jugar';
  }, [lugares, orden]);

  /** Mueve la comida k con una animación (en arco o recta). */
  const mover = (k, hasta, { dur, arco = 0, s = 1, giro = 0, alFinal } = {}) => {
    const desde = pos.current[k] || { ...lugares[k], s: 1, r: 0 };
    anim.current[k] = { desde: { ...desde }, hasta, t0: performance.now(), dur, arco, s, giro, alFinal };
  };

  /** Le da la comida k al monstruo (desde donde esté) y comprueba la respuesta. */
  const alimentar = (k) => {
    if (estado.current !== 'jugar' || probadas.includes(k)) return;
    estado.current = 'ocupado';
    setOcupado(true);
    arrastre.current = null;
    setEncima(k);
    mover(k, BOCA, {
      dur: DUR_A_BOCA,
      arco: dentroDeBoca(pos.current[k]) ? 0 : 50,
      s: 0.5,
      alFinal: () => resolver.current(k),
    });
  };

  const resolver = useRef(() => {});
  resolver.current = (k) => {
    if (orden[k] === ronda.correcta) {
      setComida(k);
      setCara('ñam');
      sonar('correcto');
      despues(() => sonar('moneda'), 380);
      vibrar(VIBRA_OK);
      const nuevaRacha = racha + 1;
      const ganados = puntosComida(nuevaRacha);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setConfeti((c) => c + 1);
      setAviso({ tipo: 'ok', texto: `¡Ñam, ñam! ¡Qué rico! +${ganados}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      despues(
        () => {
          setAviso(null);
          setCara('normal');
          setComida(null);
          setProbadas([]);
          setEncima(null);
          setOcupado(false);
          if (i + 1 >= rondas.length) setFase('fin');
          else setI(i + 1);
        },
        ronda.explicacion ? 2700 : 2000,
      );
    } else {
      setCara('asco');
      sonar('incorrecto');
      vibrar(VIBRA_FALLO);
      setRacha(0);
      setFallos((f) => f + 1);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? '¡Puaj! Eso no era. ¡Prueba otra comida!' : '¡Se acabaron las vidas!' });
      // la escupe de vuelta a su sitio dando vueltas
      despues(() => {
        sonar('choque');
        mover(k, { ...lugares[k] }, {
          dur: DUR_ESCUPIR,
          arco: 120,
          s: 1,
          giro: 720,
          alFinal: () => {
            sonar('paso');
            setProbadas((p) => [...p, k]);
          },
        });
      }, 420);
      despues(() => {
        if (v <= 0) return setFase('fin');
        setCara('normal');
        setAviso(null);
        setEncima(null);
        setOcupado(false);
        estado.current = 'jugar';
      }, 420 + DUR_ESCUPIR + 350);
    }
  };

  // ---------- Bucle de animación ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      const dt = Math.min(0.05, (t - anterior) / 1000);
      anterior = t;
      let objetivo = null; // lo que mira el monstruo
      let cerca = null; // comida que se acerca a la boca
      pos.current.forEach((p, k) => {
        const a = anim.current[k];
        if (a) {
          const q = Math.min(1, (t - a.t0) / a.dur);
          const e = suave(q);
          const punto = enArco(a.desde, a.hasta, e, a.arco);
          p.x = punto.x;
          p.y = punto.y;
          p.s = a.desde.s + (a.s - a.desde.s) * e;
          p.r = a.giro ? a.giro * e : a.desde.r * (1 - e);
          if (a.hasta === BOCA) cerca = p;
          objetivo = p;
          if (q >= 1) {
            anim.current[k] = null;
            if (a.giro) p.r = 0;
            a.alFinal?.();
          }
        }
        const g = refsComida.current[k];
        if (g) g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.r.toFixed(1)}) scale(${p.s.toFixed(3)})`);
      });
      const arr = arrastre.current;
      if (arr && pos.current[arr.k]) {
        objetivo = pos.current[arr.k];
        cerca = objetivo;
      } else if (!objetivo && focoRef.current != null && pos.current[focoRef.current]) {
        objetivo = pos.current[focoRef.current];
      }
      if (!objetivo) objetivo = { x: W / 2 + Math.sin(t / 1400) * 140, y: 430 }; // mira la bandeja con hambre

      // Boca: se abre más cuanto más cerca está la comida
      if (caraRef.current === 'normal') {
        const meta = cerca ? Math.max(0.2, aperturaBoca(cerca)) : 0.16 + 0.04 * Math.sin(t / 500);
        apertura.current = acercar(apertura.current, meta, dt, 14);
        const ry = 10 + 40 * apertura.current;
        const rx = 42 + 10 * apertura.current;
        bocaInterior.current?.setAttribute('ry', ry.toFixed(1));
        bocaInterior.current?.setAttribute('rx', rx.toFixed(1));
        bocaLengua.current?.setAttribute('cy', (BOCA.y + ry * 0.5).toFixed(1));
        bocaLengua.current?.setAttribute('ry', Math.min(13, ry * 0.42).toFixed(1));
        bocaDientes.current?.setAttribute('transform', `translate(0 ${(-ry + 1).toFixed(1)})`);
      }
      // Ojos: siguen a la comida
      OJOS.forEach((ojo, k) => {
        const m = mirada(ojo, objetivo, 12);
        const p = pupilas.current[k];
        p.x = acercar(p.x, m.x, dt, 10);
        p.y = acercar(p.y, m.y, dt, 10);
        refsPupila.current[k]?.setAttribute('transform', `translate(${(ojo.x + p.x).toFixed(1)} ${(ojo.y + p.y).toFixed(1)})`);
      });
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
  }, [fase]);

  // ---------- Arrastre con dedo / ratón ----------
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

  const tomar = (k, e) => {
    if (estado.current !== 'jugar' || probadas.includes(k) || arrastre.current) return;
    const p = puntoSvg(e);
    if (!p) return;
    e.preventDefault();
    svg.current?.setPointerCapture?.(e.pointerId);
    anim.current[k] = null;
    const actual = pos.current[k];
    arrastre.current = { k, id: e.pointerId, inicio: p, t0: performance.now(), dx: actual.x - p.x, dy: actual.y - p.y };
    actual.s = 1.12; // la comida "se levanta"
    setEncima(k);
    sonar('click');
  };

  const arrastrar = (e) => {
    const a = arrastre.current;
    if (!a || e.pointerId !== a.id) return;
    const p = puntoSvg(e);
    if (!p) return;
    const actual = pos.current[a.k];
    actual.x = Math.max(20, Math.min(W - 20, p.x + a.dx));
    actual.y = Math.max(20, Math.min(H - 20, p.y + a.dy));
  };

  const soltar = (e) => {
    const a = arrastre.current;
    if (!a || e.pointerId !== a.id) return;
    arrastre.current = null;
    const p = puntoSvg(e) || a.inicio;
    const actual = pos.current[a.k];
    if (esToque(a.inicio, p, performance.now() - a.t0) || dentroDeBoca(actual)) {
      alimentar(a.k);
    } else {
      // soltada lejos: vuelve suavemente a su sitio
      mover(a.k, { ...lugares[a.k] }, { dur: DUR_REGRESO, s: 1 });
    }
  };

  const cancelar = (e) => {
    const a = arrastre.current;
    if (!a || e.pointerId !== a.id) return;
    arrastre.current = null;
    mover(a.k, { ...lugares[a.k] }, { dur: DUR_REGRESO, s: 1 });
  };

  // useDrag por comida (`bindComida(k)`), umbral 0: la comida se «levanta» ya en pointerdown y el
  // toque se sigue detectando con esToque() al soltar (no hace falta filterTaps).
  // Captura: `tomar` captura el puntero en el <svg> (como antes) porque la comida arrastrada se
  // reordena en el DOM para dibujarse encima; por eso use-gesture no captura (capture: false) y
  // escucha move/up/cancel en window, adonde llegan los eventos del <svg> capturado.
  const bindComida = useDrag(
    ({ args: [k], event, first, last, type }) => {
      if (first) tomar(k, event);
      else if (!last) arrastrar(event);
      else if (type === 'pointerup') soltar(event);
      else cancelar(event);
    },
    { pointer: { capture: false, keys: false } },
  );

  const reiniciar = () => {
    temporizadores.current.forEach(clearTimeout);
    temporizadores.current = [];
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setAviso(null);
    setCara('normal');
    setProbadas([]);
    setComida(null);
    setEncima(null);
    setOcupado(false);
    setPartida((p) => p + 1);
    setFase('juego');
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Cookie}
        titulo={actividad.titulo || 'Alimenta al monstruo'}
        instruccion={actividad.instruccion || 'El monstruo tiene hambre. Arrastra hasta su boca la comida con la respuesta correcta.'}
        color="#0d9488"
        reglas={['3 vidas', 'Arrastra o toca la comida', 'Racha = más puntos']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡El monstruo comió ${aciertos} ${aciertos === 1 ? 'vez' : 'veces'}! Está feliz.`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, fallos, mejorRacha, vidas } })}
      />
    );

  // La comida arrastrada se dibuja al final (por encima de las demás)
  const ordenDibujo = Array.from({ length: n }, (_, k) => k).sort((a, b) => (a === encima) - (b === encima));

  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <style>{ESTILOS}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} />

      {/* Globo de diálogo: el monstruo pide la respuesta */}
      <div className="globo-zona relative mx-auto mb-1 max-w-sm">
        {/* Colores con variables CSS (claro: globo blanco y texto casi negro · oscuro: globo azul noche y texto blanco).
            Contraste del texto ≥ 12:1 en ambos temas. */}
        <div className="globo-monstruo flex items-start gap-2 rounded-3xl border-[3px] p-3 shadow-md">
          <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" />
          <div className="flex-1">
            <p className="globo-monstruo-titulo text-xs font-extrabold tracking-wide uppercase">¡Tengo hambre!</p>
            <h2 className="text-xl leading-snug font-black sm:text-2xl">{ronda.pregunta}</h2>
          </div>
        </div>
        <svg className="absolute -bottom-[13px] left-1/2 -translate-x-1/2" width="30" height="16" viewBox="0 0 30 16" aria-hidden="true">
          <path d="M0 0 L15 15 L30 0" style={{ fill: 'var(--globo-fondo)', stroke: 'var(--globo-borde)' }} strokeWidth="3" />
          <rect x="2" y="-2" width="26" height="3" style={{ fill: 'var(--globo-fondo)' }} />
        </svg>
      </div>

      <div className="mt-3 mb-2 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        {tactil ? (
          <span className="chip bg-violet-100 text-violet-800">
            <Hand className="size-4" aria-hidden="true" /> Arrastra la comida a su boca · o tócala
          </span>
        ) : (
          <span className="chip bg-violet-100 text-violet-800">
            <Keyboard className="size-4" aria-hidden="true" /> Arrastra con el ratón · o Tab y Enter
          </span>
        )}
      </div>

      <div className="relative mx-auto w-full max-w-sm" style={{ maxWidth: `min(24rem, max(18rem, calc((100dvh - 19rem) * 0.667)))` }}>
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block w-full touch-none rounded-3xl select-none"
          role="group"
          aria-labelledby={`${uid}-desc`}
        >
          <title id={`${uid}-desc`}>{`Un monstruo con hambre y ${n} comidas para darle.`}</title>
          <defs>
            <radialGradient id={`${uid}-fondo`} cx=".5" cy=".35" r=".8">
              <stop offset="0" stopColor="#fef9c3" />
              <stop offset="1" stopColor="#fde68a" />
            </radialGradient>
            <linearGradient id={`${uid}-cuerpo`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#5eead4" />
              <stop offset="1" stopColor="#14b8a6" />
            </linearGradient>
          </defs>

          {/* Fondo: pared con lunares y mesa */}
          <rect width={W} height={H} rx="24" fill={`url(#${uid}-fondo)`} />
          {[
            [30, 40],
            [330, 60],
            [24, 250],
            [338, 280],
            [300, 170],
            [52, 150],
          ].map(([x, y], k) => (
            <circle key={k} cx={x} cy={y} r={k % 2 ? 7 : 10} fill="#fcd34d" opacity=".7" />
          ))}
          <rect x="0" y="372" width={W} height={H - 372} fill="#f97316" />
          <rect x="0" y="372" width={W} height="10" fill="#c2410c" />
          {Array.from({ length: 9 }, (_, k) => (
            <rect key={k} x={k * 40} y="382" width="20" height={H - 382} fill="#fb923c" />
          ))}

          {/* ---------- Monstruo ---------- */}
          <g className={cara === 'ñam' ? 'alm-salta' : cara === 'asco' ? 'alm-tiembla' : undefined}>
            <g className="alm-respira">
              {/* pies */}
              <ellipse cx="128" cy="356" rx="30" ry="14" fill="#0f766e" />
              <ellipse cx="232" cy="356" rx="30" ry="14" fill="#0f766e" />
              {/* cuernos */}
              <path d="M104 74 Q 84 30 104 18 Q 112 44 128 60 Z" fill="#fb923c" stroke="#c2410c" strokeWidth="3" strokeLinejoin="round" />
              <path d="M256 74 Q 276 30 256 18 Q 248 44 232 60 Z" fill="#fb923c" stroke="#c2410c" strokeWidth="3" strokeLinejoin="round" />
              {/* brazos */}
              <path d="M68 214 Q 34 226 40 262 Q 50 270 58 260 Q 60 240 78 236 Z" fill="#14b8a6" stroke="#0f766e" strokeWidth="3" />
              <path d="M292 214 Q 326 226 320 262 Q 310 270 302 260 Q 300 240 282 236 Z" fill="#14b8a6" stroke="#0f766e" strokeWidth="3" />
              {/* cuerpo */}
              <path
                d="M180 46 C 266 46 300 110 300 200 C 300 296 258 352 180 352 C 102 352 60 296 60 200 C 60 110 94 46 180 46 Z"
                fill={`url(#${uid}-cuerpo)`}
                stroke="#0f766e"
                strokeWidth="4"
              />
              {/* mechón */}
              <path d="M160 52 Q 166 26 180 40 Q 188 20 198 48" fill="#5eead4" stroke="#0f766e" strokeWidth="3" strokeLinejoin="round" />
              {/* manchas y barriga */}
              <circle cx="92" cy="170" r="9" fill="#0d9488" opacity=".55" />
              <circle cx="272" cy="160" r="12" fill="#0d9488" opacity=".55" />
              <circle cx="262" cy="300" r="8" fill="#0d9488" opacity=".55" />
              <ellipse cx="180" cy="302" rx="66" ry="40" fill="#ccfbf1" opacity=".75" />
              {/* mejillas */}
              <ellipse cx="102" cy="208" rx="16" ry="10" fill={cara === 'asco' ? '#84cc16' : '#fb7185'} opacity={cara === 'ñam' ? 0.85 : 0.45} />
              <ellipse cx="258" cy="208" rx="16" ry="10" fill={cara === 'asco' ? '#84cc16' : '#fb7185'} opacity={cara === 'ñam' ? 0.85 : 0.45} />

              {/* Ojos */}
              {cara === 'normal' &&
                OJOS.map((o, k) => (
                  <g key={k}>
                    <circle cx={o.x} cy={o.y} r="32" fill="#ffffff" stroke="#0f766e" strokeWidth="4" />
                    <g ref={(el) => (refsPupila.current[k] = el)} transform={`translate(${o.x} ${o.y})`}>
                      <circle r="15" fill="#1e293b" />
                      <circle r="7" fill="#0f172a" />
                      <circle cx="-5" cy="-6" r="5" fill="#ffffff" />
                      <circle cx="5" cy="5" r="2" fill="#ffffff" opacity=".8" />
                    </g>
                    {/* párpado (parpadeo) */}
                    <rect className="alm-parpadeo" x={o.x - 34} y={o.y - 34} width="68" height="68" rx="34" fill="#2dd4bf" stroke="#0f766e" strokeWidth="3" />
                  </g>
                ))}
              {cara === 'ñam' &&
                OJOS.map((o, k) => (
                  <path key={k} d={`M${o.x - 22} ${o.y + 6} Q ${o.x} ${o.y - 22} ${o.x + 22} ${o.y + 6}`} fill="none" stroke="#0f172a" strokeWidth="7" strokeLinecap="round" />
                ))}
              {cara === 'asco' &&
                OJOS.map((o, k) => {
                  const s = k === 0 ? 1 : -1; // > <
                  return (
                    <path
                      key={k}
                      d={`M${o.x - 18 * s} ${o.y - 16} L ${o.x + 14 * s} ${o.y} L ${o.x - 18 * s} ${o.y + 16}`}
                      fill="none"
                      stroke="#0f172a"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  );
                })}
              {/* cejas */}
              <path
                d={cara === 'asco' ? 'M106 82 L 160 92' : 'M108 84 Q 136 70 162 84'}
                stroke="#0f766e"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d={cara === 'asco' ? 'M254 82 L 200 92' : 'M198 84 Q 224 70 252 84'}
                stroke="#0f766e"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
              />

              {/* Boca */}
              {cara === 'normal' && (
                <g>
                  <ellipse ref={bocaInterior} cx={BOCA.x} cy={BOCA.y} rx="44" ry="16" fill="#7f1d1d" stroke="#0f766e" strokeWidth="4" />
                  <ellipse ref={bocaLengua} cx={BOCA.x} cy={BOCA.y + 8} rx="24" ry="7" fill="#fb7185" />
                  <g ref={bocaDientes} transform="translate(0 -15)">
                    <path d={`M${BOCA.x - 26} ${BOCA.y} l 8 14 l 8 -14 Z`} fill="#ffffff" />
                    <path d={`M${BOCA.x + 10} ${BOCA.y} l 8 14 l 8 -14 Z`} fill="#ffffff" />
                  </g>
                  {/* gotita de baba: tiene hambre */}
                  <path className="alm-babas" d={`M${BOCA.x + 36} ${BOCA.y + 6} q 4 10 0 14 q -4 -4 0 -14 Z`} fill="#bae6fd" stroke="#38bdf8" strokeWidth="1.5" />
                </g>
              )}
              {cara === 'ñam' && (
                <g className="alm-mastica">
                  <path
                    d={`M${BOCA.x - 40} ${BOCA.y} Q ${BOCA.x - 20} ${BOCA.y + 22} ${BOCA.x} ${BOCA.y + 4} Q ${BOCA.x + 20} ${BOCA.y + 22} ${BOCA.x + 40} ${BOCA.y}`}
                    fill="#7f1d1d"
                    stroke="#0f766e"
                    strokeWidth="5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </g>
              )}
              {cara === 'asco' && (
                <g>
                  <path
                    d={`M${BOCA.x - 40} ${BOCA.y + 4} q 10 -10 20 0 t 20 0 t 20 0 t 20 0`}
                    fill="none"
                    stroke="#0f766e"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* lengua afuera */}
                  <path d={`M${BOCA.x + 2} ${BOCA.y + 6} h 26 v 18 a 13 13 0 0 1 -26 0 Z`} fill="#fb7185" stroke="#be123c" strokeWidth="3" strokeLinejoin="round" />
                  <path d={`M${BOCA.x + 15} ${BOCA.y + 9} v 12`} stroke="#be123c" strokeWidth="2.5" strokeLinecap="round" />
                </g>
              )}
            </g>
          </g>

          {/* Corazones y estrellas al comer */}
          {cara === 'ñam' && (
            <g aria-hidden="true">
              {[
                { x: 70, y: 120, tipo: 'c', r: 0 },
                { x: 290, y: 110, tipo: 'e', r: 0.15 },
                { x: 100, y: 60, tipo: 'e', r: 0.3 },
                { x: 262, y: 54, tipo: 'c', r: 0.45 },
                { x: 180, y: 30, tipo: 'c', r: 0.6 },
              ].map((d, k) => (
                <g key={k} transform={`translate(${d.x} ${d.y})`}>
                  {d.tipo === 'c' ? (
                    <path className="alm-flota" style={{ '--r': `${d.r}s` }} d="M0 6 C -14 -4 -10 -16 0 -9 C 10 -16 14 -4 0 6 Z" fill="#f43f5e" stroke="#9f1239" strokeWidth="1.5" />
                  ) : (
                    <path
                      className="alm-flota"
                      style={{ '--r': `${d.r}s` }}
                      d="M0 -12 L3.5 -4 12 -3.5 5.5 2 7.5 10.5 0 6 -7.5 10.5 -5.5 2 -12 -3.5 -3.5 -4 Z"
                      fill="#facc15"
                      stroke="#a16207"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                  )}
                </g>
              ))}
              <text className="alm-pop" x={BOCA.x} y="38" textAnchor="middle" fontSize="30" fontWeight="900" fill="#be185d" stroke="#ffffff" strokeWidth="5" paintOrder="stroke">
                ¡Ñam, ñam!
              </text>
            </g>
          )}
          {cara === 'asco' && (
            <text className="alm-pop" x={BOCA.x + 92} y={BOCA.y - 20} textAnchor="middle" fontSize="26" fontWeight="900" fill="#4d7c0f" stroke="#ffffff" strokeWidth="5" paintOrder="stroke" aria-hidden="true">
              ¡Puaj!
            </text>
          )}

          {/* Platitos donde descansa cada comida */}
          {lugares.map((l, k) => (
            <ellipse key={k} cx={l.x} cy={l.y + 26} rx={Math.min(40, anchoCartel / 2)} ry="9" fill="#9a3412" opacity=".35" />
          ))}

          {/* ---------- Comidas ---------- */}
          {ordenDibujo.map((k) => {
            const texto = ronda.opciones[orden[k]] ?? '';
            const Arte = COMIDAS[artes[k] ?? k % COMIDAS.length];
            const ajuste = ajustarEtiqueta(texto, anchoCartel - 10, { altoMax: 46, max: 18, min: 9 });
            const alto = Math.min(56, Math.max(30, ajuste.alto + 10));
            const inter = ajuste.tam * 1.12;
            const yCartel = 36;
            const usada = probadas.includes(k);
            const comida_ = comida === k;
            return (
              <g
                key={`${i}-${k}`}
                ref={(el) => (refsComida.current[k] = el)}
                transform={`translate(${lugares[k].x} ${lugares[k].y})`}
                role="button"
                tabIndex={usada || comida_ ? -1 : 0}
                aria-disabled={usada || ocupado || undefined}
                aria-label={`Dar «${texto}» al monstruo${usada ? ' (ya la probó)' : ''}`}
                className={`outline-none ${usada ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'}`}
                opacity={comida_ ? 0 : usada ? 0.45 : 1}
                style={{ transition: 'opacity .3s' }}
                {...bindComida(k)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
                    e.preventDefault();
                    if (!e.repeat) alimentar(k);
                  }
                }}
                onFocus={() => setFoco(k)}
                onBlur={() => setFoco((f) => (f === k ? null : f))}
              >
                {/* zona táctil generosa (≥ 48 px) */}
                <rect x={-anchoCartel / 2} y="-38" width={anchoCartel} height={yCartel + alto + 42} fill="transparent" />
                {foco === k && (
                  <rect
                    x={-anchoCartel / 2 - 2}
                    y="-40"
                    width={anchoCartel + 4}
                    height={yCartel + alto + 46}
                    rx="16"
                    fill="none"
                    stroke="#1d4ed8"
                    strokeWidth="4"
                    strokeDasharray="8 5"
                  />
                )}
                <Arte />
                <rect x={-anchoCartel / 2 + 3} y={yCartel} width={anchoCartel - 6} height={alto} rx="10" fill="#ffffff" stroke="#9a3412" strokeWidth="2.5" />
                <text
                  x="0"
                  y={yCartel + alto / 2 - ((ajuste.lineas.length - 1) * inter) / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#0f172a"
                  fontWeight="900"
                  fontSize={ajuste.tam}
                  style={{ pointerEvents: 'none' }}
                >
                  {ajuste.lineas.map((l, m) => (
                    <tspan key={m} x="0" dy={m ? inter : 0}>
                      {l}
                    </tspan>
                  ))}
                </text>
                {usada && (
                  <g transform={`translate(${anchoCartel / 2 - 14} -26)`}>
                    <circle r="11" fill="#e11d48" stroke="#ffffff" strokeWidth="2" />
                    <path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || 'Dale al monstruo la comida con la respuesta correcta.'}
      </p>
    </div>
  );
}
