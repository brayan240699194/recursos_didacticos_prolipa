import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCheck, MessagesSquare, WifiOff, X } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { sonar } from '../../ui/sonido.js';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { FinJuego, InicioJuego, useCuentaRegresiva } from './comun.jsx';
import { SEGUNDOS_CHAT, horaChat, mediaSegundos, mensajesDeRonda, personajeDe, retrasoEscritura, rondasDe, teclaAOpcion } from '../../dominio/juegos/chatLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Chat de misterio
// Una app de mensajería sencilla. Un contacto escribe pidiendo ayuda con una duda (la pregunta).
// Elige una respuesta rápida antes de que se desconecte (barra de tiempo).
// Con `leerEnVoz: true` los mensajes del contacto se leen en voz alta solos (y el reloj espera a que termine).
// La reacción del contacto se ve con color e ícono (✓ / ✗ / sin conexión), sin emojis.
// Acierto: «¡Me salvaste!» + explicación. Error: vida menos y vuelve a
// preguntar. Si se acaba el tiempo, se desconecta (vida menos), vuelve a conectarse y REPITE la misma
// duda: así ninguna pregunta se salta y la conversación sigue teniendo sentido.
//
// { tipo: "chat-misterio", titulo?, instruccion?, personaje?: string | { nombre?, avatar?, color? },
//   leerEnVoz?: boolean, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion?, contexto? }] }

const LETRAS = ['A', 'B', 'C', 'D'];
// Color de cada respuesta rápida: se distinguen de un vistazo (todos con letra blanca ≥ 4,5:1).
const COLORES = ['#4338ca', '#0f766e', '#b45309', '#a21caf'];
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
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = useMemo(() => rondasDe(actividad), [actividad]);
  const personaje = useMemo(() => personajeDe(actividad), [actividad]);
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);
  const leerAuto = actividad.leerEnVoz === true;
  const voz = useSpeechSynthesis();

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('mensajes'); // mensajes | esperando | reaccion
  const [estado, setEstado] = useState('en-linea'); // en-linea | escribiendo | ausente
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [desconexiones, setDesconexiones] = useState(0);
  const [mensajes, setMensajes] = useState([]);
  const [orden, setOrden] = useState([]);
  const [clave, setClave] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [tiembla, setTiembla] = useState(null); // id de la burbuja propia equivocada
  const [partida, setPartida] = useState(0);
  const [reaccion, setReaccion] = useState(null); // null | 'ok' | 'mal' | 'ausente': color e ícono del contacto
  const [esVertical] = useState(vertical);

  const ronda = rondas[i];
  const timers = useRef(new Set());
  const idMsg = useRef(0);
  const errorEnRonda = useRef(false);
  const seguidas = useRef(0); // aciertos seguidos a la primera (interno: no se muestra)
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
        if (leerAuto) voz.hablar(textos[k]);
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
    setReaccion(null);
    irA('mensajes');
    const textos = mensajesDeRonda(rondas[indice], indice);
    decir(primera ? [`¡Hola! Soy ${personaje.nombre}.`, ...textos] : textos, () => abrirRespuestas(indice));
  };

  const siguiente = () => {
    if (i + 1 >= rondas.length) {
      decir(['¡Gracias por todo! Te debo una.'], () => esperar(() => setFase('fin'), reducido ? 500 : 1300));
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
    fase === 'juego' && etapa === 'esperando' && !(leerAuto && voz.hablando),
    () => {
      if (etapaRef.current !== 'esperando') return;
      irA('reaccion');
      errorEnRonda.current = true;
      seguidas.current = seguidasTras(seguidas.current, false);
      setDesconexiones((d) => d + 1);
      const v = vidas - 1;
      setVidas(v);
      setEstado('ausente');
      setReaccion('ausente');
      sonar('choque');
      vibrar([90, 40, 90]);
      agregar({ de: 'sistema', texto: `${personaje.nombre} se desconectó · sin respuesta` });
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : `Se acabó el tiempo: ${personaje.nombre} se desconectó. −1 vida` });
      if (v <= 0) return finPorVidas();
      esperar(() => {
        agregar({ de: 'sistema', texto: `${personaje.nombre} volvió a conectarse` });
        setEstado('en-linea');
        setAviso(null);
        setReaccion(null);
        decir(['Perdón, se me cayó el internet.', 'Sigo con la misma duda.', rondas[i].pregunta], () => abrirRespuestas(i));
      }, reducido ? 700 : 1900);
    },
    clave,
  );

  const responder = (pos) => {
    if (fase !== 'juego' || etapaRef.current !== 'esperando') return;
    const idx = orden[pos];
    if (idx == null) return;
    irA('reaccion');
    const id = agregar({ de: 'yo', texto: ronda.opciones[idx], visto: false });
    sonar('click');
    esperar(() => setMensajes((m) => m.map((x) => (x.id === id ? { ...x, visto: true } : x))), reducido ? 150 : 600);

    if (idx === ronda.correcta) {
      const primerIntento = !errorEnRonda.current;
      tiempos.current.push(performance.now() - inicioEspera.current);
      if (primerIntento) setAciertos((a) => a + 1);
      seguidas.current = primerIntento ? seguidasTras(seguidas.current, true) : 0;
      setReaccion('ok');
      sonar('notif'); sonar('correcto');
      vibrar([30, 30, 60]);
      setAviso({ tipo: 'ok', texto: animoPorSeguidas(seguidas.current) || '¡Respuesta correcta!' });
      esperar(
        () => {
          decir(['¡Me salvaste!', ronda.explicacion ? `Ahh, ya entiendo: ${ronda.explicacion}` : 'Ahora sí lo entiendo, ¡gracias!'], () =>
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
      setFallos((f) => f + 1);
      setTiembla(id);
      setReaccion('mal');
      seguidas.current = seguidasTras(seguidas.current, false);
      const v = vidas - 1;
      setVidas(v);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setAviso({ tipo: 'mal', texto: v <= 0 ? 'Se acabaron las vidas.' : 'Casi. Sigue intentando.' });
      esperar(
        () =>
          decir(['Mmm… eso no funcionó.', v <= 0 ? 'Creo que mejor le pregunto al profe… ¡nos vemos!' : '¿Se te ocurre otra cosa?'], () => {
            if (v <= 0) return finPorVidas();
            setAviso(null);
            setReaccion(null);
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
    seguidas.current = 0;
    setFase('juego');
    iniciarRonda(0, true);
  };

  const reiniciar = () => {
    voz.cancelar();
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    tiempos.current = [];
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
    setFallos(0);
    setDesconexiones(0);
    setMensajes([]);
    setOrden([]);
    setAviso(null);
    setEstado('en-linea');
    setReaccion(null);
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
        color="#4338ca"
        reglas={[`${maxVidas} vidas`, `${SEGUNDOS_CHAT} s por mensaje`, tactil ? 'Toca una respuesta rápida' : 'Teclas 1–4 o A–D']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? `${personaje.nombre} se quedó sin respuestas` : `¡${personaje.nombre} resolvió todas sus dudas gracias a ti!`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { fallos, desconexiones, tiempoMedio: mediaSegundos(tiempos.current) },
          })
        }
      />
    );


  const esperando = etapa === 'esperando';
  const fr = esperando ? (fraccion ?? 1) : 1;
  const poco = esperando && fr < 0.3;
  const textoEstado = estado === 'escribiendo' ? 'escribiendo…' : estado === 'ausente' ? 'desconectada' : 'en línea';
  const cortas = orden.length > 0 && orden.every((idx) => String(ronda.opciones[idx]).length <= 12);
  const inicialNombre = [...personaje.nombre][0]?.toLocaleUpperCase('es') || '?';

  /** Foto del contacto: el emoji del docente o la inicial; el color y un ícono muestran su reacción. */
  const avatar = (grande = false) => (
    <span className={`relative flex shrink-0 items-center justify-center ${grande ? 'chm-avatar-grande' : 'size-[52px]'}`}>
      <span
        className="flex size-full items-center justify-center rounded-full font-black text-[#ffffff]"
        style={{ background: personaje.color, fontSize: grande ? 'clamp(2rem, 6vh, 3.5rem)' : '1.5rem' }}
        aria-hidden="true"
      >
        {personaje.avatar || inicialNombre}
      </span>
      {reaccion && (
        <span
          className={`chm-reaccion chm-reaccion-${reaccion} ${grande ? 'chm-reaccion-grande' : ''}`}
          role="img"
          aria-label={reaccion === 'ok' ? 'Contento' : reaccion === 'mal' ? 'No funcionó' : 'Sin conexión'}
        >
          {reaccion === 'ok' ? <Check className="size-full" strokeWidth={3.5} aria-hidden="true" /> : reaccion === 'mal' ? <X className="size-full" strokeWidth={3.5} aria-hidden="true" /> : <WifiOff className="size-full" strokeWidth={3} aria-hidden="true" />}
        </span>
      )}
      <span className={`chm-estado ${grande ? 'size-5' : 'size-3'} ${estado === 'ausente' ? 'bg-slate-400' : 'bg-[#22c55e]'}`} aria-hidden="true" />
    </span>
  );

  return (
    <div className={`tarjeta chm-tarjeta overflow-hidden ${esVertical ? 'p-1.5!' : ''}`} key={partida}>
      <h2 className="sr-only">{actividad.titulo || 'Chat de misterio'}</h2>
      <FilaEstandar hechas={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} etiqueta={`Mensaje ${i + 1} de ${rondas.length}`} />

      <div className="chm chm-juego">
        {/* Columna del contacto (solo en pantallas anchas): reacción por color e ícono, reloj y avisos. */}
        <aside className="chm-lado">
          <div className="chm-perfil">
            {avatar(true)}
            <p className="mt-3 text-2xl font-black">{personaje.nombre}</p>
            <p className={`text-sm font-bold ${estado === 'escribiendo' ? 'text-teal-600' : 'text-suave'}`}>{textoEstado}</p>
            <div className="mt-4 w-full">
              <div className="chm-reloj" role="img" aria-label={esperando ? 'Tiempo para responder' : 'Esperando'}>
                <span className={poco ? 'chm-reloj-poco' : ''} style={{ transform: `scaleX(${fr})` }} />
              </div>
            </div>
          </div>
          <p
            role="status"
            aria-live="assertive"
            className={`chm-aviso text-center leading-tight font-black ${aviso?.tipo === 'ok' ? 'text-emerald-700' : aviso?.tipo === 'mal' ? 'text-rose-700' : 'text-suave'}`}
          >
            {aviso?.texto || ''}
          </p>
        </aside>

        {/* Teléfono */}
        <div className={`chm-marco${aviso?.tipo === 'ok' ? ' chm-ok' : aviso?.tipo === 'mal' ? ' chm-mal' : ''}`}>
          {/* Cabecera del contacto */}
          <div className="chm-cab relative flex shrink-0 items-center gap-3 px-3 py-2 text-[#ffffff]">
            <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar el mensaje" className="std-oir" />
            <span className="chm-cab-contacto">{avatar(false)}</span>
            <div className="chm-cab-contacto min-w-0 flex-1">
              <p className="truncate text-base leading-tight font-black">{personaje.nombre}</p>
              <p className="truncate text-sm font-bold text-[#e0e7ff]" aria-live="polite">
                {textoEstado}
              </p>
            </div>
          </div>
          {/* Barra de tiempo */}
          <div className="chm-reloj chm-reloj-fino shrink-0" role="img" aria-label={esperando ? 'Tiempo para responder' : 'Esperando'}>
            <span className={poco ? 'chm-reloj-poco' : ''} style={{ transform: `scaleX(${fr})` }} />
          </div>

          {/* Conversación */}
          <div ref={chat} className="chm-fondo relative min-h-0 flex-1 overflow-y-auto px-3 py-3" role="log" aria-label={`Conversación con ${personaje.nombre}`}>
            <ul className="space-y-1.5">
              {mensajes.map((m) =>
                m.de === 'sistema' ? (
                  <li key={m.id} className="chm-entra flex justify-center py-1">
                    <span className="chm-sistema rounded-lg px-3 py-1 text-center text-sm font-bold">{m.texto}</span>
                  </li>
                ) : m.de === 'yo' ? (
                  <li key={m.id} className={`chm-sale flex justify-end ${m.id === tiembla ? 'chm-tiembla' : ''}`}>
                    <div className="chm-propia max-w-[82%] rounded-2xl rounded-br-md px-3 py-2 text-base leading-snug">
                      <span className="sr-only">Tú: </span>
                      <span className="break-words whitespace-pre-line">{m.texto}</span>
                      <span className="mt-0.5 flex items-center justify-end gap-1 text-sm font-semibold text-[#e0e7ff]">
                        {m.hora}
                        {m.visto ? <CheckCheck className="chm-visto size-4 text-[#a5f3fc]" aria-label="Visto" /> : <Check className="size-4" aria-label="Enviado" />}
                      </span>
                    </div>
                  </li>
                ) : (
                  <li key={m.id} className="chm-entra flex justify-start">
                    <div className="chm-ajena max-w-[82%] rounded-2xl rounded-bl-md px-3 py-2 text-base leading-snug">
                      <span className="sr-only">{personaje.nombre}: </span>
                      <span className="break-words whitespace-pre-line">{m.texto}</span>
                      <span className="chm-hora mt-0.5 block text-right text-sm font-semibold">{m.hora}</span>
                    </div>
                  </li>
                ),
              )}
              {estado === 'escribiendo' && (
                <li className="chm-entra flex justify-start" aria-hidden="true">
                  <div className="chm-ajena flex gap-1 rounded-2xl rounded-bl-md px-4 py-3">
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
              <div className={`grid gap-2 ${cortas ? 'grid-cols-2' : 'chm-opciones'} [&>:last-child:nth-child(odd)]:col-span-2`} role="group" aria-label="Respuestas sugeridas">
                {orden.map((idx, pos) => (
                  <button
                    key={`${clave}-${idx}`}
                    type="button"
                    onClick={() => responder(pos)}
                    className="chm-rapida chm-entra flex w-full items-center gap-2.5 rounded-2xl px-3 py-2 text-left text-base leading-snug font-extrabold"
                    style={{ '--chm-c': COLORES[pos], animationDelay: reducido ? undefined : `${pos * 70}ms` }}
                    aria-keyshortcuts={`${pos + 1} ${LETRAS[pos]}`}
                  >
                    {!tactil && (
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#ffffff]/25 text-sm font-black" aria-hidden="true">
                        {pos + 1}
                      </span>
                    )}
                    <span className="min-w-0 flex-1 break-words">{ronda.opciones[idx]}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className={`chm-escribe flex min-h-14 items-center gap-2 rounded-full border px-4 text-sm font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : ''}`}>
                <span className="flex-1">
                  {aviso?.texto ||
                    (estado === 'escribiendo' ? `${personaje.nombre} está escribiendo…` : estado === 'ausente' ? 'Esperando a que vuelva a conectarse…' : 'Leyendo…')}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
  /* Alto: toda la pantalla libre. Dentro de AjusteAPantalla la tarjeta llena el recuadro; fuera, se calcula con dvh. */
  .tarjeta.chm-tarjeta, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta { --std-color: #4338ca; gap: .5rem; background: #eef0f8 !important; border: 2px solid #d0d5ec !important; border-radius: 1.75rem; padding: .6rem; display: flex !important; flex-direction: column; justify-content: stretch !important; min-height: 0; max-width: none; }
  :root.oscuro .tarjeta.chm-tarjeta, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta { background: #1b1d2e !important; border-color: #343a62 !important; }
  .tarjeta.chm-tarjeta { height: calc(100dvh - 8rem); }
  .vista-completa .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta, .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta { height: 100%; }
  .chm-juego { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: .6rem; }
  .chm-lado { display: none; }
  .chm-marco {
    flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; width: 100%;
    border-radius: 1.5rem; background: var(--chm-barra); box-shadow: 0 0 0 2px #c7cdee;
  }
  .chm-cab { background: #4338ca; }
  /* Pantallas anchas: el contacto a la izquierda y la conversación ocupa todo el resto, con todo el alto. */
  @media (min-width: 52rem) and (min-height: 28rem) {
    .chm-juego { display: grid; grid-template-columns: minmax(13rem, 18rem) minmax(0, 1fr); gap: .8rem; }
    .chm-lado { display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: .6rem; min-height: 0; padding-block: .15rem; }
    .chm-perfil { display: flex; flex-direction: column; align-items: center; width: 100%; padding: 1rem .9rem; border-radius: 1.5rem; }
    .chm-cab-contacto { display: none !important; }
    .chm-cab { justify-content: flex-start; padding-block: .35rem !important; }
    .chm-reloj-fino { display: none; }
    .chm-opciones { grid-template-columns: 1fr 1fr; }
    .chm-ajena, .chm-propia { max-width: min(70%, 34rem); }
    .chm-fondo { padding-inline: 1.25rem; }
  }
  @media (min-width: 52rem) and (max-height: 520px) {
    .chm-juego { grid-template-columns: minmax(11rem, 14rem) minmax(0, 1fr); }
    .chm-perfil { padding: .5rem; }
    .chm-perfil > p:first-of-type { margin-top: .35rem; font-size: 1.15rem; }
    .chm-avatar-grande { width: clamp(4rem, 26vh, 6rem); height: clamp(4rem, 26vh, 6rem); }
  }
  .chm-aviso { min-height: 1.25rem; font-size: 1rem; }
  .chm-avatar-grande { width: clamp(6rem, 20vh, 9rem); height: clamp(6rem, 20vh, 9rem); }
  .chm {
    --chm-fondo: #f3f4fb; --chm-ajena: #ffffff; --chm-ajena-txt: #0f172a; --chm-hora: #64748b;
    --chm-sis-bg: #e8eaf6; --chm-sis-txt: #3730a3;
    --chm-barra: #ffffff; --chm-barra-txt: #1e1b4b; --chm-barra-borde: #e0e3f3;
    --chm-perfil: #ffffff; --chm-pista: #e0e3f3;
  }
  :root.oscuro .chm {
    --chm-fondo: #15172a; --chm-ajena: #262a47; --chm-ajena-txt: #e8eaf6; --chm-hora: #a5b4fc;
    --chm-sis-bg: #2a2f55; --chm-sis-txt: #c7d2fe;
    --chm-barra: #121423; --chm-barra-txt: #e8eaf6; --chm-barra-borde: #2f3560;
    --chm-perfil: #23263a; --chm-pista: #2f3560;
  }
  :root.oscuro .chm-marco { box-shadow: 0 0 0 2px #343a62; background: #121423; }
  .chm-perfil { background: var(--chm-perfil); box-shadow: 0 0 0 2px #d0d5ec; }
  :root.oscuro .chm-perfil { box-shadow: 0 0 0 2px #343a62; }
  .chm-cab .std-oir { color: #4338ca; }
  .chm-fondo { background-color: var(--chm-fondo); }
  .chm-ajena { background: var(--chm-ajena); color: var(--chm-ajena-txt); box-shadow: 0 0 0 1px var(--chm-barra-borde); }
  .chm-propia { background: #4338ca; color: #ffffff; }
  .chm-hora { color: var(--chm-hora) }
  .chm-dot { background: #818cf8; animation: chm-dot 1s ease-in-out infinite }
  .chm-sistema { background: var(--chm-sis-bg); color: var(--chm-sis-txt) }
  .chm-barra { background: var(--chm-barra); color: var(--chm-barra-txt); border-color: var(--chm-barra-borde) }
  .chm-escribe { border-color: var(--chm-barra-borde); opacity: .9 }
  .chm-rapida { background: var(--chm-c); color: #ffffff; min-height: 3.5rem; transition: transform .12s ease-out, filter .15s; font-weight: 800; }
  .chm-rapida:hover { filter: brightness(1.1) }
  .chm-rapida:active { transform: scale(.98) }
  .chm-rapida:focus-visible { outline: 3px solid #f59e0b; outline-offset: 3px }
  .chm-reloj { height: .5rem; border-radius: 9999px; overflow: hidden; background: var(--chm-pista) }
  .chm-reloj > span { display: block; height: 100%; transform-origin: left; transition: transform .15s linear; background: #0f766e; }
  .chm-reloj > .chm-reloj-poco { background: #d97706; }
  .chm-reloj-fino { height: .3rem; border-radius: 0 }
  .chm-estado { position: absolute; right: 6%; bottom: 6%; border-radius: 9999px; border: 2px solid #ffffff; }
  .chm-reaccion { position: absolute; top: -.2rem; right: -.35rem; display: grid; place-items: center; width: 1.5rem; height: 1.5rem; padding: .3rem; border-radius: 9999px; border: 2px solid #ffffff; color: #ffffff; }
  .chm-reaccion-grande { width: 2.25rem; height: 2.25rem; padding: .45rem; top: 0; right: -.6rem; }
  .chm-reaccion-ok { background: #059669; } .chm-reaccion-mal { background: #e11d48; } .chm-reaccion-ausente { background: #64748b; }
  @keyframes chm-entra { 0% { opacity: 0; transform: translateY(16px) scale(.7) } 55% { opacity: 1; transform: translateY(-4px) scale(1.05) } 80% { transform: translateY(1px) scale(.99) } 100% { opacity: 1; transform: none } }
  @keyframes chm-sale { 0% { opacity: 0; transform: translateX(24px) scale(.75) } 55% { opacity: 1; transform: translateX(-4px) scale(1.04) } 100% { opacity: 1; transform: none } }
  .chm-entra { animation: chm-entra .5s cubic-bezier(.3,1.2,.5,1) backwards; transform-origin: bottom left }
  .chm-sale { animation: chm-sale .45s cubic-bezier(.3,1.2,.5,1) backwards; transform-origin: bottom right }
  @keyframes chm-dot { 0%, 60%, 100% { transform: translateY(0) scale(1); opacity: .45 } 30% { transform: translateY(-6px) scale(1.2); opacity: 1 } }
  @keyframes chm-pop { from { opacity: 0; transform: scale(0) rotate(-60deg) } 60% { transform: scale(1.25) } }
  @keyframes chm-flash { 0% { opacity: 0 } 25% { opacity: 1 } 100% { opacity: 0 } }
  @keyframes chm-visto { from { opacity: 0; transform: scale(.3) } 60% { transform: scale(1.3) } }
  .chm-reaccion { animation: chm-pop .5s cubic-bezier(.34,1.56,.64,1) backwards }
  .chm-visto { animation: chm-visto .45s cubic-bezier(.34,1.56,.64,1) backwards }
  .chm-marco { position: relative }
  .chm-ok::after, .chm-mal::after { content: ""; position: absolute; inset: 0; z-index: 5; pointer-events: none; animation: chm-flash .8s ease-out forwards }
  .chm-ok::after { background: radial-gradient(circle at 50% 60%, #4ade8055, transparent 65%) }
  .chm-mal::after { box-shadow: inset 0 0 50px 6px #e11d4866 }
  .chm-escribe > span { animation: chm-entra .45s cubic-bezier(.3,1.2,.5,1) backwards }
  @keyframes chm-tiembla { 0%, 100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 50% { transform: translateX(5px) } 75% { transform: translateX(-3px) } }
  .chm-tiembla { animation: chm-sale .45s cubic-bezier(.3,1.2,.5,1) backwards, chm-tiembla .4s .2s ease-in-out }
  @media (prefers-reduced-motion: reduce) { .chm-entra, .chm-sale, .chm-dot, .chm-tiembla, .chm-reaccion, .chm-visto, .chm-ok::after, .chm-mal::after, .chm-escribe > span { animation: none !important } .chm-reloj > span { transition: none } }
  @media (max-width: 640px) { .tarjeta.chm-tarjeta, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta { padding: .4rem; } .chm-marco { border-radius: 1.2rem; } }
  /* Celular horizontal: la conversación a la izquierda y las respuestas a la derecha (todo el alto para leer) */
  @media (orientation: landscape) and (max-height: 520px) and (min-width: 36rem) {
    .chm-marco { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); grid-template-rows: auto auto minmax(0, 1fr); }
    .chm-marco > .chm-cab, .chm-marco > .chm-reloj-fino { grid-column: 1 / -1; }
    .chm-marco > .chm-fondo { grid-column: 1; grid-row: 3; }
    .chm-marco > .chm-barra { grid-column: 2; grid-row: 3; border-top: 0; border-left: 2px solid var(--chm-barra-borde); overflow-y: auto; display: flex; flex-direction: column; justify-content: center; }
    .chm-marco > .chm-barra .grid { grid-template-columns: 1fr; }
    .chm-marco > .chm-barra .grid > * { grid-column: auto !important; }
    .chm-reloj-fino { display: block; }
  }
  /* Celular horizontal: todo más compacto */
  @media (max-height: 520px) {
    .tarjeta.chm-tarjeta, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.chm-tarjeta { padding: .35rem; }
    .chm-fondo { padding-block: .4rem !important; }
    .chm-rapida { min-height: 3rem; padding-block: .25rem; }
    .chm-barra { padding-top: .35rem !important; padding-bottom: .4rem !important; }
  }
`;
