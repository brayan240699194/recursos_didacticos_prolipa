import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Grid2x2, Heart, LoaderCircle, Users } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, Marcador } from '../games/comun.jsx';
import { PALETAS, cssMarcoInfantil } from '../games/marcoInfantil.js';
import ErrorCamara from './ErrorCamara.jsx';
import ModoCamara, { BotonCambiarModo } from './Escenario.jsx';
import { useHandTracking } from '../signs/useHandTracking.js';
import { aciertosNetos, puntosAcierto, rapidezDe } from '../../dominio/camara/puntuacion.js';
import { resbalar } from '../../dominio/juegos/escaladaLogica.js';
import { ABIERTA_MIN_MS, PUNO_INICIAL, avanzarPuno, baldosaConHisteresis, gestoMano, posicionMano, suavizar } from '../../dominio/camara/eleccionMano.js';
import {
  EQUIPOS, SEG_REFERENCIA, VIDAS_BALDOSAS, armarPartida, equipoDeTurno, equiposDe, ganadorEquipos, rondasDe,
} from '../../dominio/juegos/baldosasLogica.js';

// Dispara la respuesta (tipo «camara-baldosas», con la mano)
// Las respuestas son dianas grandes. Con cámara: la MANO ABIERTA es la mira (apunta a la respuesta que crees correcta) y
// el PUÑO dispara: un proyectil vuela hasta la diana y explota. Sin cámara: toca la diana (o teclas 1 a 4). Para el proyector.
//
// { tipo: "camara-baldosas", titulo, instruccion?, equipos?: 1 | 2, rondas: [{ pregunta, opciones: [2-4], correcta, explicacion? }] }
//
// equipos 1 (por defecto): un jugador con 3 vidas; una baldosa equivocada quita una vida y se descarta (la pregunta sigue).
// equipos 2: dos equipos por turnos (sin vidas): cada pregunta se juega una sola vez; si falla, se muestra la correcta.
// aciertos = (1 jugador) baldosas correctas − errores, nunca negativo; (2 equipos) respuestas correctas; total = preguntas de la partida.

const COLOR = '#7c3aed';
const COLORES_EQUIPO = ['#2563eb', '#ea580c'];
const BALDOSAS = ['#7c3aed', '#0e7490', '#be185d', '#b45309']; // oscuras: el texto blanco pasa el contraste
const PAUSA_MS = 1600;
const PAUSA_FIN_MS = 1200;
const PERDIDO_MS = 700;
const DISPARO_MS = 240; // vuelo del proyectil: el resultado se aplica al impactar
// Celular en vertical: la escena llena la pantalla (sin cabecera de texto) y las baldosas se apilan en filas.
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';
const FILAS = { arriba: 0.3, abajo: 0.82 }; // zona de las dianas, como fracción del alto de la escena
// El lanzador (flecha) está abajo, al centro: de su punta sale el disparo. Fracción del alto donde queda su centro.
const ORIGEN_Y = { vertical: 0.885, ancho: 0.925 };
const ANGULO_MAX = 75; // hasta dónde puede girar la flecha (grados a cada lado)
// Estilo infantil (índigo) y animaciones: solo CSS, no tocan la lógica. La mira, el lanzador y la flecha disparada los mueve
// el juego: no se animan aquí. Las dianas entran solo con escala (su centro no cambia: el disparo apunta a él).
const ESTILOS_TEMA = `${cssMarcoInfantil('ki-dis', PALETAS.indigo)}
@media (max-width: 640px) and (orientation: portrait) {
  .modo-juego > .tarjeta.ki-dis, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-dis { border-width: 0 !important; }
}
.ki-dis .ki-chip { background: #fff; color: #3730a3; box-shadow: 0 7px 16px -5px #a5b4fc; }
.ki-dis .dis-preg { background: #4f46e5; color: #ffffff; box-shadow: 0 calc(1*var(--u)) 0 #3730a3, 0 calc(1.5*var(--u)) calc(3*var(--u)) #0f172a55; animation: ki-dis-baja .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-dis .ki-consigna.dis-baja { animation: ki-dis-baja .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-dis .dis-diana { animation: ki-dis-pop .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-dis .dis-diana:nth-child(2) { animation-delay: .07s; } .ki-dis .dis-diana:nth-child(3) { animation-delay: .14s; } .ki-dis .dis-diana:nth-child(4) { animation-delay: .21s; }
.ki-dis .dis-diana.dis-bien { animation: ki-dis-salto .6s cubic-bezier(.34,1.56,.64,1); }
@keyframes ki-dis-pop { from { opacity: 0; transform: scale(.55); } 70% { opacity: 1; transform: scale(1.05); } to { opacity: 1; transform: none; } }
@keyframes ki-dis-baja { from { opacity: 0; transform: translateY(-14px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes ki-dis-salto { 0% { transform: none; } 30% { transform: translateY(-12px) scale(1.08) rotate(-2deg); } 60% { transform: translateY(0) scale(.97) rotate(1deg); } 100% { transform: none; } }
@media (prefers-reduced-motion: reduce) { .ki-dis :is(.dis-preg, .dis-baja, .dis-diana) { animation: none !important; } }
`;
const anguloHacia = (dx, dy) => Math.max(-ANGULO_MAX, Math.min(ANGULO_MAX, (Math.atan2(dx, -dy) * 180) / Math.PI)); // dy hacia arriba es negativo

/** Flecha apuntando hacia arriba (se gira con CSS). */
function FlechaSvg({ brillo = false }) {
  return (
    <svg viewBox="0 0 20 60" className="size-full overflow-visible" style={{ filter: brillo ? 'drop-shadow(0 0 6px #fde047)' : 'drop-shadow(0 2px 2px #0006)' }}>
      <rect x="9" y="14" width="2" height="38" rx="1" fill="#f8fafc" />
      <polygon points="10,0 18,18 10,14 2,18" fill="#fde047" stroke="#b45309" strokeWidth="1" strokeLinejoin="round" />
      <polygon points="10,44 17,60 10,55 3,60" fill="#ef4444" stroke="#7f1d1d" strokeWidth="0.8" strokeLinejoin="round" />
      <polygon points="10,36 16,50 10,46 4,50" fill="#f87171" />
    </svg>
  );
}

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const partida = useMemo(() => armarPartida(actividad), [actividad]);
  const equipos = equiposDe(actividad);
  const n = partida.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_BALDOSAS);
  const [puntos, setPuntos] = useState([0, 0]); // por equipo (con 1 jugador solo cuenta el 0)
  // Lo que se muestra por equipo: respuestas correctas (los puntos internos pasan de 10; el puntaje visible es sobre 10).
  const [aciertosEq, setAciertosEq] = useState([0, 0]);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [correctas, setCorrectas] = useState(0);
  const [errores, setErrores] = useState(0);
  const [descartadas, setDescartadas] = useState([]);
  const [acertada, setAcertada] = useState(null); // baldosa correcta ya confirmada (o revelada)
  const [fallada, setFallada] = useState(null); // baldosa equivocada de un equipo
  const [sobre, setSobre] = useState(null); // baldosa bajo la mano abierta
  const [armada, setArmada] = useState(false); // ya se puede cerrar la mano para elegir
  const [aviso, setAviso] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const [manoVisible, setManoVisible] = useState(true);
  const [bala, setBala] = useState(null); // disparo en vuelo / impacto: { id, k, dx, dy }
  // Se decide al empezar (al empezar): girar el teléfono a mitad de partida no cambia el diseño.
  const [vertical] = useState(() => typeof matchMedia === 'function' && matchMedia(MQ_VERTICAL).matches);

  const st = useRef({ idx: 0, descartadas: [], bloqueado: false, fin: false, vidas: VIDAS_BALDOSAS, rachas: [0, 0], puntos: [0, 0], aciertosEq: [0, 0], correctas: 0, tRonda: null, vertical, puno: PUNO_INICIAL, mano: null, visto: 0, visible: true, sobre: null, armada: false, gesto: null, xs: null, ys: null, camActiva: false, disparando: false });
  const nodos = useRef({}); // anillo de «mano abierta» de cada diana
  const escenaRef = useRef(null);
  const botones = useRef({});
  const lanzador = useRef(null);
  const figura = useRef(null);
  const responderRef = useRef(() => {});
  const temporizadores = useRef([]);
  const agendar = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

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
      s.tRonda = performance.now();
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
      const r = s.rachas[eq] + 1;
      s.rachas[eq] = r;
      const ganados = puntosAcierto({ base: 100, rapidez: rapidezDe((performance.now() - (s.tRonda ?? performance.now())) / 1000, SEG_REFERENCIA), racha: r });
      s.puntos[eq] += ganados;
      s.correctas += 1;
      sonar(r >= 3 ? 'racha' : 'correcto');
      vibrar([90, 60, 160]);
      setAcertada(k);
      setPuntos([...s.puntos]);
      s.aciertosEq[eq] += 1;
      setAciertosEq([...s.aciertosEq]);
      setCorrectas(s.correctas);
      setRacha(r);
      setMejorRacha((m) => Math.max(m, r));
      setAviso({ tipo: 'ok', texto: `¡Correcto!${r > 1 ? ` · racha ×${r}` : ''}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      if (r % 3 === 0 || s.idx + 1 >= n) setConfeti((x) => x + 1);
      pasarDePregunta();
      return;
    }
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setErrores((e) => e + 1);
    s.rachas[eq] = 0;
    setRacha(0);
    if (equipos > 1) {
      // por turnos: se juega una sola vez; se muestra cuál era la correcta y pasa el turno
      s.bloqueado = true;
      setFallada(k);
      setAcertada(ronda.correcta);
      setAviso({ tipo: 'mal', texto: `¡Esa no era! La correcta es «${ronda.opciones[ronda.correcta]}».${ronda.explicacion ? ` ${ronda.explicacion}` : ''}` });
      pasarDePregunta();
      return;
    }
    const r = resbalar({ vidas: s.vidas });
    s.vidas = r.vidas;
    s.descartadas = [...s.descartadas, k];
    s.puno = PUNO_INICIAL;
    setVidas(r.vidas);
    setDescartadas(s.descartadas);
    setAviso({ tipo: 'mal', texto: r.termina ? '¡Esa no era y se acabaron las vidas!' : `¡Esa no era! Te ${r.vidas === 1 ? 'queda 1 vida' : `quedan ${r.vidas} vidas`}. Apunta a otro blanco.` });
    if (r.termina) {
      s.fin = true;
      s.bloqueado = true;
      agendar(() => setFase('fin'), PAUSA_FIN_MS);
    }
  };

  // Dispara: sale un proyectil desde abajo hacia la diana y, al impactar, se aplica la respuesta.
  const disparar = (k) => {
    const s = st.current;
    if (s.bloqueado || s.fin || s.disparando || !ronda || s.descartadas.includes(k)) return;
    s.disparando = true;
    const id = performance.now();
    const e = escenaRef.current?.getBoundingClientRect();
    const b = botones.current[k]?.getBoundingClientRect();
    const dx = e && b ? b.left - e.left + b.width / 2 - e.width / 2 : 0;
    const dy = e && b ? b.top - e.top + b.height / 2 - e.height * (vertical ? ORIGEN_Y.vertical : ORIGEN_Y.ancho) : -200;
    const ang = anguloHacia(dx, dy);
    if (lanzador.current) lanzador.current.style.transform = `rotate(${ang}deg)`;
    setBala({ id, k, dx, dy, ang });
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

  useEffect(() => {
    st.current.tRonda = performance.now();
  }, [idx, camara && estado === 'activo']);

  // Bucle a 60 fps: mueve la mano en pantalla, detecta la baldosa bajo ella y el gesto abrir → cerrar sin re-render por cuadro.
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let id;
    let previo = performance.now();
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const dt = t - previo;
      previo = t;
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
      let indice = null;
      if (m && s.xs != null && actual && !s.bloqueado) {
        // en vertical las baldosas son filas: manda la altura de la mano (solo dentro de la zona de baldosas)
        const eje = s.vertical ? (s.ys - FILAS.arriba) / (FILAS.abajo - FILAS.arriba) : s.xs;
        if (eje >= -0.04 && eje <= 1.04) {
          const k = baldosaConHisteresis(Math.min(1, Math.max(0, eje)), actual.opciones.length, s.sobre);
          if (!s.descartadas.includes(k)) indice = k;
        }
      }
      s.puno = avanzarPuno(s.puno, { gesto: m ? m.gesto : null, indice }, dt);
      if (lanzador.current && m && s.xs != null && escenaRef.current) {
        const W = escenaRef.current.clientWidth;
        const H = escenaRef.current.clientHeight;
        const ang = anguloHacia(s.xs * W - W / 2, (s.ys ?? 0.5) * H - H * (s.vertical ? ORIGEN_Y.vertical : ORIGEN_Y.ancho));
        lanzador.current.style.transform = `rotate(${ang}deg)`;
      }
      if (figura.current) {
        figura.current.style.opacity = m ? '1' : '0';
        if (s.xs != null) {
          figura.current.style.left = `${s.xs * 100}%`;
          figura.current.style.top = `${(s.ys ?? 0.5) * 100}%`;
        }
        const g = m?.gesto === 'puno' ? '💥' : '🎯';
        if (g !== s.gesto) {
          s.gesto = g;
          figura.current.textContent = g;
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
      Object.entries(nodos.current).forEach(([k, el]) => {
        if (el) el.style.setProperty('--prog', `${Math.round((Number(k) === indice ? Math.min(1, s.puno.abiertaMs / ABIERTA_MIN_MS) : 0) * 360)}deg`);
      });
      if (s.puno.listo && s.puno.elegida != null) {
        const k = s.puno.elegida;
        s.puno = PUNO_INICIAL;
        responderRef.current(k);
      }
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
  }, [fase, partida]);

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
    const total = puntos[0] + puntos[1];
    const g = equipos > 1 ? ganadorEquipos(puntos) : -2;
    const aciertos = equipos > 1 ? correctas : aciertosNetos(correctas, errores);
    const mensaje = equipos > 1
      ? g === -1 ? '¡Empate!' : `¡Ganó el ${EQUIPOS[g].toLowerCase()}!`
      : vidas <= 0 ? '¡Se acabaron las vidas!' : errores === 0 ? '¡Puntería perfecta!' : '¡Terminaste!';
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        puntos={total}
        mensaje={mensaje}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { puntos: total, puntosEquipos: equipos > 1 ? puntos : undefined, mejorRacha, errores, correctas, vidas: equipos > 1 ? undefined : vidas, equipos, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const nOp = ronda.opciones.length;
  const cargando = camara && estado === 'cargando';
  const camaraViva = camara && estado === 'activo';
  const colorEquipo = COLORES_EQUIPO[equipo];
  const ayuda = camara
    ? 'Apunta con la mano abierta y cierra el puño para disparar.'
    : 'Toca la diana correcta para disparar (o usa las teclas 1 a 4).';
  const estadoTexto = camaraViva && !manoVisible ? 'Muestra tu mano abierta a la cámara.' : aviso?.texto || (equipos > 1 ? `Turno: ${EQUIPOS[equipo].toLowerCase()}. ${ayuda}` : ayuda);
  const tipoEstado = camaraViva && !manoVisible ? 'info' : aviso?.tipo;

  // La mira del estudiante: 🎯 con la mano abierta, 💥 al cerrar el puño; sigue a la mano real.
  const manoEnPantalla = camara && (
    <span ref={figura} className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 text-[length:clamp(2.5rem,calc(12*var(--u)),6.5rem)] leading-none drop-shadow-lg transition-opacity duration-150" style={{ opacity: 0, left: '50%', top: '50%' }} aria-hidden="true">
      🎯
    </span>
  );

  return (
    <div className={`tarjeta ki-dis overflow-hidden ${vertical ? 'p-1.5!' : ''}`}>
      <Confetti key={confeti} activo={confeti > 0} />
      {vertical ? (
        <h2 className="sr-only">{ronda.pregunta}</h2>
      ) : (
        <>
          {equipos > 1 ? (
            <div className="mb-4 flex items-center gap-2">
              {EQUIPOS.map((nombre, e) => (
                <span key={nombre} className={`chip tabular-nums ${e === equipo ? 'ring-2 ring-offset-1' : 'opacity-70'}`} style={{ background: `${COLORES_EQUIPO[e]}22`, color: '#1e293b', '--tw-ring-color': COLORES_EQUIPO[e] }} aria-label={`${nombre}: ${aciertosEq[e]} aciertos`}>
                  <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: COLORES_EQUIPO[e] }} /> {nombre.replace('Equipo ', '')} {aciertosEq[e]}
                </span>
              ))}
              <span className="flex-1" />
              <span className="text-sm font-extrabold text-suave tabular-nums">{Math.min(idx + 1, n)}/{n}</span>
            </div>
          ) : (
            <Marcador puntos={puntos[0]} vidas={vidas} combo={racha} progreso={`${Math.min(idx + 1, n)}/${n}`} />
          )}

          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
            {equipos > 1 && (
              <span className="chip text-[#ffffff]" style={{ background: colorEquipo }} aria-live="polite">
                <Users className="size-4" aria-hidden="true" /> Turno: {EQUIPOS[equipo].toLowerCase()}
              </span>
            )}
            <span className="flex-1" />
            <BotonCambiarModo onConfirmar={volver} />
          </div>

          <div key={`c${idx}`} className="ki-consigna dis-baja mb-3 flex items-center gap-2">
            <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
            <h2 className="flex-1 text-lg leading-snug font-black sm:text-xl">{ronda.pregunta}</h2>
          </div>
        </>
      )}

      <div className="esc-camara">
        <div className="esc-area">
          <div
            ref={escenaRef}
            className={`escenario ${vertical ? 'esc-vertical' : 'esc-ancha [--ratio:1.333] [--max:48rem] [--reservado:21rem] aspect-[4/3]'} relative mx-auto w-full touch-none overflow-hidden rounded-3xl bg-slate-900 select-none`}
            style={vertical ? { width: 'calc(100*var(--u))', height: '100cqh', aspectRatio: 'auto' } : undefined}
          >
            <div className="absolute inset-0 bg-gradient-to-b from-indigo-300 via-sky-200 to-slate-200" />
            <video ref={videoRef} playsInline muted className={`pointer-events-none absolute inset-0 size-full -scale-x-100 object-cover ${camaraViva ? '' : 'hidden'}`} />
            {camaraViva && (
              <>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[30%] bg-gradient-to-b from-[#0f172a]/60 to-transparent" aria-hidden="true" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[16%] bg-gradient-to-t from-[#0f172a]/60 to-transparent" aria-hidden="true" />
              </>
            )}

            {/* marcador dentro de la escena (celular vertical): sin texto fuera del juego */}
            {vertical && (
              <div className="absolute inset-x-[3%] top-[1.5%] z-20 flex h-[7%] items-center gap-[calc(2*var(--u))] text-[#ffffff]">
                {equipos > 1 ? (
                  EQUIPOS.map((nombre, e) => (
                    <span key={nombre} className={`flex items-center gap-[calc(1*var(--u))] rounded-full px-[calc(2.5*var(--u))] py-[calc(1*var(--u))] text-[length:clamp(.75rem,calc(3.6*var(--u)),1.1rem)] font-extrabold tabular-nums ${e === equipo ? 'ring-2 ring-[#ffffff]' : 'opacity-75'}`} style={{ background: COLORES_EQUIPO[e] }} aria-label={`${nombre}: ${aciertosEq[e]} aciertos${e === equipo ? ' (su turno)' : ''}`}>
                      {nombre.replace('Equipo ', '')} {aciertosEq[e]}
                    </span>
                  ))
                ) : (
                  <>
                    <span className="flex items-center gap-[calc(0.5*var(--u))] rounded-full bg-[#0f172a]/70 px-[calc(2*var(--u))] py-[calc(1*var(--u))]" aria-label={`${vidas} vidas`}>
                      {Array.from({ length: VIDAS_BALDOSAS }, (_, k) => (
                        <Heart key={k} className={`size-[clamp(.9rem,calc(4.2*var(--u)),1.3rem)] ${k < vidas ? 'fill-rose-500 text-rose-500' : 'fill-slate-500 text-slate-500'}`} aria-hidden="true" />
                      ))}
                    </span>
                    {racha > 1 && <span className="rounded-full bg-[#f59e0b] px-[calc(2*var(--u))] py-[calc(1*var(--u))] text-[length:clamp(.7rem,calc(3.2*var(--u)),1rem)] font-extrabold text-[#1e293b]">×{racha}</span>}
                  </>
                )}
                <span className="flex-1" />
                <span className="ki-chip rounded-full bg-[#0f172a]/70 px-[calc(2.5*var(--u))] py-[calc(1*var(--u))] text-[length:clamp(.75rem,calc(3.6*var(--u)),1.1rem)] font-extrabold tabular-nums" aria-label={`Pregunta ${Math.min(idx + 1, n)} de ${n}`}>
                  {Math.min(idx + 1, n)}/{n}
                </span>
                <BotonCambiarModo onConfirmar={volver} compacto />
              </div>
            )}

            {/* la pregunta, grande: se lee desde el fondo del salón */}
            <div
              key={`p${idx}`}
              className={`dis-preg absolute flex items-center justify-center gap-[calc(1.5*var(--u))] rounded-[calc(2.5*var(--u))] border-[calc(0.7*var(--u))] bg-[#ffffff]/92 px-[calc(2*var(--u))] text-center font-black text-[#1e293b] shadow-lg ${vertical ? 'top-[10%] left-[3%] h-[18%] w-[94%]' : 'pointer-events-none top-[3%] left-[3%] h-[19%] w-[94%]'}`}
              style={{ borderColor: equipos > 1 ? colorEquipo : 'transparent' }}
            >
              {vertical && (
                <span className="shrink-0">
                  <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
                </span>
              )}
              <span className="leading-tight" aria-hidden="true" style={{ fontSize: `clamp(1rem, calc(${vertical ? (ronda.pregunta.length > 60 ? 4.4 : ronda.pregunta.length > 30 ? 5.2 : 6) : ronda.pregunta.length > 60 ? 2.8 : ronda.pregunta.length > 30 ? 3.6 : 4.6} * var(--u)), 2.8rem)` }}>{ronda.pregunta}</span>
            </div>

            {/* los blancos: una diana por respuesta (en vertical, filas apiladas) */}
            <div
              className={`absolute flex gap-[calc(1.2*var(--u))] ${vertical ? 'top-[30%] right-[3%] bottom-[18%] left-[3%] flex-col items-stretch' : 'top-[26%] right-[3%] bottom-[14%] left-[3%] items-stretch'}`}
              role="group"
              aria-label="Respuestas"
            >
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
                    aria-label={`Blanco ${k + 1}: ${o}${descartada ? ' (descartada)' : ''}`}
                    className={`dis-diana ${ok ? 'dis-bien' : ''} relative flex min-w-0 flex-1 items-center overflow-hidden rounded-[calc(2.5*var(--u))] border-b-[calc(1.6*var(--u))] p-[calc(1*var(--u))] font-black text-[#ffffff] shadow-xl transition-[transform,opacity,filter] duration-150 ${vertical ? 'flex-row justify-start gap-[calc(2.5*var(--u))] px-[calc(2.5*var(--u))] text-left' : 'flex-col justify-center text-center'} ${bala?.k === k && (descartada || mal) ? 'bal-sacude' : ''} ${lista ? 'scale-[1.04] brightness-125' : activa ? 'scale-[1.015]' : ''} ${descartada ? 'opacity-35 grayscale' : ''}`}
                    style={{
                      background: `${ok ? '#15803d' : mal ? '#b91c1c' : BALDOSAS[k % BALDOSAS.length]}${vertical ? 'ee' : ''}`,
                      borderBottomColor: ok ? '#14532d' : mal ? '#7f1d1d' : '#00000055',
                      outline: lista ? 'calc(1*var(--u)) solid #fde047' : activa ? 'calc(0.6*var(--u)) dashed #fde047' : ok ? 'calc(0.8*var(--u)) solid #4ade80' : 'none',
                      outlineOffset: 'calc(-0.8*var(--u))',
                    }}
                  >
                    <span
                      className={`flex shrink-0 items-center justify-center rounded-full font-black text-[#fde047] shadow ${vertical ? 'size-[calc(10*var(--u))] text-[length:calc(4.6*var(--u))]' : 'mb-[calc(1*var(--u))] size-[clamp(2rem,calc(6.4*var(--u)),3.8rem)] text-[length:clamp(.9rem,calc(3*var(--u)),1.8rem)]'}`}
                      style={{ background: 'radial-gradient(circle, #1e293b 0 34%, #ffffff 34% 52%, #ef4444 52% 72%, #ffffff 72% 86%, #ef4444 86%)' }}
                      aria-hidden="true"
                    >
                      <span className="rounded-full bg-[#1e293b] px-[0.3em] leading-none">{k + 1}</span>
                    </span>
                    <span
                      className="min-w-0 leading-tight break-words"
                      style={{ fontSize: vertical ? `clamp(.95rem, calc(${largo > 40 ? 4.2 : largo > 22 ? 4.8 : largo > 10 ? 6 : 7.5} * var(--u)), 2.4rem)` : `clamp(1rem, calc(${(nOp > 3 ? 4.2 : nOp > 2 ? 5.4 : 6.6) * (largo > 40 ? 0.6 : largo > 24 ? 0.75 : largo > 12 ? 0.88 : 1)} * var(--u)), 3.6rem)` }}
                    >
                      {o}
                    </span>
                    {lista && <span className={`absolute rounded-full bg-[#fde047] px-[calc(2*var(--u))] py-[calc(0.6*var(--u))] text-[length:clamp(.7rem,calc(2.8*var(--u)),1.5rem)] text-[#1e293b] ${vertical ? 'top-[8%] right-[calc(3*var(--u))]' : 'bottom-[4%]'}`}>¡Dispara!</span>}
                    {bala?.k === k && (
                      <span className="bal-boom pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-[length:clamp(2.5rem,calc(14*var(--u)),7rem)] leading-none" style={{ animationDelay: `${DISPARO_MS}ms` }} aria-hidden="true">
                        {ok ? '💥⭐' : '💨'}
                      </span>
                    )}
                    {(descartada || mal) && <span className="absolute inset-0 flex items-center justify-center text-[length:clamp(2rem,calc(9*var(--u)),5rem)] text-[#fecaca]" aria-hidden="true">✖</span>}
                    <span
                      ref={(el) => { if (el) nodos.current[k] = el; else delete nodos.current[k]; }}
                      className="pointer-events-none absolute inset-0"
                      style={{ '--prog': '0deg', background: 'conic-gradient(rgba(253,224,71,.5) var(--prog), transparent 0)', opacity: activa ? 1 : 0 }}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
              {!vertical && manoEnPantalla}
            </div>
            {vertical && manoEnPantalla}

            {/* el lanzador: una flecha abajo, al centro, que gira hacia la mira y retrocede al disparar */}
            <div
              className={`pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 ${vertical ? 'bottom-[6.5%] h-[10%]' : 'bottom-[1.5%] h-[12%]'}`}
              style={{ aspectRatio: '1 / 1' }}
              aria-hidden="true"
            >
              <span className="absolute inset-x-[-14%] bottom-0 h-[42%] rounded-t-full border-2 border-[#ffffff]/70 bg-[#1e293b]/85 shadow-lg" />
              <span ref={lanzador} className="absolute inset-0 transition-transform duration-75" style={{ transformOrigin: '50% 80%' }}>
                <span key={bala?.id ?? 0} className={`block size-full ${bala ? 'bal-retro' : ''}`}>
                  <FlechaSvg />
                </span>
              </span>
            </div>

            {/* la flecha disparada: sale del lanzador y vuela hasta la diana */}
            {bala && (
              <span
                key={bala.id}
                className="bal-bala pointer-events-none absolute left-1/2 z-30 block"
                style={{ top: `${(vertical ? ORIGEN_Y.vertical : ORIGEN_Y.ancho) * 100}%`, width: 'calc(5*var(--u))', height: 'calc(14*var(--u))', '--dx': `${bala.dx}px`, '--dy': `${bala.dy}px`, '--ang': `${bala.ang}deg` }}
                aria-hidden="true"
              >
                <FlechaSvg brillo />
              </span>
            )}

            {/* estado: una línea corta dentro de la escena (en vertical) */}
            {vertical && (
              <p
                role="status"
                aria-live="assertive"
                className={`absolute inset-x-[3%] bottom-[1%] z-20 flex h-[5.5%] items-center justify-center rounded-full px-[calc(3*var(--u))] text-center text-[length:clamp(.7rem,calc(3.3*var(--u)),1rem)] leading-tight font-extrabold text-[#ffffff] ${
                  tipoEstado === 'ok' ? 'bg-[#047857]/90' : tipoEstado === 'mal' ? 'bg-[#be123c]/90' : 'bg-[#0f172a]/75'
                }`}
              >
                <span className="line-clamp-2">{estadoTexto}</span>
              </p>
            )}

            {!vertical && camaraViva && !manoVisible && (
              <div className="absolute inset-x-[3%] top-[24%] z-20 rounded-2xl bg-[#0f172a]/80 p-[calc(1.5*var(--u))] text-center text-[length:clamp(.8rem,calc(2.6*var(--u)),1.4rem)] font-extrabold text-[#ffffff]" role="status">
                Muestra tu mano abierta a la cámara.
              </div>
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

      <style>{ESTILOS_TEMA}</style>
      <style>{`
        @keyframes bal-vuelo { 0% { transform: translate(-50%, -50%) rotate(var(--ang)) scale(1.1); opacity: 1 } 90% { opacity: 1 } 100% { transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) rotate(var(--ang)) scale(.55); opacity: 0 } }
        .bal-bala { animation: bal-vuelo ${DISPARO_MS}ms ease-in forwards }
        @keyframes bal-retroceso { 0% { transform: translateY(0) } 25% { transform: translateY(14%) } 100% { transform: translateY(0) } }
        .bal-retro { animation: bal-retroceso .28s ease-out }
        @keyframes bal-explota { 0% { transform: scale(.2); opacity: 0 } 30% { opacity: 1 } 100% { transform: scale(1.5); opacity: 0 } }
        .bal-boom { opacity: 0; animation: bal-explota .6s ease-out both }
        @keyframes bal-golpe { 0%, 100% { translate: 0 0 } 20% { translate: calc(-2.2*var(--u)) 0 } 40% { translate: calc(2.2*var(--u)) 0 } 60% { translate: calc(-1.4*var(--u)) 0 } 80% { translate: calc(1.4*var(--u)) 0 } }
        .bal-sacude { animation: bal-golpe .4s ease-in-out ${DISPARO_MS}ms }
        @media (prefers-reduced-motion: reduce) { .bal-bala, .bal-boom, .bal-sacude, .bal-retro { animation-duration: 1ms } }
      `}</style>

      {!vertical && (
        <p role="status" aria-live="assertive" className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}>
          {aviso?.texto || ayuda}
        </p>
      )}
    </div>
  );
}

export default function BaldosasGigantes({ actividad, onComplete }) {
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
      reglas={dos ? ['2 equipos por turnos', 'Mano abierta apunta · puño dispara', 'Gana quien sume más'] : ['3 vidas', 'Mano abierta apunta · puño dispara', 'Racha = combo']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} {...p} />}
    </ModoCamara>
  );
}
