import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Heart, LoaderCircle, Mountain } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, Marcador } from '../games/comun.jsx';
import { PALETAS, cssMarcoInfantil } from '../games/marcoInfantil.js';
import ErrorCamara from './ErrorCamara.jsx';
import ModoCamara, { BotonCambiarModo } from './Escenario.jsx';
import { useHandTracking } from '../signs/useHandTracking.js';
import { aciertosNetos, puntosAcierto, rapidezDe } from '../../dominio/camara/puntuacion.js';
import { ABIERTA_MIN_MS, PUNO_INICIAL, avanzarPuno, baldosaConHisteresis, gestoMano, posicionMano, suavizar } from '../../dominio/camara/eleccionMano.js';
import { SEG_REFERENCIA, VIDAS_ESCALADA, armarPartida, resbalar, rondasDe, subir } from '../../dominio/juegos/escaladaLogica.js';

// Escalada del conocimiento (con la mano)
// Un escalador sube una montaña, un tramo por cada respuesta correcta. Con cámara: pasa la MANO ABIERTA sobre la
// respuesta que creas correcta y CIERRA LA MANO (puño) para agarrarla. Sin cámara: toca la respuesta (o teclas 1 a 4).
//
// { tipo: "camara-escalada", titulo, instruccion?, rondas: [{ pregunta, opciones: [2-4], correcta, explicacion? }] }
//
// Vidas: 3. Una respuesta equivocada es un resbalón: quita una vida y esa opción se descarta (la pregunta sigue).
// aciertos = tramos subidos − resbalones (nunca negativo); total = número de preguntas de la partida.
// Pensada para el proyector, por turnos con toda la clase.

const COLOR = '#0f766e';
const ROCAS = ['#92400e', '#9a3412', '#854d0e', '#7c2d12']; // marrones oscuros: el texto blanco pasa el contraste
const PAUSA_ACIERTO_MS = 1500;
const PAUSA_FIN_MS = 1200;
const PERDIDO_MS = 700; // sin ver la mano tanto tiempo: se avisa
// Celular en vertical: la escena llena la pantalla (sin cabecera de texto) y las respuestas se apilan en filas.
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';
const FILAS = { arriba: 0.31, abajo: 0.91 }; // zona de las respuestas, como fracción del alto de la escena

// Estilo infantil (verde) y animaciones: solo CSS, no tocan la lógica. El escalador y la mano los mueve el juego: no se animan aquí.
// En celular vertical la escena llena la pantalla: la tarjeta va sin borde para no quitarle espacio.
const ESTILOS_TEMA = `${cssMarcoInfantil('ki-esc', PALETAS.verde)}
@media (max-width: 640px) and (orientation: portrait) {
  .modo-juego > .tarjeta.ki-esc, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-esc { border-width: 0 !important; }
}
.ki-esc .ki-chip { background: #fff; color: #3730a3; box-shadow: 0 7px 16px -5px #a5b4fc; }
.ki-esc .esc-preg { background: #15803d; color: #ffffff; border: calc(.5*var(--u)) solid #4ade80; box-shadow: 0 calc(1*var(--u)) 0 #166534, 0 calc(1.5*var(--u)) calc(3*var(--u)) #0f172a55; animation: ki-esc-baja .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-esc .ki-consigna.esc-baja { animation: ki-esc-baja .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-esc .esc-roca { animation: ki-esc-pop .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-esc .esc-roca:nth-child(2) { animation-delay: .07s; } .ki-esc .esc-roca:nth-child(3) { animation-delay: .14s; } .ki-esc .esc-roca:nth-child(4) { animation-delay: .21s; }
.ki-esc .esc-roca:not(:disabled):active { transform: translateY(calc(.6*var(--u))); }
.ki-esc .esc-roca.esc-bien { animation: ki-esc-salto .6s cubic-bezier(.34,1.56,.64,1); }
.ki-esc .esc-roca.esc-mal { animation: ki-esc-tiembla .45s ease-in-out; }
.ki-esc .esc-bandera { transform-origin: 20% 100%; animation: ki-esc-ondea 1.6s ease-in-out infinite; }
@keyframes ki-esc-pop { from { opacity: 0; transform: scale(.7) translateY(12px); } 70% { opacity: 1; transform: scale(1.04); } to { opacity: 1; transform: none; } }
@keyframes ki-esc-baja { from { opacity: 0; transform: translateY(-14px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes ki-esc-salto { 0% { transform: none; } 30% { transform: translateY(-12px) scale(1.08) rotate(-2deg); } 60% { transform: translateY(0) scale(.97) rotate(1deg); } 100% { transform: none; } }
@keyframes ki-esc-tiembla { 0%, 100% { transform: none; } 20% { transform: translateX(-8px) rotate(-2deg); } 40% { transform: translateX(7px) rotate(2deg); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
@keyframes ki-esc-ondea { 0%, 100% { transform: rotate(0); } 50% { transform: rotate(-8deg) scale(1.06); } }
@media (prefers-reduced-motion: reduce) { .ki-esc :is(.esc-preg, .esc-baja, .esc-roca, .esc-bandera) { animation: none !important; } }
`;

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const partida = useMemo(() => armarPartida(actividad), [actividad]);
  const n = partida.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [altura, setAltura] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_ESCALADA);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [errores, setErrores] = useState(0);
  const [descartadas, setDescartadas] = useState([]);
  const [acertada, setAcertada] = useState(null); // índice de la respuesta correcta ya agarrada
  const [sobre, setSobre] = useState(null); // respuesta bajo la mano abierta
  const [armada, setArmada] = useState(false); // ya se puede cerrar la mano para agarrarla
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [resbalon, setResbalon] = useState(0);
  const [confeti, setConfeti] = useState(0);
  const [manoVisible, setManoVisible] = useState(true);
  // Se decide al empezar (al empezar): girar el teléfono a mitad de partida no cambia el diseño.
  const [vertical] = useState(() => typeof matchMedia === 'function' && matchMedia(MQ_VERTICAL).matches);

  const st = useRef({ idx: 0, descartadas: [], bloqueado: false, fin: false, vidas: VIDAS_ESCALADA, racha: 0, altura: 0, tRonda: null, vertical, puno: PUNO_INICIAL, mano: null, armada: false, gesto: null, xs: null, ys: null, visto: 0, cuerpo: true, sobre: null, camActiva: false });
  const nodos = useRef({}); // anillo de «mano abierta» de cada respuesta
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

  const responder = (k) => {
    const s = st.current;
    if (s.bloqueado || s.fin || !ronda || s.descartadas.includes(k)) return;
    sonar('agarre');
    if (k === ronda.correcta) {
      s.bloqueado = true;
      const r = s.racha + 1;
      s.racha = r;
      const ganados = puntosAcierto({ base: 100, rapidez: rapidezDe(((performance.now() - (s.tRonda ?? performance.now())) / 1000), SEG_REFERENCIA), racha: r });
      s.altura = subir(s.altura, n);
      agendar(() => sonar(s.altura >= n ? 'cima' : r >= 3 ? 'racha' : 'escalada'), 140);
      if (s.altura < n) agendar(() => sonar('correcto'), 420);
      vibrar([90, 60, 160]);
      setAcertada(k);
      setAltura(s.altura);
      setPuntos((p) => p + ganados);
      setRacha(r);
      setMejorRacha((m) => Math.max(m, r));
      setAviso({ tipo: 'ok', texto: `¡Subes un tramo!${r > 1 ? ` · racha ×${r}` : ''}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      if (r % 3 === 0 || s.altura >= n) setConfeti((x) => x + 1);
      if (s.altura >= n) {
        s.fin = true;
        agendar(() => setFase('fin'), PAUSA_ACIERTO_MS);
      } else {
        agendar(() => {
          s.idx += 1;
          s.descartadas = [];
          s.bloqueado = false;
          s.puno = PUNO_INICIAL;
          s.sobre = null;
          s.armada = false;
          s.tRonda = performance.now();
          setIdx(s.idx);
          setDescartadas([]);
          setAcertada(null);
          setSobre(null);
          setArmada(false);
          setAviso(null);
        }, PAUSA_ACIERTO_MS);
      }
    } else {
      const r = resbalar({ vidas: s.vidas });
      s.vidas = r.vidas;
      s.racha = 0;
      s.descartadas = [...s.descartadas, k];
      s.puno = PUNO_INICIAL;
      agendar(() => sonar('resbalon'), 120);
      vibrar([100, 50, 100]);
      setVidas(r.vidas);
      setRacha(0);
      setErrores((e) => e + 1);
      setDescartadas(s.descartadas);
      setResbalon((x) => x + 1);
      setAviso({ tipo: 'mal', texto: r.termina ? '¡Resbalaste y se acabaron las vidas!' : `¡Resbalaste! Esa no era. Te ${r.vidas === 1 ? 'queda 1 vida' : `quedan ${r.vidas} vidas`}.` });
      if (r.termina) {
        s.fin = true;
        s.bloqueado = true;
        agendar(() => setFase('fin'), PAUSA_FIN_MS);
      }
    }
  };
  responderRef.current = responder;

  // Reloj de rapidez: arranca al empezar cada pregunta (y no corre mientras la cámara se prepara)
  useEffect(() => {
    st.current.tRonda = performance.now();
  }, [idx, camara && estado === 'activo']);

  // Bucle a 60 fps: mueve la mano en pantalla, detecta la respuesta bajo ella y el gesto abrir → cerrar sin re-render por cuadro.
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
      if (visible !== s.cuerpo) {
        s.cuerpo = visible;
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
        // en vertical las respuestas son filas: manda la altura de la mano (solo dentro de la zona de respuestas)
        const eje = s.vertical ? (s.ys - FILAS.arriba) / (FILAS.abajo - FILAS.arriba) : s.xs;
        if (eje >= -0.04 && eje <= 1.04) {
          const k = baldosaConHisteresis(Math.min(1, Math.max(0, eje)), actual.opciones.length, s.sobre);
          if (!s.descartadas.includes(k)) indice = k;
        }
      }
      s.puno = avanzarPuno(s.puno, { gesto: m ? m.gesto : null, indice }, dt);
      if (figura.current) {
        figura.current.style.opacity = m ? '1' : '0';
        if (s.xs != null) {
          figura.current.style.left = `${s.xs * 100}%`;
          figura.current.style.top = `${(s.ys ?? 0.5) * 100}%`;
        }
        const g = m?.gesto === 'puno' ? '✊' : '🖐️';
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
        if (s.armada) sonar('click'); // la mano ya está lista: se puede cerrar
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

  // Teclado: 1 a 4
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
    const aciertos = aciertosNetos(altura, errores);
    const cima = altura >= n;
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        puntos={puntos}
        mensaje={cima ? (errores === 0 ? '¡Llegaste a la cima sin resbalar!' : '¡Llegaste a la cima!') : vidas <= 0 ? '¡Resbalaste! Inténtalo otra vez.' : '¡Buen intento!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { puntos, mejorRacha, errores, tramos: altura, vidas, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const nOp = ronda.opciones.length;
  const cargando = camara && estado === 'cargando';
  const camaraViva = camara && estado === 'activo';
  const instruccion = actividad.instruccion || 'Sube a la cima respondiendo bien cada pregunta.';
  const ayuda = camara
    ? 'Abre la mano sobre la respuesta correcta y ciérrala para agarrarla.'
    : 'Toca la respuesta correcta para subir (o usa las teclas 1 a 4).';
  const estadoTexto = camaraViva && !manoVisible ? 'Muestra tu mano abierta a la cámara.' : aviso?.texto || ayuda;
  const tipoEstado = camaraViva && !manoVisible ? 'info' : aviso?.tipo;

  // La mano del estudiante: abierta 🖐️ o cerrada ✊, sigue a la mano real.
  const manoEnPantalla = camara && (
    <span ref={figura} className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 text-[length:clamp(2.2rem,calc(11*var(--u)),5.5rem)] leading-none drop-shadow-lg transition-opacity duration-150" style={{ opacity: 0, left: '50%', top: '50%' }} aria-hidden="true">
      🖐️
    </span>
  );

  return (
    <div className={`tarjeta ki-esc overflow-hidden ${vertical ? 'p-1.5!' : ''}`}>
      <Confetti key={confeti} activo={confeti > 0} />
      {vertical ? (
        <h2 className="sr-only">{ronda.pregunta}</h2>
      ) : (
        <>
          <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`${altura}/${n}`} />

          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="chip bg-teal-100 text-teal-800" aria-label={`Tramo ${altura} de ${n}`}>
              <Mountain className="size-4" aria-hidden="true" /> {altura} de {n} tramos
            </span>
            <span className="flex-1" />
            <BotonCambiarModo onConfirmar={volver} />
          </div>

          <div key={`c${idx}`} className="ki-consigna esc-baja mb-3 flex items-center gap-2">
            <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
            <h2 className="flex-1 text-lg leading-snug font-black sm:text-xl">{ronda.pregunta}</h2>
          </div>
        </>
      )}

      <div className="esc-camara">
        <div className="esc-area">
          <div
            className={`escenario ${vertical ? 'esc-vertical' : 'esc-ancha [--ratio:1.333] [--max:48rem] [--reservado:21rem] aspect-[4/3]'} relative mx-auto w-full touch-none overflow-hidden rounded-3xl bg-slate-900 select-none`}
            style={vertical ? { width: 'calc(100*var(--u))', height: '100cqh', aspectRatio: 'auto' } : undefined}
          >
            {/* cielo y montaña (sin cámara); con cámara se ve la imagen nítida del estudiante */}
            <div className="absolute inset-0 bg-gradient-to-b from-sky-400 via-sky-200 to-emerald-100" />
            <video ref={videoRef} playsInline muted className={`pointer-events-none absolute inset-0 size-full -scale-x-100 object-cover ${camaraViva ? '' : 'hidden'}`} />
            {camaraViva ? (
              <>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[30%] bg-gradient-to-b from-[#0f172a]/60 to-transparent" aria-hidden="true" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[16%] bg-gradient-to-t from-[#0f172a]/60 to-transparent" aria-hidden="true" />
              </>
            ) : (
              <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] w-full" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
                <polygon points="0,40 18,14 34,40" fill="#64748b" opacity=".55" />
                <polygon points="22,40 48,8 76,40" fill="#475569" opacity=".6" />
                <polygon points="48,8 41,17 48,15 54,18" fill="#ffffff" opacity=".9" />
              </svg>
            )}

            {/* marcador dentro de la escena (celular vertical): sin texto fuera del juego */}
            {vertical && (
              <div className="absolute inset-x-[3%] top-[1.5%] z-20 flex h-[7%] items-center gap-[calc(2*var(--u))] text-[#ffffff]">
                <span className="flex items-center gap-[calc(0.5*var(--u))] rounded-full bg-[#0f172a]/70 px-[calc(2*var(--u))] py-[calc(1*var(--u))]" aria-label={`${vidas} vidas`}>
                  {Array.from({ length: VIDAS_ESCALADA }, (_, k) => (
                    <Heart key={k} className={`size-[clamp(.9rem,calc(4.2*var(--u)),1.3rem)] ${k < vidas ? 'fill-rose-500 text-rose-500' : 'fill-slate-500 text-slate-500'}`} aria-hidden="true" />
                  ))}
                </span>
                {racha > 1 && <span className="rounded-full bg-[#f59e0b] px-[calc(2*var(--u))] py-[calc(1*var(--u))] text-[length:clamp(.7rem,calc(3.2*var(--u)),1rem)] font-extrabold text-[#1e293b]">×{racha}</span>}
                <span className="flex-1" />
                <span className="ki-chip rounded-full bg-[#0f172a]/70 px-[calc(2.5*var(--u))] py-[calc(1*var(--u))] text-[length:clamp(.75rem,calc(3.6*var(--u)),1.1rem)] font-extrabold tabular-nums" aria-label={`Tramo ${altura} de ${n}`}>
                  <Mountain className="mr-[calc(0.8*var(--u))] inline size-[1.1em]" aria-hidden="true" />{altura}/{n}
                </span>
                <BotonCambiarModo onConfirmar={volver} compacto />
              </div>
            )}

            {/* pista de ascenso: cuerda con un tramo por pregunta, a la derecha */}
            <div className={`pointer-events-none absolute ${vertical ? 'top-[10%] right-[1.5%] bottom-[9%] w-[11%]' : 'top-[6%] right-[3%] bottom-[8%] w-[15%]'}`} aria-hidden="true">
              <div className="absolute inset-y-0 left-1/2 w-[calc(0.7*var(--u))] -translate-x-1/2 rounded-full bg-[#ffffff]/90 shadow" />
              {Array.from({ length: n + 1 }, (_, k) => (
                <span key={k} className="absolute left-1/2 size-[calc(1.8*var(--u))] -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-[#ffffff] bg-[#0f766e]" style={{ bottom: `${(k / n) * 100}%`, opacity: k <= altura ? 1 : 0.55 }} />
              ))}
              <span className="esc-bandera absolute -top-[calc(1*var(--u))] left-1/2 -translate-x-1/2 text-[length:clamp(1.4rem,calc(6*var(--u)),3rem)] leading-none drop-shadow">🚩</span>
              <span
                key={resbalon}
                className={`absolute left-1/2 -translate-x-1/2 translate-y-1/2 text-[length:clamp(1.8rem,calc(8*var(--u)),4.2rem)] leading-none drop-shadow transition-[bottom] duration-700 ease-out ${resbalon ? 'esc-resbala' : ''}`}
                style={{ bottom: `${(altura / n) * 100}%` }}
              >
                {altura >= n ? '🏆' : '🧗'}
              </span>
            </div>

            {/* la pregunta, grande: se lee desde el fondo del salón */}
            <div
              key={`p${idx}`}
              className={`esc-preg absolute flex items-center justify-center gap-[calc(1.5*var(--u))] rounded-[calc(2.5*var(--u))] bg-[#ffffff]/92 px-[calc(2*var(--u))] text-center font-black text-[#1e293b] shadow-lg ${vertical ? 'top-[10%] left-[3%] h-[19%] w-[84%]' : 'top-[3%] left-[3%] h-[18%] w-[76%]'}`}
            >
              {vertical && (
                <span className="pointer-events-auto shrink-0">
                  <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
                </span>
              )}
              <span className="leading-tight" aria-hidden="true" style={{ fontSize: `clamp(1rem, calc(${vertical ? (ronda.pregunta.length > 60 ? 4.4 : ronda.pregunta.length > 30 ? 5.2 : 6) : ronda.pregunta.length > 60 ? 2.6 : ronda.pregunta.length > 30 ? 3.2 : 4} * var(--u)), 2.6rem)` }}>{ronda.pregunta}</span>
            </div>

            {/* respuestas: «agarres» de la pared (en vertical, filas apiladas) */}
            <div
              className={`absolute flex gap-[calc(1.5*var(--u))] ${vertical ? 'top-[31%] bottom-[9%] left-[3%] w-[84%] flex-col items-stretch' : 'top-[24%] bottom-[8%] left-[3%] w-[76%] items-stretch'}`}
              role="group"
              aria-label="Respuestas"
            >
              {ronda.opciones.map((o, k) => {
                const descartada = descartadas.includes(k);
                const ok = acertada === k;
                const activa = sobre === k;
                const lista = activa && armada; // mano abierta el tiempo suficiente: ya se puede cerrar
                const largo = o.length;
                return (
                  <button
                    key={`${idx}-${k}`}
                    type="button"
                    disabled={descartada || acertada != null}
                    onClick={() => responder(k)}
                    aria-label={`Respuesta ${k + 1}: ${o}${descartada ? ' (descartada)' : ''}`}
                    className={`esc-roca ${ok ? 'esc-bien' : ''} ${descartada ? 'esc-mal' : ''} relative flex min-w-0 flex-1 ${vertical ? 'flex-row justify-start gap-[calc(2.5*var(--u))] px-[calc(2.5*var(--u))] text-left' : 'flex-col justify-center text-center'} items-center rounded-[calc(3*var(--u))] border-[calc(0.6*var(--u))] p-[calc(1*var(--u))] font-black text-[#ffffff] shadow-xl transition-[transform,opacity,box-shadow] duration-150 ${
                      ok ? 'border-[#4ade80] ring-[calc(0.8*var(--u))] ring-[#4ade80]' : lista ? 'scale-[1.03] border-[#fde047] ring-[calc(1*var(--u))] ring-[#fde047] brightness-125' : activa ? 'scale-[1.01] border-[#fde047] ring-[calc(0.5*var(--u))] ring-[#fde047]/70' : 'border-[#fcd34d]/70'
                    } ${descartada ? 'scale-95 opacity-40' : ''}`}
                    style={{ background: `${ok ? '#15803d' : ROCAS[k % ROCAS.length]}e0` }}
                  >
                    <span className={`flex shrink-0 items-center justify-center rounded-full bg-[#fde047] text-[#1e293b] ${vertical ? 'size-[calc(8*var(--u))] text-[length:calc(4.6*var(--u))]' : 'mb-[calc(1*var(--u))] size-[clamp(1.6rem,calc(5*var(--u)),3rem)] text-[length:clamp(.9rem,calc(3*var(--u)),1.8rem)]'}`} aria-hidden="true">{k + 1}</span>
                    <span
                      className="min-w-0 leading-tight break-words"
                      style={{ fontSize: vertical ? `clamp(.95rem, calc(${largo > 40 ? 4.2 : largo > 22 ? 4.8 : largo > 10 ? 6 : 7.5} * var(--u)), 2.4rem)` : `clamp(1rem, calc(${(nOp > 3 ? 4.4 : nOp > 2 ? 5.6 : 7) * (largo > 40 ? 0.55 : largo > 24 ? 0.7 : largo > 12 ? 0.85 : 1)} * var(--u)), 4rem)` }}
                    >
                      {o}
                    </span>
                    {lista && <span className={`absolute rounded-full bg-[#fde047] px-[calc(2*var(--u))] py-[calc(0.6*var(--u))] text-[length:clamp(.7rem,calc(2.8*var(--u)),1.5rem)] text-[#1e293b] ${vertical ? 'top-[calc(-1.2*var(--u))] right-[calc(3*var(--u))]' : 'bottom-[5%]'}`}>¡Cierra la mano!</span>}
                    {descartada && <span className="absolute inset-0 flex items-center justify-center text-[length:clamp(2rem,calc(9*var(--u)),5rem)] text-[#fecaca]" aria-hidden="true">✖</span>}
                    {/* anillo de espera: se llena mientras mantienes la mano abierta sobre la respuesta */}
                    <span
                      ref={(el) => { if (el) nodos.current[k] = el; else delete nodos.current[k]; }}
                      className="pointer-events-none absolute inset-0 rounded-[calc(2.4*var(--u))]"
                      style={{ '--prog': '0deg', background: 'conic-gradient(rgba(253,224,71,.45) var(--prog), transparent 0)', opacity: activa ? 1 : 0 }}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
              {!vertical && manoEnPantalla}
            </div>
            {vertical && manoEnPantalla}

            {/* estado: una línea corta dentro de la escena (en vertical); fuera de ella en pantallas anchas */}
            {vertical && (
              <p
                role="status"
                aria-live="assertive"
                className={`absolute inset-x-[3%] bottom-[1.2%] z-20 flex h-[6.5%] items-center justify-center rounded-full px-[calc(3*var(--u))] text-center text-[length:clamp(.7rem,calc(3.3*var(--u)),1rem)] leading-tight font-extrabold text-[#ffffff] ${
                  tipoEstado === 'ok' ? 'bg-[#047857]/90' : tipoEstado === 'mal' ? 'bg-[#be123c]/90' : 'bg-[#0f172a]/75'
                }`}
              >
                <span className="line-clamp-2">{estadoTexto}</span>
              </p>
            )}

            {!vertical && camaraViva && !manoVisible && (
              <div className="absolute inset-x-[3%] top-[3%] z-20 rounded-2xl bg-[#0f172a]/80 p-[calc(1.5*var(--u))] text-center text-[length:clamp(.8rem,calc(2.6*var(--u)),1.4rem)] font-extrabold text-[#ffffff]" role="status">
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

      {!vertical && (
        <p role="status" aria-live="assertive" className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}>
          {aviso?.texto || ayuda}
        </p>
      )}
      <p className="sr-only">{instruccion}</p>

      <style>{ESTILOS_TEMA}</style>
      <style>{`
        @keyframes esc-resbala { 0% { transform: translate(-50%, 50%) rotate(0) } 25% { transform: translate(-50%, 50%) rotate(-18deg) } 55% { transform: translate(-50%, 50%) rotate(14deg) } 100% { transform: translate(-50%, 50%) rotate(0) } }
        .esc-resbala { animation: esc-resbala .5s ease-in-out }
        @media (prefers-reduced-motion: reduce) { .esc-resbala { animation: none } }
      `}</style>
    </div>
  );
}

export default function EscaladaConocimiento({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  if (!rondasDe(actividad).length) {
    return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas completas configuradas.</p>;
  }
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Escalada del conocimiento"
      instruccion={actividad.instruccion || 'Sube a la cima respondiendo bien cada pregunta.'}
      icono={Mountain}
      color={COLOR}
      reglas={['3 vidas', 'Mano abierta + puño = elegir', 'Racha = combo']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} {...p} />}
    </ModoCamara>
  );
}
