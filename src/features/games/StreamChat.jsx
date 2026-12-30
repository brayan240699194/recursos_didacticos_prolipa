import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MessagesSquare, Minus, Pause, Pin, Volume2, X } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { Chispas, FinJuego, InicioJuego, useCuentaRegresiva } from './comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { SEGUNDOS_RONDA, evaluarFijado, generarBloque, normalizarRondas, velocidadChat } from '../../dominio/juegos/streamLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Moderador del directo (stream-chat)
// Un streamer hace una pregunta a su chat. Los mensajes suben despacio: algunos traen la respuesta correcta,
// otros datos falsos y unos pocos son ruido («jajaja», «saludos desde Quito»…).
// Toca (o Tab/↑↓ + Enter) el mensaje correcto para fijarlo antes de que desaparezca.
// - Correcto: se fija arriba. Dato falso: borde rojo y −1 vida. Distractor: aviso suave. Sin fijar en ~20 s: −1 vida.
// - Cada mensaje tiene un botón para escucharlo: mientras suena, el chat y el reloj se detienen.
//
// Pausa al pasar el ratón: con el puntero encima de un mensaje el chat se detiene (facilita el clic
// preciso), pero el reloj de la ronda NO se detiene y tampoco llegan mensajes nuevos, así que quedarse
// quieto no da ventaja. Con el teclado (foco visible) el chat va al 30 %: se sigue viendo llegar
// mensajes nuevos. En táctil no hay "hover": un solo toque fija directamente (lo más rápido en móvil).
//
// { tipo: "stream-chat", titulo?, instruccion?, streamer?: string | { nombre }, segundos?,
//   distractores?: string[], rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const GAP = 8; // px entre mensajes
const FACTOR_FOCO = 0.3; // velocidad con foco de teclado dentro del chat

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
const prefiereReducido = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function StreamChat({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = useMemo(() => normalizarRondas(actividad), [actividad]);
  const segundos = Number(actividad.segundos) > 0 ? Number(actividad.segundos) : SEGUNDOS_RONDA;
  const streamer = (typeof actividad.streamer === 'string' ? actividad.streamer : actividad.streamer?.nombre) || 'NovaKai';
  const extraDistractores = Array.isArray(actividad.distractores) ? actividad.distractores : [];
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);
  const voz = useSpeechSynthesis();

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('jugar'); // jugar | pausa
  const [i, setI] = useState(0);
  const [intento, setIntento] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [stats, setStats] = useState({ ok: 0, falsos: 0, distractores: 0, agotados: 0 });
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [mensajes, setMensajes] = useState([]);
  const [marcas, setMarcas] = useState({}); // id → 'falso' | 'nada'
  const [fijado, setFijado] = useState(null);
  const [partida, setPartida] = useState(0);
  const [pausaHover, setPausaHover] = useState(false);

  const ronda = rondas[i];
  const escuchando = voz.hablando;

  // Simulación del chat en refs (60 fps sin re-renderizar React)
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const escuchandoRef = useRef(false);
  escuchandoRef.current = escuchando;
  const velRef = useRef(velocidadChat(0, reducido));
  const mensajesRef = useRef([]);
  const pos = useRef(new Map()); // id → { y, h }  (y = px que subió el borde inferior)
  const nodos = useRef(new Map()); // id → <div> de la fila del mensaje
  const cola = useRef([]);
  const bloque = useRef(0);
  const sigId = useRef(0);
  const rondaRef = useRef(ronda);
  rondaRef.current = ronda;
  const contenedor = useRef(null);
  const hoverId = useRef(null);
  const focoTeclado = useRef(false);
  const refocar = useRef(false);
  const timers = useRef(new Set());
  const seguidas = useRef(0); // aciertos seguidos a la primera (interno: no se muestra)
  const falloRonda = useRef(false);

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** Nuevo intento de una ronda: chat limpio, reloj a cero y velocidad según la ronda. */
  const prepararIntento = (indice) => {
    mensajesRef.current = [];
    pos.current.clear();
    nodos.current.clear();
    cola.current = [];
    bloque.current = 0;
    hoverId.current = null;
    voz.cancelar();
    setPausaHover(false);
    rondaRef.current = rondas[indice];
    setMensajes([]);
    setMarcas({});
    setFijado(null);
    velRef.current = velocidadChat(indice, reducido);
    setIntento((n) => n + 1);
    setEstado('jugar');
    estadoRef.current = 'jugar';
  };

  const siguiente = () => {
    setAviso(null);
    falloRonda.current = false;
    if (i + 1 >= rondas.length) setFase('fin');
    else {
      setI(i + 1);
      prepararIntento(i + 1);
    }
  };

  const perderVida = (texto) => {
    const v = vidas - 1;
    setVidas(v);
    vibrar([100, 50, 100]);
    falloRonda.current = true;
    seguidas.current = seguidasTras(seguidas.current, false);
    setAviso({ tipo: 'mal', texto: v <= 0 ? 'Se acabaron las vidas.' : texto });
    return v;
  };

  const fraccion = useCuentaRegresiva(segundos, fase === 'juego' && estado === 'jugar' && !escuchando, () => {
    if (estadoRef.current !== 'jugar') return;
    setEstado('pausa');
    estadoRef.current = 'pausa';
    setStats((s) => ({ ...s, agotados: s.agotados + 1 }));
    sonar('choque');
    const correcta = ronda.opciones[ronda.correcta];
    const v = perderVida(revelarCorrecta() ? `Se acabó el tiempo. Era «${correcta}».` : 'Se acabó el tiempo.');
    esperar(() => {
      if (v <= 0) return setFase('fin');
      setAviso(null);
      prepararIntento(i);
    }, 2000);
  }, `${partida}-${intento}`);

  /** El estudiante fija un mensaje. */
  const fijar = (m) => {
    if (fase !== 'juego' || estadoRef.current !== 'jugar' || marcas[m.id]) return;
    voz.cancelar();
    const r = evaluarFijado(m);
    if (r === 'correcto') {
      setEstado('pausa');
      estadoRef.current = 'pausa';
      setStats((s) => ({ ...s, ok: s.ok + 1 }));
      setAciertos((a) => a + 1);
      setFijado(m);
      seguidas.current = falloRonda.current ? 0 : seguidasTras(seguidas.current, true);
      const animo = animoPorSeguidas(seguidas.current);
      sonar('notif'); sonar('moneda');
      esperar(() => sonar('correcto'), 140);
      vibrar([40, 30, 80]);
      setAviso({ tipo: 'ok', texto: `${animo || '¡Fijado!'}${ronda.explicacion ? ` ${ronda.explicacion}` : ''}` });
      esperar(siguiente, 2600 + Math.min(3000, (ronda.explicacion || '').length * 35));
    } else if (r === 'falso') {
      setMarcas((x) => ({ ...x, [m.id]: 'falso' }));
      setStats((s) => ({ ...s, falsos: s.falsos + 1 }));
      sonar('incorrecto');
      const v = perderVida('Ese dato es falso. Sigue buscando.');
      setEstado('pausa');
      estadoRef.current = 'pausa';
      esperar(() => {
        if (v <= 0) return setFase('fin');
        setEstado('jugar');
        estadoRef.current = 'jugar';
      }, v <= 0 ? 1600 : 650);
    } else {
      setMarcas((x) => ({ ...x, [m.id]: 'nada' }));
      setStats((s) => ({ ...s, distractores: s.distractores + 1 }));
      sonar('paso');
      setAviso({ tipo: 'info', texto: 'Ese comentario no responde la pregunta.' });
    }
  };

  // ---------- Bucle del chat ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      raf = requestAnimationFrame(cuadro);
      const dt = Math.min(0.05, (t - anterior) / 1000);
      anterior = t;
      if (document.hidden) return;
      const cont = contenedor.current;
      const pausa = estadoRef.current === 'pausa';
      const factor = pausa || escuchandoRef.current || hoverId.current != null ? 0 : focoTeclado.current ? FACTOR_FOCO : 1;
      const avance = velRef.current * factor * dt;
      const H = cont?.clientHeight || 300;
      const quitar = [];
      for (const m of mensajesRef.current) {
        const nodo = nodos.current.get(m.id);
        if (!nodo) continue;
        let p = pos.current.get(m.id);
        if (!p) {
          const h = nodo.offsetHeight || 40;
          p = { y: -h, h };
          pos.current.set(m.id, p);
        }
        p.y += avance;
        nodo.style.transform = `translate3d(0, ${(-p.y).toFixed(1)}px, 0)`;
        // Solo los mensajes visibles entran en el orden de tabulación
        const visible = p.y > -p.h * 0.4 && p.y < H - p.h * 0.4;
        const tab = visible ? 0 : -1;
        const boton = nodo.firstElementChild;
        if (boton && boton.tabIndex !== tab) {
          boton.tabIndex = tab;
          if (nodo.lastElementChild !== boton) nodo.lastElementChild.tabIndex = tab;
        }
        if (p.y >= H) quitar.push(m.id);
      }
      if (quitar.length) {
        for (const id of quitar) {
          if (nodos.current.get(id)?.contains(document.activeElement)) refocar.current = true;
          pos.current.delete(id);
          nodos.current.delete(id);
        }
        mensajesRef.current = mensajesRef.current.filter((m) => !quitar.includes(m.id));
        setMensajes(mensajesRef.current);
      }
      // Nuevo mensaje cuando el último ya entró del todo
      const ultimo = mensajesRef.current[mensajesRef.current.length - 1];
      const pu = ultimo && pos.current.get(ultimo.id);
      if (factor > 0 && rondaRef.current && (!ultimo || (pu && pu.y >= GAP))) {
        if (!cola.current.length) {
          cola.current = generarBloque(rondaRef.current, { bloque: bloque.current, idInicial: sigId.current, distractores: extraDistractores });
          sigId.current += cola.current.length;
          bloque.current += 1;
        }
        mensajesRef.current = [...mensajesRef.current, cola.current.shift()];
        setMensajes(mensajesRef.current);
      }
    };
    raf = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  // Si el mensaje con foco salió por arriba, el foco pasa al siguiente visible
  useLayoutEffect(() => {
    if (!refocar.current) return;
    refocar.current = false;
    const sig = contenedor.current?.querySelector('button[data-msg][tabindex="0"]:not([aria-disabled])');
    (sig || contenedor.current)?.focus({ preventScroll: true });
  }, [mensajes]);

  // ---------- Teclado: ↑/↓ recorren los mensajes visibles ----------
  const teclaChat = (e) => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    const lista = [...(contenedor.current?.querySelectorAll('button[data-msg]') || [])].filter((b) => b.tabIndex === 0);
    if (!lista.length) return;
    e.preventDefault();
    const idx = lista.indexOf(document.activeElement);
    let n;
    if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = lista.length - 1;
    else if (idx === -1) n = e.key === 'ArrowUp' ? lista.length - 1 : 0;
    else n = Math.max(0, Math.min(lista.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1)));
    lista[n].focus({ preventScroll: true });
    focoTeclado.current = true;
  };

  const empezar = () => {
    sigId.current = 0;
    seguidas.current = 0;
    falloRonda.current = false;
    setFase('juego');
    prepararIntento(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
    setStats({ ok: 0, falsos: 0, distractores: 0, agotados: 0 });
    setAviso(null);
    voz.cancelar();
    setPartida((n) => n + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={MessagesSquare}
        titulo={actividad.titulo || 'Moderador del directo'}
        instruccion={actividad.instruccion || `${streamer} pregunta al chat. Fija el mensaje con la respuesta correcta antes de que desaparezca.`}
        color="#6d28d9"
        reglas={[`${maxVidas} vidas`, `${segundos} s por pregunta`, 'Dato falso = −1 vida', tactil ? 'Toca el mensaje que responde' : 'Clic en el mensaje · o Tab/↑↓ y Enter']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? 'Se acabaron las vidas.' : '¡Directo terminado!'}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: {
              fijadosCorrectos: stats.ok,
              fijadosIncorrectos: stats.falsos,
              distractoresFijados: stats.distractores,
              tiemposAgotados: stats.agotados,
            },
          })
        }
      />
    );

  return (
    <div className="tarjeta stc-tema" key={partida}>
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
      <h2 className="sr-only">{actividad.titulo || 'Moderador del directo'}</h2>

      <div className="stc-app">
        {/* ---------- Encabezado de la transmisión y pregunta ---------- */}
        <div className="stc-izq">
          <FilaEstandar hechas={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} etiqueta={`Pregunta ${i + 1} de ${rondas.length}`}>
          </FilaEstandar>
          <div className="stc-tiempo" aria-hidden="true">
            <i className={(fraccion ?? 1) < 0.25 ? 'stc-tiempo-poco' : ''} style={{ width: `${Math.max(0, fraccion ?? 1) * 100}%` }} />
          </div>

          {/* Pregunta del streamer */}
          <div className="std-pregunta stc-pregunta">
            <BotonEscuchar texto={`Chat, ${ronda.pregunta}`} etiqueta="Escuchar pregunta" className="std-oir" />
            <h2>{ronda.pregunta}</h2>
          </div>

          {/* Recuadro del streamer en la esquina, como en una transmisión en vivo */}
          <div className="stc-cam" role="img" aria-label={`${streamer}, en vivo`}>
            <svg viewBox="0 0 100 120" aria-hidden="true">
              <defs>
                <linearGradient id="stc-fondo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7c3aed" /><stop offset="1" stopColor="#be185d" /></linearGradient>
              </defs>
              <rect width="100" height="120" fill="url(#stc-fondo)" />
              <g className="stc-persona">
                <path d="M12 120 C14 92 30 86 50 86 C70 86 86 92 88 120 Z" fill="#1e293b" />
                <rect x="43" y="72" width="14" height="18" rx="6" fill="#f2b98b" />
                <circle cx="50" cy="52" r="24" fill="#f2b98b" />
                <path d="M26 50 C24 26 40 22 52 24 C68 24 78 36 74 52 C70 42 62 38 50 38 C40 38 32 42 26 50 Z" fill="#334155" />
                <circle cx="41" cy="54" r="2.8" fill="#0f172a" /><circle cx="59" cy="54" r="2.8" fill="#0f172a" />
                <ellipse className="stc-boca" cx="50" cy="65" rx="6" ry="3.4" fill="#9f1239" />
                <path d="M24 52 C22 24 78 24 76 52" fill="none" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
                <rect x="19" y="46" width="9" height="16" rx="4.5" fill="#f59e0b" /><rect x="72" y="46" width="9" height="16" rx="4.5" fill="#f59e0b" />
                <path d="M26 60 C28 70 36 70 42 68" fill="none" stroke="#0f172a" strokeWidth="2.6" strokeLinecap="round" />
                <circle cx="43" cy="68" r="3" fill="#0f172a" />
              </g>
            </svg>
            <span className="stc-envivo"><span className="stc-punto" aria-hidden="true" /> EN VIVO</span>
            <span className="stc-streamer">{streamer}</span>
          </div>
        </div>

        {/* ---------- Chat en vivo: ocupa todo el alto que sobra ---------- */}
        <div
          ref={contenedor}
          tabIndex={-1}
          role="group"
          aria-label="Chat en vivo. Recorre los mensajes con Tab o las flechas y pulsa Enter para fijar el que responde la pregunta."
          className="stc-chat"
          onKeyDown={teclaChat}
          onScroll={(e) => {
            e.currentTarget.scrollTop = 0;
          }}
          onFocus={(e) => {
            let visible = false;
            try {
              visible = e.target.matches(':focus-visible');
            } catch {
              visible = false;
            }
            focoTeclado.current = visible && e.target.dataset?.msg != null;
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) focoTeclado.current = false;
          }}
        >
          {mensajes.map((m) => {
            const marca = marcas[m.id];
            return (
              <div
                key={m.id}
                ref={(n) => {
                  if (n) nodos.current.set(m.id, n);
                }}
                className="stc-fila"
                style={{ transform: 'translate3d(0, 100%, 0)' }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'mouse') return;
                  hoverId.current = m.id;
                  setPausaHover(true);
                }}
                onPointerLeave={() => {
                  if (hoverId.current !== m.id) return;
                  hoverId.current = null;
                  setPausaHover(false);
                }}
              >
                <button
                  type="button"
                  data-msg={m.id}
                  aria-disabled={marca ? 'true' : undefined}
                  onClick={() => fijar(m)}
                  aria-label={`${m.usuario}: ${m.texto}${marca === 'falso' ? '. Dato falso' : marca === 'nada' ? '. No responde' : '. Pulsa para fijar'}`}
                  className={`stc-msg ${marca === 'falso' ? 'stc-falso' : marca === 'nada' ? 'stc-nada' : ''}`}
                >
                  <span className="min-w-0 flex-1 break-words">
                    <span className="font-black" style={{ color: m.color }}>
                      {m.usuario}
                    </span>
                    <span className="text-[#b6bdd3]">: </span>
                    <span className="text-[#f1f3fa]">{m.texto}</span>
                  </span>
                  {marca === 'falso' ? <X className="stc-marca-icono" aria-hidden="true" strokeWidth={3} /> : marca === 'nada' ? <Minus className="stc-marca-icono" aria-hidden="true" strokeWidth={3} /> : null}
                </button>
                {voz.soportado && (
                  <button type="button" className="stc-oir" onClick={() => voz.hablar(m.texto)} aria-label={`Escuchar el mensaje de ${m.usuario}`} title="Escuchar este mensaje">
                    <Volume2 className="size-5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}

          {(pausaHover || escuchando) && estado === 'jugar' && (
            <span className="stc-pausa">
              <Pause className="size-3.5 fill-current" aria-hidden="true" /> Pausa
            </span>
          )}

          {/* Mensaje fijado */}
          {fijado && <Chispas key={`ch${fijado.id}`} x="50%" y="2.2rem" color="#4ade80" />}
          {fijado && (
            <div className="stc-fijar" key={`fj${fijado.id}`}>
              <p className="stc-fijar-t">
                <Pin className="stc-chincheta size-4" aria-hidden="true" /> Fijado
              </p>
              <p className="mt-0.5 text-base leading-snug">
                <span className="font-black" style={{ color: fijado.color }}>
                  {fijado.usuario}
                </span>
                <span className="text-[#b6bdd3]">: </span>
                <span className="font-bold text-[#ffffff]">{fijado.texto}</span>
              </p>
            </div>
          )}

          {/* Aviso del resultado: flota sobre el chat, no ocupa espacio */}
          {aviso && (
            <p className={`stc-aviso ${aviso.tipo === 'ok' ? 'stc-aviso-ok' : aviso.tipo === 'mal' ? 'stc-aviso-mal' : 'stc-aviso-info'}`}>{aviso.texto}</p>
          )}
        </div>
      </div>

      <p role="status" aria-live="assertive" className="sr-only">
        {aviso?.texto || ''}
      </p>
    </div>
  );
}

// Pantalla completa: la tarjeta llena el alto libre; encabezado y pregunta (izquierda) y chat (derecha) en pantallas anchas.
const ESTILOS = `
.tarjeta.stc-tema, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.stc-tema { background: #eceef7 !important; border: 2px solid #cfd3ea !important; border-radius: 1.75rem; padding: .6rem; display: flex !important; flex-direction: column; justify-content: stretch !important; min-height: 0; max-width: none; overflow: hidden; }
:root.oscuro .tarjeta.stc-tema, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.stc-tema { background: #1b1e30 !important; border-color: #343a62 !important; }
.tarjeta.stc-tema { height: calc(100dvh - 8rem); }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.stc-tema, .ajuste-caja > .modo-juego > .tarjeta.stc-tema { height: 100%; }
.stc-app { --std-color: #6d28d9; flex: 1; min-height: 0; display: flex; flex-direction: column; gap: .5rem; padding: .5rem; border-radius: 1.4rem; background: #252a45; color: #e6e9f2; }
.stc-izq { display: flex; flex-direction: column; gap: .5rem; min-height: 0; flex: 0 0 auto; }
.stc-envivo { flex: none; white-space: nowrap; display: inline-flex; align-items: center; gap: .35rem; background: #b91c1c; color: #fff; border-radius: .4rem; padding: .15rem .5rem; font-size: .875rem; font-weight: 900; letter-spacing: .04em; }
.stc-punto { display: inline-block; width: .5rem; height: .5rem; border-radius: 9999px; background: #fff; }
.stc-streamer { flex: 0 1 auto; font-weight: 800; font-size: .95rem; color: #e6e9f2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.stc-app .std-prog .std-hecha { background: #c4b5fd; }
.stc-app .std-prog .std-actual { background: #252a45; border-color: #c4b5fd; }
.stc-app .std-prog i:not(.std-hecha):not(.std-actual) { background: #ffffff3d; }
.stc-tiempo { height: .5rem; border-radius: 9999px; background: #ffffff24; overflow: hidden; flex: none; }
.stc-tiempo > i { display: block; height: 100%; border-radius: 9999px; background: #a78bfa; transition: width .15s linear; }
.stc-tiempo > i.stc-tiempo-poco { background: #f59e0b; }
.stc-pregunta h2 { font-size: clamp(1rem, 3.2vmin, 1.4rem); text-wrap: auto; }
.stc-izq { position: relative; }
.stc-cam { position: absolute; z-index: 3; right: .5rem; top: calc(100% + .5rem); width: 5.4rem; aspect-ratio: 5 / 6; border-radius: .9rem; overflow: hidden; border: 2px solid #fff; box-shadow: 0 10px 22px -10px rgb(0 0 0 / .6); animation: stc-cam-entra .5s .2s cubic-bezier(.2,.9,.3,1.4) backwards; }
.stc-cam svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.stc-cam .stc-envivo { position: absolute; left: .25rem; top: .25rem; display: inline-flex; align-items: center; gap: .25rem; padding: .1rem .35rem; border-radius: .35rem; background: #dc2626; color: #fff; font-size: .62rem; font-weight: 900; letter-spacing: .04em; }
.stc-cam .stc-streamer { position: absolute; left: 0; right: 0; bottom: 0; padding: .15rem .3rem; background: rgb(15 23 42 / .72); color: #fff; font-size: .68rem; font-weight: 800; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stc-persona { transform-origin: 50% 100%; animation: stc-respira 3s ease-in-out infinite; }
.stc-boca { transform-box: fill-box; transform-origin: 50% 50%; animation: stc-habla .6s ease-in-out infinite alternate; }
@keyframes stc-respira { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px) scale(1.015); } }
@keyframes stc-habla { from { transform: scaleY(.35); } to { transform: scaleY(1.3); } }
@keyframes stc-cam-entra { from { opacity: 0; transform: translateY(-10px) scale(.7); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .stc-cam, .stc-persona, .stc-boca { animation: none; } }
.stc-chat { position: relative; flex: 1; min-height: 8rem; overflow: hidden; border-radius: 1rem; background: #2d3355; outline: none; -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 10%, #000 100%); mask-image: linear-gradient(to bottom, transparent 0, #000 10%, #000 100%); }
.stc-fila { position: absolute; inset-inline: 0; bottom: 0; display: flex; gap: .4rem; padding: 0 .4rem; will-change: transform; }
.stc-msg { position: relative; overflow: hidden; animation: stc-entra .65s cubic-bezier(.34,1.56,.64,1) backwards; transform-origin: left bottom; flex: 1; min-width: 0; min-height: 3.5rem; display: flex; align-items: center; gap: .5rem; margin-block: 2px; padding: .4rem .7rem; border-radius: .9rem; text-align: left; font-size: 1rem; line-height: 1.3; background: #ffffff14; border: 2px solid #ffffff22; cursor: pointer; outline: none; transition: border-color .12s, background .12s; }
.stc-msg:hover, .stc-msg:focus-visible { border-color: #c7d2fe; background: #ffffff1f; }
.stc-msg:active { transform: scale(.99); }
.stc-msg.stc-falso { background: #7f1d1d; border-color: #f87171; cursor: default; animation: stc-sacude .45s ease-in-out; }
.stc-falso::before { content: ""; position: absolute; left: .6rem; right: .6rem; top: 50%; height: 3px; border-radius: 3px; background: #fecaca; transform-origin: left; animation: stc-tacha .45s .1s ease-out backwards; pointer-events: none; }
.stc-falso::after { content: ""; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 35%, #ffffff66 50%, transparent 65%); animation: stc-barrido .6s ease-out forwards; pointer-events: none; }
.stc-nada { animation: stc-apaga .4s ease-out; }
.stc-punto { animation: stc-vivo 1.2s ease-in-out infinite; }
.stc-aviso { animation: stc-aviso-in .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.stc-fijar { animation: stc-fija .6s cubic-bezier(.34,1.56,.64,1) backwards; box-shadow: 0 0 0 0 #4ade8099; }
.stc-chincheta { transform-origin: 50% 90%; animation: stc-clava .6s .15s cubic-bezier(.34,1.56,.64,1) backwards; }
@keyframes stc-entra { 0% { opacity: 0; transform: translateX(-1.4rem) scale(.8); } 60% { opacity: 1; transform: translateX(.3rem) scale(1.03); } 100% { transform: none; } }
@keyframes stc-sacude { 0%, 100% { transform: none; } 20% { transform: translateX(-8px); } 40% { transform: translateX(7px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(2px); } }
@keyframes stc-tacha { from { transform: scaleX(0); } }
@keyframes stc-barrido { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@keyframes stc-apaga { from { transform: scale(1.04); opacity: 1; } }
@keyframes stc-vivo { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.75); } }
@keyframes stc-aviso-in { from { opacity: 0; transform: translateY(.7rem) scale(.85); } }
@keyframes stc-fija { 0% { opacity: 0; transform: translateY(-1.5rem) scale(.9); } 100% { opacity: 1; transform: none; } }
@keyframes stc-clava { from { transform: rotate(-70deg) translateY(-.6rem); opacity: 0; } }
.stc-msg.stc-nada { opacity: .55; border-style: dashed; cursor: default; }
.stc-marca-icono { flex: none; width: 1.5rem; height: 1.5rem; }
.stc-falso .stc-marca-icono { color: #fecaca; }
.stc-oir { flex: none; display: grid; place-items: center; width: 3.5rem; min-height: 3.5rem; margin-block: 2px; border-radius: .9rem; background: #ffffff1a; color: #e0e7ff; border: 2px solid #ffffff22; outline: none; }
.stc-oir:hover, .stc-oir:focus-visible { background: #ffffff2e; border-color: #c7d2fe; }
.stc-pausa { position: absolute; top: .4rem; right: .5rem; z-index: 25; display: inline-flex; align-items: center; gap: .25rem; background: #e0e7ff; color: #1e1b4b; border-radius: .4rem; padding: .1rem .5rem; font-size: .875rem; font-weight: 900; }
.stc-fijar { position: absolute; inset-inline: .4rem; top: .4rem; z-index: 20; border-radius: .9rem; background: #1f3a2f; border: 2px solid #4ade80; padding: .6rem .75rem; }
.stc-fijar-t { display: flex; align-items: center; gap: .3rem; font-size: .875rem; font-weight: 900; letter-spacing: .05em; text-transform: uppercase; color: #86efac; }
.stc-aviso { position: absolute; left: .5rem; right: .5rem; bottom: .5rem; z-index: 30; margin: 0; padding: .5rem .75rem; border-radius: .9rem; text-align: center; font-size: .95rem; font-weight: 800; line-height: 1.25; }
.stc-aviso-ok { background: #047857; color: #fff; } .stc-aviso-mal { background: #be123c; color: #fff; } .stc-aviso-info { background: #e0e7ff; color: #1e1b4b; }
/* Pantalla ancha o celular girado: encabezado y pregunta a la izquierda, chat a la derecha con todo el alto */
@media (orientation: landscape) and (min-width: 40rem) {
  .stc-app { flex-direction: row; }
  .stc-izq { flex: 1 1 0; min-width: 0; }
  .stc-pregunta { flex: 1; }
  .stc-chat { flex: 1.1 1 0; min-width: 0; min-height: 0; }
}

@media (max-height: 520px) {
  .tarjeta.stc-tema, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.stc-tema { padding: .35rem; }
  .stc-app { padding: .35rem; gap: .35rem; }
  .stc-pregunta { padding: .35rem .55rem; }
}
@media (max-width: 640px) { .tarjeta.stc-tema, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.stc-tema { padding: .4rem; } }
@media (prefers-reduced-motion: reduce) { .stc-tiempo > i { transition: none } .stc-msg, .stc-falso::before, .stc-falso::after, .stc-nada, .stc-punto, .stc-aviso, .stc-fijar, .stc-chincheta { animation: none !important } }
`;
