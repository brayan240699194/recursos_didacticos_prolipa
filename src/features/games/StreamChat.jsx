import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Hand, Keyboard, MessagesSquare } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import { SEGUNDOS_RONDA, evaluarFijado, fluctuarEspectadores, generarBloque, normalizarRondas, puntosFijado, tiempoMedio, velocidadChat } from '../../dominio/juegos/streamLogica.js';

// Moderador del directo (stream-chat)
// Un streamer inventado hace una pregunta a su chat. Los mensajes suben sin parar: algunos traen la
// respuesta correcta, otros datos falsos y la mayoría es ruido («jajaja», «saludos desde Quito»…).
// Toca (o Tab/↑↓ + Enter) el mensaje correcto para fijarlo antes de que desaparezca.
// - Correcto: se fija arriba, el streamer agradece, lluvia de emotes y puntos por rapidez + racha.
// - Dato falso: −1 vida. Distractor: aviso suave (solo pierdes tiempo). Sin fijar en ~20 s: −1 vida.
//
// Pausa al pasar el ratón: con el puntero encima de un mensaje el chat se detiene (facilita el clic
// preciso), pero el reloj de la ronda NO se detiene y tampoco llegan mensajes nuevos, así que quedarse
// quieto no da ventaja. Con el teclado (foco visible) el chat va al 30 %: se sigue viendo llegar
// mensajes nuevos. En táctil no hay "hover": un solo toque fija directamente (lo más rápido en móvil).
//
// { tipo: "stream-chat", titulo?, instruccion?, streamer?: string | { nombre }, plataforma?, segundos?,
//   distractores?: string[], rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const GAP = 6; // px entre mensajes
const FACTOR_FOCO = 0.3; // velocidad con foco de teclado dentro del chat
const EMOTES = ['🔥', '💯', '🙌', '⭐', '😎', '👏', '🎉', '💙', '🧠', '⚡'];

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
const formatear = (n) => n.toLocaleString('es-EC');

export default function StreamChat({ actividad, onComplete }) {
  const rondas = useMemo(() => normalizarRondas(actividad), [actividad]);
  const segundos = Number(actividad.segundos) > 0 ? Number(actividad.segundos) : SEGUNDOS_RONDA;
  const streamer = (typeof actividad.streamer === 'string' ? actividad.streamer : actividad.streamer?.nombre) || 'NovaKai';
  const plataforma = actividad.plataforma || 'OndaLive';
  const extraDistractores = Array.isArray(actividad.distractores) ? actividad.distractores : [];
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [estado, setEstado] = useState('jugar'); // jugar | pausa
  const [i, setI] = useState(0);
  const [intento, setIntento] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [stats, setStats] = useState({ ok: 0, falsos: 0, distractores: 0, agotados: 0 });
  const [tiempos, setTiempos] = useState([]);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal' | 'info', texto }
  const [confeti, setConfeti] = useState(0);
  const [lluvia, setLluvia] = useState(0);
  const [sacudir, setSacudir] = useState(0);
  const [mensajes, setMensajes] = useState([]);
  const [marcas, setMarcas] = useState({}); // id → 'falso' | 'nada'
  const [fijado, setFijado] = useState(null);
  const [linea, setLinea] = useState({ texto: '', expresion: 'normal', id: 0 });
  const [hablando, setHablando] = useState(false);
  const [espectadores, setEspectadores] = useState(() => 1180 + Math.floor(Math.random() * 600));
  const [partida, setPartida] = useState(0);
  const [pausaHover, setPausaHover] = useState(false);

  const ronda = rondas[i];

  // Simulación del chat en refs (60 fps sin re-renderizar React)
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const velRef = useRef(velocidadChat(0, reducido));
  const mensajesRef = useRef([]);
  const pos = useRef(new Map()); // id → { y, h }  (y = px que subió el borde inferior)
  const nodos = useRef(new Map()); // id → <button>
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

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const decir = (texto, expresion = 'normal') => setLinea((l) => ({ texto, expresion, id: l.id + 1 }));

  // El streamer "habla" (boca animada) un rato cada vez que dice algo
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    setHablando(true);
    const t = setTimeout(() => setHablando(false), 1900);
    return () => clearTimeout(t);
  }, [linea.id, fase]);

  // Espectadores que fluctúan
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const id = setInterval(() => setEspectadores((v) => fluctuarEspectadores(v)), 1500);
    return () => clearInterval(id);
  }, [fase]);

  /** Nuevo intento de una ronda: chat limpio, reloj a cero y velocidad según la ronda. */
  const prepararIntento = (indice) => {
    mensajesRef.current = [];
    pos.current.clear();
    nodos.current.clear();
    cola.current = [];
    bloque.current = 0;
    hoverId.current = null;
    setPausaHover(false);
    rondaRef.current = rondas[indice];
    setMensajes([]);
    setMarcas({});
    setFijado(null);
    velRef.current = velocidadChat(indice, reducido);
    setIntento((n) => n + 1);
    setEstado('jugar');
    estadoRef.current = 'jugar';
    decir('');
  };

  const siguiente = () => {
    setAviso(null);
    if (i + 1 >= rondas.length) setFase('fin');
    else {
      setI(i + 1);
      prepararIntento(i + 1);
    }
  };

  const perderVida = (texto, frase) => {
    const v = vidas - 1;
    setVidas(v);
    setRacha(0);
    vibrar([100, 50, 100]);
    setSacudir((s) => s + 1);
    setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : texto });
    decir(frase, 'sorpresa');
    return v;
  };

  const fraccion = useCuentaRegresiva(segundos, fase === 'juego' && estado === 'jugar', () => {
    if (estadoRef.current !== 'jugar') return;
    setEstado('pausa');
    estadoRef.current = 'pausa';
    setStats((s) => ({ ...s, agotados: s.agotados + 1 }));
    sonar('choque');
    const correcta = ronda.opciones[ronda.correcta];
    const v = perderVida(`¡Se acabó el tiempo! −1 vida. Era «${correcta}».`, '¡Nadie fijó la respuesta a tiempo! Otra vez, chat.');
    esperar(() => {
      if (v <= 0) return setFase('fin');
      setAviso(null);
      prepararIntento(i);
    }, 2000);
  }, `${partida}-${intento}`);

  /** El estudiante fija un mensaje. */
  const fijar = (m) => {
    if (fase !== 'juego' || estadoRef.current !== 'jugar' || marcas[m.id]) return;
    const r = evaluarFijado(m);
    if (r === 'correcto') {
      setEstado('pausa');
      estadoRef.current = 'pausa';
      const tiempo = Math.round(segundos * (1 - (fraccion ?? 1)) * 10) / 10;
      const nuevaRacha = racha + 1;
      const ganados = puntosFijado({ restante: fraccion ?? 0, racha: nuevaRacha });
      setTiempos((t) => [...t, tiempo]);
      setStats((s) => ({ ...s, ok: s.ok + 1 }));
      setRacha(nuevaRacha);
      setMejorRacha((x) => Math.max(x, nuevaRacha));
      setPuntos((p) => p + ganados);
      setAciertos((a) => a + 1);
      setFijado(m);
      setConfeti((c) => c + 1);
      setLluvia((c) => c + 1);
      setEspectadores((v) => fluctuarEspectadores(v, Math.random, 120));
      decir(`¡Exacto, gracias @${m.usuario}! 🙌`, 'feliz');
      sonar('moneda');
      esperar(() => sonar('correcto'), 140);
      vibrar([40, 30, 80]);
      setAviso({
        tipo: 'ok',
        texto: `📌 ¡Fijado! · ${tiempo.toFixed(1)} s${nuevaRacha > 1 ? ` · racha ×${nuevaRacha}` : ''}${ronda.explicacion ? ` — ${ronda.explicacion}` : ''}`,
      });
      esperar(siguiente, 2600 + Math.min(3000, (ronda.explicacion || '').length * 35));
    } else if (r === 'falso') {
      setMarcas((x) => ({ ...x, [m.id]: 'falso' }));
      setStats((s) => ({ ...s, falsos: s.falsos + 1 }));
      sonar('incorrecto');
      const v = perderVida('¡Ese dato es falso! −1 vida. Sigue moderando.', `¡Ese dato es falso, @${m.usuario}! 🚫`);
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
      setAviso({ tipo: 'info', texto: 'Ese comentario no responde la pregunta. ¡Busca la respuesta!' });
      decir('Jaja, eso no responde nada 😅', 'normal');
    }
  };

  // ---------- Bucle del chat ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let raf;
    let anterior = performance.now();
    const cuadro = (t) => {
      const dt = Math.min(0.05, (t - anterior) / 1000);
      anterior = t;
      const cont = contenedor.current;
      const pausa = estadoRef.current === 'pausa';
      const factor = pausa || hoverId.current != null ? 0 : focoTeclado.current ? FACTOR_FOCO : 1;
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
        if (nodo.tabIndex !== tab) nodo.tabIndex = tab;
        if (p.y >= H) quitar.push(m.id);
      }
      if (quitar.length) {
        for (const id of quitar) {
          if (nodos.current.get(id) === document.activeElement) refocar.current = true;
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
      raf = requestAnimationFrame(cuadro);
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
    setFase('juego');
    prepararIntento(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setStats({ ok: 0, falsos: 0, distractores: 0, agotados: 0 });
    setTiempos([]);
    setAviso(null);
    setPartida((n) => n + 1);
    empezar();
  };

  const emotes = useMemo(
    () => Array.from({ length: 16 }, (_, k) => ({ e: EMOTES[(k * 7 + lluvia) % EMOTES.length], x: 4 + ((k * 37 + lluvia * 13) % 92), d: (k % 6) * 0.11, s: 18 + ((k * 5) % 14) })),
    [lluvia],
  );

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={MessagesSquare}
        titulo={actividad.titulo || 'Moderador del directo'}
        instruccion={actividad.instruccion || `${streamer} pregunta al chat. Fija el mensaje con la respuesta correcta antes de que se pierda entre el spam.`}
        color="#0891b2"
        reglas={['3 vidas', `${segundos} s por pregunta`, 'Dato falso = −1 vida', 'Rapidez + racha = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas! El directo se cortó.' : `¡Directo terminado!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} fijados seguidos.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: {
              puntos,
              fijadosCorrectos: stats.ok,
              fijadosIncorrectos: stats.falsos,
              distractoresFijados: stats.distractores,
              tiemposAgotados: stats.agotados,
              tiempoMedio: tiempoMedio(tiempos),
              mejorRacha,
            },
          })
        }
      />
    );

  return (
    <div className="tarjeta stc-tema overflow-hidden" key={partida}>
      <style>{ESTILOS}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} progreso={`${i + 1}/${rondas.length}`} combo={racha} tiempo={fraccion} />

      <div className="stc-app rounded-3xl bg-[#0b0e15] p-2 text-[#e6e9f2] ring-1 ring-[#22d3ee]/20 sm:p-3 md:grid md:grid-cols-[1.15fr_1fr] md:gap-3">
        {/* ---------- Reproductor ---------- */}
        <div>
          <div key={`s-${sacudir}`} className={`relative overflow-hidden rounded-2xl md:mx-auto md:max-w-[max(20rem,calc((100dvh-24rem)*1.78))] ${sacudir ? 'stc-sacudir' : ''}`}>
            <Escena hablando={hablando} expresion={linea.expresion} />
            <div className="absolute top-2 left-2 flex items-center gap-1.5">
              <span className="flex items-center gap-1.5 rounded-md bg-[#dc2626] px-2 py-0.5 text-xs font-black tracking-wide text-[#ffffff]">
                <span className="stc-punto inline-block size-2 rounded-full bg-[#ffffff]" aria-hidden="true" /> EN VIVO
              </span>
              <span className="rounded-md bg-[#000000]/65 px-2 py-0.5 text-xs font-bold text-[#ffffff] tabular-nums" aria-label={`${formatear(espectadores)} espectadores`}>
                👁 {formatear(espectadores)}
              </span>
            </div>
            <span className="absolute top-2 right-2 rounded-md bg-[#000000]/55 px-2 py-0.5 text-xs font-black text-[#ffffff]" aria-hidden="true">
              <span className="text-[#67e8f9]">◖</span> {plataforma}
            </span>
            <span className="absolute bottom-2 left-2 rounded-md bg-[#000000]/65 px-2 py-0.5 text-xs font-bold text-[#ffffff]">
              {streamer} · Trivia con el chat
            </span>
            {lluvia > 0 && (
              <div key={`ll-${lluvia}`} className="stc-lluvia-capa pointer-events-none absolute inset-0" aria-hidden="true">
                {emotes.map((m, k) => (
                  <span key={k} className="stc-emote absolute bottom-0" style={{ left: `${m.x}%`, fontSize: m.s, animationDelay: `${m.d}s` }}>
                    {m.e}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Pregunta del streamer */}
          <div className="stc-pregunta mt-2 rounded-2xl bg-[#151a26] p-3 ring-1 ring-[#ffffff]/10">
            {/* Reacción del streamer (al acertar o fallar); al empezar la ronda solo se ve la pregunta */}
            {linea.texto && (
              <p key={linea.id} className="stc-linea mb-1.5 flex items-center gap-2 text-sm font-bold text-[#a5f3fc]">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#0e7490] text-[11px] font-black text-[#ffffff]" aria-hidden="true">
                  {streamer.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="text-[#e6e9f2]">{streamer}:</span> {linea.texto}
                </span>
              </p>
            )}
            <div className="flex items-start gap-2">
              <h2 className="flex-1 text-lg leading-snug font-black text-[#ffffff] sm:text-xl">{ronda.pregunta}</h2>
              <BotonEscuchar texto={`Chat, ${ronda.pregunta}`} etiqueta="Escuchar pregunta" />
            </div>
          </div>
        </div>

        {/* ---------- Chat en vivo ---------- */}
        <div className="mt-2 flex flex-col md:mt-0">
          <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
            <p className="flex items-center gap-2 text-sm font-black tracking-wide text-[#e6e9f2] uppercase">
              Chat en vivo
              {pausaHover && estado === 'jugar' && (
                <span className="rounded bg-[#fbbf24] px-1.5 py-0.5 text-[10px] font-black tracking-normal text-[#0b0e15] normal-case">⏸ pausa · el reloj sigue</span>
              )}
            </p>
            <p className="flex items-center gap-1 text-xs font-bold text-[#aab3c5]">
              {tactil ? <Hand className="size-3.5" aria-hidden="true" /> : <Keyboard className="size-3.5" aria-hidden="true" />}
              {tactil ? 'Toca un mensaje para fijarlo' : 'Clic · o Tab/↑↓ y Enter'}
            </p>
          </div>
          <div
            ref={contenedor}
            tabIndex={-1}
            role="group"
            aria-label="Chat en vivo. Recorre los mensajes con Tab o las flechas y pulsa Enter para fijar el que responde la pregunta."
            className="stc-chat relative h-[260px] overflow-hidden rounded-2xl bg-[#10141d] outline-none ring-1 ring-[#ffffff]/10 sm:h-[300px] md:h-auto md:min-h-[340px] md:flex-1"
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
                <button
                  key={m.id}
                  type="button"
                  data-msg={m.id}
                  ref={(n) => {
                    if (n) nodos.current.set(m.id, n);
                  }}
                  aria-disabled={marca ? 'true' : undefined}
                  onClick={() => fijar(m)}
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
                  aria-label={`${m.usuario}: ${m.texto}${marca === 'falso' ? '. Dato falso' : marca === 'nada' ? '. No responde' : '. Pulsa para fijar'}`}
                  className={`group absolute inset-x-0 bottom-0 block min-h-11 w-full px-1.5 text-left outline-none focus-visible:z-10 ${marca ? 'cursor-default' : 'cursor-pointer'}`}
                  style={{ transform: 'translate3d(0, 100%, 0)' }}
                >
                  <span
                    className={`stc-entra flex min-h-11 items-center gap-2 rounded-xl px-2.5 py-1.5 text-[15px] leading-snug transition-colors ${
                      marca === 'falso'
                        ? 'stc-falso bg-[#7f1d1d]/60 ring-2 ring-[#f87171]'
                        : marca === 'nada'
                          ? 'opacity-55'
                          : 'group-hover:bg-[#ffffff]/8 group-focus-visible:bg-[#ffffff]/10 group-focus-visible:ring-2 group-focus-visible:ring-[#67e8f9]'
                    }`}
                  >
                    <span className="min-w-0 flex-1 break-words">
                      {m.insignia && (
                        <span className="mr-1" aria-hidden="true">
                          {m.insignia}
                        </span>
                      )}
                      <span className="font-black" style={{ color: m.color }}>
                        {m.usuario}
                      </span>
                      <span className="text-[#aab3c5]">: </span>
                      <span className="text-[#eef1f7]">{m.texto}</span>
                    </span>
                    {marca === 'falso' ? (
                      <span className="shrink-0 rounded-md bg-[#dc2626] px-1.5 py-0.5 text-[11px] font-black text-[#ffffff]">✖ FALSO</span>
                    ) : marca === 'nada' ? (
                      <span className="shrink-0 text-[11px] font-bold text-[#aab3c5]">🙃 no responde</span>
                    ) : (
                      <span className="shrink-0 rounded-md bg-[#22d3ee] px-1.5 py-0.5 text-[11px] font-black text-[#0b0e15] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
                        📌 Fijar
                      </span>
                    )}
                  </span>
                </button>
              );
            })}

            {/* Mensaje fijado */}
            {fijado && (
              <div className="stc-fijar absolute inset-x-1.5 top-1.5 z-20 rounded-xl bg-[#0e2a33] p-2.5 shadow-lg ring-2 ring-[#22d3ee]">
                <p className="text-[11px] font-black tracking-wide text-[#67e8f9] uppercase">📌 Fijado por ti · moderación</p>
                <p className="mt-0.5 text-[15px] leading-snug">
                  <span className="mr-1 rounded bg-[#facc15] px-1 text-[11px] font-black text-[#0b0e15]">⭐ VIP</span>
                  <span className="font-black" style={{ color: fijado.color }}>
                    {fijado.usuario}
                  </span>
                  <span className="text-[#aab3c5]">: </span>
                  <span className="font-bold text-[#ffffff]">{fijado.texto}</span>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-base font-black sm:text-lg ${
          aviso?.tipo === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : aviso?.tipo === 'mal' ? 'text-rose-600 dark:text-rose-400' : aviso?.tipo === 'info' ? 'text-amber-700 dark:text-amber-300' : 'text-suave'
        }`}
      >
        {aviso?.texto || 'Encuentra el mensaje con la respuesta correcta y fíjalo 📌'}
      </p>

      <style>{`
        .stc-chat { -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 14%, #000 100%); mask-image: linear-gradient(to bottom, transparent 0, #000 14%, #000 100%); }
        @keyframes stc-entra { from { opacity: 0; transform: translateY(10px) scale(.97) } to { opacity: 1; transform: none } }
        .stc-entra { animation: stc-entra .25s ease-out }
        @keyframes stc-fijar { 0% { opacity: 0; transform: translateY(-24px) scale(.9) } 60% { opacity: 1; transform: translateY(3px) scale(1.03) } 100% { transform: none } }
        @keyframes stc-brillo { 0%,100% { box-shadow: 0 0 0 0 rgba(34,211,238,.0) } 50% { box-shadow: 0 0 22px 2px rgba(34,211,238,.55) } }
        .stc-fijar { animation: stc-fijar .45s cubic-bezier(.2,.9,.3,1.2), stc-brillo 1.2s ease-in-out .45s 2 }
        @keyframes stc-falso { 0%,100% { transform: none } 25% { transform: translateX(-6px) } 50% { transform: translateX(5px) } 75% { transform: translateX(-3px) } }
        .stc-falso { animation: stc-falso .35s ease-in-out }
        @keyframes stc-sacudir { 0%,100% { transform: none } 30% { transform: translateX(-4px) } 60% { transform: translateX(3px) } }
        .stc-sacudir { animation: stc-sacudir .3s ease-in-out }
        @keyframes stc-emote { 0% { opacity: 0; transform: translateY(10px) scale(.6) } 15% { opacity: 1 } 100% { opacity: 0; transform: translateY(-190px) scale(1.2) rotate(12deg) } }
        .stc-emote { opacity: 0; animation: stc-emote 1.7s ease-out forwards }
        @keyframes stc-linea { from { opacity: 0; transform: translateX(-6px) } to { opacity: 1; transform: none } }
        .stc-linea { animation: stc-linea .3s ease-out }
        @keyframes stc-punto { 0%,100% { opacity: 1 } 50% { opacity: .25 } }
        .stc-punto { animation: stc-punto 1.2s ease-in-out infinite }
        @keyframes stc-led { 0%,100% { opacity: .35 } 50% { opacity: 1 } }
        .stc-led { animation: stc-led 2.4s ease-in-out infinite }
        @keyframes stc-boca { 0%,100% { transform: scaleY(.35) } 50% { transform: scaleY(1.15) } }
        .stc-boca { transform-box: fill-box; transform-origin: center; animation: stc-boca .22s ease-in-out infinite }
        @keyframes stc-parpadeo { 0%,92%,100% { transform: scaleY(1) } 95% { transform: scaleY(.1) } }
        .stc-ojos { transform-box: fill-box; transform-origin: center; animation: stc-parpadeo 3.8s infinite }
        @keyframes stc-respira { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-1.5px) } }
        .stc-respira { animation: stc-respira 3s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) {
          .stc-entra, .stc-fijar, .stc-falso, .stc-sacudir, .stc-linea, .stc-punto, .stc-led, .stc-ojos, .stc-respira { animation: none }
          .stc-boca { animation: none; transform: scaleY(.8) }
          .stc-lluvia-capa { display: none }
        }
      `}</style>
    </div>
  );
}

/** Escena SVG original: streamer con auriculares en un setup con luces LED. */
function Escena({ hablando, expresion }) {
  const feliz = expresion === 'feliz';
  const sorpresa = expresion === 'sorpresa';
  return (
    <svg viewBox="0 0 320 180" className="block w-full" role="img" aria-label={`Streamer en directo${feliz ? ', celebrando' : sorpresa ? ', sorprendido' : hablando ? ', hablando' : ''}`}>
      <defs>
        <linearGradient id="stc-pared" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1a2033" />
          <stop offset="1" stopColor="#0c0f18" />
        </linearGradient>
        <radialGradient id="stc-halo" cx="0.5" cy="0.45" r="0.55">
          <stop offset="0" stopColor="#22d3ee" stopOpacity=".28" />
          <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="stc-rgb" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset=".5" stopColor="#fb7185" />
          <stop offset="1" stopColor="#fbbf24" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#stc-pared)" />
      {/* Paneles acústicos hexagonales */}
      {[[26, 34], [48, 46], [26, 58], [274, 30], [296, 42], [274, 54]].map(([x, y], k) => (
        <path key={k} d={`M${x - 10} ${y} l5 -9 h10 l5 9 l-5 9 h-10 z`} fill="#202842" stroke="#2c3657" strokeWidth="1.5" />
      ))}
      {/* Tiras LED */}
      <rect x="70" y="14" width="180" height="4" rx="2" fill="url(#stc-rgb)" className="stc-led" />
      <rect x="8" y="80" width="4" height="60" rx="2" fill="#22d3ee" className="stc-led" style={{ animationDelay: '.6s' }} />
      <rect x="308" y="80" width="4" height="60" rx="2" fill="#fb7185" className="stc-led" style={{ animationDelay: '1.2s' }} />
      {/* Letrero de neón original: onda */}
      <path d="M232 70 q8 -12 16 0 t16 0 t16 0" fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" className="stc-led" style={{ animationDelay: '.3s' }} />
      {/* Repisa con figuras */}
      <rect x="30" y="92" width="58" height="4" rx="2" fill="#3b4566" />
      <rect x="36" y="78" width="10" height="14" rx="2" fill="#fb7185" />
      <circle cx="58" cy="85" r="7" fill="#fbbf24" />
      <path d="M72 92 l6 -16 l6 16 z" fill="#22d3ee" />
      {/* Halo detrás del streamer */}
      <ellipse cx="160" cy="98" rx="110" ry="80" fill="url(#stc-halo)" />
      {/* Silla gamer */}
      <path d="M118 66 q42 -22 84 0 v84 h-84 z" fill="#1e293b" stroke="#0891b2" strokeWidth="3" />
      <path d="M140 60 h40 v10 h-40 z" fill="#0891b2" opacity=".7" />
      {/* Streamer */}
      <g className="stc-respira">
        {/* Torso: sudadera */}
        <path d="M120 180 q2 -44 40 -48 q38 4 40 48 z" fill="#f97316" />
        <path d="M148 134 q12 10 24 0 l-2 10 q-10 6 -20 0 z" fill="#c2410c" />
        <path d="M152 150 v22 M168 150 v22" stroke="#fed7aa" strokeWidth="2.5" strokeLinecap="round" />
        {/* Cuello y cabeza */}
        <rect x="153" y="118" width="14" height="16" rx="5" fill="#9a6440" />
        <ellipse cx="160" cy="100" rx="25" ry="27" fill="#b07a52" />
        {/* Pelo con mechón cian */}
        <path d="M134 98 q-2 -34 28 -32 q28 0 25 30 q-6 -14 -20 -16 q-6 8 -20 6 q-8 4 -13 12 z" fill="#1f1611" />
        <path d="M160 70 q10 2 14 12 q-8 -4 -16 -4 z" fill="#22d3ee" />
        {/* Cejas */}
        <path d={sorpresa ? 'M144 86 l9 -4 M167 82 l9 4' : feliz ? 'M144 88 q5 -4 10 0 M166 88 q5 -4 10 0' : 'M144 88 h10 M166 88 h10'} stroke="#1f1611" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        {/* Ojos */}
        {feliz ? (
          <path d="M145 97 q4 -5 8 0 M167 97 q4 -5 8 0" stroke="#1f1611" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        ) : (
          <g className="stc-ojos">
            <ellipse cx="149" cy="97" rx="3.4" ry={sorpresa ? 4.6 : 3.8} fill="#1f1611" />
            <ellipse cx="171" cy="97" rx="3.4" ry={sorpresa ? 4.6 : 3.8} fill="#1f1611" />
            <circle cx="150.2" cy="95.6" r="1.1" fill="#ffffff" />
            <circle cx="172.2" cy="95.6" r="1.1" fill="#ffffff" />
          </g>
        )}
        {/* Mejillas */}
        <circle cx="141" cy="107" r="4" fill="#fb7185" opacity=".35" />
        <circle cx="179" cy="107" r="4" fill="#fb7185" opacity=".35" />
        {/* Boca */}
        {feliz && !hablando ? (
          <path d="M150 111 q10 10 20 0 z" fill="#5b1f1f" stroke="#5b1f1f" strokeWidth="1.5" strokeLinejoin="round" />
        ) : (
          <ellipse cx="160" cy="113" rx={sorpresa ? 4.5 : 6} ry={hablando || sorpresa ? 4 : 1.8} fill="#5b1f1f" className={hablando ? 'stc-boca' : undefined} />
        )}
        {/* Auriculares */}
        <path d="M132 100 q0 -40 28 -40 q28 0 28 40" fill="none" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" />
        <rect x="126" y="92" width="11" height="20" rx="5" fill="#0f172a" />
        <rect x="183" y="92" width="11" height="20" rx="5" fill="#0f172a" />
        <rect x="128" y="96" width="3" height="12" rx="1.5" fill="#22d3ee" className="stc-led" />
        <rect x="189" y="96" width="3" height="12" rx="1.5" fill="#22d3ee" className="stc-led" />
      </g>
      {/* Brazo del micrófono y micro */}
      <path d="M262 180 L246 130 L204 116" fill="none" stroke="#334155" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="186" y="106" width="22" height="16" rx="8" fill="#1f2937" stroke="#475569" strokeWidth="2" />
      <path d="M190 110 h14 M190 114 h14 M190 118 h14" stroke="#64748b" strokeWidth="1.2" />
      {/* Escritorio y teclado RGB */}
      <rect x="0" y="162" width="320" height="18" fill="#111827" />
      <rect x="0" y="160" width="320" height="3" fill="url(#stc-rgb)" opacity=".8" />
      <rect x="40" y="166" width="70" height="9" rx="2" fill="#1f2937" stroke="url(#stc-rgb)" strokeWidth="1.2" />
      <rect x="236" y="166" width="22" height="9" rx="4" fill="#1f2937" stroke="#fb7185" strokeWidth="1.2" />
    </svg>
  );
}

// Tema infantil (índigo): tarjeta con degradado suave, la transmisión con borde de 4 px y sombra sólida,
// la pregunta en cinta fuerte y los mensajes como globitos que se hunden al tocarlos.
const ESTILOS = `
.tarjeta.stc-tema { background: linear-gradient(160deg, #e0e7ff 0%, #f0f9ff 55%, #fef9c3 100%); border: 2px solid #c7d2fe; }
:root.oscuro .tarjeta.stc-tema { background: linear-gradient(160deg, #181a33 0%, #18202a 60%, #2a2418 100%); border-color: #3730a3; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.stc-tema { background: linear-gradient(160deg, #e0e7ff 0%, #f0f9ff 55%, #fef9c3 100%) !important; border: 2px solid #c7d2fe !important; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.stc-tema { background: linear-gradient(160deg, #181a33 0%, #18202a 60%, #2a2418 100%) !important; border-color: #3730a3 !important; }
.stc-tema .stc-app { background: #1e1b4b; border: 2px solid #6366f1; box-shadow: 0 11px 24px -9px #4338ca; }
:root.oscuro .stc-tema .stc-app { border-color: #4338ca; box-shadow: 0 11px 24px -9px #312e81; }
.stc-tema .stc-pregunta { background: #4f46e5; box-shadow: 0 8px 18px -6px #3730a3; --tw-ring-shadow: 0 0 #0000; }
.stc-tema .stc-pregunta button { background: #fff; color: #4f46e5; }
.stc-tema .stc-chat { background: #262262; border: 2px solid #818cf8; }
.stc-tema .stc-chat > button > .stc-entra:not(.stc-falso) { margin-block: 2px; background: #ffffff12; border: 2px solid #ffffff1f; }
.stc-tema .stc-chat > button:not([aria-disabled]):hover > .stc-entra { border-color: #fde047; background: #ffffff1f; }
.stc-tema .stc-chat > button:not([aria-disabled]):active > .stc-entra { transform: translateY(2px); }
@media (max-width: 640px) { .tarjeta.stc-tema { padding: .5rem; border-width: 2px; } .stc-tema .stc-app { border-width: 2px; } }
`;
