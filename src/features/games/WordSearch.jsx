import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Flame, Grid3x3, Keyboard, Lightbulb, Timer } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { sonar } from '../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { generarSopa, lineaEntre, normalizarPalabra, palabraSeleccionada } from '../../dominio/juegos/sopa.js';

// Sopa de letras: se genera automáticamente con las palabras del JSON. Se juega arrastrando
// el dedo (o el mouse) desde la primera hasta la última letra; también tocando la primera y luego
// la última letra, o con el teclado (flechas + Enter).
// Aquí no hay vidas (buscar es exploración: equivocarse no debería expulsar al niño). En su lugar:
// - Cronómetro y bonus por rapidez (encontrar la siguiente palabra pronto da más puntos).
// - Racha: palabras seguidas sin selecciones fallidas → combo.
// - 3 pistas: iluminan la primera letra de una palabra; esa palabra vale la mitad.
// { tipo: "sopa-letras", titulo, instruccion?, palabras: [...], nivel?: facil|medio|dificil, idioma?, pistas?: 3 }
const COLORES = ['#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#ddd6fe', '#fed7aa', '#a5f3fc', '#fecaca'];

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

const reloj = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const igual = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

export default function WordSearch({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const sopa = useMemo(() => generarSopa(actividad.palabras, { nivel: actividad.nivel }), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxPistas = Number.isInteger(actividad.pistas) && actividad.pistas >= 0 ? actividad.pistas : 3;
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio');
  const [encontradas, setEncontradas] = useState([]); // [{ palabra, celdas, color }]
  const [seleccion, setSeleccion] = useState([]);
  const [ancla, setAncla] = useState(null); // primera letra elegida tocando (modo toque a toque)
  const [cursor, setCursor] = useState([0, 0]); // teclado
  const [puntos, setPuntos] = useState(0);
  const [error, setError] = useState(false);
  const sacudida = useRef(null);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallidos, setFallidos] = useState(0);
  const [pistas, setPistas] = useState([]); // [{ palabra, celda }]
  const [segundos, setSegundos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [chispa, setChispa] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const [ultima, setUltima] = useState(null); // palabra recién encontrada (animación)
  const gridRef = useRef(null);
  const marcoRef = useRef(null);
  const anclaRef = useRef(null);
  const ultimoHallazgo = useRef(0);
  const { hablar } = useSpeechSynthesis();
  const visibles = Object.fromEntries(actividad.palabras.map((p) => [normalizarPalabra(p), p]));
  const total = sopa.ubicaciones.length;

  // Cronómetro
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const t0 = performance.now() - segundos * 1000;
    const id = setInterval(() => setSegundos(Math.floor((performance.now() - t0) / 1000)), 500);
    return () => clearInterval(id);
  }, [fase, partida]); // eslint-disable-line react-hooks/exhaustive-deps

  const sacudir = () => {
    setError(true);
    clearTimeout(sacudida.current);
    sacudida.current = setTimeout(() => setError(false), 350);
  };
  useEffect(() => () => clearTimeout(sacudida.current), []);

  const fijarAncla = (c) => {
    anclaRef.current = c;
    setAncla(c);
  };

  const celdaEn = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-celda]');
    return el ? el.dataset.celda.split(',').map(Number) : null;
  };

  const centroDe = ([cx, cy]) => {
    const el = gridRef.current?.querySelector(`[data-celda="${cx},${cy}"]`);
    const marco = marcoRef.current?.getBoundingClientRect();
    const r = el?.getBoundingClientRect();
    return r && marco ? { x: r.left - marco.left + r.width / 2, y: r.top - marco.top + r.height / 2 } : null;
  };

  const arriba = (sel) => {
    const palabra = palabraSeleccionada(sopa.ubicaciones, sel);
    if (palabra && !encontradas.some((f) => f.palabra === palabra)) {
      const s = segundos - ultimoHallazgo.current;
      ultimoHallazgo.current = segundos;
      const nuevaRacha = racha + 1;
      const base = palabra.length * 20;
      const rapidez = Math.max(0, 60 - s * 2);
      const extra = nuevaRacha > 1 ? Math.min(nuevaRacha - 1, 5) * 15 : 0;
      const conPista = pistas.some((p) => p.palabra === palabra);
      const ganados = Math.round((base + rapidez + extra) / (conPista ? 2 : 1));
      sonar('moneda');
      setTimeout(() => sonar('correcto'), 100);
      vibrar([30, 30, 60]);
      hablar(visibles[palabra] || palabra, { lang: actividad.idioma || 'es-EC' });
      const nuevas = [...encontradas, { palabra, celdas: sel, color: COLORES[encontradas.length % COLORES.length] }];
      setEncontradas(nuevas);
      setUltima(palabra);
      setPuntos((p) => p + ganados);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      const c = centroDe(sel[Math.floor(sel.length / 2)]);
      if (c) setChispa({ ...c, texto: '¡Bien!', id: Date.now() });
      setAviso({ tipo: 'ok', texto: `¡«${visibles[palabra] || palabra}»!` });
      if (nuevas.length === total) {
        setConfeti((n) => n + 1);
        setTimeout(() => setFase('fin'), 1200);
      } else if (nuevaRacha >= 3 && nuevaRacha % 3 === 0) setConfeti((n) => n + 1);
    } else if (sel.length > 1) {
      sonar('incorrecto');
      vibrar(60);
      sacudir();
      setRacha(0);
      setFallidos((n) => n + 1);
      setAviso({ tipo: 'mal', texto: palabra ? 'Esa palabra ya la encontraste.' : 'Ahí no hay una palabra de la lista. ¡Sigue buscando!' });
    }
    setSeleccion([]);
  };

  /** Toque (o Enter) sobre una celda: primera letra → ancla; segunda → intenta la línea entre ambas. */
  const tocarCelda = (c) => {
    const a = anclaRef.current;
    if (!a) {
      fijarAncla(c);
      setSeleccion([c]);
      sonar('click');
      setAviso({ tipo: 'info', texto: 'Ahora toca la última letra de la palabra.' });
      return;
    }
    fijarAncla(null);
    if (igual(a, c)) {
      setSeleccion([]);
      setAviso(null);
      return;
    }
    const linea = lineaEntre(a, c);
    if (linea) arriba(linea);
    else {
      sonar('incorrecto');
      sacudir();
      setSeleccion([]);
      setAviso({ tipo: 'mal', texto: 'Las letras deben estar en línea recta (horizontal, vertical o diagonal).' });
    }
  };

  // Selección arrastrando con @use-gesture (captura del puntero, un dedo a la vez). Sin filterTaps: la
  // primera letra se marca al presionar, como antes. La celda inicial y la selección viajan en `memo`
  // (fiable en arrastres rápidos); el estado solo sirve para pintar. Soltar sin moverse = toque.
  const bind = useDrag(
    ({ first, last, xy: [x, y], memo, event }) => {
      if (first) {
        const c = celdaEn(x, y);
        if (!c) return undefined;
        setSeleccion(anclaRef.current ? lineaEntre(anclaRef.current, c) || [c] : [c]);
        return { inicio: c, sel: [c] };
      }
      if (!memo) return memo;
      if (last) {
        if (event?.type === 'pointercancel') {
          setSeleccion(anclaRef.current ? [anclaRef.current] : []);
          return memo;
        }
        if (memo.sel.length > 1) {
          fijarAncla(null);
          arriba(memo.sel);
        } else tocarCelda(memo.inicio);
        return memo;
      }
      const c = celdaEn(x, y);
      if (!c) return memo;
      const linea = lineaEntre(memo.inicio, c);
      if (!linea) return memo;
      if (linea.length !== memo.sel.length) sonar('paso');
      setSeleccion(linea);
      return { ...memo, sel: linea };
    },
    { pointer: { capture: true, keys: false } },
  );

  const teclaGrid = (e) => {
    const [cx, cy] = cursor;
    const mov = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mov) {
      e.preventDefault();
      const n = [Math.max(0, Math.min(sopa.tamano - 1, cx + mov[0])), Math.max(0, Math.min(sopa.tamano - 1, cy + mov[1]))];
      setCursor(n);
      if (anclaRef.current) setSeleccion(lineaEntre(anclaRef.current, n) || [anclaRef.current]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      tocarCelda(cursor);
    } else if (e.key === 'Escape' && anclaRef.current) {
      e.preventDefault();
      fijarAncla(null);
      setSeleccion([]);
      setAviso(null);
    }
  };

  const pendientesSinPista = sopa.ubicaciones.filter(({ palabra }) => !encontradas.some((f) => f.palabra === palabra) && !pistas.some((p) => p.palabra === palabra));
  const pedirPista = () => {
    if (pistas.length >= maxPistas || !pendientesSinPista.length) return;
    const u = pendientesSinPista[Math.floor(Math.random() * pendientesSinPista.length)];
    setPistas((p) => [...p, { palabra: u.palabra, celda: u.celdas[0] }]);
    sonar('luz');
    setAviso({ tipo: 'info', texto: `💡 Una palabra empieza en la letra que brilla: «${visibles[u.palabra] || u.palabra}». Valdrá la mitad.` });
  };

  const reiniciar = () => {
    setEncontradas([]);
    setSeleccion([]);
    fijarAncla(null);
    setPuntos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallidos(0);
    setPistas([]);
    setSegundos(0);
    setAviso(null);
    setChispa(null);
    setUltima(null);
    ultimoHallazgo.current = 0;
    setPartida((n) => n + 1);
    setFase('juego');
  };

  const colorDe = (x, y) => encontradas.find((f) => f.celdas.some(([a, b]) => a === x && b === y));
  const enSeleccion = (x, y) => seleccion.some(([a, b]) => a === x && b === y);
  const pistaEn = (x, y) => pistas.some((p) => igual(p.celda, [x, y]) && !encontradas.some((f) => f.palabra === p.palabra));

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Grid3x3}
        titulo={actividad.titulo || 'Sopa de letras'}
        instruccion={actividad.instruccion || 'Encuentra las palabras escondidas. Arrastra el dedo desde la primera hasta la última letra.'}
        color="#b45309"
        reglas={[`${total} palabras`, actividad.nivel === 'dificil' ? 'También al revés' : 'Horizontal, vertical y diagonal', 'Rápido = más puntos', `${maxPistas} pistas`]}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={encontradas.length}
        total={total}
        puntos={puntos}
        mensaje={encontradas.length === total ? `¡Las encontraste todas en ${reloj(segundos)}!` : undefined}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos: encontradas.length, total, detalle: { puntos, segundos, mejorRacha, pistasUsadas: pistas.length, intentosFallidos: fallidos } })
        }
      />
    );

  const sinEncontrar = segundos - ultimoHallazgo.current;
  const sugerirPista = sinEncontrar >= 40 && pistas.length < maxPistas && pendientesSinPista.length > 0;
  const ultimaCeldas = encontradas.find((f) => f.palabra === ultima)?.celdas || [];

  return (
    <div className="tarjeta ki-sopa">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} combo={racha} progreso={`${encontradas.length}/${total} palabras`} />
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-bold">
        <span className="chip sp-chip tabular-nums" aria-label={`Tiempo: ${segundos} segundos`}>
          <Timer className="size-4" aria-hidden="true" /> {reloj(segundos)}
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        <span className="flex-1" />
        {maxPistas > 0 && (
          <button
            type="button"
            onClick={pedirPista}
            disabled={pistas.length >= maxPistas || !pendientesSinPista.length}
            className={`sp-btn-pista flex min-h-12 items-center gap-1.5 rounded-xl px-3 font-extrabold transition disabled:opacity-40 ${sugerirPista ? 'sp-sugerir' : ''}`}
          >
            <Lightbulb className="size-5" aria-hidden="true" /> Pista ({maxPistas - pistas.length})
          </button>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-[1fr_220px]">
        <div className="escenario relative [--max:32.5rem] [--ratio:1] [--reservado:16rem]" ref={marcoRef}>
          <div
            ref={gridRef}
            tabIndex={0}
            onKeyDown={teclaGrid}
            className={`sp-grid grid w-full touch-none gap-1 rounded-2xl bg-slate-100 p-2 select-none focus-visible:outline-4 focus-visible:outline-marca-400 ${error ? 'animate-temblor' : ''}`}
            style={{ gridTemplateColumns: `repeat(${sopa.tamano}, minmax(0, 1fr))` }}
            {...bind()}
            role="grid"
            aria-label="Sopa de letras. Con el teclado: flechas para moverte, Enter en la primera y en la última letra."
          >
            {sopa.grilla.map((fila, y) =>
              fila.map((letra, x) => {
                const f = colorDe(x, y);
                const sel = enSeleccion(x, y);
                const nueva = f && f.palabra === ultima;
                const orden = nueva ? ultimaCeldas.findIndex(([a, b]) => a === x && b === y) : 0;
                const esCursor = cursor[0] === x && cursor[1] === y;
                return (
                  <span
                    key={`${x},${y}`}
                    data-celda={`${x},${y}`}
                    role="gridcell"
                    aria-selected={sel}
                    className={`flex aspect-square items-center justify-center rounded-lg text-base font-black transition sm:text-xl ${sel ? 'scale-110 bg-marca-600 text-white shadow' : 'bg-white'} ${nueva ? 'sp-nueva' : ''} ${pistaEn(x, y) && !sel ? 'sp-pista' : ''} ${esCursor ? 'sp-cursor' : ''} ${igual(ancla, [x, y]) ? 'sp-ancla' : ''}`}
                    style={{ ...(!sel && f ? { background: f.color, color: '#1d2330' } : {}), ...(nueva ? { animationDelay: `${orden * 45}ms` } : {}) }}
                  >
                    {letra}
                  </span>
                );
              }),
            )}
          </div>
          {chispa && <Chispas key={chispa.id} x={chispa.x} y={chispa.y} texto={chispa.texto} color="#f59e0b" />}
        </div>
        <div className="sp-panel">
          <p className="sp-cinta etiqueta mb-2">Busca estas palabras</p>
          <ul className="flex flex-wrap gap-2 md:flex-col">
            {sopa.ubicaciones.map(({ palabra }) => {
              const f = encontradas.find((e) => e.palabra === palabra);
              const conPista = !f && pistas.some((p) => p.palabra === palabra);
              return (
                <li
                  key={palabra}
                  className={`sp-palabra flex items-center gap-2 rounded-xl px-3 py-2 font-black ${f ? `line-through decoration-2 ${palabra === ultima ? 'animate-pop' : ''}` : 'bg-slate-50'}`}
                  style={f ? { background: f.color, color: '#1d2330' } : undefined}
                >
                  {f && <Check className="size-4 text-[#047857]" aria-hidden="true" />}
                  {conPista && <Lightbulb className="size-4 text-amber-600" aria-label="con pista" />}
                  {visibles[palabra] || palabra}
                </li>
              );
            })}
          </ul>
          <Boton variante="fantasma" className="mt-3" onClick={() => setFase('fin')}>
            Terminar
          </Boton>
        </div>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`mt-3 min-h-7 text-center text-base font-black sm:text-lg ${aviso?.tipo === 'ok' ? 'sp-verde' : aviso?.tipo === 'mal' ? 'sp-rojo' : 'text-suave'}`}
      >
        {aviso?.texto || (sugerirPista ? '¿Te ayudo? Toca «Pista» para ver dónde empieza una palabra.' : '')}
      </p>
      {!tactil && (
        <p className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold text-suave">
          <Keyboard className="size-4" aria-hidden="true" /> Arrastra con el ratón o usa flechas + Enter (primera y última letra) · Esc cancela
        </p>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Estilo infantil (celeste): fondo suave, chips amarillos, sopa enmarcada y lista de palabras de colores. */
.tarjeta.ki-sopa, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-sopa { background: linear-gradient(160deg, #e0f2fe 0%, #fef9c3 60%, #fff7ed 100%) !important; border: 2px solid #bae6fd !important; }
:root.oscuro .tarjeta.ki-sopa, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-sopa { background: linear-gradient(160deg, #172033 0%, #1e1b3a 60%, #2a2118 100%) !important; border-color: #1e4f7a !important; }
.ki-sopa > .space-y-2 > div > span.tabular-nums, .ki-sopa .sp-chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; padding: .1rem .7rem; font-weight: 900; }
.ki-sopa .sp-grid { background: #7dd3fc; border: 2px solid #38bdf8; border-radius: 1.5rem; box-shadow: 0 11px 24px -9px #0ea5e9; }
:root.oscuro .ki-sopa .sp-grid { background: #0c4a6e; border-color: #0369a1; box-shadow: 0 11px 24px -9px #075985; }
.ki-sopa .sp-grid > span:not([aria-selected="true"]) { color: #0c4a6e; box-shadow: 0 2px 0 #38bdf8; }
:root.oscuro .ki-sopa .sp-grid > span:not([aria-selected="true"]) { background-color: #f0f9ff; }
.ki-sopa .sp-grid > span[aria-selected="true"] { background: #b45309; color: #ffffff; }
.ki-sopa .sp-panel { background: #ffffff; border: 2px solid #c7d2fe; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #c7d2fe; padding: .75rem; align-self: start; }
:root.oscuro .ki-sopa .sp-panel { background: #23262b; border-color: #a16207; box-shadow: 0 9px 20px -7px #713f12; }
.ki-sopa .sp-cinta { background: #0369a1; color: #ffffff; border-radius: 1rem; padding: .3rem .7rem; box-shadow: 0 8px 18px -6px #075985; width: fit-content; }
.ki-sopa .sp-palabra:not([style]) { --k: #ef4444; border: 2px solid var(--k); background: color-mix(in srgb, var(--k) 14%, #ffffff); color: #1e293b; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 65%, transparent); }
:root.oscuro .ki-sopa .sp-palabra:not([style]) { background: color-mix(in srgb, var(--k) 22%, #23262b); color: #f1f5f9; }
.ki-sopa .sp-palabra:nth-child(6n+2) { --k: #f97316; } .ki-sopa .sp-palabra:nth-child(6n+3) { --k: #eab308; } .ki-sopa .sp-palabra:nth-child(6n+4) { --k: #22c55e; }
.ki-sopa .sp-palabra:nth-child(6n+5) { --k: #3b82f6; } .ki-sopa .sp-palabra:nth-child(6n+6) { --k: #a855f7; }
.ki-sopa .sp-palabra[style] { border: 2px solid #15803d; }
.ki-sopa .sp-btn-pista { background: #fde047; color: #713f12; border: 2px solid #facc15; box-shadow: 0 8px 18px -6px #ca8a04; }
.ki-sopa .sp-btn-pista:not(:disabled):active { transform: translateY(3px); box-shadow: none; }
@media (max-width: 640px) { .tarjeta.ki-sopa { padding: .5rem; border-width: 2px !important; } .ki-sopa .sp-grid { border-width: 2px; padding: .3rem; } .ki-sopa .sp-panel { padding: .5rem; } }
.sp-verde { color: #047857; }
.sp-rojo { color: #b91c1c; }
:root.oscuro .sp-verde { color: #6ee7b7; }
:root.oscuro .sp-rojo { color: #fca5a5; }
@keyframes sp-nueva { 0% { transform: scale(1) } 40% { transform: scale(1.3) rotate(-6deg) } 100% { transform: scale(1) } }
.sp-nueva { animation: sp-nueva .45s ease-out both; }
@keyframes sp-pista { 0%, 100% { box-shadow: 0 0 0 3px #f59e0b } 50% { box-shadow: 0 0 0 6px #fbbf24, 0 0 18px #fbbf24 } }
.sp-pista { animation: sp-pista 1s ease-in-out infinite; position: relative; z-index: 1; }
.sp-ancla { box-shadow: 0 0 0 3px #7c3aed; }
.sp-grid:focus-visible .sp-cursor { outline: 3px dashed #7c3aed; outline-offset: 1px; position: relative; z-index: 2; }
:root.oscuro .sp-grid:focus-visible .sp-cursor { outline-color: #c4b5fd; }
@keyframes sp-sugerir { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.08) } }
.sp-sugerir { animation: sp-sugerir 1s ease-in-out infinite; box-shadow: 0 0 0 3px #fbbf24; }
@media (prefers-reduced-motion: reduce) {
  .sp-nueva, .sp-pista, .sp-sugerir { animation: none; }
}
`;
