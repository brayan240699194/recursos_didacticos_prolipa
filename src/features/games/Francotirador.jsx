import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { CSS_ESTANDAR, ProgresoSeg, VidasCorazones } from './Estandar.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { PALETAS, cssMarcoInfantil } from './marcoInfantil.js';
import useAreaJuego, { iniciarBucle } from './useAreaJuego.js';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import {
  ALTO_DIANA,
  ANCHO_DIANA,
  RADIO_MIRA,
  SEGUNDOS_FRANCO,
  ZOOM_MIRA,
  dianaBajo,
  fuerzaVaiven,
  impacto,
  moverMira,
  mundoFranco,
  planDianas,
  posicionDiana,
  resaltarCorrecta,
  rondasFrancotirador,
  vaivenMira,
} from '../../dominio/juegos/francotiradorLogica.js';

// Francotirador de respuestas
// Un campo de tiro de práctica con carteles de madera que llevan las respuestas: se deslizan por rieles o
// asoman detrás de cajas. Una mira con lente de aumento (la escena se ve 1,8× dentro del círculo) se mueve con
// el dedo, el mouse o el teclado y tiene un leve vaivén («respiración»). El lanzador dispara bolas de pintura.
// Correcta: el cartel se rompe y sigue la ronda. Incorrecta: una vida menos y el cartel cae. Al aire: nada, solo
// una marca que se desvanece. 3 vidas, 20 s por ronda: el tiempo es un anillo alrededor de la lente.
// Ayudas suaves: al pasar la mira sobre un cartel se resalta con un anillo y el vaivén baja; tras dos fallos en la pregunta
// el vaivén baja más y la respuesta correcta se resalta con un pulso de luz (sin texto).
// Diseño «full page»: franja delgada arriba (avance con marcas, pregunta, vidas) y el campo ocupa todo el resto. El campo se adapta a
// la proporción del área libre (`mundoFranco`) y el decorado se dibuja más allá de él, sin bandas vacías. La instrucción y los
// controles viven en la franja de ayuda de la plataforma (`InicioJuego` los publica con sus reglas).
//
// { tipo: "francotirador", titulo, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const COLOR = '#65a30d';
const PAUSA_MS = 1200;
const ARRIBA_DEL_DEDO = 58; // unidades del mundo: la mira queda sobre el dedo, no debajo
const VEL_TECLADO = 240; // unidades del mundo por segundo
const EXTRA = 1400; // lo que se extiende el decorado más allá del campo
const R_TIEMPO = RADIO_MIRA + 9; // radio del anillo del tiempo, alrededor de la lente
const PINTURAS = ['#ef4444', '#3b82f6', '#a855f7', '#f97316', '#ec4899', '#14b8a6'];

const ESTILOS = `
@keyframes ft-rota { 0% { transform: scale(1); opacity: 1 } 40% { transform: scale(1.18) rotate(-4deg); opacity: 1 } 100% { transform: scale(.2) rotate(18deg); opacity: 0 } }
.ft-rota { animation: ft-rota .5s ease-in forwards; transform-box: fill-box; transform-origin: center }
@keyframes ft-mancha { 0% { transform: scale(.2); opacity: .95 } 25% { transform: scale(1.1) } 70% { opacity: .9 } 100% { transform: scale(1); opacity: 0 } }
.ft-mancha { animation: ft-mancha 1.6s ease-out forwards; transform-box: fill-box; transform-origin: center }
@keyframes ft-fallo { 0% { opacity: 0; transform: scale(.6) } 20% { opacity: 1; transform: none } 80% { opacity: 1 } 100% { opacity: 0 } }
.ft-fallo { animation: ft-fallo .9s ease-out forwards; transform-box: fill-box; transform-origin: center }
@keyframes ft-patea { 0% { transform: scale(1) } 25% { transform: scale(1.35) rotate(-6deg) } 100% { transform: scale(1) rotate(0) } }
.ft-patea { transform-box: view-box; transform-origin: 0 0; animation: ft-patea .35s cubic-bezier(.2,1.4,.5,1) }
@keyframes ft-astilla { from { transform: translate(0, 0) rotate(0); opacity: 1 } 70% { opacity: 1 } to { transform: translate(var(--dx), var(--dy)) rotate(var(--giro)); opacity: 0 } }
.ft-astilla { transform-box: fill-box; transform-origin: center; animation: ft-astilla .65s cubic-bezier(.2,.7,.4,1) both }
@keyframes ft-onda { from { transform: scale(.3); opacity: .9 } to { transform: scale(2.6); opacity: 0 } }
.ft-onda { transform-box: fill-box; transform-origin: center; animation: ft-onda .5s ease-out both }
@keyframes ft-retro { 0% { transform: translateY(0) } 30% { transform: translateY(10px) } 100% { transform: translateY(0) } }
.ft-retro { animation: ft-retro .22s ease-out }
@keyframes ft-pulso { from { opacity: .3; transform: scale(1) } to { opacity: 1; transform: scale(1.09) } }
.ft-pulso { animation: ft-pulso .7s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: center }
@keyframes ft-aviso { from { opacity: 0; transform: translateY(-6px) scale(.96) } }
.ft-aviso { animation: ft-aviso .25s ease-out }
/* Tarjeta a pantalla completa: columna (franja delgada + campo), poco relleno, en cualquier tamaño. */
.modo-juego > .tarjeta.ki-franco:has(> .esc-camara) { display: flex !important; flex-direction: column; padding: .4rem !important; gap: .4rem }
.modo-juego > .tarjeta.ki-franco > .esc-camara { grid-column: auto; grid-row: auto }
.ft-barra { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .5rem }
.ft-barra .ft-consigna { order: 3; flex: 1 1 100%; min-width: 0; margin: 0 }
.modo-juego .tarjeta.ki-franco .ft-barra .ft-consigna h2 { font-size: clamp(.95rem, 4.2vw, 1.3rem) !important; line-height: 1.15 }
.ft-prog { order: 1; display: flex }
.ft-vidas { order: 2; margin-left: auto; display: flex }
@media (min-width: 640px) {
  .ft-barra .ft-consigna { order: 2; flex: 1 1 0 }
  .ft-vidas { order: 3; margin-left: 0 }
  .modo-juego .tarjeta.ki-franco .ft-barra .ft-consigna h2 { font-size: clamp(1rem, 2.6vh + .3rem, 1.5rem) !important }
}
.ft-campo { background: #bae6fd }
.ft-aviso-caja { position: absolute; z-index: 10; left: 0; right: 0; top: .6rem; display: flex; justify-content: center; pointer-events: none; padding-inline: .6rem }
.ft-aviso-caja > span { max-width: 36rem; border-radius: 999px; padding: .35rem .9rem; font-weight: 900; font-size: clamp(.95rem, 3.6vw, 1.15rem); line-height: 1.2; text-align: center; color: #fff; background: #047857; box-shadow: 0 8px 20px -10px #0f172a }
@media (prefers-reduced-motion: reduce) { .ft-rota, .ft-mancha, .ft-fallo, .ft-retro, .ft-aviso { animation-duration: .01s } .ft-pulso, .ft-patea { animation: none } .ft-astilla, .ft-onda { animation: none; opacity: 0 } }
`;

/** Cartel de madera con la respuesta, centrado en (0, 0). */
function Cartel({ texto, uid }) {
  const aj = useMemo(() => ajustarEtiqueta(texto, ANCHO_DIANA - 18, { altoMax: ALTO_DIANA - 12, max: 21, min: 9 }), [texto]);
  const inter = aj.tam * 1.12;
  const x0 = -ANCHO_DIANA / 2;
  const y0 = -ALTO_DIANA / 2;
  return (
    <>
      <rect x={x0} y={y0} width={ANCHO_DIANA} height={ALTO_DIANA} rx="9" fill={`url(#${uid}-madera)`} stroke="#78350f" strokeWidth="2.5" />
      <rect x={x0 + 5} y={y0 + 5} width={ANCHO_DIANA - 10} height={ALTO_DIANA - 10} rx="6" fill="#fef3c7" />
      <text x="0" y={-((aj.lineas.length - 1) * inter) / 2} textAnchor="middle" dominantBaseline="central" fontSize={aj.tam} fontWeight="900" fill="#451a03">
        {aj.lineas.map((l, k) => (
          <tspan key={k} x="0" dy={k ? inter : 0}>
            {l}
          </tspan>
        ))}
      </text>
    </>
  );
}

export default function Francotirador({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const [partida, setPartida] = useState(0);
  const [fase, setFase] = useState('inicio');
  const rondas = useMemo(() => rondasFrancotirador(actividad), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const tactil = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas con respuestas para apuntar.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Crosshair}
        titulo={actividad.titulo || 'Francotirador de respuestas'}
        instruccion={actividad.instruccion || 'Apunta al cartel con la respuesta correcta y dispara.'}
        color={COLOR}
        reglas={[
          `${maxVidas} vidas`,
          `${SEGUNDOS_FRANCO} segundos por pregunta (el anillo de la mira)`,
          tactil ? 'Apoya el dedo para apuntar y suéltalo para disparar' : 'Apunta con el ratón y haz clic · o flechas/WASD y Espacio',
        ]}
        onJugar={() => setFase('juego')}
      />
    );

  return (
    <Partida
      maxVidas={maxVidas}
      key={partida}
      rondas={rondas}
      onComplete={onComplete}
      onRepetir={() => {
        setPartida((n) => n + 1);
        setFase('juego');
      }}
    />
  );
}

function Partida({ rondas, maxVidas, onComplete, onRepetir }) {
  const uid = useId().replace(/[^a-zA-Z0-9-]/g, '');
  const total = rondas.length;
  const { ref: areaRef, inicial } = useAreaJuego(true);
  // El campo de tiro se elige una vez, según la proporción del área libre (la física no cambia a mitad de partida).
  const mundo = useMemo(() => mundoFranco(inicial ? inicial.w / inicial.h : undefined), [inicial]);
  const W = mundo.ancho;
  const H = mundo.alto;
  const [i, setI] = useState(0);
  const [fin, setFin] = useState(false);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }: solo el de acierto se ve; el otro es para el lector de pantalla
  const [resuelta, setResuelta] = useState(false);
  const [rota, setRota] = useState(-1);
  const [pista, setPistaVista] = useState(-1); // cartel correcto resaltado con un pulso de luz (tras dos fallos o al acabar la ronda)
  const setPista = (v) => setPistaVista(v === -1 || revelarCorrecta() ? v : -1); // en evaluación nunca se resalta la correcta
  const [caidas, setCaidas] = useState([]); // índices tumbados (para el lector de pantalla y el estilo)
  const [manchas, setManchas] = useState([]);
  const [fallo, setFallo] = useState(null);
  const [disparos, setDisparos] = useState(0);
  const ronda = rondas[i];
  const plan = useMemo(() => planDianas(ronda.opciones.length, { mundo, nivel: i }), [ronda, mundo, i]);

  // Estado del bucle (refs: cambia en cada cuadro sin re-render).
  const est = useRef(null);
  if (!est.current) est.current = { t0: performance.now(), mira: { x: W / 2, y: H * 0.45 }, objetivo: { x: W / 2, y: H * 0.45 }, efectiva: { x: W / 2, y: H * 0.45 }, teclas: new Set(), fuera: new Set(), caidas: {}, bloqueado: false, fallos: 0, fuerza: 1, sobre: -1, seguidas: 0, plan, ronda };
  est.current.plan = plan;
  est.current.ronda = ronda;
  const svg = useRef(null);
  const dianas = useRef([]);
  const anillos = useRef([]);
  const mira = useRef(null);
  const lente = useRef(null);
  const zoom = useRef(null);
  const lanzador = useRef(null);
  const anilloTiempo = useRef(null);
  const temporizadores = useRef([]);
  const quieto = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  // Campo conocido: la mira parte del centro de ese campo.
  useEffect(() => {
    const e = est.current;
    const c = { x: W / 2, y: H * 0.45 };
    e.mira = { ...c };
    e.objetivo = { ...c };
  }, [W, H]);

  // Nueva ronda: reloj de las dianas a cero, nada tumbado y sin fallos.
  useEffect(() => {
    const e = est.current;
    e.t0 = performance.now();
    e.fuera = new Set();
    e.caidas = {};
    e.bloqueado = false;
    e.fallos = 0;
    e.sobre = -1;
  }, [i]);

  const siguiente = (vidasRestantes, espera = PAUSA_MS) => {
    temporizadores.current.push(
      setTimeout(() => {
        setResuelta(false);
        setAviso(null);
        setRota(-1);
        setPista(-1);
        setCaidas([]);
        if (vidasRestantes <= 0 || i + 1 >= total) setFin(true);
        else setI((n) => n + 1);
      }, espera),
    );
  };

  const indiceCorrecta = (r) => r.opciones.findIndex((o) => o.correcta);

  // ---------- Disparo ----------
  const disparar = (indiceForzado = null) => {
    const e = est.current;
    if (e.bloqueado || fin) return;
    const ahora = performance.now();
    const t = (ahora - e.t0) / 1000;
    // Punto de impacto: la mira actual más la respiración (no el del último cuadro: con el mouse la mira acaba de saltar).
    const vv = vaivenMira(ahora / 1000, e.fuerza);
    const p = { x: Math.max(0, Math.min(W, e.mira.x + vv.dx)), y: Math.max(0, Math.min(H, e.mira.y + vv.dy)) };
    e.efectiva = p;
    const idx = indiceForzado ?? dianaBajo(p.x, p.y, e.plan, t, e.fuera);
    const res = impacto(e.ronda, idx);
    setDisparos((n) => n + 1);
    setManchas((m) => [...m.slice(-3), { id: Date.now() + Math.random(), x: p.x, y: p.y, color: PINTURAS[Math.floor(Math.random() * PINTURAS.length)], tipo: res }]);
    sonar('disparo');
    if (res === 'aire') {
      sonar('click');
      e.fallos += 1;
      if (resaltarCorrecta(e.fallos)) setPista(indiceCorrecta(e.ronda));
      setFallo({ id: Date.now(), x: p.x, y: p.y });
      return;
    }
    if (res === 'acierto') {
      e.bloqueado = true;
      e.fuera.add(idx);
      e.seguidas = seguidasTras(e.seguidas, true);
      sonar('correcto');
      vibrar([60, 40, 120]);
      setRota(idx);
      setPista(-1);
      setResuelta(true);
      setAciertos((a) => a + 1);
      const extra = e.ronda.explicacion ? ` · ${e.ronda.explicacion}` : '';
      setAviso({ tipo: 'ok', texto: `${animoPorSeguidas(e.seguidas) || '¡Correcto!'}${extra}` });
      siguiente(vidas, extra ? PAUSA_MS + 1200 : PAUSA_MS);
      return;
    }
    // Incorrecta: el cartel cae y se pierde una vida.
    e.fuera.add(idx);
    e.caidas[idx] = t;
    e.fallos += 1;
    e.seguidas = 0;
    setCaidas((c) => [...c, idx]);
    const v = vidas - 1;
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setVidas(v);
    if (v <= 0) {
      e.bloqueado = true;
      setResuelta(true);
      setPista(indiceCorrecta(e.ronda));
      setAviso({ tipo: 'mal', texto: 'Se acabaron las vidas.' });
      siguiente(0, PAUSA_MS + 900);
    } else {
      if (resaltarCorrecta(e.fallos)) setPista(indiceCorrecta(e.ronda));
      setAviso({ tipo: 'mal', texto: 'Esa no era la respuesta.' });
    }
  };
  const dispararRef = useRef(disparar);
  dispararRef.current = disparar;

  const agotar = () => {
    const e = est.current;
    if (e.bloqueado || fin) return;
    e.bloqueado = true;
    e.seguidas = 0;
    const v = vidas - 1;
    sonar('incorrecto');
    setVidas(v);
    setResuelta(true);
    setPista(indiceCorrecta(e.ronda)); // se acabó el tiempo: la correcta se ve con un pulso de luz
    setAviso({ tipo: 'mal', texto: 'Se acabó el tiempo.' });
    siguiente(v, PAUSA_MS + 900);
  };
  const agotarRef = useRef(agotar);
  agotarRef.current = agotar;

  // ---------- Bucle: dianas, mira, lente, lanzador y anillo de tiempo ----------
  useEffect(() => {
    if (fin) return undefined;
    let antes = performance.now();
    return iniciarBucle(
      (ahora) => {
        const e = est.current;
        const dt = Math.min(0.05, (ahora - antes) / 1000);
        antes = ahora;
        const t = (ahora - e.t0) / 1000;
        // Tiempo de la ronda (sin re-render: el anillo se mueve directo y se avisa al agotarse).
        if (!e.bloqueado) {
          const resto = Math.max(0, 1 - t / SEGUNDOS_FRANCO);
          const anillo = anilloTiempo.current;
          if (anillo) {
            anillo.setAttribute('stroke-dashoffset', ((1 - resto) * 100).toFixed(1));
            anillo.setAttribute('stroke', resto < 0.25 ? '#ef4444' : '#a3e635');
          }
          if (resto <= 0) agotarRef.current();
        }
        // Teclado: mueve el objetivo.
        const k = e.teclas;
        const dx = (k.has('der') ? 1 : 0) - (k.has('izq') ? 1 : 0);
        const dy = (k.has('aba') ? 1 : 0) - (k.has('arr') ? 1 : 0);
        if (dx || dy) {
          e.objetivo = { x: Math.max(0, Math.min(W, e.objetivo.x + dx * VEL_TECLADO * dt)), y: Math.max(0, Math.min(H, e.objetivo.y + dy * VEL_TECLADO * dt)) };
        }
        e.mira = moverMira(e.mira, e.objetivo, dt, mundo);
        // Asistencia: sobre un cartel la mira se calma y el cartel se resalta con un anillo.
        const sobre = e.bloqueado ? -1 : dianaBajo(e.mira.x, e.mira.y, e.plan, t, e.fuera);
        if (sobre !== e.sobre) {
          if (e.sobre >= 0) anillos.current[e.sobre]?.setAttribute('opacity', '0');
          if (sobre >= 0) anillos.current[sobre]?.setAttribute('opacity', '1');
          e.sobre = sobre;
        }
        const objetivoVaiven = fuerzaVaiven({ sobreCartel: sobre >= 0, fallos: e.fallos, quieto });
        e.fuerza += (objetivoVaiven - e.fuerza) * (1 - Math.exp(-dt * 8));
        const v = vaivenMira(ahora / 1000, e.fuerza);
        const ex = Math.max(0, Math.min(W, e.mira.x + v.dx));
        const ey = Math.max(0, Math.min(H, e.mira.y + v.dy));
        e.efectiva = { x: ex, y: ey };
        // Dianas
        e.plan.forEach((d, n) => {
          const el = dianas.current[n];
          if (!el) return;
          const p = posicionDiana(d, t, e.caidas[n] ?? null);
          el.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.giro.toFixed(1)})`);
        });
        // Mira, lente (escena ampliada dentro del círculo) y lanzador apuntando a la mira
        mira.current?.setAttribute('transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)})`);
        if (lente.current) {
          lente.current.setAttribute('cx', ex.toFixed(1));
          lente.current.setAttribute('cy', ey.toFixed(1));
        }
        zoom.current?.setAttribute('transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)}) scale(${ZOOM_MIRA}) translate(${(-ex).toFixed(1)} ${(-ey).toFixed(1)})`);
        if (lanzador.current) {
          const ang = (Math.atan2(ey - (H + 6), ex - W / 2) * 180) / Math.PI + 90;
          lanzador.current.setAttribute('transform', `translate(${W / 2} ${H + 6}) rotate(${Math.max(-70, Math.min(70, ang)).toFixed(1)})`);
        }
        return true;
      },
      (msOculto) => {
        // La pestaña estuvo oculta: el reloj de la ronda no corre mientras tanto.
        antes = performance.now();
        est.current.t0 += msOculto;
      },
    );
  }, [fin, W, H, mundo, quieto]);

  // ---------- Teclado ----------
  useEffect(() => {
    if (fin) return undefined;
    const MAPA = { ArrowLeft: 'izq', a: 'izq', A: 'izq', ArrowRight: 'der', d: 'der', D: 'der', ArrowUp: 'arr', w: 'arr', W: 'arr', ArrowDown: 'aba', s: 'aba', S: 'aba' };
    const abajo = (ev) => {
      if (ev.target?.closest?.('input, textarea, [contenteditable]')) return;
      if (MAPA[ev.key]) {
        ev.preventDefault();
        est.current.teclas.add(MAPA[ev.key]);
      } else if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat && !ev.target?.closest?.('button')) {
        ev.preventDefault();
        dispararRef.current();
      }
    };
    const arriba = (ev) => MAPA[ev.key] && est.current.teclas.delete(MAPA[ev.key]);
    window.addEventListener('keydown', abajo);
    window.addEventListener('keyup', arriba);
    return () => {
      window.removeEventListener('keydown', abajo);
      window.removeEventListener('keyup', arriba);
    };
  }, [fin]);

  // ---------- Dedo y mouse ----------
  const aMundo = useCallback((ev) => {
    const s = svg.current;
    const m = s?.getScreenCTM?.();
    if (!m) return null;
    const p = s.createSVGPoint();
    p.x = ev.clientX;
    p.y = ev.clientY;
    const q = p.matrixTransform(m.inverse());
    return { x: q.x, y: q.y };
  }, []);
  const apuntar = (ev, saltar = false) => {
    const q = aMundo(ev);
    if (!q) return;
    const tactil = ev.pointerType === 'touch' || ev.pointerType === 'pen';
    const obj = { x: Math.max(0, Math.min(W, q.x)), y: Math.max(0, Math.min(H, q.y - (tactil ? ARRIBA_DEL_DEDO : 0))) };
    est.current.objetivo = obj;
    if (saltar) est.current.mira = { ...obj }; // al apoyar el dedo, la mira aparece ahí mismo
  };
  const presionado = useRef(false);

  // Decorado fijo (cielo, colinas, suelo): no cambia durante la partida → se memoriza para no rehacerlo con cada aviso.
  const decorado = useMemo(
    () => (
      <>
        <rect x={-EXTRA} y={-EXTRA} width={W + EXTRA * 2} height={H + EXTRA} fill={`url(#${uid}-cielo)`} />
        <path d={`M${-EXTRA} ${H * 0.46} Q ${-EXTRA / 2} ${H * 0.3} 0 ${H * 0.4} Q ${W * 0.25} ${H * 0.28} ${W * 0.5} ${H * 0.4} T ${W} ${H * 0.36} Q ${W + EXTRA / 2} ${H * 0.28} ${W + EXTRA} ${H * 0.4} V ${H} H ${-EXTRA} Z`} fill="#bef264" opacity=".75" />
        <path d={`M${-EXTRA} ${H * 0.62} Q ${W * 0.2} ${H * 0.5} ${W * 0.55} ${H * 0.6} T ${W + EXTRA} ${H * 0.56} V ${H} H ${-EXTRA} Z`} fill="#84cc16" opacity=".6" />
        <rect x={-EXTRA} y={H - 34} width={W + EXTRA * 2} height="40" fill="#4d7c0f" />
        <rect x={-EXTRA} y={H - 34} width={W + EXTRA * 2} height="5" fill="#65a30d" />
        {/* Rieles finos de madera (uno por cartel que se desliza), con un poste en cada extremo */}
        {plan.map((d, n) =>
          d.tipo === 'riel' ? (
            <g key={`r${n}`} fill="#78350f" opacity=".6">
              <rect x="0" y={d.y + ALTO_DIANA / 2 + 2} width={W} height="4" rx="2" />
              <rect x="2" y={d.y + ALTO_DIANA / 2 + 2} width="5" height={H - d.y - ALTO_DIANA / 2 - 2} opacity=".6" />
              <rect x={W - 7} y={d.y + ALTO_DIANA / 2 + 2} width="5" height={H - d.y - ALTO_DIANA / 2 - 2} opacity=".6" />
            </g>
          ) : null,
        )}
      </>
    ),
    [uid, W, H, plan],
  );

  if (fin)
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        mensaje={vidas <= 0 ? 'Se acabaron las vidas.' : 'Buena puntería.'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total, detalle: { vidas, disparos } })}
      />
    );

  const fondoId = `${uid}-escena`;

  return (
    <div className="tarjeta overflow-hidden ki-franco">
      <style>{CSS_ESTANDAR}</style>
      <style>{cssMarcoInfantil('ki-franco', PALETAS.indigo)}</style>
      <style>{ESTILOS}</style>

      <div className="ft-barra" style={{ '--std-color': '#4f46e5' }}>
        <span className="ft-prog">
          <ProgresoSeg hechas={i} total={total} etiqueta={`Pregunta ${i + 1} de ${total}`} />
        </span>
        <div className="std-pregunta ft-consigna">
          <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" className="std-oir" />
          <h2>{ronda.pregunta}</h2>
        </div>
        <span className="ft-vidas">
          <VidasCorazones vidas={vidas} maxVidas={maxVidas} />
        </span>
      </div>

      <div className="esc-camara">
        <div className="esc-area" ref={areaRef}>
          <div className="escenario ft-campo relative touch-none overflow-hidden rounded-3xl select-none" style={{ width: '100cqw', height: '100cqh', aspectRatio: 'auto' }}>
            <svg
              ref={svg}
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="xMidYMax meet"
              className="block size-full cursor-none touch-none select-none"
              role="img"
              aria-label={`Campo de tiro. Carteles: ${ronda.opciones.map((o) => o.texto).join(', ')}.`}
              onPointerDown={(ev) => {
                presionado.current = true;
                ev.currentTarget.setPointerCapture?.(ev.pointerId);
                apuntar(ev, ev.pointerType !== 'mouse');
              }}
              onPointerMove={(ev) => {
                if (ev.pointerType === 'mouse' || presionado.current) apuntar(ev);
              }}
              onPointerUp={(ev) => {
                if (!presionado.current) return;
                presionado.current = false;
                if (ev.pointerType === 'mouse') {
                  // Con el mouse se dispara justo donde está la flecha (más la respiración).
                  const q = aMundo(ev);
                  if (q) est.current.mira = { x: Math.max(0, Math.min(W, q.x)), y: Math.max(0, Math.min(H, q.y)) };
                }
                dispararRef.current();
              }}
              onPointerCancel={() => {
                presionado.current = false;
              }}
              onContextMenu={(ev) => ev.preventDefault()}
            >
              <defs>
                <linearGradient id={`${uid}-cielo`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
                  <stop offset="0" stopColor="#7dd3fc" />
                  <stop offset="1" stopColor="#e0f2fe" />
                </linearGradient>
                <linearGradient id={`${uid}-madera`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#d97706" />
                  <stop offset="1" stopColor="#92400e" />
                </linearGradient>
                <clipPath id={`${uid}-lente`}>
                  <circle ref={lente} cx={W / 2} cy={H * 0.45} r={RADIO_MIRA} />
                </clipPath>
              </defs>

              {/* Escena (se dibuja una vez y la lente la reutiliza ampliada con <use>) */}
              <g id={fondoId}>
                {decorado}
                {/* Manchas de pintura de los disparos */}
                {manchas.map((m) => (
                  <g key={m.id} className="ft-mancha" aria-hidden="true">
                    <circle cx={m.x} cy={m.y} r="7" fill={m.color} />
                    <circle cx={m.x + 7} cy={m.y - 4} r="2.6" fill={m.color} />
                    <circle cx={m.x - 6} cy={m.y + 5} r="2.2" fill={m.color} />
                    {/* gotitas de pintura que salen despedidas */}
                    {Array.from({ length: 7 }, (_, q) => {
                      const ang = (q / 7) * Math.PI * 2 + 0.4;
                      return <circle key={q} className="ft-astilla" cx={m.x} cy={m.y} r={2 + (q % 3) * 0.8} fill={m.color} style={{ '--dx': `${(Math.cos(ang) * (22 + (q % 3) * 9)).toFixed(0)}px`, '--dy': `${(Math.sin(ang) * (22 + (q % 3) * 9)).toFixed(0)}px`, '--giro': '0deg' }} />;
                    })}
                    {m.tipo && m.tipo !== 'aire' && (
                      <>
                        <circle className="ft-onda" cx={m.x} cy={m.y} r="14" fill="none" stroke={m.tipo === 'acierto' ? '#22c55e' : '#f43f5e'} strokeWidth="4" />
                        {/* astillas de madera del cartel */}
                        {Array.from({ length: 9 }, (_, q) => {
                          const ang = (q / 9) * Math.PI * 2;
                          const d = 30 + (q % 3) * 14;
                          return <rect key={q} className="ft-astilla" x={m.x - 2} y={m.y - 6} width="4" height="12" rx="1" fill={q % 2 ? '#b45309' : '#fcd34d'} style={{ '--dx': `${(Math.cos(ang) * d).toFixed(0)}px`, '--dy': `${(Math.sin(ang) * d + 8).toFixed(0)}px`, '--giro': `${(q % 2 ? 1 : -1) * (200 + q * 30)}deg` }} />;
                        })}
                      </>
                    )}
                  </g>
                ))}
                {/* Carteles con las respuestas */}
                {ronda.opciones.map((o, n) => (
                  <g
                    key={`${i}-${n}`}
                    ref={(el) => {
                      dianas.current[n] = el;
                    }}
                    transform={`translate(${plan[n].x} ${plan[n].y})`}
                  >
                    <g className={rota === n ? 'ft-rota' : undefined} opacity={caidas.includes(n) ? 0.75 : 1}>
                      <Cartel texto={o.texto} uid={uid} />
                    </g>
                    {/* Anillo de puntería: aparece cuando la mira está sobre este cartel */}
                    <g
                      ref={(el) => {
                        anillos.current[n] = el;
                      }}
                      opacity="0"
                      fill="none"
                      aria-hidden="true"
                    >
                      <rect x={-ANCHO_DIANA / 2 - 6} y={-ALTO_DIANA / 2 - 6} width={ANCHO_DIANA + 12} height={ALTO_DIANA + 12} rx="14" stroke="#0f172a" strokeWidth="7" opacity=".5" />
                      <rect x={-ANCHO_DIANA / 2 - 6} y={-ALTO_DIANA / 2 - 6} width={ANCHO_DIANA + 12} height={ALTO_DIANA + 12} rx="14" stroke="#ffffff" strokeWidth="3.5" />
                    </g>
                    {/* Pulso de luz sobre la respuesta correcta (tras el segundo fallo o al acabar la ronda) */}
                    {pista === n && (
                      <rect className="ft-pulso" x={-ANCHO_DIANA / 2 - 7} y={-ALTO_DIANA / 2 - 7} width={ANCHO_DIANA + 14} height={ALTO_DIANA + 14} rx="15" fill="#fde047" fillOpacity=".3" stroke="#facc15" strokeWidth="5" aria-hidden="true" />
                    )}
                  </g>
                ))}
                {/* Cajas delante de los carteles que asoman */}
                {plan.map((d, n) =>
                  d.tipo === 'asoma' ? (
                    <g key={`c${n}`}>
                      <rect x={d.x - ANCHO_DIANA / 2 - 8} y={d.y + ALTO_DIANA / 2} width={ANCHO_DIANA + 16} height={H - d.y - ALTO_DIANA / 2 + 4} rx="4" fill="#b45309" stroke="#78350f" strokeWidth="3" />
                      <path d={`M${d.x - ANCHO_DIANA / 2 - 8} ${d.y + ALTO_DIANA / 2} L${d.x + ANCHO_DIANA / 2 + 8} ${H} M${d.x + ANCHO_DIANA / 2 + 8} ${d.y + ALTO_DIANA / 2} L${d.x - ANCHO_DIANA / 2 - 8} ${H}`} stroke="#78350f" strokeWidth="3" opacity=".6" />
                    </g>
                  ) : null,
                )}
              </g>

              {/* Lente: la misma escena ampliada dentro del círculo de la mira */}
              <g clipPath={`url(#${uid}-lente)`} aria-hidden="true">
                <g ref={zoom}>
                  <use href={`#${fondoId}`} />
                </g>
              </g>

              {/* Lanzador de pintura (abajo, apunta a la mira) */}
              <g ref={lanzador} transform={`translate(${W / 2} ${H + 6})`} aria-hidden="true">
                <g key={disparos} className={disparos ? 'ft-retro' : undefined}>
                  <rect x="-11" y="-58" width="22" height="50" rx="9" fill="#0f766e" stroke="#134e4a" strokeWidth="3" />
                  <rect x="-8" y="-64" width="16" height="10" rx="3" fill="#facc15" stroke="#134e4a" strokeWidth="2" />
                  <circle cx="0" cy="-2" r="20" fill="#14b8a6" stroke="#134e4a" strokeWidth="3" />
                </g>
              </g>

              {/* Mira con el anillo del tiempo (se vacía en sentido horario) */}
              <g ref={mira} transform={`translate(${W / 2} ${H * 0.45})`} pointerEvents="none" aria-hidden="true">
                <g key={disparos} className={disparos ? 'ft-patea' : undefined}>
                <circle r={R_TIEMPO} fill="none" stroke="#0f172a" strokeWidth="6" opacity=".3" />
                <circle ref={anilloTiempo} r={R_TIEMPO} fill="none" stroke="#a3e635" strokeWidth="5" strokeLinecap="round" pathLength="100" strokeDasharray="100" strokeDashoffset="0" transform="rotate(-90)" />
                <circle r={RADIO_MIRA} fill="none" stroke="#0f172a" strokeWidth="7" opacity=".55" />
                <circle r={RADIO_MIRA} fill="none" stroke="#ffffff" strokeWidth="3" />
                <path d={`M${-RADIO_MIRA} 0 H-9 M9 0 H${RADIO_MIRA} M0 ${-RADIO_MIRA} V-9 M0 9 V${RADIO_MIRA}`} stroke="#0f172a" strokeWidth="2" />
                <circle r="3" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
                </g>
              </g>

              {/* Disparo al aire: una cruz que se desvanece en el punto donde cayó */}
              {fallo && (
                <g key={fallo.id} transform={`translate(${fallo.x} ${fallo.y})`} aria-hidden="true">
                  <g className="ft-fallo">
                    <path d="M-10 -10 L10 10 M10 -10 L-10 10" stroke="#0f172a" strokeWidth="8" strokeLinecap="round" />
                    <path d="M-10 -10 L10 10 M10 -10 L-10 10" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
                  </g>
                </g>
              )}
            </svg>

            <div className="ft-aviso-caja" role="status" aria-live="polite">
              {aviso && (
                <span key={aviso.texto} className={aviso.tipo === 'ok' ? 'ft-aviso' : 'sr-only'}>
                  {aviso.texto}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Para lectores de pantalla: disparar directamente a un cartel */}
      <div className="sr-only">
        {ronda.opciones.map((o, n) => (
          <button key={`${i}-b${n}`} type="button" disabled={resuelta || caidas.includes(n)} onClick={() => dispararRef.current(n)}>
            Disparar a «{o.texto}»
          </button>
        ))}
      </div>
    </div>
  );
}
