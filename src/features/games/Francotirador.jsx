import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Crosshair, Flame, Keyboard } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import { PALETAS, cssMarcoInfantil } from './marcoInfantil.js';
import { puntosAcierto } from '../../dominio/camara/puntuacion.js';
import {
  ALTO_DIANA,
  ANCHO_DIANA,
  MUNDO,
  MUNDO_VERTICAL,
  RADIO_MIRA,
  SEGUNDOS_FRANCO,
  VIDAS_FRANCO,
  ZOOM_MIRA,
  dianaBajo,
  impacto,
  moverMira,
  planDianas,
  posicionDiana,
  rondasFrancotirador,
  vaivenMira,
} from '../../dominio/juegos/francotiradorLogica.js';

// Francotirador de respuestas
// Un campo de tiro de práctica con carteles de madera que llevan las respuestas: se deslizan por rieles o
// asoman detrás de cajas. Una mira con lente de aumento (la escena se ve 1,8× dentro del círculo) se mueve con
// el dedo, el mouse o el teclado y tiene un leve vaivén («respiración»). El lanzador dispara bolas de pintura.
// Correcta: el cartel se rompe, puntos (rapidez y racha) y sigue la ronda. Incorrecta: una vida menos y el cartel
// cae. Al aire: nada, solo «fallaste». 3 vidas, 20 s por ronda.
// Controles: dedo (la mira queda un poco arriba del dedo; dispara al soltar), mouse (apunta y clic),
// teclado (flechas o WASD apuntan; Espacio o Enter disparan).
//
// { tipo: "francotirador", titulo, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const COLOR = '#65a30d';
const PAUSA_MS = 1400;
const ARRIBA_DEL_DEDO = 58; // unidades del mundo: la mira queda sobre el dedo, no debajo
const VEL_TECLADO = 240; // unidades del mundo por segundo
const PINTURAS = ['#ef4444', '#3b82f6', '#a855f7', '#f97316', '#ec4899', '#14b8a6'];

const ESTILOS = `
@keyframes ft-rota { 0% { transform: scale(1); opacity: 1 } 40% { transform: scale(1.18) rotate(-4deg); opacity: 1 } 100% { transform: scale(.2) rotate(18deg); opacity: 0 } }
.ft-rota { animation: ft-rota .5s ease-in forwards; transform-box: fill-box; transform-origin: center }
@keyframes ft-mancha { 0% { transform: scale(.2); opacity: .95 } 25% { transform: scale(1.1) } 70% { opacity: .9 } 100% { transform: scale(1); opacity: 0 } }
.ft-mancha { animation: ft-mancha 1.6s ease-out forwards; transform-box: fill-box; transform-origin: center }
@keyframes ft-fallo { 0% { opacity: 0; transform: translateY(4px) } 20% { opacity: 1; transform: none } 80% { opacity: 1 } 100% { opacity: 0 } }
.ft-fallo { animation: ft-fallo .9s ease-out forwards }
@keyframes ft-retro { 0% { transform: translateY(0) } 30% { transform: translateY(10px) } 100% { transform: translateY(0) } }
.ft-retro { animation: ft-retro .22s ease-out }
@media (prefers-reduced-motion: reduce) { .ft-rota, .ft-mancha, .ft-fallo, .ft-retro { animation-duration: .01s } }
`;

/** Parte el texto en 1 o 2 líneas que quepan en el cartel. */
function lineasDe(texto) {
  const t = String(texto).trim();
  if (t.length <= 13) return [t];
  const palabras = t.split(/\s+/);
  let a = '';
  let k = 0;
  while (k < palabras.length && (a + ' ' + palabras[k]).trim().length <= Math.max(13, Math.ceil(t.length / 2))) a = (a + ' ' + palabras[k++]).trim();
  if (!a) a = palabras[k++] || '';
  let b = palabras.slice(k).join(' ');
  if (b.length > 17) b = `${b.slice(0, 16)}…`;
  return b ? [a.length > 17 ? `${a.slice(0, 16)}…` : a, b] : [a];
}

/** Cartel de madera con la respuesta, centrado en (0, 0). */
function Cartel({ texto, uid }) {
  const lineas = lineasDe(texto);
  const largo = Math.max(...lineas.map((l) => l.length));
  const tam = lineas.length > 1 ? 13 : largo > 10 ? 15 : 18;
  const x0 = -ANCHO_DIANA / 2;
  const y0 = -ALTO_DIANA / 2;
  return (
    <>
      <rect x={x0} y={y0} width={ANCHO_DIANA} height={ALTO_DIANA} rx="8" fill={`url(#${uid}-madera)`} stroke="#78350f" strokeWidth="2.5" />
      <rect x={x0 + 5} y={y0 + 5} width={ANCHO_DIANA - 10} height={ALTO_DIANA - 10} rx="5" fill="#fef3c7" />
      {/* Diana pequeña a la izquierda */}
      <circle cx={x0 + 19} cy="0" r="11" fill="#dc2626" />
      <circle cx={x0 + 19} cy="0" r="7" fill="#ffffff" />
      <circle cx={x0 + 19} cy="0" r="3.4" fill="#dc2626" />
      <text x={x0 + 19 + (ANCHO_DIANA - 19) / 2 + 4} y={lineas.length > 1 ? -2 : 1} textAnchor="middle" dominantBaseline="central" fontSize={tam} fontWeight="900" fill="#451a03">
        {lineas.map((l, k) => (
          <tspan key={k} x={x0 + 19 + (ANCHO_DIANA - 19) / 2 + 4} dy={k === 0 ? (lineas.length > 1 ? -tam * 0.45 : 0) : tam * 1.05}>
            {l}
          </tspan>
        ))}
      </text>
    </>
  );
}

export default function Francotirador({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const [fase, setFase] = useState('inicio');
  const rondas = useMemo(() => rondasFrancotirador(actividad), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas con respuestas para apuntar.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Crosshair}
        titulo={actividad.titulo || 'Francotirador de respuestas'}
        instruccion={actividad.instruccion || 'Apunta al cartel con la respuesta correcta y dispara.'}
        color={COLOR}
        reglas={[`${VIDAS_FRANCO} vidas`, 'Apunta y dispara', 'Rapidez = más puntos']}
        onJugar={() => setFase('juego')}
      />
    );

  return (
    <Partida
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

function Partida({ rondas, onComplete, onRepetir }) {
  const uid = useId().replace(/[^a-zA-Z0-9-]/g, '');
  const total = rondas.length;
  // Celular en vertical: campo de tiro alto (más rieles a lo alto) para llenar la pantalla.
  const [mundo] = useState(() => (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches ? MUNDO_VERTICAL : MUNDO));
  const W = mundo.ancho;
  const H = mundo.alto;
  const [i, setI] = useState(0);
  const [fin, setFin] = useState(false);
  const [vidas, setVidas] = useState(VIDAS_FRANCO);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [resuelta, setResuelta] = useState(false);
  const [rota, setRota] = useState(-1);
  const [caidas, setCaidas] = useState([]); // índices tumbados (para el lector de pantalla y el estilo)
  const [manchas, setManchas] = useState([]);
  const [fallo, setFallo] = useState(null);
  const [chispa, setChispa] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const [disparos, setDisparos] = useState(0);
  const ronda = rondas[i];
  const plan = useMemo(() => planDianas(ronda.opciones.length, { mundo, nivel: i }), [ronda, mundo, i]);

  // Estado del bucle (refs: cambia en cada cuadro sin re-render).
  const est = useRef(null);
  if (!est.current) est.current = { t0: performance.now(), mira: { x: W / 2, y: H * 0.45 }, objetivo: { x: W / 2, y: H * 0.45 }, efectiva: { x: W / 2, y: H * 0.45 }, teclas: new Set(), fuera: new Set(), caidas: {}, bloqueado: false, plan, ronda };
  est.current.plan = plan;
  est.current.ronda = ronda;
  const svg = useRef(null);
  const dianas = useRef([]);
  const mira = useRef(null);
  const lente = useRef(null);
  const zoom = useRef(null);
  const lanzador = useRef(null);
  const fraccion = useRef(1);
  const quieto = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);

  // Nueva ronda: reloj de las dianas a cero y nada tumbado.
  useEffect(() => {
    const e = est.current;
    e.t0 = performance.now();
    e.fuera = new Set();
    e.caidas = {};
    e.bloqueado = false;
  }, [i]);

  const tiempo = useCuentaRegresiva(SEGUNDOS_FRANCO, !fin && !resuelta, () => agotar(), i);
  fraccion.current = tiempo ?? 1;

  const siguiente = (vidasRestantes, espera = PAUSA_MS) => {
    setTimeout(() => {
      setResuelta(false);
      setAviso(null);
      setRota(-1);
      setCaidas([]);
      setChispa(null);
      if (vidasRestantes <= 0 || i + 1 >= total) setFin(true);
      else setI((n) => n + 1);
    }, espera);
  };

  const correctaDe = (r) => r.opciones.find((o) => o.correcta)?.texto ?? '';

  // ---------- Disparo ----------
  const disparar = (indiceForzado = null) => {
    const e = est.current;
    if (e.bloqueado || fin) return;
    const ahora = performance.now();
    const t = (ahora - e.t0) / 1000;
    // Punto de impacto: la mira actual más la respiración (no el del último cuadro: con el mouse la mira acaba de saltar).
    const vv = vaivenMira(ahora / 1000, quieto ? 0.3 : 1);
    const p = { x: Math.max(0, Math.min(W, e.mira.x + vv.dx)), y: Math.max(0, Math.min(H, e.mira.y + vv.dy)) };
    e.efectiva = p;
    const idx = indiceForzado ?? dianaBajo(p.x, p.y, e.plan, t, e.fuera);
    const res = impacto(e.ronda, idx);
    setDisparos((n) => n + 1);
    setManchas((m) => [...m.slice(-5), { id: Date.now() + Math.random(), x: p.x, y: p.y, color: PINTURAS[Math.floor(Math.random() * PINTURAS.length)] }]);
    if (res === 'aire') {
      sonar('click');
      setFallo({ id: Date.now(), x: p.x, y: p.y });
      return;
    }
    const pos = posicionDiana(e.plan[idx], t);
    if (res === 'acierto') {
      e.bloqueado = true;
      e.fuera.add(idx);
      const nuevaRacha = racha + 1;
      const ganados = puntosAcierto({ base: 100, rapidez: fraccion.current, racha: nuevaRacha });
      sonar(nuevaRacha >= 3 ? 'racha' : 'correcto');
      vibrar([60, 40, 120]);
      setRota(idx);
      setResuelta(true);
      setAciertos((a) => a + 1);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((s) => s + ganados);
      setChispa({ id: Date.now(), x: `${(pos.x / W) * 100}%`, y: `${(pos.y / H) * 100}%`, texto: '¡Bien!' });
      const extra = e.ronda.explicacion ? ` ${e.ronda.explicacion}` : '';
      setAviso({ tipo: 'ok', texto: `¡En el blanco!${extra}` });
      if (nuevaRacha % 3 === 0 || i + 1 >= total) setConfeti((c) => c + 1);
      siguiente(vidas, extra ? PAUSA_MS + 1200 : PAUSA_MS);
      return;
    }
    // Incorrecta: el cartel cae y se pierde una vida.
    e.fuera.add(idx);
    e.caidas[idx] = t;
    setCaidas((c) => [...c, idx]);
    const v = vidas - 1;
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setVidas(v);
    setRacha(0);
    if (v <= 0) {
      e.bloqueado = true;
      setResuelta(true);
      setAviso({ tipo: 'mal', texto: `«${e.ronda.opciones[idx].texto}» no era. La correcta es «${correctaDe(e.ronda)}».` });
      siguiente(0, PAUSA_MS + 900);
    } else setAviso({ tipo: 'mal', texto: `«${e.ronda.opciones[idx].texto}» no es la respuesta. ¡Sigue apuntando!` });
  };
  const dispararRef = useRef(disparar);
  dispararRef.current = disparar;

  function agotar() {
    const e = est.current;
    if (e.bloqueado || fin) return;
    e.bloqueado = true;
    const v = vidas - 1;
    sonar('incorrecto');
    setVidas(v);
    setRacha(0);
    setResuelta(true);
    setAviso({ tipo: 'mal', texto: `¡Se acabó el tiempo! La correcta es «${correctaDe(e.ronda)}».` });
    siguiente(v, PAUSA_MS + 900);
  }

  // ---------- Bucle: dianas, mira, lente y lanzador ----------
  useEffect(() => {
    if (fin) return undefined;
    let raf;
    let antes = performance.now();
    const cuadro = (ahora) => {
      raf = requestAnimationFrame(cuadro);
      const e = est.current;
      const dt = Math.min(0.05, (ahora - antes) / 1000);
      antes = ahora;
      const t = (ahora - e.t0) / 1000;
      // Teclado: mueve el objetivo.
      const k = e.teclas;
      const dx = (k.has('der') ? 1 : 0) - (k.has('izq') ? 1 : 0);
      const dy = (k.has('aba') ? 1 : 0) - (k.has('arr') ? 1 : 0);
      if (dx || dy) {
        e.objetivo = { x: Math.max(0, Math.min(W, e.objetivo.x + dx * VEL_TECLADO * dt)), y: Math.max(0, Math.min(H, e.objetivo.y + dy * VEL_TECLADO * dt)) };
      }
      e.mira = moverMira(e.mira, e.objetivo, dt, mundo);
      const v = vaivenMira(ahora / 1000, quieto ? 0.3 : 1);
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
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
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

  if (fin)
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Buena puntería!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos, mejorRacha, vidas, disparos } })}
      />
    );

  const mensaje = aviso?.texto || 'Apunta al cartel con la respuesta correcta y dispara.';
  const fondoId = `${uid}-escena`;

  return (
    <div className="tarjeta overflow-hidden ki-franco">
      <style>{cssMarcoInfantil('ki-franco', PALETAS.indigo)}</style>
      <style>{ESTILOS}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} tiempo={tiempo} progreso={`${i + 1}/${total}`} />

      <div className="ki-consigna mb-2 flex items-center gap-2">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
        <h2 className="flex-1 text-center text-xl leading-snug font-black text-lime-950 sm:text-2xl">{ronda.pregunta}</h2>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop shrink-0 bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> {racha}
          </span>
        )}
      </div>

      <div className="escenario relative [--reservado:13rem]" style={{ '--ratio': (W / H).toFixed(3) }}>
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H}`}
          className="block size-full cursor-none touch-none rounded-3xl shadow-inner ring-4 ring-[#365314]/30 select-none"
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
              if (q) est.current.mira = { x: q.x, y: q.y };
            }
            dispararRef.current();
          }}
          onPointerCancel={() => {
            presionado.current = false;
          }}
          onContextMenu={(ev) => ev.preventDefault()}
        >
          <defs>
            <linearGradient id={`${uid}-cielo`} x1="0" y1="0" x2="0" y2="1">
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
            <rect width={W} height={H} fill={`url(#${uid}-cielo)`} />
            <circle cx={W - 48} cy="40" r="20" fill="#fde047" />
            <path d={`M0 ${H * 0.42} Q ${W * 0.25} ${H * 0.3} ${W * 0.5} ${H * 0.4} T ${W} ${H * 0.36} V ${H} H 0 Z`} fill="#a3e635" opacity=".55" />
            <rect y={H - 34} width={W} height="34" fill="#4d7c0f" />
            <rect y={H - 34} width={W} height="5" fill="#65a30d" />
            {/* Rieles de madera (uno por cartel que se desliza) */}
            {plan.map((d, n) =>
              d.tipo === 'riel' ? (
                <g key={`r${n}`}>
                  <rect x="4" y={d.y + ALTO_DIANA / 2 + 2} width={W - 8} height="6" rx="3" fill="#78350f" opacity=".75" />
                  <rect x="6" y={d.y + ALTO_DIANA / 2 + 2} width="6" height={H - d.y - ALTO_DIANA / 2 - 2} fill="#78350f" opacity=".35" />
                  <rect x={W - 12} y={d.y + ALTO_DIANA / 2 + 2} width="6" height={H - d.y - ALTO_DIANA / 2 - 2} fill="#78350f" opacity=".35" />
                </g>
              ) : null,
            )}
            {/* Manchas de pintura de los disparos */}
            {manchas.map((m) => (
              <g key={m.id} className="ft-mancha" aria-hidden="true">
                <circle cx={m.x} cy={m.y} r="7" fill={m.color} />
                <circle cx={m.x + 7} cy={m.y - 4} r="2.6" fill={m.color} />
                <circle cx={m.x - 6} cy={m.y + 5} r="2.2" fill={m.color} />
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

          {/* Mira */}
          <g ref={mira} transform={`translate(${W / 2} ${H * 0.45})`} pointerEvents="none" aria-hidden="true">
            <circle r={RADIO_MIRA} fill="none" stroke="#0f172a" strokeWidth="7" opacity=".55" />
            <circle r={RADIO_MIRA} fill="none" stroke="#ffffff" strokeWidth="3" />
            <path d={`M${-RADIO_MIRA} 0 H-9 M9 0 H${RADIO_MIRA} M0 ${-RADIO_MIRA} V-9 M0 9 V${RADIO_MIRA}`} stroke="#0f172a" strokeWidth="2" />
            <circle r="3" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
          </g>

          {fallo && (
            <text key={fallo.id} x={fallo.x} y={Math.max(18, fallo.y - RADIO_MIRA - 8)} textAnchor="middle" fontSize="16" fontWeight="900" fill="#ffffff" stroke="#0f172a" strokeWidth="4" paintOrder="stroke" className="ft-fallo" aria-hidden="true">
              Fallaste
            </text>
          )}
        </svg>
        {chispa && <Chispas key={chispa.id} x={chispa.x} y={chispa.y} color={COLOR} texto={chispa.texto} />}
      </div>

      {/* Para lectores de pantalla: disparar directamente a un cartel */}
      <div className="sr-only">
        {ronda.opciones.map((o, n) => (
          <button key={`${i}-b${n}`} type="button" disabled={resuelta || caidas.includes(n)} onClick={() => dispararRef.current(n)}>
            Disparar a «{o.texto}»
          </button>
        ))}
      </div>

      <p role="status" aria-live="assertive" className={`mt-2 min-h-7 text-center text-base font-black ${aviso?.tipo === 'ok' ? 'text-emerald-700' : aviso?.tipo === 'mal' ? 'text-rose-700' : 'text-suave'}`}>
        {mensaje}
      </p>
      <p className="flex items-center justify-center gap-1.5 text-xs font-bold text-suave pointer-coarse:hidden">
        <Keyboard className="size-4" aria-hidden="true" /> Flechas o WASD para apuntar · Espacio para disparar
      </p>
    </div>
  );
}
