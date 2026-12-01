import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Cable } from 'lucide-react';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';

// Conecta parejas: arrastra una línea desde un elemento de la izquierda hasta su pareja
// de la derecha (o toca uno y luego el otro). Las líneas se dibujan en SVG.
// { tipo: "unir", titulo, instruccion?, idioma?, pares: [["cat", "🐱"], ...] }
const COLORES = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#8b5cf6', '#ef4444', '#14b8a6'];

export default function ConnectPairs({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const izquierda = useMemo(() => mezclar(actividad.pares.map(([a], k) => ({ k, t: a }))), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const derecha = useMemo(() => mezclar(actividad.pares.map(([, b], k) => ({ k, t: b }))), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fase, setFase] = useState('inicio');
  const [unidos, setUnidos] = useState([]); // k de pares resueltos
  const [fallos, setFallos] = useState(new Set());
  const [arrastre, setArrastre] = useState(null); // { k, x, y }
  const [seleccion, setSeleccion] = useState(null);
  const [errorLinea, setErrorLinea] = useState(null);
  const [puntos, setPuntos] = useState(0);
  const [pos, setPos] = useState({});
  const cajaRef = useRef(null);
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
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [fase, partida]);

  const conectar = (kIzq, kDer) => {
    if (kIzq === kDer) {
      sonar('correcto');
      if (actividad.idioma) hablar(actividad.pares[kIzq][0], { lang: actividad.idioma });
      const nuevos = [...unidos, kIzq];
      setUnidos(nuevos);
      setPuntos((p) => p + (fallos.has(kIzq) ? 40 : 100));
      if (nuevos.length === total) setTimeout(() => setFase('fin'), 800);
    } else {
      sonar('incorrecto');
      setFallos((f) => new Set(f).add(kIzq));
      setErrorLinea({ a: kIzq, b: kDer });
      setTimeout(() => setErrorLinea(null), 500);
    }
    setSeleccion(null);
  };

  const local = (e) => {
    const caja = cajaRef.current.getBoundingClientRect();
    return { x: e.clientX - caja.left, y: e.clientY - caja.top };
  };

  const abajo = (e, k) => {
    if (unidos.includes(k)) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setArrastre({ k, ...local(e), movio: false });
  };
  const mover = (e) => arrastre && setArrastre({ ...arrastre, ...local(e), movio: true });
  const soltar = (e) => {
    if (!arrastre) return;
    const destino = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-derecha]');
    if (destino && !unidos.includes(Number(destino.dataset.derecha))) conectar(arrastre.k, Number(destino.dataset.derecha));
    else if (!arrastre.movio) setSeleccion((s) => (s === arrastre.k ? null : arrastre.k)); // fue un toque: modo clic a clic
    setArrastre(null);
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Cable}
        titulo={actividad.titulo || 'Conecta las parejas'}
        instruccion={actividad.instruccion || 'Arrastra una línea hasta su pareja, o toca uno y luego toca su pareja.'}
        color="#6366f1"
        reglas={[`${total} parejas`, 'Arrastra o toca uno y luego su pareja']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin') {
    const aciertos = actividad.pares.filter((_, k) => !fallos.has(k)).length;
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        puntos={puntos}
        onRepetir={() => {
          setUnidos([]);
          setFallos(new Set());
          setPuntos(0);
          setPartida((n) => n + 1);
          setFase('juego');
        }}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos } })}
      />
    );
  }

  const linea = (a, b, color, extra = {}) =>
    a && b ? <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth="6" strokeLinecap="round" {...extra} /> : null;
  const tarjeta = 'flex min-h-16 w-full items-center justify-center rounded-2xl border-2 px-3 py-2 text-center font-black transition';

  return (
    <div className="tarjeta">
      <Marcador puntos={puntos} progreso={`${unidos.length}/${total}`} />
      <p className={`mb-3 rounded-xl px-3 py-2 text-center text-sm font-extrabold ${seleccion != null ? 'bg-marca-50 text-marca-700' : 'bg-slate-100 text-suave'}`} aria-live="polite">
        {seleccion != null ? '👉 Ahora toca su pareja en la otra columna' : 'Arrastra la línea, o toca un elemento y luego su pareja'}
      </p>
      <div ref={cajaRef} className="relative grid touch-none grid-cols-2 gap-x-16 gap-y-3 select-none sm:gap-x-28" onPointerMove={mover} onPointerUp={soltar} onPointerCancel={() => setArrastre(null)}>
        <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full" aria-hidden="true">
          {unidos.map((k) => linea(pos[`i${k}`], pos[`d${k}`], COLORES[k % COLORES.length], { key: k }))}
          {errorLinea && linea(pos[`i${errorLinea.a}`], pos[`d${errorLinea.b}`], '#ef4444', { strokeDasharray: '8 6' })}
          {arrastre?.movio && linea(pos[`i${arrastre.k}`], arrastre, COLORES[arrastre.k % COLORES.length], { opacity: 0.7 })}
        </svg>

        <ul className="space-y-3">
          {izquierda.map(({ k, t }) => {
            const hecho = unidos.includes(k);
            return (
              <li key={k} className="relative">
                <button
                  type="button"
                  onPointerDown={(e) => abajo(e, k)}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !hecho) {
                      e.preventDefault();
                      setSeleccion((s) => (s === k ? null : k));
                    }
                  }}
                  aria-pressed={seleccion === k}
                  className={`${tarjeta} ${[...t].length <= 3 ? 'text-3xl' : 'text-lg'} ${hecho ? 'border-transparent bg-slate-100 text-slate-400' : seleccion === k ? 'border-marca-500 bg-marca-50' : 'border-borde bg-white hover:border-marca-300'}`}
                >
                  {t}
                </button>
                <span data-punto={`i${k}`} className="absolute top-1/2 -right-2 size-4 -translate-y-1/2 rounded-full border-4 border-white shadow" style={{ background: COLORES[k % COLORES.length] }} />
              </li>
            );
          })}
        </ul>
        <ul className="space-y-3">
          {derecha.map(({ k, t }) => {
            const hecho = unidos.includes(k);
            return (
              <li key={k} className="relative">
                <button
                  type="button"
                  data-derecha={k}
                  onClick={() => seleccion != null && !hecho && conectar(seleccion, k)}
                  className={`${tarjeta} ${[...t].length <= 3 ? 'text-3xl' : 'text-lg'} ${hecho ? 'border-transparent bg-slate-100 text-slate-400' : errorLinea?.b === k ? 'animate-temblor border-rose-400 bg-rose-50' : seleccion != null ? 'animate-latido border-marca-400 bg-white hover:bg-marca-50' : 'border-borde bg-white'}`}
                >
                  {t}
                </button>
                <span data-punto={`d${k}`} className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rounded-full border-4 border-white bg-slate-300 shadow" />
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
