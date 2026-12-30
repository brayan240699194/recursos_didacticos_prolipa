import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Info, Package, ShoppingBag, ShoppingCart, Timer, Undo2 } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, useCuentaRegresiva } from './comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { SEGUNDOS_OFERTA, media, planStock, rondasDe, separarEmoji, stockEn, teclaAOpcion } from '../../dominio/juegos/ofertaLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Oferta relámpago
// Una tienda sencilla lanza ofertas de 12 s. La pregunta es el pedido; cada tarjeta (producto con el emoji que
// escribió el docente, o un paquete neutro si no lo hay) es una opción con su stock bajando a ritmo propio.
// Flujo: UN SOLO TOQUE en «Comprar» compra ese producto.
// Compra correcta: recibo con la explicación.
// Compra equivocada: «devolución», −1 vida, esa tarjeta queda marcada y se sigue con el tiempo que
//   queda (reintentar es más claro que saltar la pregunta, y descartar ayuda a aprender).
// Se acaba el tiempo: «Se agotó la oferta», −1 vida y la MISMA pregunta vuelve como oferta nueva
//   (tarjetas mezcladas): ninguna pregunta se salta. Los aciertos solo cuentan al primer intento.
//
// { tipo: "oferta-relampago", titulo?, instruccion?,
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

/** Imagen del producto: el emoji del docente o un paquete neutro. */
function Imagen({ producto }) {
  return producto.emoji ? <span className="ofr-emoji">{producto.emoji}</span> : <Package className="ofr-paquete" strokeWidth={1.6} aria-hidden="true" />;
}

export default function OfertaRelampago({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = useMemo(() => rondasDe(actividad), [actividad]);
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('oferta'); // oferta | devolucion | agotada | recibo
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [agotadas, setAgotadas] = useState(0);
  const [compras, setCompras] = useState(0);
  const [orden, setOrden] = useState([]); // posición en pantalla → índice de opción
  const [plan, setPlan] = useState([]); // por índice de opción
  const [devueltos, setDevueltos] = useState([]); // índices de opción ya devueltos en esta oferta
  const [clave, setClave] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [recibo, setRecibo] = useState(null); // { nombre, emoji, animo }
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const timers = useRef(new Set());
  const etapaRef = useRef(etapa);
  etapaRef.current = etapa;
  const errorEnRonda = useRef(false);
  const seguidas = useRef(0); // aciertos seguidos a la primera (interno: no se muestra)
  const tiempos = useRef([]);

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
    setDevueltos([]);
    setRecibo(null);
    setAviso(null);
    setClave((c) => c + 1);
    irA('oferta');
  };

  const fraccion = useCuentaRegresiva(
    SEGUNDOS_OFERTA,
    fase === 'juego' && etapa === 'oferta',
    () => {
      if (etapaRef.current !== 'oferta') return;
      irA('agotada');
      errorEnRonda.current = true;
      seguidas.current = seguidasTras(seguidas.current, false);
      setAgotadas((a) => a + 1);
      const v = vidas - 1;
      setVidas(v);
      sonar('choque');
      vibrar([90, 40, 90]);
      setAviso({ tipo: 'mal', texto: v <= 0 ? 'Se agotó la oferta. Se acabaron las vidas.' : 'Se agotó la oferta. Vuelve la misma pregunta.' });
      esperar(() => (v <= 0 ? setFase('fin') : prepararRonda(i)), reducido ? 900 : 2000);
    },
    clave,
  );
  const fr = fraccion ?? 1;
  const transcurrido = 1 - fr;
  const segundos = Math.ceil(fr * SEGUNDOS_OFERTA);
  const poco = etapa === 'oferta' && fr < 0.3;

  const productos = useMemo(() => (ronda ? ronda.opciones.map((o) => separarEmoji(o)) : []), [ronda]);
  const stockDe = (idx) => (plan[idx] ? stockEn(plan[idx], transcurrido) : 0);

  /** Un toque en «Comprar» compra el producto de la posición `pos`. */
  const comprar = (pos) => {
    if (fase !== 'juego' || etapaRef.current !== 'oferta') return;
    const idx = orden[pos];
    if (idx == null || devueltos.includes(idx) || stockDe(idx) <= 0) return;
    if (idx === ronda.correcta) {
      irA('recibo');
      const primerIntento = !errorEnRonda.current;
      const usados = Math.round(transcurrido * SEGUNDOS_OFERTA * 10) / 10;
      tiempos.current.push(usados);
      if (primerIntento) setAciertos((a) => a + 1);
      seguidas.current = primerIntento ? seguidasTras(seguidas.current, true) : 0;
      setCompras((c) => c + 1);
      setRecibo({ ...productos[idx], animo: animoPorSeguidas(seguidas.current) });
      sonar('caja'); sonar('moneda');
      esperar(() => sonar('correcto'), 140);
      vibrar([30, 30, 70]);
      setAviso({ tipo: 'ok', texto: '¡Compra exitosa!' });
    } else {
      irA('devolucion');
      errorEnRonda.current = true;
      seguidas.current = seguidasTras(seguidas.current, false);
      setFallos((f) => f + 1);
      setDevueltos((d) => [...d, idx]);
      const v = vidas - 1;
      setVidas(v);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setAviso({
        tipo: 'mal',
        texto: v <= 0 ? 'Producto equivocado. Se acabaron las vidas.' : `Producto equivocado: «${productos[idx].nombre}» va de devolución. Prueba otro.`,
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

  // Teclado: 1-4 / A-D compra · Enter sigue tras el recibo
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      const k = teclaAOpcion(e.key, orden.length);
      if (k >= 0 && etapaRef.current === 'oferta') {
        e.preventDefault();
        comprar(k);
      } else if (e.key === 'Enter' && etapaRef.current === 'recibo' && !e.target.closest?.('button, a')) {
        e.preventDefault();
        siguiente();
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    errorEnRonda.current = false;
    seguidas.current = 0;
    setFase('juego');
    prepararRonda(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    tiempos.current = [];
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
    setFallos(0);
    setAgotadas(0);
    setCompras(0);
    setPartida((n) => n + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={ShoppingCart}
        titulo={actividad.titulo || 'Oferta relámpago'}
        instruccion={actividad.instruccion || 'Lee la pregunta y compra el producto correcto antes de que se acabe la oferta.'}
        color="#0369a1"
        reglas={[`${maxVidas} vidas`, `${SEGUNDOS_OFERTA} s por oferta`, tactil ? 'Toca «Comprar» en el producto correcto' : 'Clic en «Comprar» o teclas A–D / 1–4']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? 'Se acabaron las vidas.' : '¡Compraste todo bien!'}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { fallos, agotadas, compras, tiempoMedio: media(tiempos.current) },
          })
        }
      />
    );

  const cantidad = orden.length;

  return (
    <div className="tarjeta ofr" key={partida}>
      <h2 className="sr-only">{actividad.titulo || 'Oferta relámpago'}</h2>

      <div className="ofr-tienda">
        {/* Barra superior mínima: avance y vidas; debajo, el reloj como una barra simple */}
        <header className="ofr-cab">
          <FilaEstandar hechas={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} etiqueta={`Oferta ${i + 1} de ${rondas.length}`} />
        </header>
        <div className="ofr-tiempo" role="img" aria-label={`Quedan ${etapa === 'agotada' ? 0 : segundos} segundos`}>
          <i className={poco ? 'ofr-tiempo-poco' : ''} style={{ width: `${(etapa === 'agotada' ? 0 : fr) * 100}%` }} />
        </div>

        {/* Pregunta */}
        <div className="std-pregunta ofr-pregunta">
          <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" className="std-oir" />
          <h2>{ronda.pregunta}</h2>
        </div>

        {etapa === 'recibo' && recibo ? (
          <Recibo recibo={recibo} explicacion={ronda.explicacion} ultima={i + 1 >= rondas.length} onSeguir={siguiente} />
        ) : (
          <ul className={`ofr-lista ofr-n${cantidad}`} aria-label="Productos en oferta">
            {orden.map((idx, pos) => {
              const prod = productos[idx];
              const stock = stockDe(idx);
              const devuelto = devueltos.includes(idx);
              const agotado = !devuelto && stock <= 0;
              const inactivo = devuelto || agotado || etapa !== 'oferta';
              const inicial = plan[idx]?.inicial || 1;
              const parte = Math.max(0, Math.min(1, stock / inicial));
              return (
                <li key={`${clave}-${idx}`}>
                  <article className={`ofr-card ${inactivo ? 'ofr-inactivo' : ''} ${devuelto ? 'ofr-devuelto' : ''} ${devuelto && etapa === 'devolucion' ? 'ofr-tiembla' : ''}`}>
                    <span className="ofr-letra" aria-hidden="true">
                      {tactil ? pos + 1 : LETRAS[pos]}
                    </span>
                    <div className="ofr-img" aria-hidden="true">
                      <Imagen producto={prod} />
                      {(devuelto || agotado) && <span className="ofr-sello">{devuelto ? 'Devuelto' : 'Agotado'}</span>}
                    </div>
                    <h3 className="ofr-prod">{prod.nombre}</h3>
                    {/* «Quedan N» como barra */}
                    <div className="ofr-barra" role="img" aria-label={agotado ? 'Agotado' : devuelto ? 'Devuelto' : `Quedan ${stock}`}>
                      <div className={parte < 0.25 && !inactivo ? 'ofr-bajo' : undefined} style={{ width: `${parte * 100}%`, background: parte < 0.25 ? '#e11d48' : parte < 0.5 ? '#f59e0b' : '#10b981' }} />
                    </div>
                    <button
                      type="button"
                      onClick={() => comprar(pos)}
                      disabled={inactivo}
                      className="ofr-btn"
                      aria-label={`Comprar: ${prod.nombre}${agotado ? ' (agotado)' : devuelto ? ' (devuelto)' : `, quedan ${stock}`}`}
                    >
                      <ShoppingBag className="size-5 shrink-0" aria-hidden="true" /> Comprar
                    </button>
                  </article>
                </li>
              );
            })}
          </ul>
        )}

        {/* Aviso de lo ocurrido: flota sobre la lista y no ocupa espacio */}
        {(etapa === 'devolucion' || etapa === 'agotada') && (
          <p className="ofr-aviso">
            {etapa === 'devolucion' ? <Undo2 className="size-5 shrink-0" aria-hidden="true" /> : <Timer className="size-5 shrink-0" aria-hidden="true" />}
            <span>{aviso?.texto || (etapa === 'devolucion' ? 'Producto equivocado' : 'Se agotó la oferta')}</span>
          </p>
        )}
      </div>

      <p role="status" aria-live="assertive" className="sr-only">
        {aviso?.texto || ''}
      </p>

      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
    </div>
  );
}

/** Recibo de compra exitosa: producto y explicación (la puntuación no se muestra). */
function Recibo({ recibo, explicacion, ultima, onSeguir }) {
  return (
    <div className="ofr-recibo">
      <svg className="ofr-caja" viewBox="0 0 120 84" aria-hidden="true">
        <g className="ofr-monedas">
          <circle cx="40" cy="30" r="7" fill="#fbbf24" stroke="#b45309" strokeWidth="2" />
          <circle cx="62" cy="30" r="7" fill="#fcd34d" stroke="#b45309" strokeWidth="2" style={{ animationDelay: '.12s' }} />
          <circle cx="84" cy="30" r="7" fill="#fbbf24" stroke="#b45309" strokeWidth="2" style={{ animationDelay: '.24s' }} />
        </g>
        <rect x="14" y="22" width="92" height="30" rx="8" fill="#0369a1" />
        <rect x="26" y="8" width="44" height="22" rx="5" fill="#0f172a" stroke="#7dd3fc" strokeWidth="3" />
        <rect className="ofr-pantalla" x="31" y="13" width="34" height="5" rx="2" fill="#4ade80" />
        <rect x="31" y="21" width="22" height="4" rx="2" fill="#38bdf8" />
        <g fill="#bae6fd"><rect x="78" y="14" width="8" height="6" rx="2" /><rect x="90" y="14" width="8" height="6" rx="2" /><rect x="78" y="24" width="8" height="6" rx="2" /><rect x="90" y="24" width="8" height="6" rx="2" /></g>
        <g className="ofr-cajon">
          <rect x="22" y="52" width="76" height="16" rx="4" fill="#075985" stroke="#0c4a6e" strokeWidth="2" />
          <rect x="30" y="56" width="16" height="8" rx="2" fill="#4ade80" /><rect x="50" y="56" width="16" height="8" rx="2" fill="#86efac" /><rect x="72" y="56" width="18" height="8" rx="2" fill="#fcd34d" />
        </g>
        <rect x="14" y="48" width="92" height="8" rx="4" fill="#0c4a6e" />
      </svg>
      <div className="ofr-recibo-cuerpo">
        <span className="ofr-mini" aria-hidden="true">
          <Imagen producto={recibo} />
        </span>
        <div className="min-w-0">
          <p className="ofr-verde ofr-recibo-titulo">
            <Check className="size-5" aria-hidden="true" /> {recibo.animo || '¡Compra exitosa!'}
          </p>
          <p className="ofr-recibo-prod">{recibo.nombre}</p>
        </div>
      </div>
      {explicacion && (
        <p className="ofr-recibo-expl">
          <Info className="size-5 shrink-0" aria-hidden="true" /> {explicacion}
        </p>
      )}
      <Boton tamano="lg" className="ofr-recibo-btn" onClick={onSeguir} autoFocus>
        {ultima ? 'Ver resultados' : 'Seguir'}
      </Boton>
    </div>
  );
}

const ESTILOS = `
.ofr {
  --ofr-tienda: #ffffff; --ofr-tarjeta: #ffffff; --ofr-texto: #0f172a; --ofr-suave: #475569; --ofr-borde: #cbd5e1;
  --std-color: #0369a1; --ofr-img: #f1f5f9; --ofr-barra: #e2e8f0; --ofr-rojo: #b91c1c; --ofr-verde: #047857; --ofr-sel: #0369a1;
}
:root.oscuro .ofr {
  --ofr-tienda: #1b2125; --ofr-tarjeta: #232b30; --ofr-texto: #e8eef0; --ofr-suave: #a9b8bd; --ofr-borde: #3a464c;
  --ofr-img: #2c363c; --ofr-barra: #3a464c; --ofr-rojo: #fca5a5; --ofr-verde: #6ee7b7; --ofr-sel: #7dd3fc;
}
/* Tarjeta: llena la pantalla y la tienda toma todo el alto libre */
.tarjeta.ofr, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ofr { background: #eef2f4 !important; border: 2px solid #cfd8dc !important; border-radius: 1.75rem; display: flex !important; flex-direction: column; justify-content: stretch !important; padding: .6rem; min-height: 0; }
.tarjeta.ofr { height: calc(100dvh - 8rem); }
:root.oscuro .tarjeta.ofr, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ofr { background: #161b1e !important; border-color: #323d42 !important; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.ofr, .ajuste-caja > .modo-juego > .tarjeta.ofr { height: 100%; }
.ofr-tienda { position: relative; flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; border-radius: 1.4rem; background: var(--ofr-tienda); color: var(--ofr-texto); box-shadow: 0 0 0 2px var(--ofr-borde); }
.ofr-cab { padding: .45rem .7rem; }
/* Reloj: una barra simple */
.ofr-tiempo { height: .5rem; margin: 0 .7rem; border-radius: 9999px; overflow: hidden; background: var(--ofr-barra); flex: none; }
.ofr-tiempo > i { display: block; height: 100%; border-radius: 9999px; background: var(--std-color); transition: width .15s linear; }
.ofr-tiempo > i.ofr-tiempo-poco { background: #c2410c; }
.ofr-pregunta { margin: .5rem .5rem 0; flex: none; }
/* Productos: ocupan todo el alto que sobra */
.ofr-lista { flex: 1; min-height: 0; display: grid; gap: .5rem; padding: .5rem; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(0, 1fr); list-style: none; margin: 0; }
.ofr-lista.ofr-n3 > li:last-child { grid-column: 1 / -1; }
.ofr-lista > li { min-height: 0; min-width: 0; --k: #0369a1; }
.ofr-lista > li:nth-child(4n+2) { --k: #0f766e; } .ofr-lista > li:nth-child(4n+3) { --k: #6d28d9; } .ofr-lista > li:nth-child(4n+4) { --k: #c2410c; }
.ofr-card { position: relative; height: 100%; display: flex; flex-direction: column; gap: .3rem; padding: .4rem .5rem .5rem; border-radius: 1.1rem; background: var(--ofr-tarjeta); border: 2px solid color-mix(in srgb, var(--k) 45%, transparent); transition: opacity .2s, border-color .15s; }
.ofr-card.ofr-inactivo { opacity: .55; }
.ofr-card.ofr-devuelto { border-color: #e11d48; opacity: 1; }
.ofr-letra { position: absolute; top: .35rem; left: .35rem; z-index: 1; display: grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: .5rem; background: color-mix(in srgb, var(--k) 16%, var(--ofr-tarjeta)); color: var(--ofr-texto); font-size: .875rem; font-weight: 900; }
.ofr-img { position: relative; flex: 1; min-height: 0; display: grid; place-items: center; container-type: size; border-radius: .8rem; background: color-mix(in srgb, var(--k) 10%, var(--ofr-tarjeta)); }
.ofr-emoji { font-size: clamp(1.6rem, 58cqmin, 5rem); line-height: 1; }
.ofr-paquete { width: clamp(1.75rem, 52cqmin, 4.5rem); height: clamp(1.75rem, 52cqmin, 4.5rem); color: var(--k); }
.ofr-sello { position: absolute; border: 2px solid var(--ofr-rojo); color: var(--ofr-rojo); background: var(--ofr-tarjeta); border-radius: .4rem; padding: 0 .35rem; font-size: .875rem; font-weight: 900; text-transform: uppercase; }
.ofr-prod { font-size: clamp(.875rem, 2.4vmin, 1.05rem); font-weight: 800; line-height: 1.15; text-align: center; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.ofr-barra { height: .5rem; border-radius: 9999px; background: var(--ofr-barra); overflow: hidden; flex: none; }
.ofr-barra > div { height: 100%; border-radius: 9999px; transition: width .3s; }
.ofr-btn { display: flex; flex: none; align-items: center; justify-content: center; gap: .4rem; min-height: 3.5rem; width: 100%; border-radius: .9rem; font-weight: 900; font-size: 1rem; border: 2px solid transparent; background: var(--k); color: #fff; transition: transform .12s, filter .15s; user-select: none; }
.ofr-btn:not(:disabled):hover { filter: brightness(1.08); }
.ofr-btn:not(:disabled):active { transform: scale(.98); }
.ofr-btn:disabled { pointer-events: none; }
.ofr-aviso { position: absolute; left: .6rem; right: .6rem; bottom: .6rem; z-index: 5; display: flex; align-items: center; justify-content: center; gap: .4rem; margin: 0; padding: .55rem .8rem; border-radius: .9rem; background: #be123c; color: #fff; text-align: center; font-weight: 800; line-height: 1.2; font-size: .95rem; }
/* Recibo */
.ofr-recibo { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .6rem; padding: 1rem; text-align: center; }
.ofr-recibo-cuerpo { display: flex; align-items: center; gap: .75rem; text-align: left; }
.ofr-mini { display: grid; place-items: center; width: 3.6rem; height: 3.6rem; border-radius: .8rem; background: var(--ofr-img); font-size: 2.4rem; flex: none; color: var(--ofr-sel); }
.ofr-mini .ofr-emoji { font-size: 2.4rem; }
.ofr-mini .ofr-paquete { width: 2.2rem; height: 2.2rem; color: var(--ofr-sel); }
.ofr-recibo-titulo { display: flex; align-items: center; gap: .3rem; font-size: 1.25rem; font-weight: 900; }
.ofr-recibo-prod { font-weight: 800; overflow-wrap: anywhere; }
.ofr-recibo-expl { display: flex; align-items: flex-start; gap: .4rem; max-width: 30rem; font-weight: 700; line-height: 1.3; text-align: left; }
.ofr-recibo-btn { width: 100%; max-width: 18rem; }
.ofr-verde { color: var(--ofr-verde); }
.ofr button:focus-visible { outline: 3px solid var(--ofr-sel); outline-offset: 2px; }
/* Etiqueta que se pega, productos que flotan y barra que alerta */
.ofr-lista > li { animation: ofr-entra .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.ofr-lista > li:nth-child(2) { animation-delay: .07s; } .ofr-lista > li:nth-child(3) { animation-delay: .14s; } .ofr-lista > li:nth-child(4) { animation-delay: .21s; }
.ofr-letra { animation: ofr-pega .5s .25s cubic-bezier(.34,1.56,.64,1) backwards; transform: rotate(-6deg); box-shadow: 0 3px 8px -3px #0006; }
.ofr-lista > li:nth-child(2) .ofr-letra { animation-delay: .32s; } .ofr-lista > li:nth-child(3) .ofr-letra { animation-delay: .39s; } .ofr-lista > li:nth-child(4) .ofr-letra { animation-delay: .46s; }
.ofr-emoji, .ofr-paquete { animation: ofr-flota 2.4s ease-in-out infinite alternate; }
.ofr-lista > li:nth-child(2) :is(.ofr-emoji, .ofr-paquete) { animation-delay: -.6s; } .ofr-lista > li:nth-child(3) :is(.ofr-emoji, .ofr-paquete) { animation-delay: -1.2s; } .ofr-lista > li:nth-child(4) :is(.ofr-emoji, .ofr-paquete) { animation-delay: -1.8s; }
.ofr-mini .ofr-emoji, .ofr-mini .ofr-paquete { animation: ofr-brinca .7s .3s cubic-bezier(.34,1.56,.64,1) backwards; }
.ofr-sello { animation: ofr-sellar .45s cubic-bezier(.34,1.56,.64,1) backwards; rotate: -8deg; }
.ofr-bajo { animation: ofr-alerta .6s ease-in-out infinite alternate; }
.ofr-aviso { animation: ofr-aviso-in .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ofr-btn:not(:disabled):active { transform: scale(.94); }
.ofr-caja { width: 5.5rem; height: auto; flex: none; animation: ofr-entra .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.ofr-cajon { animation: ofr-cajon .7s .2s cubic-bezier(.34,1.3,.64,1) backwards; }
.ofr-monedas circle { transform-box: fill-box; transform-origin: center; animation: ofr-moneda .8s .35s cubic-bezier(.3,1.4,.5,1) backwards; }
.ofr-pantalla { animation: ofr-parpadea .5s .1s steps(2) 3; }
.ofr-recibo-cuerpo { animation: ofr-ticket .7s .35s steps(10, end) backwards; }
@media (max-height: 520px) { .ofr-caja { display: none; } }
@keyframes ofr-entra { from { opacity: 0; transform: translateY(1.1rem) scale(.92); } }
@keyframes ofr-pega { 0% { opacity: 0; transform: scale(2.4) rotate(-30deg); } 100% { opacity: 1; transform: rotate(-6deg); } }
@keyframes ofr-flota { to { transform: translateY(-4%) rotate(2deg); } }
@keyframes ofr-brinca { 0% { transform: scale(0) rotate(-40deg); } 60% { transform: scale(1.2); } }
@keyframes ofr-sellar { from { opacity: 0; transform: scale(2.2); } }
@keyframes ofr-alerta { to { opacity: .45; } }
@keyframes ofr-aviso-in { from { opacity: 0; transform: translateY(.7rem) scale(.85); } }
@keyframes ofr-cajon { from { transform: translateY(-14px); } }
@keyframes ofr-moneda { 0% { opacity: 0; transform: translateY(24px) scale(.4); } 60% { opacity: 1; transform: translateY(-14px) scale(1.1); } 100% { transform: none; } }
@keyframes ofr-parpadea { 50% { opacity: .3; } }
@keyframes ofr-ticket { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0); } }
@keyframes ofr-tiembla { 0%, 100% { transform: translateX(0) } 20%, 60% { transform: translateX(-7px) } 40%, 80% { transform: translateX(7px) } }
.ofr-tiembla { animation: ofr-tiembla .45s ease-in-out }
/* Pantallas anchas: una sola fila de productos */
@media (min-width: 40rem) { .ofr-lista { grid-template-columns: repeat(var(--ofr-n, 4), minmax(0, 1fr)); } .ofr-lista.ofr-n2 { --ofr-n: 2; } .ofr-lista.ofr-n3 { --ofr-n: 3; } .ofr-lista.ofr-n3 > li:last-child { grid-column: auto; } }
/* Celular girado o poco alto: todo más compacto */
@media (max-height: 520px) {
  .tarjeta.ofr, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ofr { padding: .35rem; border-width: 2px !important; }
  .ofr-cab { padding: .25rem .5rem; }
  .ofr-pregunta { margin: .3rem .35rem 0; padding: .25rem .5rem; }
  .ofr-lista { padding: .35rem; gap: .35rem; }
  .ofr-card { padding: .25rem .35rem .35rem; gap: .2rem; }
  .ofr-prod { -webkit-line-clamp: 1; }
  .ofr-letra { top: .25rem; left: .25rem; }
  .ofr-btn { min-height: 2.75rem; }
}
@media (max-width: 640px) { .tarjeta.ofr, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ofr { padding: .4rem; } }
@media (prefers-reduced-motion: reduce) { .ofr-tiembla, .ofr-lista > li, .ofr-letra, .ofr-emoji, .ofr-paquete, .ofr-sello, .ofr-bajo, .ofr-aviso, .ofr-caja, .ofr-cajon, .ofr-monedas circle, .ofr-pantalla, .ofr-recibo-cuerpo { animation: none !important } .ofr-tiempo > i { transition: none } }
`;
