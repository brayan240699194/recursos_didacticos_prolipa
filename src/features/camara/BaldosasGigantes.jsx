import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Grid2x2, Hand, LoaderCircle, X } from 'lucide-react';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego } from '../games/comun.jsx';
import { CSS_ESTANDAR, CintaPregunta, FilaEstandar } from '../games/Estandar.jsx';
import ErrorCamara from './ErrorCamara.jsx';
import ModoCamara, { BotonCambiarModo } from './Escenario.jsx';
import { useHandTracking } from '../signs/useHandTracking.js';
import { aciertosNetos } from '../../dominio/camara/puntuacion.js';
import { resbalar } from '../../dominio/juegos/escaladaLogica.js';
import { ABIERTA_MIN_MS, PUNO_INICIAL, avanzarPuno, gestoMano, posicionMano, suavizar } from '../../dominio/camara/eleccionMano.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';
import {
  EQUIPOS, armarPartida, dianaBajo, equipoDeTurno, equiposDe, ganadorEquipos, rondasDe,
} from '../../dominio/juegos/baldosasLogica.js';

// Dispara la respuesta (tipo «camara-baldosas», con la mano)
// Las respuestas son dianas grandes. Con cámara: la MANO ABIERTA es la mira (apunta a la respuesta que crees correcta) y
// el PUÑO dispara: un proyectil vuela hasta la diana y la respuesta se aplica al impactar. Sin cámara: toca la diana (o teclas 1 a 4). Para el proyector.
// La mira tiene un anillo que se cierra durante la espera (ABIERTA_MIN_MS) y se ilumina cuando ya se puede cerrar el puño.
//
// { tipo: "camara-baldosas", titulo, instruccion?, equipos?: 1 | 2, rondas: [{ pregunta, opciones: [2-4], correcta, explicacion? }] }
//
// equipos 1 (por defecto): un jugador con 3 vidas; una baldosa equivocada quita una vida y se descarta (la pregunta sigue).
// equipos 2: dos equipos por turnos (sin vidas): cada pregunta se juega una sola vez; si falla, se muestra la correcta.
// aciertos = (1 jugador) baldosas correctas − errores, nunca negativo; (2 equipos) respuestas correctas; total = preguntas de la partida.
// Pantalla completa: todo (marcador, pregunta, dianas y lanzador) va dentro de la escena, que llena el espacio libre.

const COLOR = '#4338ca';
const COLORES_EQUIPO = ['#1d4ed8', '#c2410c']; // tonos -700: texto blanco con contraste ≥ 4,5:1
const PAUSA_MS = 1600;
const PAUSA_FIN_MS = 1200;
const PERDIDO_MS = 700;
const DISPARO_MS = 240; // vuelo del proyectil: el resultado se aplica al impactar
// Celular en vertical: las dianas se apilan en filas que llenan la pantalla.
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';
const ANGULO_MAX = 75; // hasta dónde puede girar la flecha (grados a cada lado)

// Estilo sobrio: la escena llena todo el espacio libre y se queda clara también en el modo nocturno. Todo se mide con
// `--u` (1 % del ancho en 4:3) y con `cqh`; no hay alturas fijas. Solo CSS: no toca la lógica.
const ESTILOS_TEMA = `${CSS_ESTANDAR}
.modo-juego > .tarjeta.ki-dis, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-dis { padding: .25rem !important; background: transparent !important; border: 0 !important; box-shadow: none !important; display: flex !important; flex-direction: column; }
@media (min-width: 640px) and (orientation: landscape) { .modo-juego .tarjeta.ki-dis > .esc-camara > .esc-area > .escenario.esc-ancha { width: 100cqw; height: 100cqh; } }
.ki-dis .escenario { --lanz: clamp(2.6rem, 11cqh, 5.2rem); --preg: clamp(3.6rem, 17cqh, 8rem); border-radius: 1rem; }
.ki-dis .escenario.dis-v { --lanz: 2.6rem; --preg: clamp(3.4rem, 13cqh, 6.5rem); }
.ki-dis .dis-fondo { background: #e0e7ff; }
.ki-dis .dis-hud { position: absolute; z-index: 20; top: .5rem; left: 2%; right: 2%; }
.ki-dis .ab-modo { position: relative; flex: 1 1 0; min-width: 3rem; height: 3rem; }
.ki-dis .ab-modo > button { position: absolute; right: 0; top: 50%; translate: 0 -50%; white-space: nowrap; }
.ki-dis .dis-chip { display: inline-flex; align-items: center; justify-content: center; gap: .3rem; min-height: 2.75rem; border-radius: 999px; background: #ffffff; color: #1e293b; padding: 0 .8rem; font-size: .95rem; font-weight: 800; border: 1px solid #cbd5e1; font-variant-numeric: tabular-nums; white-space: nowrap; flex: none; text-transform: capitalize; }
.ki-dis .escenario.dis-v .dis-chip { padding: 0 .55rem; gap: .25rem; }
.ki-dis .dis-chip.dis-turno { color: #ffffff; border-color: #ffffff; }
.ki-dis .dis-chip.dis-espera { opacity: .8; }
.ki-dis .dis-preg { position: absolute; z-index: 10; left: 2%; right: 2%; top: 3.8rem; height: var(--preg); display: flex; }
.ki-dis .dis-preg .std-pregunta { width: 100%; }
.ki-dis .dis-preg .std-pregunta h2 { font-size: clamp(1rem, calc(var(--fs) * var(--u)), 2.8rem); }
.ki-dis .dis-zona { position: absolute; z-index: 10; left: 2%; right: 2%; top: calc(3.8rem + var(--preg) + .5rem); bottom: calc(var(--lanz) + .5rem); display: flex; gap: calc(1.2*var(--u)); align-items: stretch; }
.ki-dis .dis-zona.dis-filas { flex-direction: column; gap: .5rem; }
.ki-dis .dis-diana { --c: #1d4ed8; position: relative; display: flex; min-width: 0; flex: 1; align-items: stretch; overflow: hidden; border: 0; border-radius: calc(2.4*var(--u)); padding: calc(1*var(--u)); color: #ffffff; font-weight: 900; background: var(--c); transition: transform .12s, scale .12s, opacity .2s; }
.ki-dis .dis-diana:not(:disabled):active { transform: scale(.98); }
.ki-dis .dis-diana:nth-child(2) { --c: #6d28d9; }
.ki-dis .dis-diana:nth-child(3) { --c: #c2410c; }
.ki-dis .dis-diana:nth-child(4) { --c: #be185d; }
.ki-dis .dis-diana.dis-bien { --c: #15803d; }
.ki-dis .dis-diana.dis-mal { --c: #b91c1c; }
.ki-dis .dis-int { position: relative; display: flex; width: 100%; align-items: center; justify-content: center; flex-direction: column; gap: calc(1*var(--u)); text-align: center; }
.ki-dis .dis-filas .dis-int { flex-direction: row; justify-content: flex-start; gap: calc(2.5*var(--u)); padding-inline: calc(1.5*var(--u)); text-align: left; }
.ki-dis .dis-num { display: flex; flex: none; align-items: center; justify-content: center; border-radius: 999px; background: #ffffff; color: var(--c); font-weight: 900; line-height: 1; width: clamp(2rem, calc(6.4*var(--u)), 3.4rem); height: clamp(2rem, calc(6.4*var(--u)), 3.4rem); font-size: clamp(1rem, calc(3*var(--u)), 1.6rem); }
.ki-dis .dis-filas .dis-num { width: clamp(2.2rem, calc(9*var(--u)), 3.2rem); height: clamp(2.2rem, calc(9*var(--u)), 3.2rem); font-size: clamp(1rem, calc(4.2*var(--u)), 1.5rem); }
.ki-dis .dis-tacha { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #fecaca; }
.ki-dis .dis-tacha svg { width: clamp(2rem, calc(9*var(--u)), 4.5rem); height: auto; aspect-ratio: 1; }
.ki-dis .dis-sacude { animation: dis-golpe .4s ease-in-out; animation-delay: ${DISPARO_MS}ms; }
.ki-dis .dis-lanz { position: absolute; z-index: 20; left: 50%; bottom: .4rem; height: var(--lanz); aspect-ratio: 1; translate: -50% 0; pointer-events: none; }
.ki-dis .dis-lanz-base { position: absolute; inset-inline: -14%; bottom: 0; height: 42%; border-radius: 999px 999px 0 0; background: var(--std-color); box-shadow: 0 0 0 .15rem #ffffffb3; }
.ki-dis .dis-aviso { position: absolute; z-index: 25; left: 50%; bottom: .3rem; translate: -50% 0; width: max-content; max-width: min(92%, 34rem); min-height: 2.5rem; display: flex; align-items: center; justify-content: center; border-radius: 1rem; padding: .2rem .9rem; text-align: center; font-size: .95rem; font-weight: 800; line-height: 1.15; color: #ffffff; pointer-events: none; }
.ki-dis .dis-aviso.dis-temp { animation: dis-aviso 3s ease both; }
.ki-dis .dis-velo { position: absolute; inset: 0; z-index: 15; display: flex; align-items: center; justify-content: center; background: rgb(15 23 42 / .35); pointer-events: none; }
.ki-dis .dis-velo-ico { display: flex; align-items: center; justify-content: center; width: clamp(4rem, 18cqmin, 7rem); aspect-ratio: 1; border-radius: 999px; border: .25rem dashed #ffffff; background: rgb(15 23 42 / .45); color: #ffffff; }
.ki-dis .dis-velo svg { width: 50%; height: 50%; }
.ki-dis .dis-mira { position: absolute; z-index: 30; top: 0; left: 0; width: clamp(3.2rem, calc(12*var(--u)), 6.4rem); aspect-ratio: 1; margin: calc(clamp(3.2rem, calc(12*var(--u)), 6.4rem) / -2) 0 0 calc(clamp(3.2rem, calc(12*var(--u)), 6.4rem) / -2); pointer-events: none; opacity: 0; will-change: transform; }
.ki-dis .dis-mira .dis-mira-aro { transition: fill .1s, stroke .1s; }
.ki-dis .dis-mira .dis-mira-prog { fill: none; stroke: #ffffff; stroke-dasharray: 119.4; stroke-dashoffset: calc(119.4 * (1 - var(--p, 0))); transition: stroke .1s; }
.ki-dis .dis-mira[data-lista="1"] .dis-mira-aro { fill: rgb(253 224 71 / .4); stroke: #fde047; }
.ki-dis .dis-mira[data-lista="1"] .dis-mira-prog { stroke: #fde047; }
.ki-dis .dis-mira[data-puno="1"] .dis-mira-aro { fill: rgb(239 68 68 / .35); stroke: #ef4444; }
@container (max-height: 300px) {
  .ki-dis .escenario { --lanz: 2.3rem; --preg: 3.4rem; }
  .ki-dis .dis-hud { top: .3rem; }
  .ki-dis .dis-chip { min-height: 2.5rem; padding: 0 .6rem; }
  .ki-dis .dis-preg { top: 3.4rem; left: 1%; right: 1%; }
  .ki-dis .dis-zona { top: calc(3.4rem + var(--preg) + .35rem); left: 1%; right: 1%; bottom: calc(var(--lanz) + .4rem); }
  .ki-dis .dis-lanz { bottom: .2rem; }
  .ki-dis .dis-aviso { left: 1%; translate: none; bottom: .4rem; min-height: 0; max-width: 36%; padding: .3rem .7rem; }
}
@keyframes dis-vuelo { 0% { transform: translate(-50%, -50%) rotate(var(--ang)) scale(1.1); opacity: 1; } 90% { opacity: 1; } 100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) rotate(var(--ang)) scale(.55); opacity: 0; } }
@keyframes dis-retroceso { 0% { transform: translateY(0); } 25% { transform: translateY(14%); } 100% { transform: translateY(0); } }
@keyframes dis-golpe { 0%, 100% { translate: 0 0; } 20% { translate: calc(-2.2*var(--u)) 0; } 40% { translate: calc(2.2*var(--u)) 0; } 60% { translate: calc(-1.4*var(--u)) 0; } 80% { translate: calc(1.4*var(--u)) 0; } }
@keyframes dis-aviso { 0% { opacity: 0; } 8% { opacity: 1; } 82% { opacity: 1; } 100% { opacity: 0; } }
.ki-dis .dis-bala { position: absolute; z-index: 30; display: block; pointer-events: none; animation: dis-vuelo ${DISPARO_MS}ms ease-in forwards; }
.ki-dis .dis-retro { animation: dis-retroceso .28s ease-out; }
@media (prefers-reduced-motion: reduce) { .ki-dis :is(.dis-bala, .dis-sacude, .dis-retro, .dis-aviso) { animation-duration: 1ms; animation-iteration-count: 1; } .ki-dis :is(.dis-diana, .dis-mira .dis-mira-aro, .dis-mira .dis-mira-prog) { transition: none; } }
/* Animaciones propias: el proyectil deja estela, el lanzador se balancea y las dianas entran girando; la acertada se rompe en destellos y la fallada se agrieta. */
.ki-dis .dis-bala::after { content: ''; position: absolute; left: 50%; top: 88%; width: 70%; height: 190%; translate: -50% 0; border-radius: 999px; background: linear-gradient(180deg, rgb(253 224 71 / .85), rgb(253 224 71 / 0)); filter: blur(1px); }
.ki-dis .dis-diana { animation: dis-entra .45s cubic-bezier(.2, 1.4, .4, 1) backwards; }
.ki-dis .dis-diana:nth-child(2) { animation-delay: 70ms; } .ki-dis .dis-diana:nth-child(3) { animation-delay: 140ms; } .ki-dis .dis-diana:nth-child(4) { animation-delay: 210ms; }
.ki-dis .dis-diana.dis-bien { animation: dis-rompe .6s cubic-bezier(.2, 1.6, .4, 1); z-index: 2; }
.ki-dis .dis-diana.dis-bien::before, .ki-dis .dis-diana.dis-bien::after { content: ''; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; }
.ki-dis .dis-diana.dis-bien::before { background: radial-gradient(circle, #ffffff 0%, rgb(253 224 71 / .7) 30%, rgb(253 224 71 / 0) 65%); animation: dis-estalla .7s ease-out forwards; }
.ki-dis .dis-diana.dis-bien::after { background: conic-gradient(from 0deg, rgb(255 255 255 / .6) 0 8%, transparent 8% 17%, rgb(255 255 255 / .6) 17% 25%, transparent 25% 42%, rgb(255 255 255 / .6) 42% 50%, transparent 50% 67%, rgb(255 255 255 / .6) 67% 75%, transparent 75% 100%); animation: dis-astillas .6s ease-out forwards; }
.ki-dis .dis-diana.dis-mal { animation: dis-agrieta .4s ease-in-out; }
.ki-dis .dis-diana.dis-mal::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(115deg, transparent 46%, rgb(255 255 255 / .5) 47%, transparent 49%), linear-gradient(60deg, transparent 58%, rgb(255 255 255 / .4) 59%, transparent 61%); animation: dis-grieta .35s ease-out both; }
.ki-dis .dis-lanz-base { animation: dis-respira 2.6s ease-in-out infinite; }
@keyframes dis-entra { 0% { opacity: 0; transform: translateY(18px) rotate(-6deg) scale(.9); } 100% { opacity: 1; transform: none; } }
@keyframes dis-rompe { 0% { transform: scale(1); } 40% { transform: scale(1.1) rotate(1.5deg); } 100% { transform: scale(1); } }
@keyframes dis-estalla { 0% { opacity: 0; transform: scale(.3); } 30% { opacity: 1; } 100% { opacity: 0; transform: scale(1.7); } }
@keyframes dis-astillas { 0% { opacity: 1; transform: scale(.6) rotate(0); } 100% { opacity: 0; transform: scale(1.5) rotate(40deg); } }
@keyframes dis-agrieta { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-5px) rotate(-1deg); } 60% { transform: translateX(5px) rotate(1deg); } }
@keyframes dis-grieta { 0% { opacity: 0; transform: scale(.8); } 100% { opacity: 1; transform: scale(1); } }
@keyframes dis-respira { 0%, 100% { transform: scaleX(1); } 50% { transform: scaleX(1.06); } }
@media (prefers-reduced-motion: reduce) { .ki-dis :is(.dis-diana, .dis-diana::before, .dis-diana::after, .dis-lanz-base, .dis-bala::after) { animation: none !important; } .ki-dis .dis-bala::after { display: none; } }
`;
const anguloHacia = (dx, dy) => Math.max(-ANGULO_MAX, Math.min(ANGULO_MAX, (Math.atan2(dx, -dy) * 180) / Math.PI)); // dy hacia arriba es negativo

/** Flecha apuntando hacia arriba (se gira con CSS). */
function FlechaSvg() {
  return (
    <svg viewBox="0 0 20 60" className="size-full overflow-visible">
      <rect x="9" y="14" width="2" height="38" rx="1" fill="#f8fafc" />
      <polygon points="10,0 18,18 10,14 2,18" fill="#fde047" stroke="#b45309" strokeWidth="1" strokeLinejoin="round" />
      <polygon points="10,44 17,60 10,55 3,60" fill="#ef4444" stroke="#7f1d1d" strokeWidth="0.8" strokeLinejoin="round" />
      <polygon points="10,36 16,50 10,46 4,50" fill="#f87171" />
    </svg>
  );
}

/** La mira que sigue a la mano abierta: un anillo se cierra durante la espera y se ilumina al estar lista; con el puño cerrado se pone roja. */
function Mira({ refMira }) {
  return (
    <svg ref={refMira} className="dis-mira" viewBox="-24 -24 48 48" aria-hidden="true">
      <circle className="dis-mira-aro" r="15" fill="rgb(255 255 255 / .22)" stroke="#ffffff" strokeWidth="3" />
      <circle r="15" fill="none" stroke="#312e81" strokeWidth="1" opacity=".55" />
      <circle className="dis-mira-prog" r="19" strokeWidth="3" strokeLinecap="round" transform="rotate(-90)" />
      <path d="M-22 0H-9M9 0H22M0 -22V-9M0 9V22" stroke="#312e81" strokeWidth="4.6" strokeLinecap="round" opacity=".5" />
      <path d="M-22 0H-9M9 0H22M0 -22V-9M0 9V22" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
      <circle r="2.6" fill="#ef4444" />
    </svg>
  );
}

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const maxVidas = vidasJuego(actividad, 3);
  const partida = useMemo(() => armarPartida(actividad), [actividad]);
  const equipos = equiposDe(actividad);
  const n = partida.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  // Respuestas correctas por equipo (con 1 jugador solo cuenta el 0): con dos equipos gana quien tenga más.
  const [aciertosEq, setAciertosEq] = useState([0, 0]);
  const [correctas, setCorrectas] = useState(0);
  const [errores, setErrores] = useState(0);
  const [descartadas, setDescartadas] = useState([]);
  const [acertada, setAcertada] = useState(null); // baldosa correcta ya confirmada (o revelada)
  const [fallada, setFallada] = useState(null); // baldosa equivocada de un equipo
  const [sobre, setSobre] = useState(null); // baldosa bajo la mano abierta
  const [armada, setArmada] = useState(false); // ya se puede cerrar la mano para elegir
  const [aviso, setAviso] = useState(null);
  const [manoVisible, setManoVisible] = useState(true);
  const [bala, setBala] = useState(null); // disparo en vuelo / impacto: { id, k, dx, dy, ang, ox, oy }
  // Se decide al empezar: girar el teléfono a mitad de partida no cambia el diseño.
  const [vertical] = useState(() => typeof matchMedia === 'function' && matchMedia(MQ_VERTICAL).matches);

  const st = useRef({ idx: 0, descartadas: [], bloqueado: false, fin: false, vidas: maxVidas, aciertosEq: [0, 0], seguidas: [0, 0], correctas: 0, puno: PUNO_INICIAL, mano: null, visto: 0, visible: true, sobre: null, armada: false, gesto: null, lista: null, progreso: -1, xs: null, ys: null, camActiva: false, disparando: false, geo: null, angulo: 0, nAviso: 0 });
  const escenaRef = useRef(null);
  const zonaRef = useRef(null);
  const lanzBase = useRef(null);
  const botones = useRef({});
  const lanzador = useRef(null);
  const figura = useRef(null);
  const medirRef = useRef(() => {});
  const responderRef = useRef(() => {});
  const temporizadores = useRef([]);
  const agendar = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);
  const avisar = (a) => setAviso({ ...a, n: (st.current.nAviso += 1) });

  const alMano = useCallback((lm) => {
    const s = st.current;
    const pos = lm ? posicionMano(lm) : null;
    s.mano = pos ? { ...pos, gesto: gestoMano(lm) } : null;
    if (s.mano) s.visto = performance.now();
  }, []);
  const { videoRef, estado, error, iniciar, detener } = useHandTracking(alMano, { manos: 1 });

  useEffect(() => {
    st.current.camActiva = camara && estado === 'activo';
  }, [camara, estado]);
  useEffect(() => {
    if (camara) iniciar();
    return () => detener();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camara]);

  // Medidas de la escena (dianas y origen del lanzador, en fracciones): se calculan al cambiar el tamaño o la pregunta, no por cuadro.
  useEffect(() => {
    const e = escenaRef.current;
    if (!e) return undefined;
    const medir = () => {
      const er = e.getBoundingClientRect();
      const z = zonaRef.current?.getBoundingClientRect();
      const l = lanzBase.current?.getBoundingClientRect();
      if (!er.width || !z || !l) return;
      const escala = er.width / e.offsetWidth || 1;
      const rects = [];
      for (const k in botones.current) {
        const b = botones.current[k];
        const x0 = (z.left - er.left + b.offsetLeft * escala) / er.width;
        const y0 = (z.top - er.top + b.offsetTop * escala) / er.height;
        rects[Number(k)] = { x0, y0, x1: x0 + (b.offsetWidth * escala) / er.width, y1: y0 + (b.offsetHeight * escala) / er.height };
      }
      st.current.geo = {
        escala,
        rects,
        ox: (l.left + l.width / 2 - er.left) / er.width,
        oy: (l.top + l.height * 0.8 - er.top) / er.height,
        W: er.width,
        H: er.height,
      };
    };
    medirRef.current = medir;
    medir();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null;
    ro?.observe(e);
    return () => ro?.disconnect();
  }, []);
  useEffect(() => {
    medirRef.current();
  }, [idx, fase]);

  const ronda = partida[idx];
  const equipo = equipoDeTurno(idx, equipos);

  const pasarDePregunta = () => {
    const s = st.current;
    if (s.idx + 1 >= n) {
      s.fin = true;
      agendar(() => setFase('fin'), PAUSA_MS);
      return;
    }
    agendar(() => {
      s.idx += 1;
      s.descartadas = [];
      s.bloqueado = false;
      s.puno = PUNO_INICIAL;
      s.sobre = null;
      s.armada = false;
      s.disparando = false;
      setIdx(s.idx);
      setDescartadas([]);
      setAcertada(null);
      setFallada(null);
      setSobre(null);
      setArmada(false);
      setBala(null);
      setAviso(null);
    }, PAUSA_MS);
  };

  const responder = (k) => {
    const s = st.current;
    if (s.bloqueado || s.fin || !ronda || s.descartadas.includes(k)) return;
    const eq = equipoDeTurno(s.idx, equipos);
    if (k === ronda.correcta) {
      s.bloqueado = true;
      s.correctas += 1;
      s.seguidas[eq] = seguidasTras(s.seguidas[eq], true);
      sonar('correcto');
      vibrar([90, 60, 160]);
      setAcertada(k);
      s.aciertosEq[eq] += 1;
      setAciertosEq([...s.aciertosEq]);
      setCorrectas(s.correctas);
      avisar({ tipo: 'ok', texto: `${animoPorSeguidas(s.seguidas[eq]) || '¡Correcto!'}${ronda.explicacion ? ` ${ronda.explicacion}` : ''}` });
      pasarDePregunta();
      return;
    }
    s.seguidas[eq] = seguidasTras(s.seguidas[eq], false);
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setErrores((e) => e + 1);
    if (equipos > 1) {
      // por turnos: se juega una sola vez; se muestra cuál era la correcta y pasa el turno
      s.bloqueado = true;
      setFallada(k);
      const ver = revelarCorrecta();
      setAcertada(ver ? ronda.correcta : -1); // -1: solo bloquea las dianas, no marca ninguna
      avisar({ tipo: 'mal', texto: ver ? `Esa no era. La correcta es «${ronda.opciones[ronda.correcta]}».${ronda.explicacion ? ` ${ronda.explicacion}` : ''}` : 'Esa no era.' });
      pasarDePregunta();
      return;
    }
    const r = resbalar({ vidas: s.vidas });
    s.vidas = r.vidas;
    s.descartadas = [...s.descartadas, k];
    s.puno = PUNO_INICIAL;
    setVidas(r.vidas);
    setDescartadas(s.descartadas);
    avisar({ tipo: 'mal', texto: 'Esa no era.' });
    if (r.termina) {
      s.fin = true;
      s.bloqueado = true;
      agendar(() => setFase('fin'), PAUSA_FIN_MS);
    }
  };

  // Dispara: sale un proyectil desde el lanzador hacia la diana y, al impactar, se aplica la respuesta.
  const disparar = (k) => {
    const s = st.current;
    if (s.bloqueado || s.fin || s.disparando || !ronda || s.descartadas.includes(k)) return;
    s.disparando = true;
    const id = performance.now();
    const e = escenaRef.current?.getBoundingClientRect();
    const b = botones.current[k]?.getBoundingClientRect();
    const g = s.geo;
    const esc = g?.escala || 1;
    const ox = g ? g.ox * g.W : 0;
    const oy = g ? g.oy * g.H : 0;
    const dx = e && b ? (b.left - e.left + b.width / 2 - ox) / esc : 0;
    const dy = e && b ? (b.top - e.top + b.height / 2 - oy) / esc : -200;
    const ang = anguloHacia(dx, dy);
    if (lanzador.current) lanzador.current.style.transform = `rotate(${ang}deg)`;
    setBala({ id, k, dx, dy, ang, ox: ox / esc, oy: oy / esc });
    sonar('disparo');
    vibrar(25);
    agendar(() => {
      s.disparando = false;
      sonar(k === ronda.correcta ? 'impacto' : 'rebote');
      responder(k);
    }, DISPARO_MS);
    agendar(() => setBala((x) => (x && x.id === id ? null : x)), DISPARO_MS + 800);
  };
  responderRef.current = disparar;

  // Bucle a 60 fps: mueve la mira, detecta la diana bajo la mano y el gesto abrir → cerrar. Solo toca React cuando algo cambia.
  useEffect(() => {
    if (fase !== 'juego' || !camara) return undefined;
    let id;
    let previo = performance.now();
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const dt = Math.min(100, t - previo);
      previo = t;
      if (document.hidden) return;
      const s = st.current;
      if (!s.camActiva || s.fin) return;
      const visible = performance.now() - s.visto < PERDIDO_MS;
      if (visible !== s.visible) {
        s.visible = visible;
        setManoVisible(visible);
      }
      const m = visible ? s.mano : null;
      if (m) {
        s.xs = suavizar(s.xs, m.x, 0.35);
        s.ys = suavizar(s.ys, m.y, 0.35);
      }
      const actual = partida[s.idx];
      const g = s.geo;
      let indice = null;
      if (m && s.xs != null && actual && !s.bloqueado && g) {
        // la zona de captura de cada diana es un poco mayor que su dibujo (imán) y la señalada se sostiene
        const k = dianaBajo(g.rects, s.xs, s.ys, s.sobre, s.descartadas);
        if (k != null && k < actual.opciones.length) indice = k;
      }
      s.puno = avanzarPuno(s.puno, { gesto: m ? m.gesto : null, indice }, dt);
      if (lanzador.current && m && s.xs != null && g) {
        const ang = anguloHacia(s.xs * g.W - g.ox * g.W, s.ys * g.H - g.oy * g.H);
        if (Math.abs(ang - s.angulo) > 0.4) {
          s.angulo = ang;
          lanzador.current.style.transform = `rotate(${ang}deg)`;
        }
      }
      const mira = figura.current;
      if (mira && g) {
        mira.style.opacity = m ? '1' : '0';
        if (s.xs != null) mira.style.transform = `translate3d(${s.xs * g.W}px, ${s.ys * g.H}px, 0)`;
        const p = m?.gesto === 'puno' ? '1' : '0';
        if (p !== s.gesto) {
          s.gesto = p;
          mira.dataset.puno = p;
        }
        const lista = s.puno.armado ? '1' : '0';
        if (lista !== s.lista) {
          s.lista = lista;
          mira.dataset.lista = lista;
        }
        // anillo de espera: se cierra mientras la mano abierta se mantiene sobre una diana (ABIERTA_MIN_MS)
        const prog = indice != null ? Math.round(Math.min(1, s.puno.abiertaMs / ABIERTA_MIN_MS) * 20) / 20 : 0;
        if (prog !== s.progreso) {
          s.progreso = prog;
          mira.style.setProperty('--p', String(prog));
        }
      }
      if (indice !== s.sobre) {
        s.sobre = indice;
        setSobre(indice);
      }
      if (s.puno.armado !== s.armada) {
        s.armada = s.puno.armado;
        setArmada(s.puno.armado);
      }
      if (s.puno.listo && s.puno.elegida != null) {
        const k = s.puno.elegida;
        s.puno = PUNO_INICIAL;
        responderRef.current(k);
      }
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
  }, [fase, partida, camara]);

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const alTeclar = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = Number(e.key) - 1;
      if (Number.isInteger(k) && k >= 0 && k < (partida[st.current.idx]?.opciones.length ?? 0)) responderRef.current(k);
    };
    window.addEventListener('keydown', alTeclar);
    return () => window.removeEventListener('keydown', alTeclar);
  }, [fase, partida]);

  if (!n) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas completas configuradas.</p>;

  if (fase === 'fin') {
    const g = equipos > 1 ? ganadorEquipos(aciertosEq) : -2;
    const aciertos = equipos > 1 ? correctas : aciertosNetos(correctas, errores);
    const mensaje = equipos > 1
      ? g === -1 ? '¡Empate!' : `¡Ganó el ${EQUIPOS[g].toLowerCase()}!`
      : vidas <= 0 ? '¡Se acabaron las vidas!' : errores === 0 ? '¡Puntería perfecta!' : '¡Terminaste!';
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        mensaje={mensaje}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { aciertosEquipos: equipos > 1 ? aciertosEq : undefined, errores, correctas, vidas: equipos > 1 ? undefined : vidas, equipos, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const nOp = ronda.opciones.length;
  const cargando = camara && estado === 'cargando';
  const camaraViva = camara && estado === 'activo';
  const colorEquipo = COLORES_EQUIPO[equipo];
  const claseAviso = aviso?.tipo === 'ok' ? 'bg-[#047857]' : aviso?.tipo === 'mal' ? 'bg-[#be123c]' : 'bg-[#1e293b]';
  const faltaMano = camaraViva && !manoVisible;

  return (
    <div className="tarjeta ki-dis overflow-hidden" style={{ '--std-color': COLOR }}>
      <style>{ESTILOS_TEMA}</style>
      <div className="esc-camara">
        <div className="esc-area">
          <div
            ref={escenaRef}
            className={`escenario ${vertical ? 'esc-llena dis-v [--ratio:.75]' : 'esc-ancha [--ratio:1.333]'} relative mx-auto w-full touch-none overflow-hidden bg-slate-900 select-none`}
          >
            <div className="dis-fondo absolute inset-0" />
            <video ref={videoRef} playsInline muted className={`pointer-events-none absolute inset-0 size-full -scale-x-100 object-cover ${camaraViva ? '' : 'hidden'}`} />
            {camaraViva && (
              <>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[30%] bg-gradient-to-b from-[#0f172a]/60 to-transparent" aria-hidden="true" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[16%] bg-gradient-to-t from-[#0f172a]/60 to-transparent" aria-hidden="true" />
              </>
            )}

            {/* una sola fila (estándar): avance en segmentos · [equipos] · «Cambiar modo» · corazones; la pregunta es la cinta de la plantilla */}
            <div className="dis-hud">
              <FilaEstandar hechas={Math.min(idx, n)} total={n} vidas={equipos > 1 ? undefined : vidas} maxVidas={maxVidas} sobreVideo={camaraViva}>
                {equipos > 1 && EQUIPOS.map((nombre, e) => (
                  <span key={nombre} className={`dis-chip ${e === equipo ? 'dis-turno' : 'dis-espera'}`} style={e === equipo ? { background: COLORES_EQUIPO[e] } : undefined} aria-label={`${nombre}: ${aciertosEq[e]} aciertos${e === equipo ? ' (su turno)' : ''}`}>
                    <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: COLORES_EQUIPO[e] }} /> {nombre.replace('Equipo ', '')} {aciertosEq[e]}
                  </span>
                ))}
                <span className="ab-modo"><BotonCambiarModo onConfirmar={volver} compacto /></span>
              </FilaEstandar>
            </div>

            {/* la pregunta, grande: se lee desde el fondo del salón (con dos equipos, la cinta toma el color del equipo que juega) */}
            <div key={`p${idx}`} className="dis-preg" style={{ '--fs': vertical ? (ronda.pregunta.length > 60 ? 4.4 : ronda.pregunta.length > 30 ? 5.2 : 6) : ronda.pregunta.length > 60 ? 2.8 : ronda.pregunta.length > 30 ? 3.6 : 4.6, '--std-color': equipos > 1 ? colorEquipo : COLOR }}>
              <CintaPregunta texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
            </div>

            {/* los blancos: una diana por respuesta (en celular vertical, filas apiladas que llenan el alto) */}
            <div ref={zonaRef} className={`dis-zona ${vertical ? 'dis-filas' : ''}`} role="group" aria-label="Respuestas">
              {ronda.opciones.map((o, k) => {
                const descartada = descartadas.includes(k);
                const ok = acertada === k;
                const mal = fallada === k;
                const activa = sobre === k;
                const lista = activa && armada; // mano abierta el tiempo suficiente: ya se puede cerrar
                const largo = o.length;
                return (
                  <button
                    key={`${idx}-${k}`}
                    type="button"
                    disabled={descartada || acertada != null}
                    ref={(el) => { if (el) botones.current[k] = el; else delete botones.current[k]; }}
                    onClick={() => disparar(k)}
                    aria-label={`Diana ${k + 1}: ${o}${descartada ? ' (descartada)' : ''}`}
                    className={`dis-diana ${ok ? 'dis-bien' : ''} ${mal ? 'dis-mal' : ''} ${bala?.k === k && (descartada || mal) ? 'dis-sacude' : ''} ${descartada ? 'opacity-35 grayscale' : ''}`}
                    style={{
                      scale: lista ? 1.03 : activa ? 1.015 : 1,
                      outline: lista ? 'calc(1*var(--u)) solid #fde047' : activa ? 'calc(0.6*var(--u)) solid #ffffff' : 'none',
                      outlineOffset: 'calc(-0.8*var(--u))',
                    }}
                  >
                    <span className="dis-int">
                      <span className="dis-num" aria-hidden="true">{k + 1}</span>
                      <span
                        className="min-w-0 leading-tight break-words"
                        style={{ fontSize: vertical ? `clamp(1.05rem, calc(${largo > 40 ? 4.2 : largo > 22 ? 4.8 : largo > 10 ? 6 : 7.5} * var(--u)), 2.4rem)` : `clamp(1rem, calc(${(nOp > 3 ? 4.2 : nOp > 2 ? 5.4 : 6.6) * (largo > 40 ? 0.6 : largo > 24 ? 0.75 : largo > 12 ? 0.88 : 1)} * var(--u)), 3.6rem)` }}
                      >
                        {o}
                      </span>
                    </span>
                    {(descartada || mal) && <span className="dis-tacha" aria-hidden="true"><X strokeWidth={3} /></span>}
                  </button>
                );
              })}
            </div>

            {/* la mira: sigue a la mano abierta (y se pone roja con el puño) */}
            {camara && <Mira refMira={figura} />}

            {/* el lanzador: una flecha abajo, al centro, que gira hacia la mira y retrocede al disparar */}
            <div className="dis-lanz" ref={lanzBase} aria-hidden="true">
              <span className="dis-lanz-base" />
              <span ref={lanzador} className="absolute inset-0 transition-transform duration-75" style={{ transformOrigin: '50% 80%' }}>
                <span key={bala?.id ?? 0} className={`block size-full ${bala ? 'dis-retro' : ''}`}>
                  <FlechaSvg />
                </span>
              </span>
            </div>

            {/* la flecha disparada: sale del lanzador y vuela hasta la diana */}
            {bala && (
              <span
                key={bala.id}
                className="dis-bala"
                style={{ left: bala.ox, top: bala.oy, width: 'calc(5*var(--u))', minWidth: '1.2rem', height: 'calc(14*var(--u))', minHeight: '3.4rem', '--dx': `${bala.dx}px`, '--dy': `${bala.dy}px`, '--ang': `${bala.ang}deg` }}
                aria-hidden="true"
              >
                <FlechaSvg />
              </span>
            )}

            {/* no se ve la mano: velo con un ícono de mano punteado, sin texto */}
            {faltaMano && (
              <div className="dis-velo" role="status">
                <span className="dis-velo-ico"><Hand aria-hidden="true" strokeWidth={1.8} /></span>
                <span className="sr-only">No veo tu mano</span>
              </div>
            )}

            {/* aviso breve junto al marcador: aparece al pasar algo y se apaga solo (no ocupa lugar) */}
            {aviso && (
              <p key={aviso.n} role="status" aria-live="assertive" className={`dis-aviso dis-temp ${claseAviso}`}><span className="line-clamp-2">{aviso.texto}</span></p>
            )}

            {cargando && (
              <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-[#0f172a]/80 text-center text-lg font-extrabold text-[#ffffff]" role="status">
                <LoaderCircle className="size-10 animate-girar" aria-hidden="true" />
                Preparando la cámara…
                <span className="text-sm font-bold text-[#cbd5e1]">Si el navegador pregunta, elige «Permitir».</span>
              </div>
            )}
          </div>
        </div>
        {camara && estado === 'error' && <ErrorCamara error={error} onReintentar={() => iniciar()} onTocar={pasarATocar} />}
      </div>
    </div>
  );
}

export default function BaldosasGigantes({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const [partida, setPartida] = useState(0);
  if (!rondasDe(actividad).length) {
    return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas completas configuradas.</p>;
  }
  const dos = equiposDe(actividad) > 1;
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Dispara la respuesta"
      instruccion={actividad.instruccion || 'Apunta a la respuesta correcta con la mano abierta y cierra el puño para disparar.'}
      icono={Grid2x2}
      color={COLOR}
      reglas={dos ? ['2 equipos por turnos', 'Cámara: mano abierta apunta · puño dispara', 'Sin cámara: toca la diana o teclas 1 a 4', 'Gana quien acierte más'] : [`${maxVidas} vidas`, 'Cámara: mano abierta apunta · puño dispara', 'Sin cámara: toca la diana o teclas 1 a 4']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} {...p} />}
    </ModoCamara>
  );
}
