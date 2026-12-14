import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Flame, Keyboard, Search, ShoppingBag, ShoppingCart, Undo2, X, Zap } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import { SEGUNDOS_OFERTA, VIDAS_OFERTA, formatoReloj, media, planStock, puntosOferta, rondasDe, separarEmoji, stockEn, teclaAOpcion } from '../../dominio/juegos/ofertaLogica.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Oferta relámpago
// Una tienda online inventada («RayoShop») lanza ofertas flash de 12 s. La pregunta es el pedido; cada
// tarjeta (producto con su emoji o caja misteriosa 🎁) es una opción con su stock bajando a ritmo propio.
// Flujo: «Añadir al carrito» (vuela al carrito) → «Comprar ahora» (se puede quitar y cambiar antes).
// Compra correcta: recibo + confeti + explicación, puntos por rapidez y racha.
// Compra equivocada: «devolución», −1 vida, esa tarjeta queda marcada y se sigue con el tiempo que
//   queda (reintentar es más claro para niños que saltar la pregunta, y descartar ayuda a aprender).
// Se acaba el tiempo: «¡Se agotó la oferta!», −1 vida y la MISMA pregunta vuelve como oferta nueva
//   (tarjetas mezcladas): ninguna pregunta se salta. Los aciertos solo cuentan al primer intento.
//
// { tipo: "oferta-relampago", titulo?, instruccion?, tienda?: string,
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }   (alias: preguntas)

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

export default function OfertaRelampago({ actividad, onComplete }) {
  const rondas = useMemo(() => rondasDe(actividad), [actividad]);
  const tienda = (typeof actividad?.tienda === 'string' && actividad.tienda.trim()) || 'RayoShop';
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('oferta'); // oferta | devolucion | agotada | recibo
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_OFERTA);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [agotadas, setAgotadas] = useState(0);
  const [compras, setCompras] = useState(0);
  const [orden, setOrden] = useState([]); // posición en pantalla → índice de opción
  const [plan, setPlan] = useState([]); // por índice de opción
  const [carrito, setCarrito] = useState(null); // índice de opción en el carrito
  const [devueltos, setDevueltos] = useState([]); // índices de opción ya devueltos en esta oferta
  const [clave, setClave] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [recibo, setRecibo] = useState(null); // { nombre, emoji, base, rapidez, racha, total, segundos }
  const [confeti, setConfeti] = useState(0);
  const [vuelo, setVuelo] = useState(null); // { id, emoji, x, y, dx, dy }
  const [rebote, setRebote] = useState(0);
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const timers = useRef(new Set());
  const etapaRef = useRef(etapa);
  etapaRef.current = etapa;
  const errorEnRonda = useRef(false);
  const tiempos = useRef([]);
  const tarjetas = useRef([]);
  const iconoCarrito = useRef(null);
  const botonComprar = useRef(null);
  const ultimoTic = useRef(null);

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

  /** Lanza una oferta nueva para la ronda `indice` (también al repetirla tras agotarse). */
  const prepararRonda = (indice) => {
    const r = rondas[indice];
    if (!r) return;
    setOrden(mezclar(r.opciones.map((_, k) => k)));
    setPlan(planStock(r.opciones.length, r.correcta));
    setCarrito(null);
    setDevueltos([]);
    setRecibo(null);
    setAviso(null);
    setClave((c) => c + 1);
    ultimoTic.current = null;
    irA('oferta');
  };

  const fraccion = useCuentaRegresiva(
    SEGUNDOS_OFERTA,
    fase === 'juego' && etapa === 'oferta',
    () => {
      if (etapaRef.current !== 'oferta') return;
      irA('agotada');
      errorEnRonda.current = true;
      setCarrito(null);
      setRacha(0);
      setAgotadas((a) => a + 1);
      const v = vidas - 1;
      setVidas(v);
      sonar('choque');
      vibrar([90, 40, 90]);
      setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se agotó la oferta! Se acabaron las vidas.' : '¡Se agotó la oferta! −1 vida. Vuelve la misma pregunta.' });
      esperar(() => (v <= 0 ? setFase('fin') : prepararRonda(i)), reducido ? 900 : 2000);
    },
    clave,
  );
  const fr = fraccion ?? 1;
  const transcurrido = 1 - fr;
  const segundos = Math.ceil(fr * SEGUNDOS_OFERTA);
  const urgente = etapa === 'oferta' && fr < 0.3;

  // Tic-tac en los últimos 3 segundos
  useEffect(() => {
    if (fase !== 'juego' || etapa !== 'oferta' || segundos > 3 || segundos <= 0) return;
    if (ultimoTic.current === segundos) return;
    ultimoTic.current = segundos;
    sonar('paso');
  }, [fase, etapa, segundos]);

  const productos = useMemo(() => (ronda ? ronda.opciones.map((o) => separarEmoji(o)) : []), [ronda]);
  const stockDe = (idx) => (plan[idx] ? stockEn(plan[idx], transcurrido) : 0);
  const disponible = (idx) => !devueltos.includes(idx) && (carrito === idx || stockDe(idx) > 0);

  const anadir = (pos) => {
    if (fase !== 'juego' || etapaRef.current !== 'oferta') return;
    const idx = orden[pos];
    if (idx == null || !disponible(idx) || carrito === idx) return;
    setCarrito(idx);
    sonar('moneda');
    vibrar(25);
    const desde = tarjetas.current[pos]?.getBoundingClientRect();
    const hasta = iconoCarrito.current?.getBoundingClientRect();
    if (!reducido && desde && hasta) {
      const x = desde.left + desde.width / 2 - 24;
      const y = desde.top + Math.min(70, desde.height / 3) - 24;
      const id = Date.now();
      setVuelo({ id, emoji: productos[idx].emoji, x, y, dx: hasta.left + hasta.width / 2 - 24 - x, dy: hasta.top + hasta.height / 2 - 24 - y });
      esperar(() => {
        setVuelo((v) => (v?.id === id ? null : v));
        setRebote((r) => r + 1);
      }, 620);
    } else setRebote((r) => r + 1);
    // El foco pasa a «Comprar ahora»: Enter compra sin buscar el botón
    esperar(() => botonComprar.current?.focus({ preventScroll: true }), 30);
  };

  const quitar = () => {
    if (etapaRef.current !== 'oferta' || carrito == null) return;
    setCarrito(null);
    sonar('click');
  };

  const comprar = () => {
    if (fase !== 'juego' || etapaRef.current !== 'oferta' || carrito == null) return;
    const idx = carrito;
    if (idx === ronda.correcta) {
      irA('recibo');
      const primerIntento = !errorEnRonda.current;
      const nuevaRacha = racha + 1;
      const p = puntosOferta({ fraccion: fr, racha: nuevaRacha, primerIntento });
      const usados = Math.round(transcurrido * SEGUNDOS_OFERTA * 10) / 10;
      tiempos.current.push(usados);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((x) => x + p.total);
      if (primerIntento) setAciertos((a) => a + 1);
      setCompras((c) => c + 1);
      setCarrito(null);
      setConfeti((c) => c + 1);
      setRecibo({ ...productos[idx], ...p, segundos: usados, nuevaRacha });
      sonar('moneda');
      esperar(() => sonar('correcto'), 140);
      vibrar([30, 30, 70]);
      setAviso({ tipo: 'ok', texto: `¡Compra exitosa!${nuevaRacha > 1 ? ` · racha de ${nuevaRacha}` : ''}` });
    } else {
      irA('devolucion');
      errorEnRonda.current = true;
      setRacha(0);
      setFallos((f) => f + 1);
      setDevueltos((d) => [...d, idx]);
      setCarrito(null);
      const v = vidas - 1;
      setVidas(v);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setAviso({
        tipo: 'mal',
        texto: v <= 0 ? 'Producto equivocado. Se acabaron las vidas.' : `Producto equivocado: «${productos[idx].nombre}» va de devolución. −1 vida. ¡Prueba otro!`,
      });
      esperar(() => {
        if (v <= 0) return setFase('fin');
        setAviso(null);
        irA('oferta');
      }, reducido ? 900 : 1800);
    }
  };

  const siguiente = () => {
    if (etapaRef.current !== 'recibo') return;
    if (i + 1 >= rondas.length) return setFase('fin');
    errorEnRonda.current = false;
    setI(i + 1);
    prepararRonda(i + 1);
  };

  // Teclado: 1-4 / A-D elige · Enter compra · Esc o Supr quita del carrito
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      const k = teclaAOpcion(e.key, orden.length);
      if (k >= 0 && etapaRef.current === 'oferta') {
        e.preventDefault();
        anadir(k);
      } else if (e.key === 'Enter' && !e.target.closest?.('button, a')) {
        if (etapaRef.current === 'oferta' && carrito != null) {
          e.preventDefault();
          comprar();
        } else if (etapaRef.current === 'recibo') {
          e.preventDefault();
          siguiente();
        }
      } else if ((e.key === 'Escape' || e.key === 'Delete' || e.key === 'Backspace') && carrito != null) {
        e.preventDefault();
        quitar();
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    errorEnRonda.current = false;
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    tiempos.current = [];
    setI(0);
    setVidas(VIDAS_OFERTA);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setAgotadas(0);
    setCompras(0);
    setVuelo(null);
    setPartida((n) => n + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={ShoppingCart}
        titulo={actividad.titulo || 'Oferta relámpago'}
        instruccion={actividad.instruccion || 'Lee la pregunta, añade al carrito el producto correcto y cómpralo antes de que se acabe la oferta.'}
        color="#be123c"
        reglas={['3 vidas', `${SEGUNDOS_OFERTA} s por oferta`, 'Rápido = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Cerró la tienda! Se acabaron las vidas.' : `¡Compraste todo bien!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha}.` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { puntos, mejorRacha, fallos, agotadas, compras, tiempoMedio: media(tiempos.current) },
          })
        }
      />
    );

  const enCarrito = carrito != null ? productos[carrito] : null;
  const contador = compras + (carrito != null ? 1 : 0);
  const columnas = orden.length === 3 ? 'grid-cols-2 sm:grid-cols-3' : orden.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2';

  return (
    <div className="tarjeta ofr" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} maxVidas={VIDAS_OFERTA} combo={racha} progreso={`${i + 1}/${rondas.length}`} />

      <div className="ofr-tienda overflow-clip rounded-3xl border-2">
        {/* Cabecera de la tienda */}
        <div className="flex items-center gap-2 bg-gradient-to-r from-[#1e1b4b] to-[#4c1d95] px-3 py-2.5 text-[#ffffff]">
          <span className="flex items-center gap-1.5 text-lg font-black tracking-tight">
            <span className="flex size-8 items-center justify-center rounded-full bg-[#a3e635] text-[#1a2e05]" aria-hidden="true">
              <Zap className="size-5 fill-current" />
            </span>
            {tienda}
          </span>
          <span className="mx-1 hidden h-9 flex-1 items-center gap-2 rounded-full bg-[#ffffff]/15 px-3 text-sm font-bold text-[#e0e7ff] sm:flex" aria-hidden="true">
            <Search className="size-4" /> Buscar ofertas…
          </span>
          <span className="flex-1 sm:hidden" />
          <span ref={iconoCarrito} key={rebote} className={`relative flex size-11 items-center justify-center rounded-xl bg-[#ffffff]/15 ${rebote ? 'ofr-rebote' : ''}`}>
            <ShoppingCart className="size-6" aria-hidden="true" />
            <span className="absolute -top-1.5 -right-1.5 flex min-w-6 items-center justify-center rounded-full bg-[#a3e635] px-1 text-sm font-black text-[#1a2e05] tabular-nums" aria-hidden="true">
              {contador}
            </span>
            <span className="sr-only">Carrito: {contador} productos</span>
          </span>
        </div>

        {/* Banner de oferta relámpago con cuenta regresiva */}
        <div className={`flex items-center gap-3 bg-gradient-to-r from-[#9f1239] to-[#be123c] px-3 py-2 text-[#ffffff] ${urgente ? 'ofr-urgente' : ''}`}>
          <span className="text-sm font-black tracking-wide sm:text-base">⚡ OFERTA RELÁMPAGO</span>
          <span className="flex-1" />
          <span className="text-xs font-bold opacity-90">Termina en</span>
          <span className="rounded-lg bg-[#ffffff] px-2 py-0.5 text-xl font-black text-[#9f1239] tabular-nums" aria-label={`Quedan ${segundos} segundos`}>
            {formatoReloj(etapa === 'agotada' ? 0 : segundos)}
          </span>
        </div>
        <div className="h-1.5 bg-[#4c0519]" aria-hidden="true">
          <div className="h-full bg-[#fde047] transition-[width] duration-150 ease-linear" style={{ width: `${(etapa === 'agotada' ? 0 : fr) * 100}%` }} />
        </div>

        <div className="ofr-cuerpo space-y-3 p-3 sm:p-4">
          {/* Pregunta */}
          <div className="ofr-pregunta flex items-start gap-2 rounded-2xl border-2 p-3">
            <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" className="size-12!" />
            <div className="min-w-0">
              <p className="ofr-suave text-xs font-black tracking-wide uppercase">Compra la respuesta</p>
              <p className="text-lg leading-snug font-black sm:text-xl">{ronda.pregunta}</p>
            </div>
          </div>

          {etapa === 'recibo' && recibo ? (
            <Recibo recibo={recibo} tienda={tienda} explicacion={ronda.explicacion} ultima={i + 1 >= rondas.length} onSeguir={siguiente} />
          ) : (
            <ul className={`grid gap-2.5 sm:gap-3 ${columnas}`} aria-label="Productos en oferta">
              {orden.map((idx, pos) => {
                const prod = productos[idx];
                const stock = stockDe(idx);
                const devuelto = devueltos.includes(idx);
                const metido = carrito === idx;
                const agotado = !metido && !devuelto && stock <= 0;
                const inactivo = devuelto || agotado || etapa === 'agotada';
                const inicial = plan[idx]?.inicial || 1;
                const pocos = stock <= 3;
                return (
                  <li key={`${clave}-${idx}`} ref={(el) => (tarjetas.current[pos] = el)}>
                    <article
                      className={`ofr-card relative flex h-full flex-col rounded-2xl border-2 p-2.5 transition ${metido ? 'ofr-metido' : ''} ${inactivo ? 'opacity-55' : ''} ${devuelto && etapa === 'devolucion' ? 'ofr-tiembla' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="ofr-letra flex size-7 items-center justify-center rounded-lg text-sm font-black" aria-hidden="true">
                          {tactil ? pos + 1 : LETRAS[pos]}
                        </span>
                        <span className="rounded-md bg-[#be123c] px-1.5 py-0.5 text-xs font-black text-[#ffffff]">−{plan[idx]?.descuento ?? 50}%</span>
                      </div>
                      <div className="ofr-img relative mt-2 flex h-20 items-center justify-center rounded-xl sm:h-24" aria-hidden="true">
                        <span className={`text-5xl sm:text-6xl ${prod.misterio ? 'ofr-misterio' : ''}`}>{prod.emoji}</span>
                        {(devuelto || agotado) && (
                          <span className="ofr-sello absolute rounded-md border-2 px-1.5 text-xs font-black tracking-wide uppercase">{devuelto ? 'Devuelto' : 'Agotado'}</span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base leading-tight font-extrabold break-words">{prod.nombre}</h3>
                      <div className="mt-auto pt-2">
                        <p className={`text-xs font-black tabular-nums ${pocos ? 'ofr-rojo' : 'ofr-suave'}`}>
                          {devuelto ? 'No era este' : agotado ? '¡Agotado!' : metido ? '¡Apartado para ti!' : `¡Quedan ${stock}!`}
                        </p>
                        <div className="ofr-barra mt-1 h-2 overflow-hidden rounded-full" aria-hidden="true">
                          <div
                            className="h-full rounded-full transition-[width] duration-300"
                            style={{ width: `${Math.max(0, (stock / inicial) * 100)}%`, background: pocos ? '#e11d48' : stock / inicial < 0.5 ? '#f59e0b' : '#10b981' }}
                          />
                        </div>
                        {metido ? (
                          <button
                            type="button"
                            onClick={quitar}
                            disabled={etapa !== 'oferta'}
                            className="ofr-quitar mt-2 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl border-2 px-2 text-sm font-extrabold"
                            aria-label={`Quitar del carrito: ${prod.nombre}`}
                          >
                            <Check className="size-4" aria-hidden="true" /> En el carrito
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => anadir(pos)}
                            disabled={inactivo || etapa !== 'oferta'}
                            className="ofr-anadir mt-2 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-[#5b21b6] px-2 text-sm leading-tight font-extrabold text-[#ffffff] shadow-[0_3px_0_0_#3b0764] transition select-none hover:bg-[#6d28d9] active:translate-y-[2px] active:shadow-none disabled:pointer-events-none"
                            aria-label={`Añadir al carrito: ${prod.nombre}${agotado ? ' (agotado)' : devuelto ? ' (devuelto)' : `, quedan ${stock}`}`}
                          >
                            <ShoppingCart className="size-4 shrink-0" aria-hidden="true" /> Añadir al carrito
                          </button>
                        )}
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Barra del carrito: aparece «Comprar ahora» cuando hay algo dentro */}
        {etapa !== 'recibo' && (
          <div className={`ofr-pie border-t-2 p-3 ${enCarrito || etapa !== 'oferta' ? 'sticky bottom-0' : ''}`}>
            {etapa === 'devolucion' ? (
              <p className="ofr-rojo flex min-h-14 items-center justify-center gap-2 text-center text-lg font-black">
                <Undo2 className="size-6 shrink-0" aria-hidden="true" /> Producto equivocado · devolución
              </p>
            ) : etapa === 'agotada' ? (
              <p className="ofr-rojo flex min-h-14 items-center justify-center gap-2 text-center text-lg font-black">⌛ ¡Se agotó la oferta!</p>
            ) : enCarrito ? (
              <div className="ofr-entra flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="ofr-img flex size-12 shrink-0 items-center justify-center rounded-xl text-3xl" aria-hidden="true">
                    {enCarrito.emoji}
                  </span>
                  <p className="min-w-0 flex-1 leading-tight">
                    <span className="ofr-suave block text-xs font-black uppercase">En tu carrito</span>
                    <span className="block font-extrabold break-words">{enCarrito.nombre}</span>
                  </p>
                  <button
                    type="button"
                    onClick={quitar}
                    className="ofr-quitar flex size-12 shrink-0 items-center justify-center rounded-xl border-2"
                    aria-label={`Quitar del carrito: ${enCarrito.nombre}`}
                    title="Quitar del carrito"
                  >
                    <X className="size-5" aria-hidden="true" />
                  </button>
                </div>
                <button
                  ref={botonComprar}
                  type="button"
                  onClick={() => {
                    sonar('click');
                    comprar();
                  }}
                  className="ofr-comprar flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#047857] px-6 text-xl font-black text-[#ffffff] shadow-[0_4px_0_0_#064e3b] transition select-none hover:bg-[#065f46] active:translate-y-[2px] active:shadow-none sm:min-w-56"
                >
                  <ShoppingBag className="size-6" aria-hidden="true" /> Comprar ahora
                </button>
              </div>
            ) : (
              <p className="ofr-suave flex min-h-14 items-center justify-center text-center font-bold">Elige un producto y toca «Añadir al carrito».</p>
            )}
          </div>
        )}
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'ofr-verde' : aviso?.tipo === 'mal' ? 'ofr-rojo' : 'ofr-suave'}`}
      >
        {aviso?.texto || ''}
      </p>
      {!tactil && (
        <p className="ofr-suave mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold">
          <Keyboard className="size-4" aria-hidden="true" /> Teclas: A-D o 1-4 añadir · Enter comprar · Esc quitar
        </p>
      )}

      {vuelo &&
        typeof document !== 'undefined' &&
        createPortal(
          <span
            key={vuelo.id}
            className="ofr-vuelo pointer-events-none fixed z-[60] flex size-12 items-center justify-center text-4xl"
            style={{ left: vuelo.x, top: vuelo.y, '--dx': `${vuelo.dx}px`, '--dy': `${vuelo.dy}px` }}
            aria-hidden="true"
          >
            {vuelo.emoji}
          </span>,
          document.body,
        )}

      <style>{ESTILOS}</style>
    </div>
  );
}

/** Recibo de compra exitosa: desglose de puntos y explicación. */
function Recibo({ recibo, tienda, explicacion, ultima, onSeguir }) {
  return (
    <div className="ofr-recibo ofr-card mx-auto w-full max-w-sm rounded-2xl border-2 p-4">
      <div className="flex items-center gap-3">
        <span className="ofr-img flex size-14 shrink-0 items-center justify-center rounded-2xl text-4xl" aria-hidden="true">
          {recibo.emoji}
        </span>
        <div className="min-w-0">
          <p className="ofr-verde flex items-center gap-1 text-lg font-black">
            <Check className="size-5" aria-hidden="true" /> ¡Compra exitosa!
          </p>
          <p className="font-extrabold break-words">{recibo.nombre}</p>
        </div>
      </div>
      {explicacion && <p className="mt-3 font-bold">💡 {explicacion}</p>}
      <p className="ofr-suave mt-2 text-xs font-bold">Gracias por comprar en {tienda} ⚡</p>
      <Boton tamano="lg" className="mt-4 w-full" onClick={onSeguir} autoFocus>
        {ultima ? 'Ver resultados' : 'Seguir comprando'}
      </Boton>
    </div>
  );
}

const ESTILOS = `
.ofr {
  --ofr-tienda: #f8fafc; --ofr-tarjeta: #ffffff; --ofr-texto: #0f172a; --ofr-suave: #475569; --ofr-borde: #cbd5e1;
  --ofr-img: #eef2ff; --ofr-barra: #e2e8f0; --ofr-rojo: #b91c1c; --ofr-verde: #047857; --ofr-sel: #6d28d9;
  --ofr-preg-fondo: #fef9c3; --ofr-preg-borde: #facc15; --ofr-pie: #ffffff;
}
:root.oscuro .ofr {
  --ofr-tienda: #0e1729; --ofr-tarjeta: #16233d; --ofr-texto: #e8eefb; --ofr-suave: #a9b8d0; --ofr-borde: #2c3d60;
  --ofr-img: #1f2d4d; --ofr-barra: #2c3d60; --ofr-rojo: #fca5a5; --ofr-verde: #6ee7b7; --ofr-sel: #a78bfa;
  --ofr-preg-fondo: #2a2410; --ofr-preg-borde: #a16207; --ofr-pie: #121d33;
}
.ofr-tienda { background: var(--ofr-tienda); border-color: var(--ofr-borde); color: var(--ofr-texto); }
.ofr-card { background: var(--ofr-tarjeta); border-color: var(--ofr-borde); color: var(--ofr-texto); }
.ofr-metido { border-color: var(--ofr-sel); box-shadow: 0 0 0 3px color-mix(in srgb, var(--ofr-sel) 35%, transparent); }
.ofr-img { background: var(--ofr-img); }
.ofr-barra { background: var(--ofr-barra); }
.ofr-letra { background: var(--ofr-texto); color: var(--ofr-tarjeta); }
.ofr-pregunta { background: var(--ofr-preg-fondo); border-color: var(--ofr-preg-borde); color: var(--ofr-texto); }
.ofr-pie { background: var(--ofr-pie); border-color: var(--ofr-borde); color: var(--ofr-texto); }
.ofr-quitar { background: var(--ofr-tarjeta); border-color: var(--ofr-sel); color: var(--ofr-texto); }
.ofr-ticket { border-color: var(--ofr-borde); }
.ofr-suave { color: var(--ofr-suave); }
.ofr-rojo { color: var(--ofr-rojo); }
.ofr-verde { color: var(--ofr-verde); }
.ofr-sello { color: var(--ofr-rojo); border-color: var(--ofr-rojo); background: var(--ofr-tarjeta); transform: rotate(-12deg); }
.ofr button:focus-visible { outline: 3px solid var(--ofr-sel); outline-offset: 2px; }

@keyframes ofr-volar {
  0% { transform: translate(0, 0) scale(1); opacity: 1 }
  50% { transform: translate(calc(var(--dx) * .5), calc(var(--dy) * .5 - 70px)) scale(.85) }
  100% { transform: translate(var(--dx), var(--dy)) scale(.3); opacity: .3 }
}
.ofr-vuelo { animation: ofr-volar .6s cubic-bezier(.5, 0, .7, 1) forwards; filter: drop-shadow(0 6px 8px rgb(0 0 0 / .25)) }
@keyframes ofr-rebote { 0%, 100% { transform: scale(1) } 35% { transform: scale(1.3) rotate(-8deg) } 65% { transform: scale(.92) rotate(4deg) } }
.ofr-rebote { animation: ofr-rebote .45s ease-out }
@keyframes ofr-urgente { 0%, 100% { filter: brightness(1) } 50% { filter: brightness(1.25) } }
.ofr-urgente { animation: ofr-urgente .6s ease-in-out infinite }
@keyframes ofr-tiembla { 0%, 100% { transform: translateX(0) } 20%, 60% { transform: translateX(-7px) } 40%, 80% { transform: translateX(7px) } }
.ofr-tiembla { animation: ofr-tiembla .45s ease-in-out }
@keyframes ofr-misterio { 0%, 100% { transform: rotate(0) } 25% { transform: rotate(-6deg) } 75% { transform: rotate(6deg) } }
.ofr-misterio { display: inline-block; animation: ofr-misterio 2.4s ease-in-out infinite }
@keyframes ofr-entra { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
.ofr-entra { animation: ofr-entra .25s ease-out }
@keyframes ofr-recibo { from { opacity: 0; clip-path: inset(0 0 100% 0) } to { opacity: 1; clip-path: inset(0 0 0 0) } }
.ofr-recibo { animation: ofr-recibo .5s ease-out }
/* Pantallas horizontales: pregunta y carrito a la izquierda, productos a la derecha (sin scroll). */
@media (orientation: landscape) and (min-width: 56rem) {
  .ofr-tienda { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.8fr); grid-template-rows: auto auto auto auto 1fr; }
  .ofr-tienda > * { grid-column: 1 / -1; }
  .ofr-tienda > .ofr-cuerpo { display: contents; }
  .ofr-cuerpo > :first-child { grid-column: 1; grid-row: 4; margin: .75rem 0 0 .75rem; }
  .ofr-cuerpo > :last-child { grid-column: 2; grid-row: 4 / span 2; margin: .75rem; margin-top: .75rem !important; }
  .ofr-tienda > .ofr-pie { grid-column: 1; grid-row: 5; align-self: end; border-top: 0; }
  .ofr-img { height: 4.5rem !important; }
}
/* Tema infantil (turquesa): degradado suave, tienda con borde de 4 px y sombra sólida, consigna en cinta fuerte,
   y cada producto con su color (borde, sombra y botón que se hunde). */
.tarjeta.ofr { background: linear-gradient(160deg, #ccfbf1 0%, #f0fdfa 55%, #fef9c3 100%); border: 2px solid #99f6e4; }
:root.oscuro .tarjeta.ofr { background: linear-gradient(160deg, #10241f 0%, #18202a 60%, #2a2418 100%); border-color: #115e59; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.ofr { background: linear-gradient(160deg, #ccfbf1 0%, #f0fdfa 55%, #fef9c3 100%) !important; border: 2px solid #99f6e4 !important; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ofr { background: linear-gradient(160deg, #10241f 0%, #18202a 60%, #2a2418 100%) !important; border-color: #115e59 !important; }
.ofr .ofr-tienda { border: 2px solid #14b8a6; box-shadow: 0 11px 24px -9px #0f766e; }
:root.oscuro .ofr .ofr-tienda { border-color: #0f766e; box-shadow: 0 11px 24px -9px #134e4a; }
.ofr .ofr-pregunta { background: #0f766e; border: 0; color: #fff; box-shadow: 0 8px 18px -6px #115e59; }
.ofr .ofr-pregunta .ofr-suave { color: #ccfbf1; }
.ofr .ofr-pregunta button { background: #fff; color: #0d9488; }
.ofr li { --k: #ec4899; }
.ofr li:nth-child(4n+2) { --k: #f97316; } .ofr li:nth-child(4n+3) { --k: #8b5cf6; } .ofr li:nth-child(4n+4) { --k: #0ea5e9; }
.ofr li > .ofr-card { border: 2px solid var(--k); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
.ofr li > .ofr-card.ofr-metido { box-shadow: 0 0 0 4px #fde047, 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
.ofr li .ofr-img { background: color-mix(in srgb, var(--k) 14%, var(--ofr-tarjeta)); }
.ofr li .ofr-anadir { background: var(--k); border: 2px solid color-mix(in srgb, var(--k) 70%, #000); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 65%, #000); font-weight: 900; }
.ofr li .ofr-anadir:not(:disabled):hover { filter: brightness(1.08); background: var(--k); }
.ofr li .ofr-anadir:not(:disabled):active { transform: translateY(4px); box-shadow: none; }
.ofr .mj-marcador .chip, .ofr > div > div > .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
@media (max-width: 640px) { .tarjeta.ofr { padding: .5rem; border-width: 2px; } .ofr .ofr-tienda { border-width: 2px; } }
@media (prefers-reduced-motion: reduce) {
  .ofr-vuelo, .ofr-rebote, .ofr-urgente, .ofr-tiembla, .ofr-misterio, .ofr-entra, .ofr-recibo { animation: none }
}
`;
