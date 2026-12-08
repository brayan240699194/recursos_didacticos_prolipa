import { useEffect, useMemo, useRef, useState } from 'react';
import { BatteryFull, Check, CheckCheck, Clock, Flame, Keyboard, MessagesSquare, Send, Wifi } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import { SEGUNDOS_CHAT, VIDAS_CHAT, horaChat, mediaSegundos, mensajesDeRonda, personajeDe, puntosChat, retrasoEscritura, rondasDe, teclaAOpcion } from '../../dominio/juegos/chatLogica.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Chat de misterio
// Una app de mensajería inventada («Mensajito»). Un contacto escribe pidiendo ayuda urgente con una
// duda (la pregunta). Elige una respuesta rápida antes de que se desconecte (anillo de tiempo).
// Acierto: «¡Me salvaste!» + explicación, puntos por rapidez y racha. Error: vida menos y vuelve a
// preguntar. Si se acaba el tiempo, se desconecta (vida menos), vuelve a conectarse y REPITE la misma
// duda: así ninguna pregunta se salta y la conversación sigue teniendo sentido.
//
// { tipo: "chat-misterio", titulo?, instruccion?, personaje?: string | { nombre?, avatar?, color? },
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion?, contexto? }] }

const LETRAS = ['A', 'B', 'C', 'D'];

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
const prefiereReducido = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

export default function ChatMisterio({ actividad, onComplete }) {
  const rondas = useMemo(() => rondasDe(actividad), [actividad]);
  const personaje = useMemo(() => personajeDe(actividad), [actividad]);
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('mensajes'); // mensajes | esperando | reaccion
  const [estado, setEstado] = useState('en-linea'); // en-linea | escribiendo | ausente
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_CHAT);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [desconexiones, setDesconexiones] = useState(0);
  const [mensajes, setMensajes] = useState([]);
  const [orden, setOrden] = useState([]);
  const [clave, setClave] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [confeti, setConfeti] = useState(0);
  const [tiembla, setTiembla] = useState(null); // id de la burbuja propia equivocada
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const timers = useRef(new Set());
  const idMsg = useRef(0);
  const errorEnRonda = useRef(false);
  const inicioEspera = useRef(0);
  const tiempos = useRef([]);
  const chat = useRef(null);
  const etapaRef = useRef(etapa);
  etapaRef.current = etapa;

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const irA = (e) => {
    etapaRef.current = e;
    setEtapa(e);
  };

  const agregar = (msg) => {
    const id = ++idMsg.current;
    setMensajes((m) => [...m, { id, hora: horaChat(), ...msg }]);
    return id;
  };

  /** El personaje escribe varios mensajes seguidos (con «escribiendo…» antes de cada uno). */
  const decir = (textos, alFin) => {
    const sig = (k) => {
      if (k >= textos.length) {
        setEstado('en-linea');
        alFin?.();
        return;
      }
      setEstado('escribiendo');
      esperar(() => {
        agregar({ de: 'ellos', texto: textos[k] });
        setEstado('en-linea');
        sonar('paso');
        esperar(() => sig(k + 1), reducido ? 60 : 260);
      }, retrasoEscritura(textos[k], reducido));
    };
    sig(0);
  };

  const abrirRespuestas = (indice) => {
    setOrden(mezclar(rondas[indice].opciones.map((_, k) => k)));
    inicioEspera.current = performance.now();
    setClave((c) => c + 1);
    irA('esperando');
  };

  const iniciarRonda = (indice, primera = false) => {
    errorEnRonda.current = false;
    irA('mensajes');
    const textos = mensajesDeRonda(rondas[indice], indice);
    decir(primera ? [`¡Hola! 👋 Soy ${personaje.nombre}.`, ...textos] : textos, () => abrirRespuestas(indice));
  };

  const siguiente = () => {
    if (i + 1 >= rondas.length) {
      decir(['¡Gracias por todo! Te debo una 🫶'], () => esperar(() => setFase('fin'), reducido ? 500 : 1300));
    } else {
      setI(i + 1);
      iniciarRonda(i + 1);
    }
  };

  const finPorVidas = () =>
    esperar(() => {
      setEstado('ausente');
      setFase('fin');
    }, reducido ? 600 : 1500);

  // Tiempo para responder: al acabarse, el contacto se desconecta
  const fraccion = useCuentaRegresiva(
    SEGUNDOS_CHAT,
    fase === 'juego' && etapa === 'esperando',
    () => {
      if (etapaRef.current !== 'esperando') return;
      irA('reaccion');
      errorEnRonda.current = true;
      setRacha(0);
      setDesconexiones((d) => d + 1);
      const v = vidas - 1;
      setVidas(v);
      setEstado('ausente');
      sonar('choque');
      vibrar([90, 40, 90]);
      agregar({ de: 'sistema', texto: `${personaje.nombre} se desconectó · sin respuesta` });
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : `Se acabó el tiempo: ${personaje.nombre} se desconectó. −1 vida` });
      if (v <= 0) return finPorVidas();
      esperar(() => {
        agregar({ de: 'sistema', texto: `${personaje.nombre} volvió a conectarse` });
        setEstado('en-linea');
        setAviso(null);
        decir(['Perdón, se me cayó el internet 📶', 'Sigo con la misma duda 👇', rondas[i].pregunta], () => abrirRespuestas(i));
      }, reducido ? 700 : 1900);
    },
    clave,
  );

  const responder = (pos) => {
    if (fase !== 'juego' || etapaRef.current !== 'esperando') return;
    const idx = orden[pos];
    if (idx == null) return;
    irA('reaccion');
    const restante = fraccion ?? 0;
    const id = agregar({ de: 'yo', texto: ronda.opciones[idx], visto: false });
    sonar('click');
    esperar(() => setMensajes((m) => m.map((x) => (x.id === id ? { ...x, visto: true } : x))), reducido ? 150 : 600);

    if (idx === ronda.correcta) {
      const primerIntento = !errorEnRonda.current;
      const nuevaRacha = racha + 1;
      const ganados = puntosChat({ fraccion: restante, racha: nuevaRacha, primerIntento });
      tiempos.current.push(performance.now() - inicioEspera.current);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      if (primerIntento) setAciertos((a) => a + 1);
      setConfeti((c) => c + 1);
      sonar('correcto');
      vibrar([30, 30, 60]);
      setAviso({ tipo: 'ok', texto: `¡Respuesta correcta! +${ganados}${nuevaRacha > 1 ? ` · racha de ${nuevaRacha}` : ''}` });
      esperar(
        () =>
          decir(['¡Me salvaste! 🙌', ronda.explicacion ? `Ahh, ya entiendo: ${ronda.explicacion}` : 'Ahora sí lo entiendo, ¡gracias! 💜'], () =>
            esperar(() => {
              setAviso(null);
              siguiente();
            }, reducido ? 400 : 1100),
          ),
        reducido ? 200 : 650,
      );
    } else {
      errorEnRonda.current = true;
      setRacha(0);
      setFallos((f) => f + 1);
      setTiembla(id);
      const v = vidas - 1;
      setVidas(v);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : '¡Casi! Sigue intentando 💪' });
      esperar(
        () =>
          decir(['Mmm… eso no funcionó 😬', v <= 0 ? 'Creo que mejor le pregunto al profe… ¡nos vemos! 👋' : '¿Se te ocurre otra cosa? ¡Rápido! 🙏'], () => {
            if (v <= 0) return finPorVidas();
            setAviso(null);
            abrirRespuestas(i);
          }),
        reducido ? 200 : 650,
      );
    }
  };

  // Scroll automático al último mensaje
  useEffect(() => {
    const el = chat.current;
    if (!el) return;
    el.scrollTo?.({ top: el.scrollHeight, behavior: reducido ? 'auto' : 'smooth' });
  }, [mensajes, estado, reducido]);

  // Teclado: 1-4 o A-D
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      const k = teclaAOpcion(e.key, orden.length);
      if (k >= 0 && etapaRef.current === 'esperando') {
        e.preventDefault();
        responder(k);
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    setFase('juego');
    iniciarRonda(0, true);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    tiempos.current = [];
    setI(0);
    setVidas(VIDAS_CHAT);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setDesconexiones(0);
    setMensajes([]);
    setOrden([]);
    setAviso(null);
    setEstado('en-linea');
    setPartida((n) => n + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={MessagesSquare}
        titulo={actividad.titulo || 'Chat de misterio'}
        instruccion={actividad.instruccion || `${personaje.nombre} te escribe con dudas urgentes. Elige la respuesta correcta antes de que se desconecte.`}
        color="#6d28d9"
        reglas={['3 vidas', `${SEGUNDOS_CHAT} s por mensaje`, 'Rápido = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? `${personaje.nombre} se quedó sin respuestas` : `¡${personaje.nombre} sobrevivió gracias a ti!${mejorRacha > 1 ? ` Racha máxima: ${mejorRacha}.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { puntos, mejorRacha, fallos, desconexiones, tiempoMedio: mediaSegundos(tiempos.current) },
          })
        }
      />
    );

  const esperando = etapa === 'esperando';
  const fr = esperando ? (fraccion ?? 1) : 1;
  const urgente = esperando && fr < 0.3;
  const segundos = Math.ceil(fr * SEGUNDOS_CHAT);
  const textoEstado = estado === 'escribiendo' ? 'escribiendo…' : estado === 'ausente' ? 'últ. vez hace un momento' : 'en línea';
  const R = 25;
  const C = 2 * Math.PI * R;

  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} maxVidas={VIDAS_CHAT} combo={racha} progreso={`${i + 1}/${rondas.length}`} />

      {/* Teléfono */}
      <div className="chm mx-auto w-full max-w-sm">
        <div className="chm-marco overflow-hidden rounded-[2rem] border-[6px] shadow-xl sm:border-[10px]">
          {/* Barra de estado del teléfono */}
          <div className="flex items-center justify-between bg-[#1e1b4b] px-4 pt-1.5 pb-1 text-[11px] font-bold text-[#e0e7ff]">
            <span className="tabular-nums">{horaChat()}</span>
            <span className="tracking-wide">Mensajito</span>
            <span className="flex items-center gap-1" aria-hidden="true">
              <Wifi className="size-3.5" />
              <BatteryFull className="size-4" />
            </span>
          </div>

          {/* Cabecera del contacto */}
          <div className="relative flex items-center gap-3 bg-gradient-to-r from-[#4c1d95] to-[#312e81] px-3 py-2.5 text-[#ffffff]">
            <span className="relative flex size-[56px] shrink-0 items-center justify-center">
              <svg viewBox="0 0 56 56" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
                <circle cx="28" cy="28" r={R} fill="none" stroke="#ffffff" strokeOpacity=".18" strokeWidth="3.5" />
                {esperando && (
                  <circle
                    cx="28"
                    cy="28"
                    r={R}
                    fill="none"
                    stroke={urgente ? '#fb7185' : '#5eead4'}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={C}
                    strokeDashoffset={C * (1 - fr)}
                    style={{ transition: reducido ? 'none' : 'stroke-dashoffset .15s linear' }}
                  />
                )}
              </svg>
              <span className="flex size-11 items-center justify-center rounded-full text-2xl" style={{ background: personaje.color }} aria-hidden="true">
                {personaje.avatar}
              </span>
              <span
                className={`absolute right-1 bottom-1 size-3 rounded-full border-2 border-[#312e81] ${estado === 'ausente' ? 'bg-slate-400' : 'bg-[#4ade80]'}`}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base leading-tight font-black">{personaje.nombre}</p>
              <p className={`truncate text-xs font-bold ${estado === 'escribiendo' ? 'text-[#99f6e4]' : 'text-[#ddd6fe]'}`} aria-live="polite">
                {textoEstado}
              </p>
            </div>
            {esperando && (
              <span
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black tabular-nums ${urgente ? 'chm-late bg-[#fb7185] text-[#4c0519]' : 'bg-[#ffffff]/15 text-[#ffffff]'}`}
                aria-label={`Quedan ${segundos} segundos`}
              >
                <Clock className="size-3.5" aria-hidden="true" /> {segundos} s
              </span>
            )}
          </div>

          {/* Conversación */}
          <div ref={chat} className="chm-fondo h-[clamp(240px,calc(100dvh-33rem),460px)] overflow-y-auto px-3 py-3" role="log" aria-label={`Conversación con ${personaje.nombre}`}>
            <p className="chm-sistema mx-auto mb-3 w-fit rounded-lg px-3 py-1 text-center text-[11px] font-bold">
              Hoy · Los mensajes de este chat son de práctica 🔒
            </p>
            <ul className="space-y-1.5">
              {mensajes.map((m) =>
                m.de === 'sistema' ? (
                  <li key={m.id} className="chm-entra flex justify-center py-1">
                    <span className="chm-sistema rounded-lg px-3 py-1 text-center text-xs font-bold">{m.texto}</span>
                  </li>
                ) : m.de === 'yo' ? (
                  <li key={m.id} className={`chm-entra flex justify-end ${m.id === tiembla ? 'chm-tiembla' : ''}`}>
                    <div className="max-w-[82%] rounded-2xl rounded-br-md bg-[#6d28d9] px-3 py-2 text-[15px] leading-snug text-[#ffffff] shadow-sm">
                      <span className="sr-only">Tú: </span>
                      <span className="break-words whitespace-pre-line">{m.texto}</span>
                      <span className="mt-0.5 flex items-center justify-end gap-1 text-[11px] font-semibold text-[#ddd6fe]">
                        {m.hora}
                        {m.visto ? (
                          <CheckCheck className="size-4 text-[#a5f3fc]" aria-label="Visto" />
                        ) : (
                          <Check className="size-4" aria-label="Enviado" />
                        )}
                      </span>
                    </div>
                  </li>
                ) : (
                  <li key={m.id} className="chm-entra flex justify-start">
                    <div className="chm-ajena max-w-[82%] rounded-2xl rounded-bl-md px-3 py-2 text-[15px] leading-snug shadow-sm">
                      <span className="sr-only">{personaje.nombre}: </span>
                      <span className="break-words whitespace-pre-line">{m.texto}</span>
                      <span className="chm-hora mt-0.5 block text-right text-[11px] font-semibold">{m.hora}</span>
                    </div>
                  </li>
                ),
              )}
              {estado === 'escribiendo' && (
                <li className="chm-entra flex justify-start" aria-hidden="true">
                  <div className="chm-ajena flex gap-1 rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className="chm-dot chm-hora size-2 rounded-full bg-current" style={{ animationDelay: `${d * 0.15}s` }} />
                    ))}
                  </div>
                </li>
              )}
            </ul>
          </div>

          {/* Respuestas rápidas */}
          <div className="chm-barra border-t px-3 pt-3 pb-3">
            {esperando ? (
              <>
                <div className="mb-2 flex items-center gap-2">
                  <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar el mensaje" />
                  <p className="flex-1 text-xs font-bold">Respuestas sugeridas · {tactil ? 'toca una' : 'clic o teclas 1-4 / A-D'}</p>
                </div>
                <div className="grid gap-2" role="group" aria-label="Respuestas sugeridas">
                  {orden.map((idx, pos) => (
                    <button
                      key={`${clave}-${idx}`}
                      type="button"
                      onClick={() => responder(pos)}
                      className="chm-rapida chm-entra flex min-h-12 w-full items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left text-[15px] leading-snug font-bold transition active:scale-[.98]"
                      style={{ animationDelay: reducido ? undefined : `${pos * 60}ms` }}
                      aria-keyshortcuts={`${pos + 1} ${LETRAS[pos]}`}
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#6d28d9] text-xs font-black text-[#ffffff]" aria-hidden="true">
                        {LETRAS[pos]}
                      </span>
                      <span className="flex-1 break-words">{ronda.opciones[idx]}</span>
                      <Send className="size-4 shrink-0 opacity-60" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex min-h-12 items-center gap-2 rounded-full border px-4 text-sm font-bold opacity-90" style={{ borderColor: 'var(--chm-rap-borde)' }}>
                <span className="flex-1">
                  {estado === 'escribiendo' ? `${personaje.nombre} está escribiendo…` : estado === 'ausente' ? 'Esperando a que vuelva a conectarse…' : 'Leyendo…'}
                </span>
                <Send className="size-4 opacity-50" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        {!tactil && (
          <span className="chip bg-sky-100 text-sky-800">
            <Keyboard className="size-4" aria-hidden="true" /> Teclas 1-4 o A-D
          </span>
        )}
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-2 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || (esperando ? `Responde antes de que ${personaje.nombre} se desconecte.` : '')}
      </p>

      <style>{`
        .chm {
          --chm-fondo: #ece9f8; --chm-punto: rgba(76, 29, 149, .09);
          --chm-ajena: #ffffff; --chm-ajena-txt: #0f172a; --chm-hora: #475569;
          --chm-sis-bg: #fef3c7; --chm-sis-txt: #78350f;
          --chm-rap-bg: #ffffff; --chm-rap-txt: #3b0764; --chm-rap-borde: #a78bfa; --chm-rap-hover: #f5f3ff;
          --chm-barra: #f8fafc; --chm-barra-txt: #334155; --chm-barra-borde: #e2e8f0; --chm-marco: #0f172a;
        }
        :root.oscuro .chm {
          --chm-fondo: #0f1324; --chm-punto: rgba(167, 139, 250, .09);
          --chm-ajena: #1e293b; --chm-ajena-txt: #e2e8f0; --chm-hora: #94a3b8;
          --chm-sis-bg: #422006; --chm-sis-txt: #fde68a;
          --chm-rap-bg: #1e1b4b; --chm-rap-txt: #ede9fe; --chm-rap-borde: #7c3aed; --chm-rap-hover: #2e1065;
          --chm-barra: #111827; --chm-barra-txt: #cbd5e1; --chm-barra-borde: #1f2937; --chm-marco: #020617;
        }
        .chm-marco { border-color: var(--chm-marco) }
        .chm-fondo { background-color: var(--chm-fondo); background-image: radial-gradient(var(--chm-punto) 1.5px, transparent 1.6px); background-size: 18px 18px }
        .chm-ajena { background: var(--chm-ajena); color: var(--chm-ajena-txt) }
        .chm-hora { color: var(--chm-hora) }
        .chm-sistema { background: var(--chm-sis-bg); color: var(--chm-sis-txt) }
        .chm-barra { background: var(--chm-barra); color: var(--chm-barra-txt); border-color: var(--chm-barra-borde) }
        .chm-rapida { background: var(--chm-rap-bg); color: var(--chm-rap-txt); border-color: var(--chm-rap-borde) }
        .chm-rapida:hover { background: var(--chm-rap-hover) }
        .chm-rapida:focus-visible { outline: 3px solid #f59e0b; outline-offset: 2px }
        @keyframes chm-entra { from { opacity: 0; transform: translateY(8px) scale(.96) } to { opacity: 1; transform: none } }
        .chm-entra { animation: chm-entra .25s ease-out both }
        @keyframes chm-dot { 0%, 60%, 100% { transform: translateY(0); opacity: .45 } 30% { transform: translateY(-4px); opacity: 1 } }
        .chm-dot { animation: chm-dot 1s ease-in-out infinite }
        @keyframes chm-tiembla { 0%, 100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 50% { transform: translateX(5px) } 75% { transform: translateX(-3px) } }
        .chm-tiembla { animation: chm-tiembla .4s ease-in-out }
        @keyframes chm-late { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.08) } }
        .chm-late { animation: chm-late .6s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .chm-entra, .chm-dot, .chm-tiembla, .chm-late { animation: none } }
      `}</style>
    </div>
  );
}
