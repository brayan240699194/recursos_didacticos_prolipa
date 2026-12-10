import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, DoorClosed, Flame } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, Marcador } from '../games/comun.jsx';
import ModoCamara, { BotonCambiarModo, Escenario } from './Escenario.jsx';
import { aciertosNetos, puntosAcierto, rapidezDe } from '../../dominio/camara/puntuacion.js';
import { ESCENA, NIVELES, VIDAS_ROBOT, casillaEn, configDe, debeAvanzar, generarPartida, pasoDireccion, progresoEspera, siguientePaso } from '../../dominio/juegos/robotLaberintoLogica.js';

// Dirige al robot
// Guía al robot con la punta del índice (o con el dedo / mouse) por el laberinto. Cada puerta pide responder
// una pregunta u operación: apunta a la respuesta y mantén el dedo un momento (o junta pulgar e índice).
//
// { tipo: "camara-robot", titulo, instruccion?, nivel?: "facil"|"medio"|"dificil", puertas?: 2..6,
//   preguntas?: [{ pregunta, opciones: [2–4], correcta, explicacion? }], operaciones?: "ninguna"|"suma"|"resta"|"multiplicacion"|"mixto" }
//
// Vidas: 3. Una respuesta equivocada quita una vida y tacha esa opción. Con 0 vidas termina la partida.
// aciertos = puertas abiertas − errores (nunca negativo); total = número de puertas.
// Sin cámara: se arrastra el dedo o el mouse; también sirven las flechas del teclado y las teclas 1 a 4.
// En celular en vertical la escena es 4:5, el laberinto se gira (más filas que columnas) y las respuestas van en una columna grande.

const COLOR = '#2563eb';
const ESPERA_RESPUESTA_MS = 900; // tiempo apuntando a una respuesta para elegirla
const SEG_REFERENCIA = 10;
/** ¿Celular en vertical? Se decide al empezar la partida (girar el equipo a medias no cambia el tablero). */
const esCelularVertical = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches);

/** Zona (0-1 de la escena) de cada respuesta: 2×2 abajo en horizontal; en vertical, la pregunta arriba y las respuestas en una columna debajo. */
const preguntaVertical = (cantidad) => ({ x: 0.05, y: 0.03, w: 0.9, h: cantidad > 3 ? 0.23 : 0.3 });
/** Tamaño de la letra de la pregunta en vertical según su largo (en `cqw`: crece y baja con el tablero). */
const letraPregunta = (texto) => (texto.length > 110 ? 'clamp(.72rem, 4.2cqw, 1rem)' : texto.length > 70 ? 'clamp(.85rem, 5cqw, 1.2rem)' : 'clamp(1.05rem, 6.4cqw, 1.6rem)');
function zonaOpcion(i, vertical, cantidad) {
  if (!vertical) return { x: 0.05 + (i % 2) * 0.46, y: 0.44 + Math.floor(i / 2) * 0.27, w: 0.44, h: 0.23 };
  const sep = 0.02;
  const pv = preguntaVertical(cantidad);
  const y0 = pv.y + pv.h + 0.03;
  const alto = Math.min(0.2, (1 - 0.03 - y0 - (cantidad - 1) * sep) / cantidad);
  return { x: 0.05, y: y0 + i * (alto + sep), w: 0.9, h: alto };
}

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const cfg = useMemo(() => configDe(actividad), [actividad]);
  const [vertical] = useState(esCelularVertical);
  const W = vertical ? 320 : 400;
  const H = vertical ? 400 : 300;
  const escena = vertical ? ESCENA.vertical : ESCENA.horizontal;
  const partida = useMemo(() => generarPartida(cfg, Math.random, vertical), [cfg, vertical]);
  const { lab, puertas, preguntas } = partida;
  const n = puertas.length;
  const cs = Math.min(W / lab.cols, H / lab.filas);
  const ox = (W - cs * lab.cols) / 2;
  const oy = (H - cs * lab.filas) / 2;
  const centro = (i) => ({ x: ox + ((i % lab.cols) + 0.5) * cs, y: oy + (Math.floor(i / lab.cols) + 0.5) * cs });

  const [fase, setFase] = useState('juego');
  const [rob, setRob] = useState(lab.inicio);
  const [abiertas, setAbiertas] = useState([]);
  const [puerta, setPuerta] = useState(null); // índice de la puerta que pregunta
  const [tachadas, setTachadas] = useState([]);
  const [hover, setHover] = useState(-1);
  const [objetivo, setObjetivo] = useState(-1); // casilla a la que apunta el dedo (solo se dibuja con cámara)
  const [vidas, setVidas] = useState(VIDAS_ROBOT);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [errores, setErrores] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const cursorRef = useRef(null);
  const camEstado = useRef('inactivo');
  const st = useRef({ rob: lab.inicio, cerradas: new Set(puertas), puerta: null, tachadas: new Set(), vidas: VIDAS_ROBOT, racha: 0, abiertas: 0, errores: 0, tPaso: 0, tPregunta: 0, bloqueo: 0, objetivo: -1, tDestino: 0, hover: -1, desde: 0, pinchAntes: false, fin: false });

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let id;
    const terminar = (ms) => { st.current.fin = true; setTimeout(() => setFase('fin'), ms); };
    const entrar = (i, t) => {
      const s = st.current;
      s.rob = i;
      setRob(i);
      s.tPaso = t;
      if (i === lab.meta) {
        sonar('victoria');
        vibrar([90, 60, 160]);
        setConfeti((x) => x + 1);
        setAviso({ tipo: 'ok', texto: '¡El robot llegó a la meta!' });
        terminar(1000);
      } else if (s.cerradas.has(i)) {
        s.puerta = puertas.indexOf(i);
        s.objetivo = -1;
        setObjetivo(-1);
        s.tPregunta = t;
        s.bloqueo = t + 600;
        s.hover = -1;
        s.tachadas = new Set();
        setTachadas([]);
        setPuerta(s.puerta);
        setHover(-1);
        setAviso(null);
        sonar('click');
        vibrar(40);
      }
    };
    const responder = (i, t) => {
      const s = st.current;
      const pi = s.puerta;
      const q = preguntas[pi];
      if (!q || s.tachadas.has(i) || i >= q.opciones.length) return;
      s.bloqueo = t + 600;
      s.hover = -1;
      setHover(-1);
      if (i === q.correcta) {
        s.racha += 1;
        const ganados = puntosAcierto({ base: 100, rapidez: rapidezDe((t - s.tPregunta) / 1000, SEG_REFERENCIA), racha: s.racha });
        s.cerradas = new Set([...s.cerradas].filter((c) => c !== puertas[pi]));
        s.abiertas += 1;
        s.puerta = null;
        s.tPaso = t;
        s.objetivo = -1; // el dedo debe volver a quedarse firme en un destino antes de que el robot siga
        setObjetivo(-1);
        sonar(s.racha >= 3 ? 'racha' : 'correcto');
        vibrar([90, 60, 160]);
        setAbiertas((a) => [...a, puertas[pi]]);
        setPuerta(null);
        setPuntos((p) => p + ganados);
        setRacha(s.racha);
        setMejorRacha((m) => Math.max(m, s.racha));
        setAviso({ tipo: 'ok', texto: `¡Puerta abierta! +${ganados}${s.racha > 1 ? ` · racha ×${s.racha}` : ''}${q.explicacion ? ` · ${q.explicacion}` : ''}` });
        if (s.racha % 3 === 0) setConfeti((x) => x + 1);
      } else {
        s.racha = 0;
        s.vidas -= 1;
        s.errores += 1;
        s.tachadas = new Set([...s.tachadas, i]);
        sonar('incorrecto');
        vibrar([100, 50, 100]);
        setErrores(s.errores);
        setVidas(s.vidas);
        setRacha(0);
        setTachadas([...s.tachadas]);
        setAviso({ tipo: 'mal', texto: s.vidas > 0 ? `Esa no. ¡Inténtalo otra vez! Te ${s.vidas === 1 ? 'queda 1 vida' : `quedan ${s.vidas} vidas`}.` : '¡Se acabaron las vidas!' });
        if (s.vidas <= 0) terminar(1200);
      }
    };
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const c = cursorRef.current?.current;
      const s = st.current;
      if (!c || s.fin) return;
      if (camara && camEstado.current !== 'activo') { s.tPaso = t; s.tPregunta = t; return; }
      const pinza = c.visible && c.pinch;
      const px = pinza ? c.x : (c.sx ?? c.x);
      const py = pinza ? c.y : (c.sy ?? c.y);
      if (s.puerta == null) {
        c.dwell = 0;
        if (!c.visible) {
          if (s.objetivo !== -1) { s.objetivo = -1; setObjetivo(-1); }
        } else {
          const destino = casillaEn(lab, px, py, escena);
          if (destino !== s.objetivo) { s.objetivo = destino; s.tDestino = t; setObjetivo(destino); }
          if (destino !== s.rob) {
            const va = debeAvanzar({ camara, t, tPaso: s.tPaso, tDestino: s.tDestino });
            if (camara) c.dwell = progresoEspera(t, s.tDestino) >= 1 ? 0 : progresoEspera(t, s.tDestino);
            if (va) {
              const siguiente = siguientePaso(lab, s.rob, destino, s.cerradas);
              if (siguiente !== s.rob) entrar(siguiente, t);
            }
          }
        }
      } else if (t >= s.bloqueo) {
        const q = preguntas[s.puerta];
        let h = -1;
        if (c.visible) {
          q.opciones.forEach((_, i) => {
            const z = zonaOpcion(i, vertical, q.opciones.length);
            if (!s.tachadas.has(i) && px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) h = i;
          });
        }
        if (h !== s.hover) { s.hover = h; s.desde = t; setHover(h); }
        const espera = h >= 0 ? Math.min(1, (t - s.desde) / ESPERA_RESPUESTA_MS) : 0;
        c.dwell = camara ? espera : 0;
        if (h >= 0 && ((pinza && !s.pinchAntes) || (camara && espera >= 1))) responder(h, t);
      }
      s.pinchAntes = pinza;
    };
    const alTeclado = (e) => {
      const s = st.current;
      if (s.fin || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = performance.now();
      const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
      if (dir) {
        e.preventDefault();
        if (s.puerta == null) { const j = pasoDireccion(lab, s.rob, dir[0], dir[1], new Set()); if (j !== s.rob) entrar(j, t); }
      } else if (/^[1-4]$/.test(e.key) && s.puerta != null) {
        e.preventDefault();
        responder(Number(e.key) - 1, t);
      }
    };
    window.addEventListener('keydown', alTeclado);
    id = requestAnimationFrame(bucle);
    return () => { cancelAnimationFrame(id); window.removeEventListener('keydown', alTeclado); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  if (!preguntas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas ni operaciones configuradas.</p>;

  const abiertasN = abiertas.length;
  if (fase === 'fin') {
    const llegó = st.current.rob === lab.meta;
    const aciertos = aciertosNetos(abiertasN, errores);
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : llegó ? (errores === 0 ? '¡Llegaste a la meta sin errores!' : `¡Llegaste a la meta! ${errores === 1 ? '1 error' : `${errores} errores`}.`) : '¡Buen intento!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { puntos, mejorRacha, errores, puertas: abiertasN, vidas, nivel: cfg.nivel, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const instruccion = actividad.instruccion || 'Guía al robot hasta la meta y abre las puertas respondiendo.';
  const q = puerta != null ? preguntas[puerta] : null;
  const muros = [];
  for (let i = 0; i < lab.cols * lab.filas; i++) {
    const x = i % lab.cols;
    const y = Math.floor(i / lab.cols);
    const px = ox + x * cs;
    const py = oy + y * cs;
    if (x < lab.cols - 1 && !lab.pasos[i].includes(i + 1)) muros.push(`M${px + cs} ${py}V${py + cs}`);
    if (y < lab.filas - 1 && !lab.pasos[i].includes(i + lab.cols)) muros.push(`M${px} ${py + cs}H${px + cs}`);
  }
  const r = centro(rob);

  return (
    <div className="tarjeta overflow-hidden">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`${abiertasN}/${n}`} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-blue-100 text-blue-800" aria-label={`${abiertasN} de ${n} puertas abiertas`}>
          <DoorClosed className="size-4" aria-hidden="true" /> {abiertasN} de {n} puertas
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        {vertical && q && <BotonEscuchar texto={q.pregunta} etiqueta="Escuchar la pregunta" />}
        <span className="flex-1" />
        <BotonCambiarModo onConfirmar={volver} />
      </div>

      {/* En celular vertical la pregunta ya se ve dentro del tablero: no se repite arriba (el tablero queda más grande). */}
      {!(vertical && q) && (
        <div className="mb-3 flex items-center gap-2">
          <BotonEscuchar texto={q ? q.pregunta : instruccion} etiqueta={q ? 'Escuchar la pregunta' : 'Escuchar instrucciones'} />
          <h2 className="flex-1 text-lg leading-snug font-black sm:text-xl">{q ? q.pregunta : instruccion}</h2>
        </div>
      )}

      <Escenario camara={camara} onSinCamara={pasarATocar} onEstado={(e) => (camEstado.current = e)} vertical={vertical} claseEscena={`escenario ${vertical ? '[--ratio:0.8]' : '[--ratio:1.333]'} [--max:42rem] [--reservado:21rem]`}>
        {(c) => {
          cursorRef.current = c;
          return (
            <>
              <svg viewBox={`0 0 ${W} ${H}`} className="pointer-events-none absolute inset-0 size-full" role="img" aria-label={`Laberinto de ${lab.cols} por ${lab.filas}. El robot está en la columna ${(rob % lab.cols) + 1}, fila ${Math.floor(rob / lab.cols) + 1}.`}>
                <rect x={ox} y={oy} width={cs * lab.cols} height={cs * lab.filas} rx="6" fill="rgba(255,255,255,.82)" />
                <path d={muros.join('')} stroke="#334155" strokeWidth={Math.max(3, cs / 12)} strokeLinecap="round" fill="none" />
                <rect x={ox} y={oy} width={cs * lab.cols} height={cs * lab.filas} rx="6" fill="none" stroke="#334155" strokeWidth={Math.max(4, cs / 9)} />
                {camara && objetivo >= 0 && objetivo !== rob && (
                  <rect x={ox + (objetivo % lab.cols) * cs + 2} y={oy + Math.floor(objetivo / lab.cols) * cs + 2} width={cs - 4} height={cs - 4} rx="6" fill="rgba(37,99,235,.18)" stroke="#2563eb" strokeWidth="2.5" strokeDasharray="6 4" />
                )}
                {puertas.map((p) => {
                  const ctr = centro(p);
                  const abierta = abiertas.includes(p);
                  return <text key={p} x={ctr.x} y={ctr.y} fontSize={cs * 0.6} textAnchor="middle" dominantBaseline="central" opacity={abierta ? 0.35 : 1}>{abierta ? '✅' : '🚪'}</text>;
                })}
                <text x={centro(lab.meta).x} y={centro(lab.meta).y} fontSize={cs * 0.62} textAnchor="middle" dominantBaseline="central">🏁</text>
                <g style={{ transform: `translate(${r.x}px, ${r.y}px)`, transition: 'transform .14s linear' }}>
                  <text fontSize={cs * 0.66} textAnchor="middle" dominantBaseline="central">🤖</text>
                </g>
              </svg>

              {q && (
                <div className="absolute inset-0 z-20 rounded-3xl bg-[#0f172a]/72">
                  {vertical ? (
                    <p
                      className="absolute flex items-center justify-center text-center leading-tight font-black text-[#ffffff]"
                      style={{ left: `${preguntaVertical(q.opciones.length).x * 100}%`, top: `${preguntaVertical(q.opciones.length).y * 100}%`, width: `${preguntaVertical(q.opciones.length).w * 100}%`, height: `${preguntaVertical(q.opciones.length).h * 100}%`, fontSize: letraPregunta(q.pregunta) }}
                    >
                      {q.pregunta}
                    </p>
                  ) : (
                    <p className="absolute inset-x-[4%] top-[4%] flex h-[34%] items-center justify-center text-center leading-tight font-black text-[#ffffff]" style={{ fontSize: 'clamp(.62rem, 5.2cqw, 1.875rem)' }}>{q.pregunta}</p>
                  )}
                  {q.opciones.map((o, i) => {
                    const z = zonaOpcion(i, vertical, q.opciones.length);
                    const tachada = tachadas.includes(i);
                    return (
                      <div
                        key={i}
                        className={`pointer-events-none absolute flex items-center justify-center gap-1 rounded-2xl border-4 px-2 text-center leading-tight font-black text-[#1e293b] ${tachada ? 'border-[#fca5a5] bg-[#fee2e2] line-through opacity-60' : hover === i ? 'scale-105 border-[#10b981] bg-[#ecfdf5] shadow-xl' : 'border-[#cbd5e1] bg-[#ffffff]'}`}
                        style={{ left: `${z.x * 100}%`, top: `${z.y * 100}%`, width: `${z.w * 100}%`, height: `${z.h * 100}%`, transition: 'transform .12s', fontSize: vertical ? (q.opciones.length > 3 ? 'clamp(.82rem, 4.8cqw, 1.15rem)' : 'clamp(.9rem, 5.4cqw, 1.3rem)') : 'clamp(.6rem, 3.6cqw, 1.5rem)' }}
                      >
                        <span className={`shrink-0 rounded-full bg-[#e2e8f0] px-1.5 ${vertical ? 'text-xs' : 'text-xs sm:text-sm'}`}>{i + 1}</span>
                        <span>{o}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          );
        }}
      </Escenario>

      <p role="status" aria-live="assertive" className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}>
        {aviso?.texto || (q ? (camara ? 'Apunta a la respuesta y mantén el dedo, o junta pulgar e índice.' : 'Toca la respuesta (o usa las teclas 1 a 4).') : camara ? 'Apunta con el índice a la casilla a donde quieres ir y mantenlo un momento. El robot no atraviesa paredes.' : 'Arrastra el dedo (o usa las flechas) para guiar al robot hasta 🏁.')}
      </p>
      <p className="sr-only">Nivel {NIVELES[cfg.nivel]}. Puertas abiertas: {abiertasN} de {n}.</p>
    </div>
  );
}

export default function RobotLaberinto({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Dirige al robot"
      instruccion={actividad.instruccion || 'Guía al robot hasta la meta y abre las puertas respondiendo.'}
      icono={Bot}
      color={COLOR}
      reglas={['3 vidas', 'Cada puerta, una pregunta', 'Responde apuntando']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
