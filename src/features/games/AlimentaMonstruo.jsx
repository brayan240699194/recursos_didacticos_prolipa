import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Cookie } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { CSS_ESTANDAR, ProgresoSeg, VidasCorazones } from './Estandar.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { PALETAS, cssMarcoInfantil } from './marcoInfantil.js';
import useAreaJuego, { iniciarBucle, pxPorUnidad } from './useAreaJuego.js';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { ESCENA_MONSTRUO, acercar, anchoEtiqueta, aperturaBoca, dentroDeBoca, enArco, esToque, lugaresComida, mirada, mundoMonstruo, radioToqueBoca } from '../../dominio/juegos/alimenta.js';
import TextoSvg from './TextoSvg.jsx';
import { limitar, mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Alimenta al monstruo (1.º de Básica)
// Un monstruo hambriento; abajo (o a la derecha, en pantalla ancha) hay comidas con las respuestas.
// Arrastra (o toca, o Tab + Enter) la comida correcta hasta su boca. Correcta → cara feliz y mastica;
// incorrecta → cara de asco (el monstruo se pone verde), escupe la comida de vuelta y se pierde una vida. Sin textos
// en la escena: la respuesta se ve en la cara y el color del monstruo.
// Diseño «full page»: franja delgada arriba (avance con marcas, pregunta, vidas) y la escena ocupa todo el resto. El mundo se adapta
// a la proporción del área libre (`mundoMonstruo`) y el decorado se dibuja más allá de él, sin bandas vacías. La zona de la boca
// para soltar mide siempre al menos 2 cm en pantalla (`radioToqueBoca`). La instrucción vive en la franja de ayuda de la
// plataforma (`InicioJuego` la publica con sus reglas).
//
// { tipo: "alimenta", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["Manzana", "Media"], correcta: 0, explicacion? }] }

const BOCA_LOCAL = ESCENA_MONSTRUO.boca; // la boca en el dibujo del monstruo (que se dibuja a 360 de ancho)
const OJOS = [
  { x: 136, y: 128 },
  { x: 224, y: 128 },
];
const SUELO = 372; // donde empieza la mesa
const EXTRA = 1400; // lo que se extiende el decorado más allá de la escena
const DUR_A_BOCA = 380;
const DUR_ESCUPIR = 760;
const DUR_REGRESO = 340;
const LETRA_MIN_PX = 14; // letra mínima efectiva en pantalla de la etiqueta de cada comida
const VIBRA_OK = [50, 40, 50, 40, 120];
const VIBRA_FALLO = [100, 50, 100];

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const suave = (p) => {
  const q = Math.max(0, Math.min(1, p));
  return q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
};

const ESTILOS = `
@keyframes alm-aliento { 0%,100% { transform: scale(1) } 50% { transform: scale(1.03) } }
@keyframes alm-mastica { 0%,100% { transform: scaleY(1) } 50% { transform: scaleY(.35) } }
@keyframes alm-salta { 0%,100% { transform: translateY(0) } 25% { transform: translateY(-14px) } 50% { transform: translateY(0) } 70% { transform: translateY(-6px) } }
@keyframes alm-tiembla { 0%,100% { transform: translateX(0) rotate(0) } 20%,60% { transform: translateX(-7px) rotate(-2deg) } 40%,80% { transform: translateX(7px) rotate(2deg) } }
@keyframes alm-aviso { from { opacity: 0; transform: translateY(-6px) scale(.96) } }
.alm-aliento { transform-box: fill-box; transform-origin: center; animation: alm-aliento 3.6s ease-in-out infinite; animation-delay: var(--r, 0s) }
.alm-mastica { transform-box: fill-box; transform-origin: 50% 50%; animation: alm-mastica .32s ease-in-out infinite }
.alm-salta { animation: alm-salta .9s ease-out }
.alm-tiembla { animation: alm-tiembla .5s ease-in-out }
.alm-aviso { animation: alm-aviso .25s ease-out }
/* Tarjeta a pantalla completa: columna (franja delgada + escena), poco relleno, en cualquier tamaño. */
.modo-juego > .tarjeta.ki-alimenta:has(> .esc-camara) { display: flex !important; flex-direction: column; padding: .4rem !important; gap: .4rem }
.modo-juego > .tarjeta.ki-alimenta > .esc-camara { grid-column: auto; grid-row: auto }
.alm-barra { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .5rem }
.alm-barra .alm-consigna { order: 3; flex: 1 1 100%; min-width: 0; margin: 0 }
.modo-juego .tarjeta.ki-alimenta .alm-barra .alm-consigna h2 { font-size: clamp(.95rem, 4.2vw, 1.3rem) !important; line-height: 1.15 }
.alm-prog { order: 1; display: flex }
.alm-vidas { order: 2; margin-left: auto; display: flex }
@media (min-width: 640px) {
  .alm-barra .alm-consigna { order: 2; flex: 1 1 0 }
  .alm-vidas { order: 3; margin-left: 0 }
  .modo-juego .tarjeta.ki-alimenta .alm-barra .alm-consigna h2 { font-size: clamp(1rem, 2.6vh + .3rem, 1.5rem) !important }
}
.alm-escena { background: #ede9fe }
.alm-aviso-caja { position: absolute; z-index: 10; left: 0; right: 0; top: .6rem; display: flex; justify-content: center; pointer-events: none; padding-inline: .6rem }
.alm-aviso-caja > span { max-width: 36rem; border-radius: 999px; padding: .35rem .9rem; font-weight: 900; font-size: clamp(.95rem, 3.6vw, 1.15rem); line-height: 1.2; text-align: center; color: #fff; background: #047857; box-shadow: 0 8px 20px -10px #0f172a }
.alm-panza { transform-box: fill-box; transform-origin: center; animation: alm-panza .5s ease-in-out 3 }
.alm-lame { animation: alm-lame .55s ease-in-out .55s 3 alternate both }
.alm-miga { transform-box: fill-box; transform-origin: center; animation: alm-miga .7s cubic-bezier(.2,.7,.4,1) both; animation-delay: var(--ret, 0s) }
.alm-brillo { transform-box: fill-box; transform-origin: center; animation: alm-brillo .9s ease-out both; animation-delay: var(--ret, 0s) }
.alm-lagrima { transform-box: fill-box; transform-origin: center top; animation: alm-lagrima 1s ease-in infinite; animation-delay: var(--ret, 0s) }
@keyframes alm-panza { 0%,100% { transform: scale(1) } 50% { transform: scale(1.12, 1.18) } }
@keyframes alm-lame { from { transform: translateX(0) scaleX(.2); opacity: 0 } 15% { opacity: 1 } to { transform: translateX(-64px) scaleX(1); opacity: 1 } }
@keyframes alm-miga { from { transform: translate(0, 0) scale(.6); opacity: 1 } to { transform: translate(var(--dx), var(--dy)) rotate(var(--giro)) scale(1); opacity: 0 } }
@keyframes alm-brillo { 0% { transform: scale(0) rotate(-40deg); opacity: 0 } 40% { transform: scale(1.3) rotate(0); opacity: 1 } 100% { transform: scale(.8) rotate(25deg); opacity: 0 } }
@keyframes alm-lagrima { 0% { transform: translateY(0) scale(.5); opacity: 0 } 25% { opacity: 1; transform: translateY(2px) scale(1) } 100% { transform: translateY(46px) scale(.9); opacity: 0 } }
@media (prefers-reduced-motion: reduce) {
  .alm-aliento, .alm-mastica, .alm-salta, .alm-tiembla, .alm-aviso, .alm-panza, .alm-lame, .alm-miga, .alm-brillo, .alm-lagrima { animation: none }
  .alm-lame, .alm-miga, .alm-brillo, .alm-lagrima { opacity: 0 }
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
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const uid = useId().replace(/:/g, '');
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const { ref: areaRef, tam, inicial } = useAreaJuego(fase === 'juego');
  const mundo = useMemo(() => mundoMonstruo(inicial ? inicial.w / inicial.h : undefined), [inicial]);
  const { ancho: W, alto: H, boca: BOCA, dx: DX } = mundo;
  const ppu = pxPorUnidad(tam, W, H);
  // Mundo con la zona de la boca ampliada para que mida ≥ 2 cm en pantalla (solo cambia el radio de soltar).
  const zona = useMemo(() => ({ ...mundo, radioBoca: radioToqueBoca(ppu, mundo.radioBoca) }), [mundo, ppu]);
  const kLetra = limitar(LETRA_MIN_PX / (18 * ppu), 1, 1.45); // en pantallas bajas la etiqueta de la comida crece para que se lea
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }: solo el de acierto se ve; el otro es para el lector de pantalla
  const [cara, setCara] = useState('normal'); // normal | ñam | asco
  const [probadas, setProbadas] = useState([]); // comidas que escupió en esta ronda
  const [comida, setComida] = useState(null); // comida que se comió (se oculta)
  const [encima, setEncima] = useState(null); // comida que se dibuja por encima (la arrastrada)
  const [foco, setFoco] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const n = Math.min(4, Math.max(2, ronda?.opciones?.length || 2));
  const lugares = useMemo(() => lugaresComida(n, mundo), [n, mundo]);
  const anchoCartel = anchoEtiqueta(n, mundo);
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
  const seguidas = useRef(0); // aciertos seguidos (interno: solo decide la frase de ánimo)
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
  const anillo = useRef(null);
  const svg = useRef(null);
  const temporizadores = useRef([]);
  const despues = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  // Ronda nueva (o mundo nuevo): todas las comidas a su sitio.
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
      arco: dentroDeBoca(pos.current[k], zona) ? 0 : 50,
      s: 0.5,
      alFinal: () => resolver.current(k),
    });
  };

  const resolver = useRef(() => {});
  resolver.current = (k) => {
    if (orden[k] === ronda.correcta) {
      setComida(k);
      setCara('ñam');
      sonar('nam'); sonar('correcto');
      despues(() => sonar('moneda'), 380);
      vibrar(VIBRA_OK);
      seguidas.current = seguidasTras(seguidas.current, true);
      setAciertos((a) => a + 1);
      const explicacion = ronda.explicacion ? ` · ${ronda.explicacion}` : '';
      setAviso({ tipo: 'ok', texto: `${animoPorSeguidas(seguidas.current) || '¡Correcto!'}${explicacion}` });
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
        ronda.explicacion ? 2400 : 1300,
      );
    } else {
      setCara('asco');
      sonar('incorrecto');
      vibrar(VIBRA_FALLO);
      seguidas.current = 0;
      setFallos((f) => f + 1);
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? 'Esa comida no era la respuesta.' : 'Se acabaron las vidas.' });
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
    let anterior = performance.now();
    return iniciarBucle(
      (t) => {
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
        if (!objetivo) objetivo = mundo.ancha ? { x: W * 0.7 + Math.sin(t / 1400) * 70, y: 220 } : { x: W / 2 + Math.sin(t / 1400) * 140, y: 430 }; // mira las comidas con hambre
        // Anillo de la boca: aparece solo mientras se arrastra una comida (dónde soltarla)
        anillo.current?.setAttribute('opacity', arr ? (dentroDeBoca(pos.current[arr.k], zona) ? '0.95' : '0.55') : '0');

        // Boca: se abre más cuanto más cerca está la comida
        if (caraRef.current === 'normal') {
          const meta = cerca ? Math.max(0.2, aperturaBoca(cerca, zona)) : 0.16;
          apertura.current = acercar(apertura.current, meta, dt, 14);
          const ry = 10 + 40 * apertura.current;
          const rx = 42 + 10 * apertura.current;
          bocaInterior.current?.setAttribute('ry', ry.toFixed(1));
          bocaInterior.current?.setAttribute('rx', rx.toFixed(1));
          bocaLengua.current?.setAttribute('cy', (BOCA_LOCAL.y + ry * 0.5).toFixed(1));
          bocaLengua.current?.setAttribute('ry', Math.min(13, ry * 0.42).toFixed(1));
          bocaDientes.current?.setAttribute('transform', `translate(0 ${(-ry + 1).toFixed(1)})`);
        }
        // Ojos: siguen a la comida
        OJOS.forEach((ojo, k) => {
          const m = mirada({ x: ojo.x + DX, y: ojo.y }, objetivo, 12);
          const p = pupilas.current[k];
          p.x = acercar(p.x, m.x, dt, 10);
          p.y = acercar(p.y, m.y, dt, 10);
          refsPupila.current[k]?.setAttribute('transform', `translate(${(ojo.x + p.x).toFixed(1)} ${(ojo.y + p.y).toFixed(1)})`);
        });
        return true;
      },
      () => {
        anterior = performance.now();
      },
    );
  }, [fase, mundo, zona, BOCA, DX, W]);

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
    if (esToque(a.inicio, p, performance.now() - a.t0) || dentroDeBoca(actual, zona)) {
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
    seguidas.current = 0;
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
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

  // Decorado fijo (pared, mesa): no cambia durante la partida → se memoriza.
  const decorado = useMemo(
    () => (
      <>
        <rect x={-EXTRA} y={-EXTRA} width={W + EXTRA * 2} height={SUELO + EXTRA} fill={`url(#${uid}-pared)`} />
        <rect x={-EXTRA} y={SUELO} width={W + EXTRA * 2} height={H - SUELO + EXTRA} fill={`url(#${uid}-mesa)`} />
        <rect x={-EXTRA} y={SUELO} width={W + EXTRA * 2} height="9" fill="#c2410c" opacity=".55" />
        {mundo.ancha && <rect x={W * 0.5} y="54" width={W * 0.5 - 12} height={SUELO - 76} rx="26" fill="#ffffff" opacity=".55" stroke="#ddd6fe" strokeWidth="3" />}
      </>
    ),
    [uid, W, H, mundo.ancha],
  );

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Cookie}
        titulo={actividad.titulo || 'Alimenta al monstruo'}
        instruccion={actividad.instruccion || 'El monstruo tiene hambre. Arrastra hasta su boca la comida con la respuesta correcta.'}
        color="#0d9488"
        reglas={[`${maxVidas} vidas`, 'Arrastra o toca la comida', 'Con teclado: Tab para elegir y Enter para darle']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? 'Se acabaron las vidas.' : `El monstruo comió ${aciertos} ${aciertos === 1 ? 'vez' : 'veces'}.`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { fallos, vidas } })}
      />
    );

  // La comida arrastrada se dibuja al final (por encima de las demás)
  const ordenDibujo = Array.from({ length: n }, (_, k) => k).sort((a, b) => (a === encima) - (b === encima));
  const carasAsco = cara === 'asco';
  const cuerpo = carasAsco ? `url(#${uid}-asco)` : `url(#${uid}-cuerpo)`;
  const borde = carasAsco ? '#4d7c0f' : '#0f766e';

  return (
    <div className="tarjeta overflow-hidden ki-alimenta" key={partida}>
      <style>{CSS_ESTANDAR}</style>
      <style>{cssMarcoInfantil('ki-alimenta', PALETAS.violeta)}</style>
      <style>{ESTILOS}</style>

      <div className="alm-barra" style={{ '--std-color': '#7c3aed' }}>
        <span className="alm-prog">
          <ProgresoSeg hechas={i} total={rondas.length} etiqueta={`Pregunta ${i + 1} de ${rondas.length}`} />
        </span>
        <div className="std-pregunta alm-consigna">
          <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar pregunta" className="std-oir" />
          <h2>{ronda.pregunta}</h2>
        </div>
        <span className="alm-vidas">
          <VidasCorazones vidas={vidas} maxVidas={maxVidas} />
        </span>
      </div>

      <div className="esc-camara">
        <div className="esc-area" ref={areaRef}>
          <div className="escenario alm-escena relative touch-none overflow-hidden rounded-3xl select-none" style={{ width: '100cqw', height: '100cqh', aspectRatio: 'auto' }}>
            <svg
              ref={svg}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="xMidYMid meet"
              className="block size-full touch-none select-none"
              role="group"
              aria-labelledby={`${uid}-desc`}
            >
              <title id={`${uid}-desc`}>{`Un monstruo con hambre y ${n} comidas para darle.`}</title>
              <defs>
                <linearGradient id={`${uid}-pared`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={SUELO}>
                  <stop offset="0" stopColor="#e4defc" />
                  <stop offset="1" stopColor="#fdf2fb" />
                </linearGradient>
                <linearGradient id={`${uid}-mesa`} gradientUnits="userSpaceOnUse" x1="0" y1={SUELO} x2="0" y2={H}>
                  <stop offset="0" stopColor="#fdba74" />
                  <stop offset="1" stopColor="#fb923c" />
                </linearGradient>
                <linearGradient id={`${uid}-cuerpo`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#5eead4" />
                  <stop offset="1" stopColor="#14b8a6" />
                </linearGradient>
                <linearGradient id={`${uid}-asco`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#bef264" />
                  <stop offset="1" stopColor="#84cc16" />
                </linearGradient>
              </defs>

              {decorado}

              {/* ---------- Monstruo (dibujado a 360 de ancho; DX lo corre a su lugar) ---------- */}
              <g transform={`translate(${DX} 0)`}>
                <g className={cara === 'ñam' ? 'alm-salta' : carasAsco ? 'alm-tiembla' : undefined}>
                  <g>
                    {/* pies */}
                    <ellipse cx="128" cy="356" rx="30" ry="14" fill={borde} />
                    <ellipse cx="232" cy="356" rx="30" ry="14" fill={borde} />
                    {/* cuernos */}
                    <path d="M104 74 Q 84 30 104 18 Q 112 44 128 60 Z" fill="#fb923c" stroke="#c2410c" strokeWidth="3" strokeLinejoin="round" />
                    <path d="M256 74 Q 276 30 256 18 Q 248 44 232 60 Z" fill="#fb923c" stroke="#c2410c" strokeWidth="3" strokeLinejoin="round" />
                    {/* brazos */}
                    <path d="M68 214 Q 34 226 40 262 Q 50 270 58 260 Q 60 240 78 236 Z" fill={carasAsco ? '#84cc16' : '#14b8a6'} stroke={borde} strokeWidth="3" />
                    <path d="M292 214 Q 326 226 320 262 Q 310 270 302 260 Q 300 240 282 236 Z" fill={carasAsco ? '#84cc16' : '#14b8a6'} stroke={borde} strokeWidth="3" />
                    {/* cuerpo */}
                    <path d="M180 46 C 266 46 300 110 300 200 C 300 296 258 352 180 352 C 102 352 60 296 60 200 C 60 110 94 46 180 46 Z" fill={cuerpo} stroke={borde} strokeWidth="4" />
                    {/* mechón */}
                    <path d="M160 52 Q 166 26 180 40 Q 188 20 198 48" fill={carasAsco ? '#bef264' : '#5eead4'} stroke={borde} strokeWidth="3" strokeLinejoin="round" />
                    {/* barriga */}
                    <ellipse className={cara === 'ñam' ? 'alm-panza' : undefined} cx="180" cy="302" rx="66" ry="40" fill={carasAsco ? '#ecfccb' : '#ccfbf1'} opacity=".75" />
                    {/* mejillas */}
                    <ellipse cx="102" cy="208" rx="18" ry="11" fill="#fb7185" opacity={cara === 'ñam' ? 0.9 : carasAsco ? 0 : 0.4} />
                    <ellipse cx="258" cy="208" rx="18" ry="11" fill="#fb7185" opacity={cara === 'ñam' ? 0.9 : carasAsco ? 0 : 0.4} />

                    {/* Ojos */}
                    {cara === 'normal' &&
                      OJOS.map((o, k) => (
                        <g key={k}>
                          <circle cx={o.x} cy={o.y} r="32" fill="#ffffff" stroke={borde} strokeWidth="4" />
                          <g ref={(el) => (refsPupila.current[k] = el)} transform={`translate(${o.x} ${o.y})`}>
                            <circle r="15" fill="#1e293b" />
                            <circle r="7" fill="#0f172a" />
                            <circle cx="-5" cy="-6" r="5" fill="#ffffff" />
                          </g>
                        </g>
                      ))}
                    {cara === 'ñam' &&
                      OJOS.map((o, k) => (
                        <path key={k} d={`M${o.x - 24} ${o.y + 8} Q ${o.x} ${o.y - 26} ${o.x + 24} ${o.y + 8}`} fill="none" stroke="#0f172a" strokeWidth="9" strokeLinecap="round" />
                      ))}
                    {carasAsco &&
                      OJOS.map((o, k) => {
                        const s = k === 0 ? 1 : -1; // > <
                        return <path key={k} d={`M${o.x - 20 * s} ${o.y - 18} L ${o.x + 16 * s} ${o.y} L ${o.x - 20 * s} ${o.y + 18}`} fill="none" stroke="#0f172a" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />;
                      })}
                    {/* cejas */}
                    <path d={carasAsco ? 'M104 80 L 162 94' : cara === 'ñam' ? 'M108 80 Q 136 62 162 80' : 'M108 84 Q 136 70 162 84'} stroke={borde} strokeWidth="7" strokeLinecap="round" fill="none" />
                    <path d={carasAsco ? 'M256 80 L 198 94' : cara === 'ñam' ? 'M198 80 Q 224 62 252 80' : 'M198 84 Q 224 70 252 84'} stroke={borde} strokeWidth="7" strokeLinecap="round" fill="none" />

                    {/* Boca */}
                    {cara === 'normal' && (
                      <g>
                        <ellipse ref={bocaInterior} cx={BOCA_LOCAL.x} cy={BOCA_LOCAL.y} rx="44" ry="16" fill="#7f1d1d" stroke={borde} strokeWidth="4" />
                        <ellipse ref={bocaLengua} cx={BOCA_LOCAL.x} cy={BOCA_LOCAL.y + 8} rx="24" ry="7" fill="#fb7185" />
                        <g ref={bocaDientes} transform="translate(0 -15)">
                          <path d={`M${BOCA_LOCAL.x - 26} ${BOCA_LOCAL.y} l 8 14 l 8 -14 Z`} fill="#ffffff" />
                          <path d={`M${BOCA_LOCAL.x + 10} ${BOCA_LOCAL.y} l 8 14 l 8 -14 Z`} fill="#ffffff" />
                        </g>
                      </g>
                    )}
                    {cara === 'ñam' && (
                      <>
                        <g className="alm-mastica">
                          <path
                            d={`M${BOCA_LOCAL.x - 46} ${BOCA_LOCAL.y - 8} Q ${BOCA_LOCAL.x} ${BOCA_LOCAL.y + 50} ${BOCA_LOCAL.x + 46} ${BOCA_LOCAL.y - 8} Z`}
                            fill="#7f1d1d"
                            stroke={borde}
                            strokeWidth="5"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                        </g>
                        {/* se relame: la lengua recorre el labio de lado a lado */}
                        <g className="alm-lame">
                          <ellipse cx={BOCA_LOCAL.x + 54} cy={BOCA_LOCAL.y - 6} rx="22" ry="9" fill="#fb7185" stroke="#be123c" strokeWidth="2.5" />
                        </g>
                        {/* migas que saltan de la boca y destellos alrededor */}
                        {Array.from({ length: 7 }, (_, q) => {
                          const lado = q % 2 ? 1 : -1;
                          return (
                            <circle
                              key={q}
                              className="alm-miga"
                              cx={BOCA_LOCAL.x}
                              cy={BOCA_LOCAL.y}
                              r={3 + (q % 3)}
                              fill={['#d6a064', '#f472b6', '#fde68a'][q % 3]}
                              style={{ '--dx': `${lado * (30 + q * 9)}px`, '--dy': `${-(40 + (q % 4) * 16)}px`, '--giro': `${lado * 160}deg`, '--ret': `${(q % 4) * 0.05}s` }}
                            />
                          );
                        })}
                        {[[62, 70], [298, 76], [34, 170], [326, 176], [180, 24]].map(([x, y], q) => (
                          <g key={q} transform={`translate(${x} ${y}) scale(2)`}>
                            <path
                              className="alm-brillo"
                              d="M0 -13 L3.7 -4 13 -3.6 5.8 2.3 8.2 11.5 0 6.3 -8.2 11.5 -5.8 2.3 -13 -3.6 -3.7 -4Z"
                              fill={['#fde047', '#ffffff', '#f9a8d4'][q % 3]}
                              stroke="#f59e0b"
                              strokeWidth="1"
                              style={{ '--ret': `${q * 0.12}s` }}
                            />
                          </g>
                        ))}
                      </>
                    )}
                    {carasAsco &&
                      OJOS.map((o, k) => (
                        <path key={k} className="alm-lagrima" d={`M${o.x + (k ? 14 : -14)} ${o.y + 20} q 7 12 0 16 q -7 -4 0 -16 Z`} fill="#bae6fd" stroke="#0284c7" strokeWidth="2" style={{ '--ret': `${k * 0.35}s` }} />
                      ))}
                    {carasAsco && (
                      <g>
                        <path d={`M${BOCA_LOCAL.x - 40} ${BOCA_LOCAL.y + 4} q 10 -10 20 0 t 20 0 t 20 0 t 20 0`} fill="none" stroke={borde} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
                        {/* lengua afuera */}
                        <path d={`M${BOCA_LOCAL.x + 2} ${BOCA_LOCAL.y + 6} h 26 v 18 a 13 13 0 0 1 -26 0 Z`} fill="#fb7185" stroke="#be123c" strokeWidth="3" strokeLinejoin="round" />
                        <path d={`M${BOCA_LOCAL.x + 15} ${BOCA_LOCAL.y + 9} v 12`} stroke="#be123c" strokeWidth="2.5" strokeLinecap="round" />
                      </g>
                    )}
                  </g>
                </g>
              </g>

              {/* Zona de la boca: solo se ve mientras se arrastra una comida (dónde soltarla) */}
              <circle ref={anillo} cx={BOCA.x} cy={BOCA.y} r={zona.radioBoca} fill="#ffffff" fillOpacity=".25" stroke="#ffffff" strokeWidth="4" strokeDasharray="10 8" opacity="0" pointerEvents="none" aria-hidden="true" />

              {/* Platitos donde descansa cada comida */}
              {lugares.map((l, k) => (
                <ellipse key={k} cx={l.x} cy={l.y + 26} rx={Math.min(40, anchoCartel / 2)} ry="9" fill="#9a3412" opacity=".28" />
              ))}

              {/* ---------- Comidas ---------- */}
              {ordenDibujo.map((k) => {
                const texto = ronda.opciones[orden[k]] ?? '';
                const Arte = COMIDAS[artes[k] ?? k % COMIDAS.length];
                const ajuste = ajustarEtiqueta(texto, anchoCartel - 10, { altoMax: 46 * kLetra, max: 18 * kLetra, min: 9 });
                const alto = Math.min(56 * kLetra, Math.max(30 * kLetra, ajuste.alto + 10));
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
                    {foco === k && <rect x={-anchoCartel / 2 - 2} y="-40" width={anchoCartel + 4} height={yCartel + alto + 46} rx="16" fill="none" stroke="#1d4ed8" strokeWidth="4" strokeDasharray="8 5" />}
                    {/* en reposo la comida respira muy poco */}
                    <g className={usada ? undefined : 'alm-aliento'} style={{ '--r': `${-k * 0.9}s` }}>
                      <Arte />
                    </g>
                    <rect x={-anchoCartel / 2 + 3} y={yCartel} width={anchoCartel - 6} height={alto} rx="10" fill="#ffffff" stroke="#9a3412" strokeWidth="2.5" />
                    <TextoSvg lineas={ajuste.lineas} tam={ajuste.tam} inter={inter} cy={yCartel + alto / 2} fill="#0f172a" />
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

            <div className="alm-aviso-caja" role="status" aria-live="polite">
              {aviso && (
                <span key={aviso.texto} className={aviso.tipo === 'ok' ? 'alm-aviso' : 'sr-only'}>
                  {aviso.texto}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
