import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart, Lightbulb, Mic, MicOff, Zap } from 'lucide-react';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { useSpeechRecognition } from '../../ui/hooks/useSpeechRecognition.js';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import {
  NOMBRE_ORDEN, ORDENES_MAX, PERSONAJES, VIDAS_VOZ, aplicarOrden, armarPartida, configVoz, ordenesDe, puntosLaberinto, siguienteOrden,
} from '../../dominio/juegos/vozLaberintoLogica.js';

// Laberinto de voz: el estudiante guía a un personaje DICIÉNDOLE «izquierda», «derecha», «arriba» o «abajo» (las palabras
// que ve en los botones; no se entiende nada más). Son desde la vista del jugador: «izquierda» mueve al personaje a la
// izquierda de la pantalla, sin importar hacia dónde mire.
// { tipo: "voz-laberinto", titulo, instruccion?, nivel?: "facil" | "medio" | "dificil", laberintos?: 1 a 3, personaje?: "raton" | "gato" | "perro" | "conejo" }
// Sin micrófono (o si el navegador no entiende voz) se juega con los botones o las flechas del teclado.
// Pantalla completa como «Dispara la respuesta»: en celular vertical todo va dentro de la escena; en pantallas anchas
// el marcador y los controles van en la columna de la izquierda.

const COLOR = '#0f766e';
const U = 10; // lado de una casilla en el dibujo
const PASO_MS = 340; // pausa entre órdenes encadenadas («arriba izquierda abajo»)
const PAUSA_META_MS = 1800;
const PAUSA_FALLO_MS = 1900;
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';

const BOTONES = [
  { orden: 'izquierda', Icono: ArrowLeft, tecla: 'ArrowLeft' },
  { orden: 'arriba', Icono: ArrowUp, tecla: 'ArrowUp' },
  { orden: 'abajo', Icono: ArrowDown, tecla: 'ArrowDown' },
  { orden: 'derecha', Icono: ArrowRight, tecla: 'ArrowRight' },
];

const ESTILOS = `
  .vl-respira { transform-box: fill-box; transform-origin: 50% 100%; animation: vl-respira 1.8s ease-in-out infinite }
  @keyframes vl-respira { 0%, 100% { transform: scale(1, 1) } 50% { transform: scale(1.04, .96) } }
  .vl-camina { transform-box: fill-box; transform-origin: 50% 100%; animation: vl-camina .34s ease-in-out }
  @keyframes vl-camina { 0%, 100% { transform: translateY(0) rotate(0) } 25% { transform: translateY(-1.6px) rotate(-8deg) } 50% { transform: translateY(0) scale(1.08, .92) } 75% { transform: translateY(-1.6px) rotate(8deg) } }
  .vl-golpe { animation: vl-golpe .38s ease-in-out }
  @keyframes vl-golpe { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-1.6px) } 40% { transform: translateX(1.6px) } 60% { transform: translateX(-1.1px) } 80% { transform: translateX(1.1px) } }
  .vl-baila { transform-box: fill-box; transform-origin: 50% 100%; animation: vl-baila .6s ease-in-out infinite }
  @keyframes vl-baila { 0%, 100% { transform: translateY(0) rotate(-12deg) } 50% { transform: translateY(-3px) rotate(12deg) scale(1.15) } }
  .vl-meta { transform-box: fill-box; transform-origin: 50% 50%; animation: vl-latido 1.6s ease-in-out infinite }
  @keyframes vl-latido { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.14) } }
  .vl-escucha { animation: vl-pulso 1.3s ease-in-out infinite }
  @keyframes vl-pulso { 0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, .55) } 50% { box-shadow: 0 0 0 .9rem rgba(220, 38, 38, 0) } }
  @media (prefers-reduced-motion: reduce) { .vl-respira, .vl-camina, .vl-golpe, .vl-baila, .vl-meta, .vl-escucha { animation: none } }
`;

/** Trazo de todas las paredes de un laberinto (un solo `path`). */
function trazoParedes(lab) {
  const partes = [];
  for (let y = 0; y < lab.filas; y++) {
    for (let x = 0; x < lab.cols; x++) {
      const i = y * lab.cols + x;
      const x0 = x * U;
      const y0 = y * U;
      if (y === 0) partes.push(`M${x0} ${y0}h${U}`);
      if (x === 0) partes.push(`M${x0} ${y0}v${U}`);
      if (x === lab.cols - 1 || !lab.pasos[i].includes(i + 1)) partes.push(`M${x0 + U} ${y0}v${U}`);
      if (y === lab.filas - 1 || !lab.pasos[i].includes(i + lab.cols)) partes.push(`M${x0} ${y0 + U}h${U}`);
    }
  }
  return partes.join('');
}

function Juego({ actividad, onComplete, onRepetir }) {
  const personaje = PERSONAJES[configVoz(actividad).personaje];
  // Se decide al empezar (como «Dispara la respuesta»): girar el teléfono a mitad de partida no cambia el diseño.
  const [vertical] = useState(() => typeof matchMedia === 'function' && matchMedia(MQ_VERTICAL).matches);
  const partida = useMemo(() => armarPartida(actividad, Math.random, vertical), [actividad, vertical]);
  const n = partida.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [estado, setEstado] = useState({ i: partida[0].lab.inicio, dir: partida[0].dir });
  const [visitadas, setVisitadas] = useState(() => new Set([partida[0].lab.inicio]));
  const [choques, setChoques] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [logrados, setLogrados] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [pista, setPista] = useState(null);
  const [accion, setAccion] = useState({ tipo: 'quieto', n: 0 }); // animación del personaje: camina | golpe | baila
  const [confeti, setConfeti] = useState(0);

  const st = useRef({ idx: 0, estado: { i: partida[0].lab.inicio, dir: partida[0].dir }, choques: 0, ordenes: 0, cola: [], procesando: false, cerrado: false, fin: false, puntos: 0, logrados: 0, totalChoques: 0, totalOrdenes: 0, usoVoz: false });
  const temporizadores = useRef([]);
  const agendar = (fn, ms) => temporizadores.current.push(setTimeout(fn, ms));
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);

  const voz = useSpeechRecognition({ lang: 'es-EC', continuous: true });
  const procesado = useRef(0); // cuánto del texto ya terminado se convirtió en órdenes
  const adelantadas = useRef(0); // órdenes de la frase en curso que ya se ejecutaron sin esperar a que terminara
  const mirar = useRef(1); // el emoji mira a la izquierda: 1 = tal cual, −1 = volteado hacia la derecha
  if (estado.dir === 1) mirar.current = -1;
  else if (estado.dir === 3) mirar.current = 1;

  const { lab } = partida[idx];
  const paredes = useMemo(() => trazoParedes(lab), [lab]);

  const siguiente = () => {
    const s = st.current;
    if (s.idx + 1 >= n) {
      s.fin = true;
      setFase('fin');
      return;
    }
    s.idx += 1;
    const p = partida[s.idx];
    s.estado = { i: p.lab.inicio, dir: p.dir };
    s.choques = 0;
    s.ordenes = 0;
    s.cola = [];
    s.cerrado = false;
    setIdx(s.idx);
    setEstado(s.estado);
    setVisitadas(new Set([p.lab.inicio]));
    setChoques(0);
    setPista(null);
    setAviso(null);
    setAccion((a) => ({ tipo: 'quieto', n: a.n + 1 }));
  };

  // Ejecuta las órdenes de la cola de una en una, con una pausa corta para ver al personaje moverse.
  const procesar = () => {
    const s = st.current;
    if (s.procesando) return;
    const paso = () => {
      const orden = s.cola.shift();
      if (!orden || s.cerrado || s.fin) {
        s.procesando = false;
        return;
      }
      s.procesando = true;
      const { lab: laberinto, optimo } = partida[s.idx];
      const r = aplicarOrden(laberinto, s.estado, orden);
      s.estado = r.estado;
      s.ordenes += 1;
      s.totalOrdenes += 1;
      setEstado(r.estado);
      setPista(null);
      if (r.resultado === 'pared') {
        s.choques += 1;
        s.totalChoques += 1;
        setChoques(s.choques);
        setAccion((a) => ({ tipo: 'golpe', n: a.n + 1 }));
        sonar('choque');
        vibrar([80, 40, 80]);
        if (s.choques >= VIDAS_VOZ) {
          s.cerrado = true;
          s.cola = [];
          s.procesando = false;
          setAviso({ tipo: 'mal', texto: '¡Muchos choques! Probemos otro laberinto.' });
          agendar(siguiente, PAUSA_FALLO_MS);
          return;
        }
        setAviso({ tipo: 'mal', texto: `¡Auch, una pared! Te ${VIDAS_VOZ - s.choques === 1 ? 'queda 1 vida' : `quedan ${VIDAS_VOZ - s.choques} vidas`}.` });
      } else {
        setVisitadas((v) => new Set(v).add(r.estado.i));
        setAviso(null);
        if (r.resultado === 'meta') {
          const ganados = puntosLaberinto({ ordenes: s.ordenes, optimo, choques: s.choques });
          s.cerrado = true;
          s.cola = [];
          s.procesando = false;
          s.puntos += ganados;
          s.logrados += 1;
          setPuntos(s.puntos);
          setLogrados(s.logrados);
          setConfeti((x) => x + 1);
          setAccion((a) => ({ tipo: 'baila', n: a.n + 1 }));
          sonar('victoria');
          vibrar([90, 60, 160]);
          setAviso({ tipo: 'ok', texto: `¡Lo lograste! +${ganados}` });
          agendar(siguiente, PAUSA_META_MS);
          return;
        }
        setAccion((a) => ({ tipo: 'camina', n: a.n + 1 }));
        sonar('paso');
      }
      agendar(paso, PASO_MS);
    };
    paso();
  };

  const encolar = (ordenes) => {
    const s = st.current;
    if (!ordenes.length || s.cerrado || s.fin) return;
    s.cola.push(...ordenes);
    if (s.cola.length > ORDENES_MAX) s.cola.length = ORDENES_MAX;
    procesar();
  };

  // La voz: el personaje reacciona MIENTRAS se habla (con el texto provisional) y no espera a que termine la frase.
  // Al terminar la frase solo se agregan las órdenes que faltaban.
  useEffect(() => {
    const s = st.current;
    const final = voz.textoFinal;
    if (final.length < procesado.current) procesado.current = 0;
    const nuevoFinal = final.slice(procesado.current).trim();
    procesado.current = final.length;
    if (nuevoFinal) {
      s.usoVoz = true;
      const ordenes = ordenesDe(nuevoFinal);
      const faltan = ordenes.slice(adelantadas.current);
      adelantadas.current = 0;
      if (faltan.length) {
        sonar('click');
        encolar(faltan);
      } else if (!ordenes.length) {
        setAviso({ tipo: 'info', texto: `Escuché «${nuevoFinal}». Di solo: izquierda, derecha, arriba o abajo.` });
      }
    }
    const parcial = voz.textoParcial;
    if (parcial) {
      s.usoVoz = true;
      const ordenes = ordenesDe(parcial);
      if (ordenes.length > adelantadas.current) {
        sonar('click');
        encolar(ordenes.slice(adelantadas.current));
        adelantadas.current = ordenes.length;
      }
    } else {
      adelantadas.current = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voz.textoFinal, voz.textoParcial]);

  // Empieza a escuchar al abrir el juego y deja de hacerlo al salir.
  useEffect(() => {
    if (voz.soportado) {
      procesado.current = 0;
      voz.iniciar();
    }
    return () => voz.detener();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (fase === 'fin') voz.detener();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  const alternarMicrofono = () => {
    if (voz.escuchando) {
      voz.detener();
    } else {
      procesado.current = 0;
      adelantadas.current = 0;
      voz.iniciar();
    }
  };

  // Teclado: las cuatro flechas.
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const alTeclar = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const b = BOTONES.find((x) => x.tecla === e.key);
      if (!b) return;
      e.preventDefault();
      encolar([b.orden]);
    };
    window.addEventListener('keydown', alTeclar);
    return () => window.removeEventListener('keydown', alTeclar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  const pedirPista = () => {
    const o = siguienteOrden(lab, st.current.estado);
    if (!o) return;
    setPista(o);
    setAviso({ tipo: 'info', texto: `Pista: di «${NOMBRE_ORDEN[o].toLowerCase()}».` });
  };

  if (fase === 'fin') {
    const s = st.current;
    return (
      <FinJuego
        aciertos={logrados}
        total={n}
        puntos={puntos}
        mensaje={logrados === n ? (s.totalChoques === 0 ? '¡Sin un solo choque!' : `¡${personaje.nombre} encontró ${personaje.busca} siempre!`) : logrados > 0 ? '¡Muy bien!' : '¡Buen intento!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos: logrados, total: n, detalle: { puntos, choques: s.totalChoques, ordenes: s.totalOrdenes, modo: s.usoVoz ? 'voz' : 'botones' } })}
      />
    );
  }

  const x = estado.i % lab.cols;
  const y = Math.floor(estado.i / lab.cols);
  const metaX = lab.meta % lab.cols;
  const metaY = Math.floor(lab.meta / lab.cols);
  const ayuda = voz.soportado
    ? voz.escuchando ? 'Di una de las palabras de abajo.' : 'Toca el micrófono para hablar, o toca una palabra.'
    : 'Tu navegador no entiende la voz: toca las palabras (o usa las flechas).';
  const estadoTexto = aviso?.texto || ayuda;
  const vidas = Math.max(0, VIDAS_VOZ - choques);

  // Micrófono, palabras y pista: dentro de la escena en celular vertical; en la columna izquierda en pantallas anchas.
  const controles = (
    <div className={vertical ? 'relative z-10 flex flex-col gap-2 px-1 pb-1' : 'mt-3'}>
      <p role="status" aria-live="polite" className={`flex min-h-11 items-center justify-center rounded-2xl px-3 text-center text-sm leading-tight font-extrabold ${vertical ? (aviso?.tipo === 'ok' ? 'bg-[#047857]/90 text-[#ffffff]' : aviso?.tipo === 'mal' ? 'bg-[#be123c]/90 text-[#ffffff]' : 'bg-[#0f172a]/75 text-[#ffffff]') : aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}>
        <span className="line-clamp-2">{estadoTexto}</span>
      </p>

      <div className="flex items-center justify-center gap-3">
        {voz.soportado && (
          <>
            <button
              type="button"
              onClick={alternarMicrofono}
              aria-pressed={voz.escuchando}
              aria-label={voz.escuchando ? 'Silenciar el micrófono' : 'Activar el micrófono'}
              className={`flex size-14 shrink-0 items-center justify-center rounded-full text-[#ffffff] shadow-lg transition-transform active:scale-95 ${voz.escuchando ? 'vl-escucha bg-[#dc2626]' : 'bg-[#475569]'}`}
            >
              {voz.escuchando ? <Mic className="size-7" aria-hidden="true" /> : <MicOff className="size-7" aria-hidden="true" />}
            </button>
            <p className={`min-w-0 flex-1 truncate text-sm font-bold ${vertical ? 'text-[#0f172a]' : 'text-suave'}`} aria-live="off">
              {voz.error ? voz.error.mensaje : voz.textoParcial ? `«${voz.textoParcial}»` : voz.escuchando ? 'Escuchando…' : 'Micrófono apagado'}
            </p>
          </>
        )}
        <button type="button" onClick={pedirPista} className="chip min-h-11 shrink-0 bg-amber-100 text-amber-900 hover:bg-amber-200">
          <Lightbulb className="size-4" aria-hidden="true" /> Pista
        </button>
      </div>

      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Palabras para guiar al personaje">
        {BOTONES.map(({ orden, Icono }) => (
          <button
            key={orden}
            type="button"
            onClick={() => encolar([orden])}
            className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-[0.95rem] font-black text-[#ffffff] shadow-md transition-transform active:scale-95 ${pista === orden ? 'ring-4 ring-[#fde047] ring-offset-2' : ''}`}
            style={{ background: COLOR }}
          >
            <Icono className="size-6" aria-hidden="true" />
            {NOMBRE_ORDEN[orden]}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className={`tarjeta overflow-hidden ${vertical ? 'p-1.5!' : ''}`}>
      <Confetti key={confeti} activo={confeti > 0} />
      {!vertical && (
        <>
          <Marcador puntos={puntos} vidas={vidas} maxVidas={VIDAS_VOZ} progreso={`${idx + 1}/${n}`} />
          {controles}
        </>
      )}

      <div className="esc-camara">
        <div className="esc-area">
          <div
            className={`escenario ${vertical ? 'esc-vertical' : '[--ratio:1.333] [--max:48rem] [--reservado:21rem] aspect-[4/3]'} relative mx-auto flex w-full touch-none flex-col overflow-hidden rounded-3xl bg-gradient-to-b from-lime-200 via-emerald-100 to-emerald-200 select-none`}
            style={vertical ? { width: '100cqw', height: '100cqh', aspectRatio: 'auto' } : undefined}
          >
            {/* marcador dentro de la escena (celular vertical): sin texto fuera del juego */}
            {vertical && (
              <div className="relative z-10 flex shrink-0 items-center gap-2 px-2 pt-2 text-[#ffffff]">
                <span className="flex items-center gap-1 rounded-full bg-[#0f172a]/70 px-3 py-1 text-sm font-extrabold tabular-nums" aria-label={`${puntos} puntos`}>
                  <Zap className="size-4" aria-hidden="true" /> {puntos}
                </span>
                <span className="flex items-center gap-0.5 rounded-full bg-[#0f172a]/70 px-2 py-1" aria-label={`${vidas} vidas`}>
                  {Array.from({ length: VIDAS_VOZ }, (_, k) => (
                    <Heart key={k} className={`size-4 ${k < vidas ? 'fill-rose-500 text-rose-500' : 'fill-slate-500 text-slate-500'}`} aria-hidden="true" />
                  ))}
                </span>
                <span className="flex-1" />
                <span className="rounded-full bg-[#0f172a]/70 px-3 py-1 text-sm font-extrabold tabular-nums" aria-label={`Laberinto ${idx + 1} de ${n}`}>
                  {idx + 1}/{n}
                </span>
              </div>
            )}

            {/* el laberinto: llena todo el espacio que sobra */}
            <div className="relative min-h-0 flex-1 p-1.5">
              <svg
                viewBox={`-1 -1 ${lab.cols * U + 2} ${lab.filas * U + 2}`}
                className="block size-full"
                role="img"
                aria-label={`Laberinto de ${lab.cols} por ${lab.filas} casillas. ${personaje.nombre} está en la columna ${x + 1}, fila ${y + 1}; ${personaje.busca} está en la columna ${metaX + 1}, fila ${metaY + 1}.`}
              >
                <rect x="-0.6" y="-0.6" width={lab.cols * U + 1.2} height={lab.filas * U + 1.2} rx="1.6" fill="#fefce8" stroke="#166534" strokeWidth=".5" />
                {[...visitadas].map((i) => (
                  <rect key={i} x={(i % lab.cols) * U} y={Math.floor(i / lab.cols) * U} width={U} height={U} fill="#bbf7d0" opacity=".85" />
                ))}
                <g className="vl-meta">
                  <text x={metaX * U + U / 2} y={metaY * U + U / 2} fontSize="6.8" textAnchor="middle" dominantBaseline="central">{personaje.meta}</text>
                </g>
                <path d={paredes} fill="none" stroke="#166534" strokeWidth="1.15" strokeLinecap="round" />

                {/* el personaje: camina, se golpea y baila; mira hacia el lado al que se movió */}
                <g style={{ transform: `translate(${(x + 0.5) * U}px, ${(y + 0.5) * U}px)`, transition: 'transform .32s ease-in-out' }}>
                  <g className="vl-respira">
                    <g style={{ transform: `scaleX(${mirar.current})` }}>
                      <g key={accion.n} className={accion.tipo === 'camina' ? 'vl-camina' : accion.tipo === 'golpe' ? 'vl-golpe' : accion.tipo === 'baila' ? 'vl-baila' : ''}>
                        <text fontSize="6.2" textAnchor="middle" dominantBaseline="central" y=".3">{personaje.emoji}</text>
                      </g>
                    </g>
                  </g>
                </g>
              </svg>
            </div>

            {vertical && controles}
          </div>
        </div>
      </div>
      <style>{ESTILOS}</style>
    </div>
  );
}

export default function VozLaberinto({ actividad, onComplete }) {
  const [jugando, setJugando] = useState(false);
  const [partida, setPartida] = useState(0);
  const personaje = PERSONAJES[configVoz(actividad).personaje];
  if (!jugando) {
    return (
      <InicioJuego
        icono={Mic}
        titulo="Laberinto de voz"
        instruccion={actividad.instruccion || `Guía a ${personaje.nombre.toLowerCase()} ${personaje.emoji} hasta ${personaje.busca} ${personaje.meta} diciéndole hacia dónde ir en la pantalla.`}
        color={COLOR}
        reglas={['Di: «izquierda», «derecha», «arriba» o «abajo»', 'Puedes decir varias seguidas', `${VIDAS_VOZ} choques por laberinto`]}
        onJugar={() => setJugando(true)}
        extra={<p className="mx-auto mt-4 max-w-sm text-sm font-bold text-suave">Necesita permiso para usar el micrófono. Si no funciona, toca las palabras.</p>}
      />
    );
  }
  return <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} />;
}
