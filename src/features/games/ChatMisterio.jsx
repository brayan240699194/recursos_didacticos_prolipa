import { useEffect, useMemo, useRef, useState } from 'react';
import { BatteryFull, Check, CheckCheck, Clock, Flame, Heart, Keyboard, MessagesSquare, Send, Wifi } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, useCuentaRegresiva } from './comun.jsx';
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
// Color de cada respuesta rápida (fondo y sombra inferior «3D»): se distinguen de un vistazo.
const COLORES = [
  ['#7c3aed', '#5b21b6'],
  ['#0891b2', '#0e7490'],
  ['#ea580c', '#c2410c'],
  ['#db2777', '#be185d'],
];
const vertical = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 640px) and (orientation: portrait)').matches;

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
  const [animo, setAnimo] = useState('🤔'); // cara del personaje: reacciona a cada respuesta
  const [esVertical] = useState(vertical);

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
    setAnimo(primera ? '👋' : '🤔');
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
      setAnimo('📵');
      sonar('choque');
      vibrar([90, 40, 90]);
      agregar({ de: 'sistema', texto: `${personaje.nombre} se desconectó · sin respuesta` });
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : `Se acabó el tiempo: ${personaje.nombre} se desconectó. −1 vida` });
      if (v <= 0) return finPorVidas();
      esperar(() => {
        agregar({ de: 'sistema', texto: `${personaje.nombre} volvió a conectarse` });
        setEstado('en-linea');
        setAviso(null);
        setAnimo('😅');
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
      setAnimo('🥳');
      sonar('correcto');
      vibrar([30, 30, 60]);
      setAviso({ tipo: 'ok', texto: `¡Respuesta correcta!${nuevaRacha > 1 ? ` · racha de ${nuevaRacha}` : ''}` });
      esperar(
        () => {
          agregar({ de: 'ellos', sticker: nuevaRacha > 2 ? '🔥' : '🥳' });
          decir(['¡Me salvaste! 🙌', ronda.explicacion ? `Ahh, ya entiendo: ${ronda.explicacion}` : 'Ahora sí lo entiendo, ¡gracias! 💜'], () =>
            esperar(() => {
              setAviso(null);
              siguiente();
            }, reducido ? 400 : 1100),
          );
        },
        reducido ? 200 : 650,
      );
    } else {
      errorEnRonda.current = true;
      setRacha(0);
      setFallos((f) => f + 1);
      setTiembla(id);
      setAnimo('😬');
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
            setAnimo('🤔');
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
        reglas={['3 vidas', `${SEGUNDOS_CHAT} s por mensaje`, '¡Responde rápido!']}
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
  const textoEstado = estado === 'escribiendo' ? 'escribiendo…' : estado === 'ausente' ? 'desconectada' : 'en línea';
  const cortas = orden.length > 0 && orden.every((idx) => String(ronda.opciones[idx]).length <= 12);
  const R = 25;
  const C = 2 * Math.PI * R;

  /** Foto del contacto con el anillo de tiempo alrededor. */
  const avatar = (grande = false) => (
    <span className={`relative flex shrink-0 items-center justify-center ${grande ? 'chm-avatar-grande' : 'size-[52px]'}`}>
      <svg viewBox="0 0 56 56" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="28" cy="28" r={R} fill="none" stroke={grande ? 'var(--chm-anillo)' : '#ffffff'} strokeOpacity={grande ? 1 : 0.2} strokeWidth="3.5" />
        {esperando && (
          <circle
            cx="28"
            cy="28"
            r={R}
            fill="none"
            stroke={urgente ? '#f43f5e' : '#14b8a6'}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fr)}
            style={{ transition: reducido ? 'none' : 'stroke-dashoffset .15s linear' }}
          />
        )}
      </svg>
      <span
        className="flex size-[80%] items-center justify-center rounded-full"
        style={{ background: personaje.color, fontSize: grande ? 'clamp(2.5rem, 7vh, 4.5rem)' : '1.5rem' }}
        aria-hidden="true"
      >
        {personaje.avatar}
      </span>
      <span
        className={`absolute right-[6%] bottom-[6%] rounded-full border-2 border-[#ffffff] ${grande ? 'size-5' : 'size-3'} ${estado === 'ausente' ? 'bg-slate-400' : 'bg-[#22c55e]'}`}
        aria-hidden="true"
      />
      {grande && (
        <span key={animo} className="chm-animo absolute -top-2 -right-4 text-[clamp(2rem,6vh,3.5rem)] drop-shadow" aria-hidden="true">
          {animo}
        </span>
      )}
    </span>
  );

  const vidasEl = (claro = false) => (
    <span className="flex gap-0.5" aria-label={`${vidas} vidas`}>
      {Array.from({ length: VIDAS_CHAT }, (_, k) => (
        <Heart
          key={k}
          className={`size-5 transition ${k < vidas ? (claro ? 'fill-[#ffffff] text-[#ffffff]' : 'fill-rose-500 text-rose-500') : claro ? 'fill-[#ffffff]/25 text-[#ffffff]/25' : 'fill-slate-300 text-slate-300'}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );

  const chipRacha = racha > 1 && (
    <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
      <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
    </span>
  );

  return (
    <div className={`tarjeta chm-tarjeta overflow-hidden ${esVertical ? 'p-1.5!' : ''}`} key={partida}>
      <h2 className="sr-only">{actividad.titulo || 'Chat de misterio'}</h2>
      <Confetti key={confeti} activo={confeti > 0} />

      <div className="chm chm-juego">
        {/* Columna del contacto (solo en pantallas anchas): cara que reacciona, reloj grande y avisos. */}
        <aside className="chm-lado">
          <div className="flex w-full items-center justify-between gap-2 text-sm font-extrabold text-suave tabular-nums">
            <span>
              Mensaje {i + 1} de {rondas.length}
            </span>
            {vidasEl()}
          </div>
          <div className="chm-perfil">
            {avatar(true)}
            <p className="mt-3 text-2xl font-black">{personaje.nombre}</p>
            <p className={`text-sm font-bold ${estado === 'escribiendo' ? 'text-teal-600' : 'text-suave'}`}>{textoEstado}</p>
            <div className="mt-4 w-full">
              <div className="chm-reloj" aria-hidden="true">
                <span className={urgente ? 'chm-reloj-urgente' : ''} style={{ transform: `scaleX(${fr})` }} />
              </div>
              <p className={`mt-1.5 flex items-center justify-center gap-1 text-sm font-black tabular-nums ${urgente ? 'text-rose-600' : 'text-suave'}`}>
                <Clock className="size-4" aria-hidden="true" />
                {esperando ? `${segundos} s para responder` : estado === 'escribiendo' ? 'Te está escribiendo…' : 'Espera su mensaje'}
              </p>
            </div>
          </div>
          <div className="flex min-h-8 flex-wrap items-center justify-center gap-2 text-xs font-bold">
            {chipRacha}
            {!tactil && (
              <span className="chip bg-sky-100 text-sky-800">
                <Keyboard className="size-4" aria-hidden="true" /> Teclas 1-4 o A-D
              </span>
            )}
          </div>
          <p
            role="status"
            aria-live="assertive"
            className={`min-h-7 text-center text-lg leading-tight font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
          >
            {aviso?.texto || (esperando ? `¡Responde antes de que ${personaje.nombre} se desconecte!` : '')}
          </p>
        </aside>

        {/* Teléfono */}
        <div className="chm-marco">
          {/* Barra de estado del teléfono */}
          <div className="chm-notch flex shrink-0 items-center justify-between bg-[#1e1b4b] px-4 pt-1.5 pb-1 text-[11px] font-bold text-[#e0e7ff]">
            <span className="tabular-nums">{horaChat()}</span>
            <span className="tracking-wide">Mensajito</span>
            <span className="flex items-center gap-1" aria-hidden="true">
              <Wifi className="size-3.5" />
              <BatteryFull className="size-4" />
            </span>
          </div>

          {/* Cabecera del contacto */}
          <div className="relative flex shrink-0 items-center gap-3 bg-gradient-to-r from-[#7c3aed] via-[#6d28d9] to-[#db2777] px-3 py-2 text-[#ffffff]">
            {avatar(false)}
            <div className="min-w-0 flex-1">
              <p className="truncate text-base leading-tight font-black">{personaje.nombre}</p>
              <p className={`truncate text-xs font-bold ${estado === 'escribiendo' ? 'text-[#99f6e4]' : 'text-[#fce7f3]'}`} aria-live="polite">
                {textoEstado}
              </p>
            </div>
            <span className="chm-solo-movil flex items-center gap-2">
              {vidasEl(true)}
              <span className="text-xs font-black tabular-nums opacity-90">
                {i + 1}/{rondas.length}
              </span>
            </span>
            {esperando && (
              <span
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black tabular-nums ${urgente ? 'chm-late bg-[#fb7185] text-[#4c0519]' : 'bg-[#ffffff]/20 text-[#ffffff]'}`}
                aria-label={`Quedan ${segundos} segundos`}
              >
                <Clock className="size-3.5" aria-hidden="true" /> {segundos} s
              </span>
            )}
          </div>
          {/* Barra de tiempo */}
          <div className="chm-reloj chm-reloj-fino shrink-0" aria-hidden="true">
            <span className={urgente ? 'chm-reloj-urgente' : ''} style={{ transform: `scaleX(${fr})` }} />
          </div>

          {/* Conversación */}
          <div ref={chat} className="chm-fondo relative min-h-0 flex-1 overflow-y-auto px-3 py-3" role="log" aria-label={`Conversación con ${personaje.nombre}`}>
            <p className="chm-sistema mx-auto mb-3 w-fit rounded-lg px-3 py-1 text-center text-[11px] font-bold">Hoy · Chat de práctica 🔒</p>
            <ul className="space-y-1.5">
              {mensajes.map((m) =>
                m.de === 'sistema' ? (
                  <li key={m.id} className="chm-entra flex justify-center py-1">
                    <span className="chm-sistema rounded-lg px-3 py-1 text-center text-xs font-bold">{m.texto}</span>
                  </li>
                ) : m.sticker ? (
                  <li key={m.id} className="flex justify-start" aria-hidden="true">
                    <span className="chm-sticker text-6xl">{m.sticker}</span>
                  </li>
                ) : m.de === 'yo' ? (
                  <li key={m.id} className={`chm-sale flex justify-end ${m.id === tiembla ? 'chm-tiembla' : ''}`}>
                    <div className="chm-propia max-w-[82%] rounded-2xl rounded-br-md px-3 py-2 text-[15px] leading-snug shadow-md">
                      <span className="sr-only">Tú: </span>
                      <span className="break-words whitespace-pre-line">{m.texto}</span>
                      <span className="mt-0.5 flex items-center justify-end gap-1 text-[11px] font-semibold text-[#ede9fe]">
                        {m.hora}
                        {m.visto ? <CheckCheck className="size-4 text-[#67e8f9]" aria-label="Visto" /> : <Check className="size-4" aria-label="Enviado" />}
                      </span>
                    </div>
                  </li>
                ) : (
                  <li key={m.id} className="chm-entra flex justify-start">
                    <div className="chm-ajena max-w-[82%] rounded-2xl rounded-bl-md px-3 py-2 text-[15px] leading-snug shadow-md">
                      <span className="sr-only">{personaje.nombre}: </span>
                      <span className="break-words whitespace-pre-line">{m.texto}</span>
                      <span className="chm-hora mt-0.5 block text-right text-[11px] font-semibold">{m.hora}</span>
                    </div>
                  </li>
                ),
              )}
              {estado === 'escribiendo' && (
                <li className="chm-entra flex justify-start" aria-hidden="true">
                  <div className="chm-ajena flex gap-1 rounded-2xl rounded-bl-md px-4 py-3 shadow-md">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className="chm-dot size-2.5 rounded-full" style={{ animationDelay: `${d * 0.15}s` }} />
                    ))}
                  </div>
                </li>
              )}
            </ul>
          </div>

          {/* Respuestas rápidas */}
          <div className="chm-barra shrink-0 border-t px-2.5 pt-2 pb-2.5">
            {esperando ? (
              <>
                <div className="mb-1.5 flex items-center gap-2">
                  <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar el mensaje" />
                  <p className="flex-1 text-xs font-black tracking-wide uppercase opacity-80">Elige tu respuesta</p>
                  <span className="chm-solo-movil">{chipRacha}</span>
                </div>
                <div className={`grid gap-2 ${cortas ? 'grid-cols-2' : 'chm-opciones'} [&>:last-child:nth-child(odd)]:col-span-2`} role="group" aria-label="Respuestas sugeridas">
                  {orden.map((idx, pos) => (
                    <button
                      key={`${clave}-${idx}`}
                      type="button"
                      onClick={() => responder(pos)}
                      className="chm-rapida chm-entra flex min-h-12 w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-[15px] leading-snug font-extrabold"
                      style={{ '--chm-c': COLORES[pos][0], '--chm-s': COLORES[pos][1], animationDelay: reducido ? undefined : `${pos * 70}ms` }}
                      aria-keyshortcuts={`${pos + 1} ${LETRAS[pos]}`}
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#ffffff]/25 text-xs font-black" aria-hidden="true">
                        {LETRAS[pos]}
                      </span>
                      <span className="min-w-0 flex-1 break-words">{ronda.opciones[idx]}</span>
                      <Send className="size-4 shrink-0 opacity-80" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className={`chm-escribe flex min-h-12 items-center gap-2 rounded-full border px-4 text-sm font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : ''}`}>
                <span className="flex-1">
                  {aviso?.texto ||
                    (estado === 'escribiendo' ? `${personaje.nombre} está escribiendo…` : estado === 'ausente' ? 'Esperando a que vuelva a conectarse…' : 'Leyendo…')}
                </span>
                <Send className="size-4 opacity-50" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
  /* Alto: toda la pantalla libre. Dentro de AjusteAPantalla la tarjeta llena el recuadro; fuera, se calcula con dvh. */
  .chm-tarjeta { height: calc(100dvh - 8rem); display: flex !important; flex-direction: column; justify-content: stretch !important; }
  .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta { height: 100%; min-height: 0; }
  .chm-juego { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: .75rem; }
  .chm-lado { display: none; }
  .chm-marco {
    flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; width: 100%; max-width: 40rem; margin-inline: auto;
    border-radius: 1.75rem; border: 6px solid var(--chm-marco); box-shadow: 0 18px 40px -18px rgba(76, 29, 149, .55);
  }
  @media (max-width: 640px) and (orientation: portrait) {
    .chm-marco { border-width: 0; border-radius: 1.25rem; }
    .chm-notch { display: none !important; }
  }
  /* Pantallas anchas: el contacto a la izquierda y el teléfono a la derecha, los dos con todo el alto. */
  @media (min-width: 56rem) and (min-height: 30rem) {
    .chm-juego { display: grid; grid-template-columns: minmax(15rem, 22rem) minmax(0, 40rem); justify-content: center; gap: 2rem; }
    .chm-lado { display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: .75rem; min-height: 0; padding-block: .25rem; }
    .chm-perfil { display: flex; flex-direction: column; align-items: center; width: 100%; padding: 1.5rem 1.25rem; border-radius: 1.75rem; background: var(--chm-perfil); }
    .chm-solo-movil { display: none !important; }
    .chm-reloj-fino { display: none; }
    .chm-marco { border-width: 10px; border-radius: 2.25rem; }
    .chm-opciones { grid-template-columns: 1fr 1fr; }
  }
  .chm-avatar-grande { width: clamp(6.5rem, 22vh, 10rem); height: clamp(6.5rem, 22vh, 10rem); }
  .chm {
    --chm-fondo: #f3efff; --chm-fondo2: #fde7f3; --chm-punto: rgba(124, 58, 237, .13);
    --chm-ajena: #ffffff; --chm-ajena-txt: #0f172a; --chm-hora: #64748b;
    --chm-sis-bg: #fef3c7; --chm-sis-txt: #78350f;
    --chm-barra: #ffffff; --chm-barra-txt: #3b0764; --chm-barra-borde: #ede9fe; --chm-marco: #1e1b4b;
    --chm-perfil: linear-gradient(160deg, #f5f3ff, #fdf2f8); --chm-anillo: #e9d5ff; --chm-pista: #ede9fe;
  }
  :root.oscuro .chm {
    --chm-fondo: #15112b; --chm-fondo2: #1f0f24; --chm-punto: rgba(196, 181, 253, .1);
    --chm-ajena: #262145; --chm-ajena-txt: #ede9fe; --chm-hora: #a5b4fc;
    --chm-sis-bg: #422006; --chm-sis-txt: #fde68a;
    --chm-barra: #120f22; --chm-barra-txt: #ede9fe; --chm-barra-borde: #2e1065; --chm-marco: #020617;
    --chm-perfil: linear-gradient(160deg, #1e1b3a, #2a1330); --chm-anillo: #3b2a63; --chm-pista: #2e1065;
  }
  .chm-fondo {
    background-color: var(--chm-fondo);
    background-image: radial-gradient(var(--chm-punto) 1.6px, transparent 1.7px), linear-gradient(165deg, var(--chm-fondo), var(--chm-fondo2));
    background-size: 20px 20px, 100% 100%;
  }
  .chm-ajena { background: var(--chm-ajena); color: var(--chm-ajena-txt) }
  .chm-propia { background: linear-gradient(135deg, #7c3aed, #c026d3); color: #ffffff }
  .chm-hora { color: var(--chm-hora) }
  .chm-dot { background: #a78bfa; animation: chm-dot 1s ease-in-out infinite }
  .chm-sistema { background: var(--chm-sis-bg); color: var(--chm-sis-txt) }
  .chm-barra { background: var(--chm-barra); color: var(--chm-barra-txt); border-color: var(--chm-barra-borde) }
  .chm-escribe { border-color: var(--chm-barra-borde); opacity: .9 }
  .chm-rapida {
    background: var(--chm-c); color: #ffffff; box-shadow: 0 4px 0 var(--chm-s); transform: translateY(0);
    transition: transform .08s ease-out, box-shadow .08s ease-out, filter .15s;
  }
  .chm-rapida:hover { filter: brightness(1.08) saturate(1.1) }
  .chm-rapida:active { transform: translateY(4px); box-shadow: 0 0 0 var(--chm-s) }
  .chm-rapida:focus-visible { outline: 3px solid #f59e0b; outline-offset: 3px }
  .chm-reloj { height: .75rem; border-radius: 9999px; overflow: hidden; background: var(--chm-pista) }
  .chm-reloj > span {
    display: block; height: 100%; transform-origin: left; transition: transform .15s linear;
    background: linear-gradient(90deg, #22c55e, #14b8a6 55%, #6366f1);
  }
  .chm-reloj > .chm-reloj-urgente { background: linear-gradient(90deg, #f43f5e, #f97316); animation: chm-parpadea .5s ease-in-out infinite alternate }
  .chm-reloj-fino { height: .3rem; border-radius: 0 }
  @keyframes chm-entra { from { opacity: 0; transform: translateY(10px) scale(.85) } to { opacity: 1; transform: none } }
  .chm-entra { animation: chm-entra .28s cubic-bezier(.34, 1.56, .64, 1) both; transform-origin: bottom left }
  @keyframes chm-sale { from { opacity: 0; transform: translate(14px, 8px) scale(.85) } to { opacity: 1; transform: none } }
  .chm-sale { animation: chm-sale .28s cubic-bezier(.34, 1.56, .64, 1) both; transform-origin: bottom right }
  @keyframes chm-sticker { 0% { opacity: 0; transform: scale(.2) rotate(-25deg) } 60% { opacity: 1; transform: scale(1.2) rotate(8deg) } 100% { transform: scale(1) rotate(0) } }
  .chm-sticker { display: inline-block; animation: chm-sticker .6s cubic-bezier(.34, 1.56, .64, 1) both; filter: drop-shadow(0 4px 6px rgba(0, 0, 0, .2)) }
  @keyframes chm-animo { 0% { transform: scale(.3) rotate(-20deg); opacity: 0 } 70% { transform: scale(1.15) rotate(6deg); opacity: 1 } 100% { transform: scale(1) } }
  .chm-animo { animation: chm-animo .5s cubic-bezier(.34, 1.56, .64, 1) both }
  @keyframes chm-dot { 0%, 60%, 100% { transform: translateY(0); opacity: .45 } 30% { transform: translateY(-5px); opacity: 1 } }
  @keyframes chm-tiembla { 0%, 100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 50% { transform: translateX(5px) } 75% { transform: translateX(-3px) } }
  .chm-tiembla { animation: chm-tiembla .4s ease-in-out }
  @keyframes chm-late { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.08) } }
  .chm-late { animation: chm-late .6s ease-in-out infinite }
  @keyframes chm-parpadea { to { opacity: .55 } }
  @media (prefers-reduced-motion: reduce) { .chm-entra, .chm-sale, .chm-sticker, .chm-animo, .chm-dot, .chm-tiembla, .chm-late, .chm-reloj-urgente { animation: none } }
  /* Tema infantil (violeta): bordes gruesos de color, sombras sólidas y botones que se hunden. */
  .tarjeta.chm-tarjeta { background: linear-gradient(160deg, #ede9fe 0%, #fdf4ff 55%, #fef9c3 100%); border: 2px solid #ddd6fe; }
  :root.oscuro .tarjeta.chm-tarjeta { background: linear-gradient(160deg, #1d1833 0%, #221a2e 60%, #2a2418 100%); border-color: #4c1d95; }
  .vista-completa .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta { background: linear-gradient(160deg, #ede9fe 0%, #fdf4ff 55%, #fef9c3 100%) !important; border: 2px solid #ddd6fe !important; }
  :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta { background: linear-gradient(160deg, #1d1833 0%, #221a2e 60%, #2a2418 100%) !important; border-color: #4c1d95 !important; }
  .chm { --chm-marco: #7c3aed; }
  :root.oscuro .chm { --chm-marco: #5b21b6; }
  .chm-marco { box-shadow: 0 11px 24px -9px #5b21b6; }
  :root.oscuro .chm-marco { box-shadow: 0 11px 24px -9px #2e1065; }
  .chm-perfil { background: #ffffff !important; border: 2px solid #f472b6; box-shadow: 0 11px 24px -9px #db2777; }
  :root.oscuro .chm-perfil { background: #23262b !important; border-color: #9d174d; box-shadow: 0 11px 24px -9px #831843; }
  .chm-lado .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
  .chm-ajena { border: 2px solid #ddd6fe; box-shadow: 0 7px 16px -5px #c4b5fd !important; }
  :root.oscuro .chm-ajena { border-color: #3b2a63; box-shadow: 0 7px 16px -5px #2e1065 !important; }
  .chm-propia { border: 2px solid #6d28d9; box-shadow: 0 7px 16px -5px #5b21b6 !important; }
  .chm-sistema { border: 2px solid #facc15; }
  .chm-rapida { border: 2px solid var(--chm-s); font-weight: 900; }
  .chm-reloj { border: 2px solid #c4b5fd; height: .9rem; }
  :root.oscuro .chm-reloj { border-color: #4c1d95; }
  .chm-reloj-fino { border: 0; height: .3rem; }
  @media (max-width: 640px) { .tarjeta.chm-tarjeta { border-width: 2px; } }
`;
