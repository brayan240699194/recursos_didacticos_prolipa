import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Cable, Check, Flame, Keyboard } from 'lucide-react';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { sonar } from '../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Conecta parejas: arrastra una línea desde un elemento de la izquierda hasta su pareja
// de la derecha (o toca uno y luego el otro; en PC también con teclas 1-6 y A-F). Las líneas se dibujan en SVG.
// 3 vidas: cada conexión equivocada quita una; si se acaban, termina con las parejas logradas.
// Puntos: base (menos si esa pareja ya se falló) + rapidez (unir pronto tras la anterior) + racha.
// { tipo: "unir", titulo, instruccion?, idioma?, pares: [["cat", "🐱"], ...] }
const COLORES = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#8b5cf6', '#ef4444', '#14b8a6'];
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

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
  const [partida, setPartida] = useState(0);
  const izquierda = useMemo(() => mezclar(actividad.pares.map(([a], k) => ({ k, t: a }))), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const derecha = useMemo(() => mezclar(actividad.pares.map(([, b], k) => ({ k, t: b }))), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio');
  const [unidos, setUnidos] = useState([]); // k de pares resueltos
  const [fallos, setFallos] = useState(new Set());
  const [vidas, setVidas] = useState(3);
  const [arrastre, setArrastre] = useState(null); // { k, x, y }
  const [seleccion, setSeleccion] = useState(null);
  const [errorLinea, setErrorLinea] = useState(null);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [errores, setErrores] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [chispa, setChispa] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const [nuevo, setNuevo] = useState(null); // k recién unido (animación)
  const [pos, setPos] = useState({});
  const cajaRef = useRef(null);
  const ultimaUnion = useRef(0);
  const terminado = useRef(false);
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
    setPos(p);
  };
  useLayoutEffect(() => {
    if (fase !== 'juego') return undefined;
    medir();
    ultimaUnion.current = performance.now();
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
      const fallada = fallos.has(kIzq);
      const s = (performance.now() - ultimaUnion.current) / 1000;
      ultimaUnion.current = performance.now();
      const nuevaRacha = racha + 1;
      const base = fallada ? 40 : 100;
      const rapidez = Math.max(0, Math.round(50 - s * 5));
      const extra = nuevaRacha > 1 ? Math.min(nuevaRacha, 5) * 20 : 0;
      const ganados = base + rapidez + extra;
      sonar('moneda');
      setTimeout(() => sonar('correcto'), 100);
      vibrar([30, 30, 60]);
      if (actividad.idioma) hablar(actividad.pares[kIzq][0], { lang: actividad.idioma });
      const nuevos = [...unidos, kIzq];
      setUnidos(nuevos);
      setNuevo(kIzq);
      setPuntos((p) => p + ganados);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      const a = pos[`i${kIzq}`];
      const b = pos[`d${kIzq}`];
      if (a && b) setChispa({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, texto: '¡Bien!', id: Date.now() });
      setAviso({ tipo: 'ok', texto: `¡Pareja! «${actividad.pares[kIzq][0]}» + «${actividad.pares[kIzq][1]}»` });
      if (nuevos.length === total) {
        terminado.current = true;
        setConfeti((c) => c + 1);
        setTimeout(() => setFase('fin'), 1000);
      } else if (nuevaRacha >= 3 && nuevaRacha % 3 === 0) setConfeti((c) => c + 1);
    } else {
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setFallos((f) => new Set(f).add(kIzq));
      setErrores((n) => n + 1);
      setRacha(0);
      setErrorLinea({ a: kIzq, b: kDer });
      setTimeout(() => setErrorLinea(null), 600);
      const v = vidas - 1;
      setVidas(v);
      if (v <= 0) {
        terminado.current = true;
        setAviso({ tipo: 'mal', texto: '¡Se acabaron las vidas!' });
        setTimeout(() => setFase('fin'), 1200);
      } else setAviso({ tipo: 'mal', texto: `«${actividad.pares[kIzq][0]}» no va con «${actividad.pares[kDer][1]}». −1 vida` });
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
      const origen = first ? k : memo;
      if (origen == null) return memo;
      if (last) {
        if (!cancelado) {
          const destino = document.elementFromPoint(x, y)?.closest('[data-derecha]');
          if (destino && !unidos.includes(Number(destino.dataset.derecha))) conectar(origen, Number(destino.dataset.derecha));
        }
        setArrastre(null);
        return origen;
      }
      setArrastre({ k: origen, ...local(x, y), movio: true });
      return origen;
    },
    { filterTaps: true, pointer: { capture: true, keys: false } },
  );

  // Teclado: 1-8 elige a la izquierda · A-H une con la derecha · Esc cancela
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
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
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const reiniciar = () => {
    terminado.current = false;
    setUnidos([]);
    setFallos(new Set());
    setVidas(3);
    setPuntos(0);
    setRacha(0);
    setMejorRacha(0);
    setErrores(0);
    setAviso(null);
    setChispa(null);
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
        reglas={[`${total} parejas`, '3 vidas', 'Rápido = más puntos', 'Arrastra o toca uno y luego su pareja']}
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
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : mejorRacha > 2 ? `¡Todas unidas! Mejor racha: ${mejorRacha}.` : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos, mejorRacha, errores, unidas: unidos.length } })}
      />
    );
  }

  const linea = (a, b, color, extra = {}) =>
    a && b ? <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth="6" strokeLinecap="round" {...extra} /> : null;
  const tarjeta = 'cp-tarjeta relative flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl border-2 px-3 py-2 text-center font-black transition';
  const tecla = (txt) =>
    !tactil && (
      <span className="cp-tecla absolute top-1 left-1 flex size-6 items-center justify-center rounded-md text-xs font-black" aria-hidden="true">
        {txt}
      </span>
    );

  return (
    <div className="tarjeta ki-unir">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`${unidos.length}/${total}`} />
      <div className="mb-3 flex items-center gap-2">
        <p className={`cp-consigna flex-1 rounded-xl px-3 py-2 text-center text-sm font-extrabold ${seleccion != null ? 'cp-elige' : ''}`} aria-live="polite">
          {seleccion != null ? '👉 Ahora toca su pareja en la otra columna' : 'Arrastra la línea, o toca un elemento y luego su pareja'}
        </p>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> {racha}
          </span>
        )}
      </div>
      <div ref={cajaRef} className="relative grid touch-none grid-cols-2 gap-x-16 gap-y-3 select-none sm:gap-x-28">
        <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible" aria-hidden="true">
          {unidos.map((k) => linea(pos[`i${k}`], pos[`d${k}`], COLORES[k % COLORES.length], { key: k, pathLength: 1, className: k === nuevo ? 'cp-traza' : undefined }))}
          {errorLinea && linea(pos[`i${errorLinea.a}`], pos[`d${errorLinea.b}`], '#ef4444', { strokeDasharray: '8 6', className: 'cp-error-linea' })}
          {arrastre?.movio && linea(pos[`i${arrastre.k}`], arrastre, COLORES[arrastre.k % COLORES.length], { opacity: 0.7, strokeDasharray: '2 10' })}
        </svg>

        <ul className="space-y-3">
          {izquierda.map(({ k, t }, n) => {
            const hecho = unidos.includes(k);
            const color = COLORES[k % COLORES.length];
            return (
              <li key={k} className="relative">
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
                  className={`${tarjeta} ${!tactil && !hecho ? 'pl-8' : ''} touch-none ${[...t].length <= 3 ? 'text-3xl' : 'text-lg'} ${hecho ? `cp-hecho ${k === nuevo ? 'cp-pop' : ''}` : seleccion === k ? 'cp-sel' : errorLinea?.a === k ? 'animate-temblor border-rose-400 bg-rose-50' : 'border-borde bg-white hover:border-marca-300'}`}
                  style={hecho ? { borderColor: color } : { '--k': color }}
                >
                  {!hecho && tecla(n + 1)}
                  {hecho && <Check className="size-5 shrink-0" style={{ color }} aria-hidden="true" />}
                  {t}
                </button>
                <span data-punto={`i${k}`} className={`cp-punto absolute top-1/2 -right-2 size-4 -translate-y-1/2 rounded-full border-4 shadow ${seleccion === k ? 'cp-latido' : ''}`} style={{ background: color }} />
              </li>
            );
          })}
        </ul>
        <ul className="space-y-3">
          {derecha.map(({ k, t }, n) => {
            const hecho = unidos.includes(k);
            const color = COLORES[k % COLORES.length];
            return (
              <li key={k} className="relative">
                <button
                  type="button"
                  data-derecha={k}
                  onClick={() => seleccion != null && !hecho && conectar(seleccion, k)}
                  aria-label={`${tactil ? '' : `${LETRAS[n]}: `}${t}${hecho ? ' (unida)' : ''}`}
                  className={`${tarjeta} ${!tactil && !hecho ? 'pl-8' : ''} ${[...t].length <= 3 ? 'text-3xl' : 'text-lg'} ${hecho ? `cp-hecho ${k === nuevo ? 'cp-pop' : ''}` : errorLinea?.b === k ? 'animate-temblor border-rose-400 bg-rose-50' : seleccion != null ? 'animate-latido border-marca-400 bg-white hover:bg-marca-50' : 'border-borde bg-white'}`}
                  style={hecho ? { borderColor: color } : undefined}
                >
                  {!hecho && tecla(LETRAS[n])}
                  {t}
                </button>
                <span data-punto={`d${k}`} className="cp-punto absolute top-1/2 -left-2 size-4 -translate-y-1/2 rounded-full border-4 shadow" style={{ background: hecho ? color : '#cbd5e1' }} />
              </li>
            );
          })}
        </ul>
        {chispa && <Chispas key={chispa.id} x={chispa.x} y={chispa.y} texto={chispa.texto} color="#6366f1" />}
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-4 min-h-7 text-center text-base font-black sm:text-lg ${aviso?.tipo === 'ok' ? 'cp-verde' : aviso?.tipo === 'mal' ? 'cp-rojo' : 'text-suave'}`}
      >
        {aviso?.texto || ''}
      </p>
      {!tactil && (
        <p className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold text-suave">
          <Keyboard className="size-4" aria-hidden="true" /> Teclas: 1-{izquierda.length} elige · A-{LETRAS[derecha.length - 1]} une · Esc cancela
        </p>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Estilo infantil (turquesa): fondo suave, consigna en cinta, chips amarillos y tarjetas de colores que se hunden. */
.tarjeta.ki-unir, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-unir { background: linear-gradient(160deg, #ccfbf1 0%, #fef9c3 60%, #fff7ed 100%) !important; border: 2px solid #99f6e4 !important; }
:root.oscuro .tarjeta.ki-unir, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-unir { background: linear-gradient(160deg, #0f2a2a 0%, #1e1b3a 60%, #2a2118 100%) !important; border-color: #115e59 !important; }
.ki-unir > .space-y-2 > div > span.tabular-nums { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; padding: .1rem .7rem; font-weight: 900; }
.ki-unir .cp-consigna { background: #0f766e; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #115e59; }
.ki-unir .cp-consigna.cp-elige { background: #f59e0b; box-shadow: 0 8px 18px -6px #b45309; }
.ki-unir .cp-tarjeta:not(.cp-hecho, .cp-sel, .animate-temblor) { --k: #ef4444; border-width: 2px; border-color: var(--k); background: color-mix(in srgb, var(--k) 14%, #ffffff); color: #1e293b; box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
:root.oscuro .ki-unir .cp-tarjeta:not(.cp-hecho, .cp-sel, .animate-temblor) { background: color-mix(in srgb, var(--k) 22%, #23262b); color: #f1f5f9; }
/* La columna izquierda toma el color de su punto; la derecha va neutra (turquesa) para no delatar la pareja. */
.ki-unir [data-derecha].cp-tarjeta { --k: #14b8a6; }
.ki-unir .cp-tarjeta:not(.cp-hecho):active { transform: translateY(3px); box-shadow: none; }
.ki-unir .cp-sel { border-width: 2px; border-color: #facc15; background: #fef9c3; color: #713f12; box-shadow: 0 0 0 4px #fde04788, 0 8px 18px -6px #ca8a04; }
.ki-unir .cp-hecho { border-width: 2px; background: #15803d; color: #ffffff; box-shadow: 0 8px 18px -6px #15803d; }
.ki-unir .cp-hecho svg { color: #ffffff !important; }
:root.oscuro .ki-unir .cp-hecho { background: #15803d; color: #ffffff; }
.ki-unir .cp-tecla { background: #ffffff; color: #0f766e; box-shadow: 0 2px 0 #99f6e4; }
@media (max-width: 640px) { .tarjeta.ki-unir { padding: .5rem; border-width: 2px !important; } }
.cp-verde { color: #047857; }
.cp-rojo { color: #b91c1c; }
:root.oscuro .cp-verde { color: #6ee7b7; }
:root.oscuro .cp-rojo { color: #fca5a5; }
.cp-punto { border-color: #ffffff; }
:root.oscuro .cp-punto { border-color: #16233d; }
.cp-tecla { background: #e2e8f0; color: #334155; }
:root.oscuro .cp-tecla { background: #2c3d60; color: #e8eefb; }
.cp-hecho { background: #f0fdf4; color: #14532d; }
:root.oscuro .cp-hecho { background: #10291f; color: #bbf7d0; }
.cp-sel { border-color: #6366f1; background: #eef2ff; color: #1e1b4b; box-shadow: 0 0 0 4px #6366f155; transform: translateY(-2px); }
:root.oscuro .cp-sel { border-color: #a5b4fc; background: #1e1b4b; color: #e0e7ff; }
@keyframes cp-traza { from { stroke-dasharray: 1; stroke-dashoffset: 1 } to { stroke-dasharray: 1; stroke-dashoffset: 0 } }
.cp-traza { animation: cp-traza .35s ease-out; }
@keyframes cp-error-linea { 0% { opacity: 1 } 100% { opacity: 0 } }
.cp-error-linea { animation: cp-error-linea .6s ease-in forwards; }
@keyframes cp-pop { 0% { transform: scale(1) } 40% { transform: scale(1.08) } 100% { transform: scale(1) } }
.cp-pop { animation: cp-pop .35s ease-out; }
@keyframes cp-latido { 0%, 100% { scale: 1 } 50% { scale: 1.5 } }
.cp-latido { animation: cp-latido .8s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .cp-traza, .cp-error-linea, .cp-pop, .cp-latido { animation: none; }
}
`;
