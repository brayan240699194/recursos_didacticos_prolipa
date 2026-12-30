import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Cable, Check } from 'lucide-react';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import { fichaMasCercana } from '../../dominio/juegos/unirLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';

// Conecta parejas: arrastra una línea desde un elemento de la izquierda hasta su pareja
// de la derecha (suelta cerca de ella: se elige la ficha derecha más cercana dentro de un radio generoso; o toca uno y luego el otro; en PC también con teclas 1-6 y A-F). Las líneas se dibujan en SVG.
// 3 vidas: cada conexión equivocada quita una; si se acaban, termina con las parejas logradas.
// La nota es solo aciertos/total: parejas unidas sin haberlas fallado antes.
// { tipo: "unir", titulo, instruccion?, idioma?, pares: [["cat", "🐱"], ...] }
const COLORES = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#8b5cf6', '#ef4444', '#14b8a6'];
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const CONSIGNA = 'Une cada elemento con su pareja';

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

export default function ConnectPairs({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const [partida, setPartida] = useState(0);
  const izquierda = useMemo(() => mezclar(actividad.pares.map(([a], k) => ({ k, t: a }))), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const derecha = useMemo(() => mezclar(actividad.pares.map(([, b], k) => ({ k, t: b }))), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio');
  const [unidos, setUnidos] = useState([]); // k de pares resueltos
  const [fallos, setFallos] = useState(new Set());
  const [vidas, setVidas] = useState(maxVidas);
  const [origen, setOrigen] = useState(null); // k de la ficha izquierda que se está arrastrando
  const [objetivo, setObjetivo] = useState(null); // k de la ficha derecha que recibiría el soltado
  const [seleccion, setSeleccion] = useState(null);
  const [errorLinea, setErrorLinea] = useState(null);
  const [errores, setErrores] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [nuevo, setNuevo] = useState(null); // k recién unido (animación del trazo)
  const [pos, setPos] = useState({});
  const cajaRef = useRef(null);
  const lineaRef = useRef(null); // línea del arrastre: se mueve con refs, sin renderizar por cada movimiento
  const objetivoRef = useRef(null);
  const seguidas = useRef(0); // uniones correctas seguidas (interno: no se muestra)
  const terminado = useRef(false);
  const timers = useRef(new Set());
  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const { hablar } = useSpeechSynthesis();
  const total = actividad.pares.length;

  // Posición de los "conectores" de cada tarjeta (para dibujar líneas)
  const medir = () => {
    const caja = cajaRef.current?.getBoundingClientRect();
    if (!caja) return;
    const p = {};
    cajaRef.current.querySelectorAll('[data-punto]').forEach((el) => {
      const r = el.getBoundingClientRect();
      p[el.dataset.punto] = { x: r.left - caja.left + r.width / 2, y: r.top - caja.top + r.height / 2 };
    });
    setPos((antes) => {
      const llaves = Object.keys(p);
      return llaves.length === Object.keys(antes).length && llaves.every((k) => antes[k] && Math.abs(antes[k].x - p[k].x) < 0.5 && Math.abs(antes[k].y - p[k].y) < 0.5) ? antes : p;
    });
  };
  useLayoutEffect(() => {
    if (fase !== 'juego') return undefined;
    medir();
    // ResizeObserver: también re-mide si cambia el alto de una tarjeta (fuentes, giro de pantalla…)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => medir()) : null;
    if (ro && cajaRef.current) ro.observe(cajaRef.current);
    window.addEventListener('resize', medir);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', medir);
    };
  }, [fase, partida]);

  const conectar = (kIzq, kDer) => {
    if (terminado.current) return;
    if (kIzq === kDer) {
      sonar('correcto');
      vibrar([30, 30, 60]);
      if (actividad.idioma) hablar(actividad.pares[kIzq][0], { lang: actividad.idioma });
      const nuevos = [...unidos, kIzq];
      setUnidos(nuevos);
      setNuevo(kIzq);
      seguidas.current = seguidasTras(seguidas.current, true);
      setAviso({ tipo: 'ok', texto: animoPorSeguidas(seguidas.current) || '¡Pareja!' });
      if (nuevos.length === total) {
        terminado.current = true;
        esperar(() => setFase('fin'), 1000);
      }
    } else {
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      seguidas.current = 0;
      setFallos((f) => new Set(f).add(kIzq));
      setErrores((n) => n + 1);
      setErrorLinea({ a: kIzq, b: kDer });
      esperar(() => setErrorLinea(null), 600);
      const v = vidas - 1;
      setVidas(v);
      if (v <= 0) {
        terminado.current = true;
        setAviso({ tipo: 'mal', texto: '¡Se acabaron las vidas!' });
        esperar(() => setFase('fin'), 1200);
      } else setAviso({ tipo: 'mal', texto: 'No es su pareja' });
    }
    setSeleccion(null);
  };

  const local = (x, y) => {
    const caja = cajaRef.current.getBoundingClientRect();
    return { x: x - caja.left, y: y - caja.top };
  };

  const elegir = (k) => {
    if (terminado.current || unidos.includes(k)) return;
    setSeleccion((s) => (s === k ? null : k));
    sonar('click');
  };

  /** Ficha derecha libre más cercana al punto (x, y) dentro del radio de soltado; null si no hay ninguna. */
  const derechaCercana = (x, y) => {
    const fichas = [];
    cajaRef.current?.querySelectorAll('[data-derecha]').forEach((el) => {
      const k = Number(el.dataset.derecha);
      if (unidos.includes(k)) return;
      const r = el.getBoundingClientRect();
      fichas.push({ k, izquierda: r.left, derecha: r.right, arriba: r.top, abajo: r.bottom });
    });
    return fichaMasCercana(fichas, x, y);
  };

  const marcarObjetivo = (k) => {
    if (objetivoRef.current === k) return;
    objetivoRef.current = k;
    setObjetivo(k);
  };

  const moverLinea = (desde, x, y, color) => {
    const l = lineaRef.current;
    if (!l) return;
    const a = pos[`i${desde}`];
    if (!a) return;
    const meta = objetivoRef.current != null ? pos[`d${objetivoRef.current}`] : null;
    l.setAttribute('x1', a.x);
    l.setAttribute('y1', a.y);
    l.setAttribute('x2', meta ? meta.x : x);
    l.setAttribute('y2', meta ? meta.y : y);
    l.setAttribute('stroke', color);
    l.style.display = '';
  };

  const limpiarArrastre = () => {
    if (lineaRef.current) lineaRef.current.style.display = 'none';
    objetivoRef.current = null;
    setObjetivo(null);
    setOrigen(null);
  };

  // Arrastre desde una tarjeta de la izquierda (bind(k)). filterTaps: un toque (≤ 3 px) no dibuja línea y
  // activa el modo clic a clic; el arrastre empieza al superar ese umbral.
  const bind = useDrag(
    ({ args: [k], first, last, tap, xy: [x, y], event, memo }) => {
      if (unidos.includes(k) || terminado.current) return undefined;
      const cancelado = event?.type === 'pointercancel';
      if (tap) {
        if (!cancelado) elegir(k); // fue un toque: modo clic a clic
        return undefined;
      }
      // memo = k de la tarjeta arrastrada (vive en el gesto, no depende de cuándo se re-renderiza)
      const desde = first ? k : memo;
      if (desde == null) return memo;
      if (last) {
        const destino = cancelado ? null : derechaCercana(x, y);
        limpiarArrastre();
        if (destino != null) conectar(desde, destino);
        return desde;
      }
      if (first) setOrigen(desde);
      marcarObjetivo(derechaCercana(x, y));
      const { x: lx, y: ly } = local(x, y);
      moverLinea(desde, lx, ly, COLORES[desde % COLORES.length]);
      return desde;
    },
    { filterTaps: true, pointer: { capture: true, keys: false } },
  );

  // Teclado: 1-8 elige a la izquierda · A-H une con la derecha · Esc cancela
  const teclas = useRef(null);
  teclas.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      const t = e.key.toLowerCase();
      if (/^[1-8]$/.test(t)) {
        const item = izquierda[Number(t) - 1];
        if (!item) return;
        e.preventDefault();
        elegir(item.k);
      } else if (/^[a-h]$/.test(t)) {
        const item = derecha[t.charCodeAt(0) - 97];
        if (!item || seleccion == null || unidos.includes(item.k)) return;
        e.preventDefault();
        conectar(seleccion, item.k);
      } else if (e.key === 'Escape' && seleccion != null) {
        e.preventDefault();
        setSeleccion(null);
      }
  };
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => teclas.current(e);
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  }, [fase]);

  const reiniciar = () => {
    terminado.current = false;
    setUnidos([]);
    setFallos(new Set());
    setVidas(maxVidas);
    setErrores(0);
    seguidas.current = 0;
    setAviso(null);
    setNuevo(null);
    setSeleccion(null);
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Cable}
        titulo={actividad.titulo || 'Conecta las parejas'}
        instruccion={actividad.instruccion || 'Arrastra una línea hasta su pareja, o toca uno y luego toca su pareja.'}
        color="#4f46e5"
        reglas={[`${total} parejas`, `${maxVidas} vidas`, 'Arrastra una línea o toca uno y luego su pareja', ...(tactil ? [] : [`Teclas: 1-${Math.min(total, 8)} elige · A-${LETRAS[Math.min(total, 8) - 1]} une · Esc cancela`])]}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin') {
    // Misma semántica que antes: parejas unidas sin haberlas fallado (si se acaban las vidas, las no unidas no cuentan)
    const aciertos = unidos.filter((k) => !fallos.has(k)).length;
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total, detalle: { errores, unidas: unidos.length } })}
      />
    );
  }

  const linea = (a, b, color, { key, ...extra } = {}) =>
    a && b ? <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth="5" strokeLinecap="round" {...extra} /> : null;
  const tarjeta = 'cp-tarjeta';

  return (
    <div className="tarjeta ki-unir">
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
      <div className="cp-cab">
        <FilaEstandar hechas={unidos.length} total={total} vidas={vidas} maxVidas={maxVidas} etiqueta={`${unidos.length} de ${total} parejas`}>
          <span role="status" aria-live="polite" className={`cp-estado ${aviso?.tipo === 'ok' ? 'cp-verde' : aviso?.tipo === 'mal' ? 'cp-rojo' : ''}`}>
            {aviso?.texto || ''}
          </span>
          <div className="std-pregunta cp-consigna">
            <BotonEscuchar texto={CONSIGNA} lang={actividad.idioma || 'es-EC'} etiqueta="Escuchar la consigna" className="std-oir" />
            <h2>{CONSIGNA}</h2>
          </div>
        </FilaEstandar>
      </div>

      <div ref={cajaRef} className="cp-cols touch-none select-none" style={{ '--n': total }}>
        <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible" aria-hidden="true">
          {unidos.map((k) => linea(pos[`i${k}`], pos[`d${k}`], COLORES[k % COLORES.length], { key: k, pathLength: 1, className: k === nuevo ? 'cp-traza' : undefined }))}
          {nuevo != null && unidos.includes(nuevo) && linea(pos[`i${nuevo}`], pos[`d${nuevo}`], '#ffffff', { key: `chispa-${nuevo}`, pathLength: 1, strokeWidth: 3, className: 'cp-chispa' })}
          {errorLinea && linea(pos[`i${errorLinea.a}`], pos[`d${errorLinea.b}`], '#ef4444', { strokeDasharray: '8 6', className: 'cp-error-linea' })}
          <line ref={lineaRef} className="cp-hilo" style={{ display: 'none' }} strokeWidth="5" strokeLinecap="round" strokeDasharray="2 10" opacity="0.7" />
        </svg>

        <ul className="cp-col">
          {izquierda.map(({ k, t }, n) => {
            const hecho = unidos.includes(k);
            const color = COLORES[k % COLORES.length];
            return (
              <li key={k} className="cp-fila">
                <button
                  type="button"
                  {...bind(k)}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !hecho) {
                      e.preventDefault();
                      elegir(k);
                    }
                  }}
                  aria-pressed={seleccion === k}
                  aria-label={`${tactil ? '' : `${n + 1}: `}${t}${hecho ? ' (unida)' : ''}`}
                  className={`${tarjeta} touch-none ${hecho ? 'cp-hecho' : seleccion === k || origen === k ? 'cp-sel' : errorLinea?.a === k ? 'cp-mala' : ''}`}
                  style={{ '--k': color }}
                  data-corto={[...t].length <= 3 ? '' : undefined}
                >
                  {hecho && <Check className="cp-check" style={{ color }} aria-hidden="true" />}
                  <span className="cp-txt">{t}</span>
                </button>
                <span data-punto={`i${k}`} className="cp-punto cp-punto-i" style={{ background: color }} />
              </li>
            );
          })}
        </ul>
        <ul className="cp-col">
          {derecha.map(({ k, t }, n) => {
            const hecho = unidos.includes(k);
            const color = COLORES[k % COLORES.length];
            return (
              <li key={k} className="cp-fila">
                <button
                  type="button"
                  data-derecha={k}
                  onClick={() => seleccion != null && !hecho && conectar(seleccion, k)}
                  aria-label={`${tactil ? '' : `${LETRAS[n]}: `}${t}${hecho ? ' (unida)' : ''}`}
                  className={`${tarjeta} ${hecho ? 'cp-hecho' : errorLinea?.b === k ? 'cp-mala' : objetivo === k ? 'cp-obj' : seleccion != null || origen != null ? 'cp-listo' : ''}`}
                  style={{ '--k': color }}
                  data-corto={[...t].length <= 3 ? '' : undefined}
                >
                  {hecho && <Check className="cp-check" style={{ color }} aria-hidden="true" />}
                  <span className="cp-txt">{t}</span>
                </button>
                <span data-punto={`d${k}`} className="cp-punto cp-punto-d" style={{ background: hecho ? color : '#cbd5e1' }} />
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// Conectar parejas a pantalla completa: dos columnas de fichas que se reparten todo el alto y líneas de color entre las unidas.
// Sin cinta de consigna ni etiquetas de teclas: eso lo dice la portada o la franja «Cómo se responde» de la plataforma.
const ESTILOS = `
.tarjeta.ki-unir, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-unir { display: flex; flex-direction: column; gap: .6rem; padding: clamp(.4rem, 1.6vmin, .75rem); --std-color: #b45309; background: #fffbeb !important; border: 0 !important; box-shadow: none; overflow: hidden; max-width: none; }
:root.oscuro .tarjeta.ki-unir, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-unir { background: #1d1a14 !important; }
.modo-juego > .tarjeta.ki-unir { --alto-juego: calc(100dvh - 7.5rem); height: var(--alto-juego); min-height: 0; }
.ajuste-caja > .modo-juego > .tarjeta.ki-unir { --alto-juego: 100%; }
.cp-cab { flex: none; }
.cp-cab .std-fila { flex-wrap: wrap; row-gap: .4rem; }
.cp-consigna { order: 5; flex: 1 1 100%; }
.cp-cab .std-vidas { order: 2; }
.cp-consigna h2 { font-size: clamp(1rem, 3.2vmin, 1.35rem); text-wrap: auto; }
.cp-estado { flex: 1; min-width: 0; text-align: center; font-weight: 800; font-size: 1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cp-cols { position: relative; flex: 1 1 0; min-height: 12rem; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: clamp(2.75rem, 16%, 10rem); }
.cp-col { list-style: none; margin: 0; padding: 0; display: grid; grid-template-rows: repeat(var(--n), minmax(0, 1fr)); row-gap: clamp(.35rem, 1.4vh, .8rem); min-height: 0; }
.cp-fila { position: relative; min-height: 0; display: flex; align-items: center; }
.cp-tarjeta { --k: #4f46e5; position: relative; width: 100%; height: 100%; max-height: 6.5rem; min-height: 2.75rem; display: flex; align-items: center; justify-content: center; gap: .5rem; padding: .25rem .9rem; text-align: center; font-weight: 800; font-size: clamp(.95rem, 1.6vmin + .6rem, 1.45rem); line-height: 1.15; color: var(--color-tinta); background: var(--color-superficie); border: 2px solid #fcd34d; border-radius: 1rem; cursor: pointer; transition: border-color .12s, background-color .15s; -webkit-tap-highlight-color: transparent; }
:root.oscuro .cp-tarjeta { border-color: #34405c; }
.cp-tarjeta[data-corto] { font-size: clamp(1.6rem, 3.4vmin + .8rem, 2.6rem); }
.cp-tarjeta:focus-visible { outline: 3px solid var(--std-color); outline-offset: 2px; }
.cp-txt { min-width: 0; overflow-wrap: anywhere; }
.cp-tarjeta:not(.cp-hecho):hover { border-color: var(--std-color); }
.cp-sel { border-color: var(--std-color) !important; background: #fef3c7 !important; box-shadow: 0 0 0 4px rgb(180 83 9 / .25) !important; }
:root.oscuro .cp-sel { background: #3a2a10 !important; }
/* Con una ficha izquierda elegida (o arrastrándola), las derechas libres se ven claramente tocables; la que recibiría el soltado se resalta más. */
.cp-listo { border: 2px dashed var(--std-color); background: #fffbeb; }
:root.oscuro .cp-listo { background: #2a2110; }
.cp-obj { border: 2px solid var(--std-color); background: #fde68a; box-shadow: 0 0 0 4px rgb(180 83 9 / .3); }
:root.oscuro .cp-obj { background: #4a3510; }
.cp-hecho { border-color: var(--k); background: color-mix(in srgb, var(--k) 13%, var(--color-superficie)); cursor: default; }
.cp-check { flex: none; width: 1.2rem; height: 1.2rem; stroke-width: 3.5; }
.cp-mala { border-color: #e11d48 !important; background: #fff1f2 !important; animation: cp-tiembla .4s ease-in-out; }
:root.oscuro .cp-mala { background: #3a0f1c !important; }
.cp-punto { position: absolute; top: 50%; width: 1rem; height: 1rem; margin-top: -.5rem; border-radius: 999px; border: 3px solid #fff; z-index: 2; }
:root.oscuro .cp-punto { border-color: #1a1c21; }
.cp-punto-i { right: -.5rem; } .cp-punto-d { left: -.5rem; }
.cp-verde { color: #047857; } .cp-rojo { color: #be123c; }
:root.oscuro .cp-verde { color: #6ee7b7; } :root.oscuro .cp-rojo { color: #fda4af; }
@keyframes cp-traza { from { stroke-dasharray: 1; stroke-dashoffset: 1 } to { stroke-dasharray: 1; stroke-dashoffset: 0 } }
.cp-traza { animation: cp-traza .35s ease-out; }
@keyframes cp-error-linea { 0% { opacity: 1 } 100% { opacity: 0 } }
.cp-error-linea { animation: cp-error-linea .6s ease-in forwards; }
@keyframes cp-tiembla { 0%, 100% { transform: translateX(0) } 25%, 75% { transform: translateX(-6px) } 50% { transform: translateX(6px) } }
/* Hilo vivo: el hilo en arrastre marcha, al unir corre una chispa blanca por él, las fichas rebotan y los puntos de enganche estallan. */
@keyframes cp-marcha { to { stroke-dashoffset: -24; } }
@keyframes cp-corre { 0% { stroke-dasharray: .12 1; stroke-dashoffset: .12; opacity: 1; } 100% { stroke-dasharray: .12 1; stroke-dashoffset: -1; opacity: 0; } }
@keyframes cp-entra-i { from { opacity: 0; transform: translateX(-18px); } }
@keyframes cp-entra-d { from { opacity: 0; transform: translateX(18px); } }
@keyframes cp-rebota { 0% { transform: scale(1); } 35% { transform: scale(1.07); } 65% { transform: scale(.97); } 100% { transform: none; } }
@keyframes cp-estalla { 0% { transform: scale(.4); } 55% { transform: scale(1.9); } 100% { transform: scale(1); } }
@keyframes cp-giro { from { transform: scale(0) rotate(-180deg); } to { transform: none; } }
@keyframes cp-late { 50% { transform: scale(1.04); } }
.cp-hilo { animation: cp-marcha .5s linear infinite; }
.cp-chispa { filter: drop-shadow(0 0 4px #fff); animation: cp-corre .6s ease-out forwards; }
.cp-col:first-child .cp-tarjeta { animation: cp-entra-i .35s cubic-bezier(.2,.8,.3,1.2) backwards; }
.cp-col:last-child .cp-tarjeta { animation: cp-entra-d .35s cubic-bezier(.2,.8,.3,1.2) backwards; }
.cp-fila:nth-child(2) .cp-tarjeta { animation-delay: .05s; } .cp-fila:nth-child(3) .cp-tarjeta { animation-delay: .1s; } .cp-fila:nth-child(4) .cp-tarjeta { animation-delay: .15s; } .cp-fila:nth-child(5) .cp-tarjeta { animation-delay: .2s; }
.cp-col .cp-tarjeta.cp-mala { animation: cp-tiembla .4s ease-in-out; }
.cp-col .cp-tarjeta.cp-hecho { animation: cp-rebota .5s cubic-bezier(.3,1.4,.5,1) .15s; }
.cp-hecho + .cp-punto { animation: cp-estalla .5s ease-out .2s; }
.cp-check { animation: cp-giro .45s cubic-bezier(.3,1.5,.5,1) .2s backwards; }
.cp-col .cp-tarjeta.cp-sel { animation: cp-late .9s ease-in-out infinite; }
.cp-obj { transform: scale(1.04); }
@media (orientation: landscape) and (max-height: 520px) { .cp-consigna { order: 1; flex: 1 1 0; } .cp-cab .std-vidas { order: 3; } .tarjeta.ki-unir { padding: .4rem .6rem; gap: .3rem; } .cp-cols { min-height: 6rem; } .cp-tarjeta { min-height: 2.75rem; padding-block: .1rem; border-radius: .8rem; } .cp-col { row-gap: .25rem; } }
@media (max-width: 420px) { .cp-cols { column-gap: 2.5rem; } .cp-tarjeta { padding-inline: .5rem; } }
@media (prefers-reduced-motion: reduce) {
  .cp-traza, .cp-error-linea, .cp-mala, .cp-hilo, .cp-chispa, .cp-tarjeta, .cp-sel, .cp-punto, .cp-check { animation: none !important; }
  .cp-chispa { display: none; }
}
`;
