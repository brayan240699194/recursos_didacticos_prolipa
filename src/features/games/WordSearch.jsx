import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Grid3x3, Lightbulb } from 'lucide-react';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { generarSopa, lineaEntre, normalizarPalabra, palabraSeleccionada } from '../../dominio/juegos/sopa.js';

// Sopa de letras: se genera automáticamente con las palabras del JSON. Se juega arrastrando
// el dedo (o el mouse) desde la primera hasta la última letra; también tocando la primera y luego
// la última letra, o con el teclado (flechas + Enter).
// No hay vidas (buscar es exploración: equivocarse no debería expulsar al niño). 3 pistas: iluminan la primera letra de
// una palabra. La puntuación es solo palabras encontradas / total.
// { tipo: "sopa-letras", titulo, instruccion?, palabras: [...], nivel?: facil|medio|dificil, idioma?, pistas?: 3 }
//
// Diseño (pantalla completa): el tablero es cuadrado y toma todo el espacio que le deja la lista de palabras (abajo en
// vertical, a la derecha en horizontal). Sin cronómetro ni textos de teclas: el «cómo se juega» lo dice la franja de ayuda.
// Arriba del tablero un rótulo muestra las letras que se van eligiendo (el dedo no las tapa). La selección se dibuja como una
// cápsula continua del color que tendrá la palabra. «Terminar» pide un segundo toque («¿Seguro?»).
// Al encontrar 3 palabras seguidas sin fallar, el aviso dice una frase corta de ánimo (el contador es interno).
const COLORES = ['#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#ddd6fe', '#fed7aa', '#a5f3fc', '#fecaca'];
const CONSIGNA = 'Encuentra las palabras escondidas';
const AVISO_MS = 2200;
const CONFIRMAR_MS = 3000;

const reloj = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const igual = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

/** Una letra del tablero. Solo se vuelve a dibujar cuando cambia algo de ELLA (no en cada movimiento del dedo). */
const Celda = memo(function Celda({ x, y, letra, color, orden, sel, pista, cursor, ancla }) {
  return (
    <span
      data-celda={`${x},${y}`}
      role="gridcell"
      aria-selected={sel}
      className={`sp-celda${color ? ' sp-ganada' : ''}${pista && !sel ? ' sp-pista' : ''}${cursor ? ' sp-cursor' : ''}${ancla ? ' sp-ancla' : ''}`}
      style={color ? { background: color, animationDelay: `${(orden || 0) * 55}ms` } : undefined}
    >
      {letra}
    </span>
  );
});

export default function WordSearch({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const sopa = useMemo(() => generarSopa(actividad.palabras, { nivel: actividad.nivel }), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxPistas = Number.isInteger(actividad.pistas) && actividad.pistas >= 0 ? actividad.pistas : 3;
  const [fase, setFase] = useState('inicio');
  const [encontradas, setEncontradas] = useState([]); // [{ palabra, celdas, color }]
  const [seleccion, setSeleccion] = useState([]);
  const [ancla, setAncla] = useState(null); // primera letra elegida tocando (modo toque a toque)
  const [cursor, setCursor] = useState([0, 0]); // teclado
  const [error, setError] = useState(false);
  const sacudida = useRef(null);
  const [fallidos, setFallidos] = useState(0);
  const [pistas, setPistas] = useState([]); // [{ palabra, celda }]
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [seguro, setSeguro] = useState(false); // «Terminar» espera un segundo toque
  const seguidas = useRef(0);
  const confirmar = useRef(null);
  const gridRef = useRef(null);
  const anclaRef = useRef(null);
  const t0 = useRef(performance.now());
  const timers = useRef([]);
  const { hablar } = useSpeechSynthesis();
  const visibles = useMemo(() => Object.fromEntries(actividad.palabras.map((p) => [normalizarPalabra(p), p])), [actividad]);
  const total = sopa.ubicaciones.length;

  const agendar = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      clearTimeout(sacudida.current);
      clearTimeout(confirmar.current);
    },
    [],
  );

  const sacudir = () => {
    setError(true);
    clearTimeout(sacudida.current);
    sacudida.current = setTimeout(() => setError(false), 350);
  };

  // Los avisos se apagan solos (menos el que espera la última letra)
  useEffect(() => {
    if (!aviso || aviso.tipo === 'info') return undefined;
    const id = setTimeout(() => setAviso(null), AVISO_MS);
    return () => clearTimeout(id);
  }, [aviso]);

  const terminar = () => {
    if (seguro) {
      clearTimeout(confirmar.current);
      setSeguro(false);
      setFase('fin');
      return;
    }
    setSeguro(true);
    clearTimeout(confirmar.current);
    confirmar.current = setTimeout(() => setSeguro(false), CONFIRMAR_MS);
  };

  const fijarAncla = (c) => {
    anclaRef.current = c;
    setAncla(c);
  };

  const celdaEn = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-celda]');
    return el ? el.dataset.celda.split(',').map(Number) : null;
  };

  const arriba = (sel) => {
    const palabra = palabraSeleccionada(sopa.ubicaciones, sel);
    if (palabra && !encontradas.some((f) => f.palabra === palabra)) {
      sonar('moneda');
      agendar(() => sonar('correcto'), 100);
      vibrar([30, 30, 60]);
      hablar(visibles[palabra] || palabra, { lang: actividad.idioma || 'es-EC' });
      const nuevas = [...encontradas, { palabra, celdas: sel, color: COLORES[encontradas.length % COLORES.length] }];
      setEncontradas(nuevas);
      seguidas.current = seguidasTras(seguidas.current, true);
      setAviso({ tipo: 'ok', texto: animoPorSeguidas(seguidas.current) || `¡${visibles[palabra] || palabra}!` });
      if (nuevas.length === total) agendar(() => setFase('fin'), 1200);
    } else if (sel.length > 1) {
      seguidas.current = 0;
      sonar('incorrecto');
      vibrar(60);
      sacudir();
      setFallidos((n) => n + 1);
      setAviso({ tipo: 'mal', texto: palabra ? 'Esa palabra ya la encontraste' : 'Ahí no hay una palabra de la lista' });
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
      setAviso({ tipo: 'info', texto: 'Ahora toca la última letra' });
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
      seguidas.current = 0;
      sonar('incorrecto');
      sacudir();
      setSeleccion([]);
      setAviso({ tipo: 'mal', texto: 'Las letras deben estar en línea recta' });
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
      if (linea.length !== memo.sel.length) {
        sonar('paso');
        setSeleccion(linea);
        return { ...memo, sel: linea };
      }
      return memo;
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
    setAviso({ tipo: 'info', texto: actividad.pistasPalabras ? 'Una respuesta empieza en la letra que brilla' : `Una palabra empieza en la letra que brilla: «${visibles[u.palabra] || u.palabra}»` });
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setEncontradas([]);
    setSeleccion([]);
    fijarAncla(null);
    setFallidos(0);
    setPistas([]);
    setAviso(null);
    seguidas.current = 0;
    t0.current = performance.now();
    setPartida((n) => n + 1);
    setFase('juego');
  };

  // Mapas para que cada celda consulte su estado al instante (en vez de recorrer las listas por cada letra)
  const porCelda = useMemo(() => {
    const m = new Map();
    for (const f of encontradas) f.celdas.forEach(([a, b], k) => m.set(`${a},${b}`, { color: f.color, palabra: f.palabra, orden: k }));
    return m;
  }, [encontradas]);
  const enSel = useMemo(() => new Set(seleccion.map(([a, b]) => `${a},${b}`)), [seleccion]);
  const enPista = useMemo(() => new Set(pistas.filter((p) => !encontradas.some((f) => f.palabra === p.palabra)).map((p) => `${p.celda[0]},${p.celda[1]}`)), [pistas, encontradas]);

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Grid3x3}
        titulo={actividad.titulo || 'Sopa de letras'}
        instruccion={actividad.instruccion || 'Encuentra las palabras escondidas. Arrastra el dedo desde la primera hasta la última letra, o toca la primera y luego la última.'}
        color="#b45309"
        reglas={[`${total} palabras`, actividad.nivel === 'dificil' ? 'También al revés' : 'Horizontal, vertical y diagonal', `${maxPistas} pistas`, 'Teclado: flechas y Enter en la primera y la última letra']}
        onJugar={reiniciar}
      />
    );

  if (fase === 'fin') {
    const segundos = Math.round((performance.now() - t0.current) / 1000);
    return (
      <FinJuego
        aciertos={encontradas.length}
        total={total}
        mensaje={encontradas.length === total ? `¡Las encontraste todas en ${reloj(segundos)}!` : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos: encontradas.length, total, detalle: { segundos, pistasUsadas: pistas.length, intentosFallidos: fallidos } })}
      />
    );
  }

  const letrasSel = seleccion.map(([x, y]) => sopa.grilla[y][x]).join(' ');
  const capsula = (() => {
    if (!seleccion.length) return null;
    const [x0, y0] = seleccion[0];
    const [x1, y1] = seleccion[seleccion.length - 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    return { '--mx': (x0 + x1) / 2, '--my': (y0 + y1) / 2, '--largo': Math.hypot(dx, dy).toFixed(3), '--ang': `${Math.atan2(dy, dx)}rad`, '--cap': COLORES[encontradas.length % COLORES.length] };
  })();
  const quedanPistas = maxPistas - pistas.length;
  const pistaLibre = quedanPistas > 0 && pendientesSinPista.length > 0;

  return (
    <div className="tarjeta sp">
      <h2 className="sr-only">{actividad.titulo || 'Sopa de letras'}</h2>
      <div className="sp-fila">
        <FilaEstandar hechas={encontradas.length} total={total} etiqueta={`${encontradas.length} de ${total} palabras`}>
          {maxPistas > 0 && (
            <button type="button" onClick={pedirPista} disabled={!pistaLibre} className="sp-btn-pista">
              <Lightbulb className="size-5" aria-hidden="true" /> Pista ({quedanPistas})
            </button>
          )}
          <div className="std-pregunta sp-consigna">
            <BotonEscuchar texto={CONSIGNA} lang={actividad.idioma || 'es-EC'} etiqueta="Escuchar la consigna" className="std-oir" />
            <h2>{CONSIGNA}</h2>
          </div>
        </FilaEstandar>
      </div>
      <div className="sp-juego">
        <div className="sp-tablero">
          <p className={`sp-rotulo${!letrasSel && aviso ? ` sp-aviso sp-aviso-${aviso.tipo}` : ''}`} aria-hidden="true">
            {letrasSel || aviso?.texto}
          </p>
          <div className="sp-area">
            <div
              ref={gridRef}
              tabIndex={0}
              onKeyDown={teclaGrid}
              className={`sp-grid${actividad.nivel === 'facil' ? ' sp-facil' : ''}${error ? ' animate-temblor' : ''}`}
              style={{ '--n': sopa.tamano, gridTemplateColumns: `repeat(${sopa.tamano}, minmax(0, 1fr))` }}
              {...bind()}
              role="grid"
              aria-label="Sopa de letras. Con el teclado: flechas para moverte, Enter en la primera y en la última letra."
            >
              {capsula && <span className="sp-capsula" style={capsula} aria-hidden="true" />}
              {encontradas.map((f) => {
                const [x0, y0] = f.celdas[0];
                const [x1, y1] = f.celdas[f.celdas.length - 1];
                return <span key={f.palabra} className="sp-hallada" style={{ '--mx': (x0 + x1) / 2, '--my': (y0 + y1) / 2, '--largo': Math.hypot(x1 - x0, y1 - y0).toFixed(3), '--ang': `${Math.atan2(y1 - y0, x1 - x0)}rad`, '--cap': f.color }} aria-hidden="true" />;
              })}
              {sopa.grilla.map((fila, y) =>
                fila.map((letra, x) => {
                  const k = `${x},${y}`;
                  return (
                    <Celda
                      key={k}
                      x={x}
                      y={y}
                      letra={letra}
                      color={porCelda.get(k)?.color}
                      orden={porCelda.get(k)?.orden}
                      sel={enSel.has(k)}
                      pista={enPista.has(k)}
                      cursor={cursor[0] === x && cursor[1] === y}
                      ancla={igual(ancla, [x, y])}
                    />
                  );
                }),
              )}
            </div>
            <p role="status" aria-live="polite" className="sr-only">
              {aviso?.texto}
            </p>
          </div>
        </div>

        <aside className="sp-panel">
          <ul className="sp-lista" aria-label="Palabras para buscar">
            {sopa.ubicaciones.map(({ palabra }) => {
              const f = encontradas.find((e) => e.palabra === palabra);
              const conPista = !f && pistas.some((p) => p.palabra === palabra);
              return (
                <li key={palabra} className={`sp-palabra${f ? ' sp-hecha' : ''}`} style={f ? { background: f.color } : undefined}>
                  {f && <Check className="size-4 shrink-0 text-[#047857]" strokeWidth={3.5} aria-hidden="true" />}
                  {conPista && <Lightbulb className="size-4 shrink-0 text-amber-600" aria-label="con pista" />}
                  <span>{f || !actividad.pistasPalabras?.[palabra] ? visibles[palabra] || palabra : actividad.pistasPalabras[palabra]}</span>
                </li>
              );
            })}
          </ul>
          <button type="button" className={`sp-terminar${seguro ? ' sp-seguro' : ''}`} onClick={terminar}>
            {seguro ? '¿Seguro?' : 'Terminar'}
          </button>
        </aside>
      </div>
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Tarjeta: llena el alto libre; el tablero es lo único que se ve (en la vista previa y en la evaluación queda transparente). */
.modo-juego > .tarjeta.sp { --alto-juego: calc(100dvh - 7.5rem); height: var(--alto-juego) !important; min-height: 0 !important; display: flex !important; flex-direction: column; justify-content: stretch !important; overflow: hidden; padding: .45rem; border-radius: 1.6rem; }
.ajuste-caja > .modo-juego > .tarjeta.sp { height: 100% !important; }
@media (orientation: landscape) and (max-height: 500px) { .modo-juego > .tarjeta.sp { --alto-juego: calc(100dvh - 3.5rem); } }
.tarjeta.sp { --std-color: #7e22ce; background: linear-gradient(160deg, #e0f2fe 0%, #fef9c3 60%, #fff7ed 100%); border: 2px solid #bae6fd; }
:root.oscuro .tarjeta.sp { background: linear-gradient(160deg, #172033 0%, #1e1b3a 60%, #2a2118 100%); border-color: #1e4f7a; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.sp { background: transparent !important; border: 0 !important; max-width: none !important; padding: .25rem; }

.sp-fila { flex: none; margin-bottom: .4rem; }
.sp-fila .std-vidas { display: none; }
.sp-fila .std-fila { flex-wrap: wrap; row-gap: .4rem; }
.sp-fila .sp-btn-pista { order: 2; margin-left: auto; }
.sp-consigna { order: 5; flex: 1 1 100%; }
.sp-consigna h2 { font-size: clamp(1rem, 3.2vmin, 1.35rem); text-wrap: auto; }
.sp-juego { flex: 1; min-height: 0; display: grid; gap: .55rem; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
@media (orientation: landscape) and (min-width: 600px) {
  .sp-juego { grid-template-columns: minmax(0, 1fr) clamp(11rem, 38%, 28rem); grid-template-rows: minmax(0, 1fr); gap: .8rem; }
}

/* Tablero cuadrado: toma el mayor cuadrado posible del espacio libre */
.sp-tablero { min-height: 0; display: flex; flex-direction: column; gap: .3rem; }
.sp-rotulo { flex: none; height: 2.5rem; margin: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; white-space: nowrap; font-weight: 900; font-size: 1.5rem; letter-spacing: .12em; color: #0c4a6e; }
:root.oscuro .sp-rotulo { color: #e0f2fe; }
.sp-area { position: relative; flex: 1; min-height: 0; container-type: size; display: grid; place-items: center; }
.sp-grid { position: relative; display: grid; width: min(100cqw, 100cqh); aspect-ratio: 1; gap: var(--gap); padding: var(--pad); border-radius: clamp(.9rem, 4cqmin, 1.6rem); background: #7dd3fc; box-shadow: inset 0 0 0 2px #38bdf8, 0 18px 36px -22px #0369a1; touch-action: none; user-select: none; font-size: calc(min(100cqw, 100cqh) / var(--n) * .52);
  --pad: clamp(3px, 1.2cqmin, 10px); --gap: clamp(1px, .8cqmin, 4px); --c: calc((100% - 2 * var(--pad) - (var(--n) - 1) * var(--gap)) / var(--n)); }
.sp-grid.sp-facil { font-size: calc(min(100cqw, 100cqh) / var(--n) * .62); }
:root.oscuro .sp-grid { background: #0c4a6e; box-shadow: inset 0 0 0 2px #0369a1, 0 18px 36px -22px #000; }
.sp-grid:focus-visible { outline: 4px solid var(--std-color); outline-offset: 3px; }
.sp-celda { display: flex; align-items: center; justify-content: center; aspect-ratio: 1; border-radius: 22%; background: #ffffff; color: #0c4a6e; font-weight: 900; line-height: 1; transition: transform .12s, background-color .12s; }
:root.oscuro .sp-celda { background: #f0f9ff; }
/* Selección: una cápsula continua, del color que tendrá la palabra, de la primera a la última letra (se superpone con «multiply» para que las letras se lean) */
.sp-capsula { position: absolute; z-index: 3; pointer-events: none; mix-blend-mode: multiply; border-radius: 999px;
  left: calc(var(--pad) + var(--mx) * (var(--c) + var(--gap)) + var(--c) / 2); top: calc(var(--pad) + var(--my) * (var(--c) + var(--gap)) + var(--c) / 2);
  width: calc(var(--largo) * (var(--c) + var(--gap)) + var(--c)); height: var(--c); transform: translate(-50%, -50%) rotate(var(--ang));
  background: var(--cap); box-shadow: inset 0 0 0 3px color-mix(in srgb, var(--cap) 45%, #0c4a6e); }
.sp-pista { box-shadow: 0 0 0 3px #f59e0b; position: relative; z-index: 1; }
.sp-ancla { box-shadow: 0 0 0 3px #7c3aed; }
.sp-grid:focus-visible .sp-cursor { outline: 3px dashed #7c3aed; outline-offset: 1px; position: relative; z-index: 2; }
:root.oscuro .sp-grid:focus-visible .sp-cursor { outline-color: #c4b5fd; }

/* Aviso: ocupa el rótulo de arriba cuando no hay letras elegidas */
.sp-rotulo.sp-aviso { letter-spacing: 0; font-size: 1.15rem; }
.sp-aviso-ok { color: #047857; }
.sp-aviso-mal { color: #b91c1c; }
.sp-aviso-info { color: #0f4fb8; }
:root.oscuro .sp-aviso-ok { color: #6ee7b7; }
:root.oscuro .sp-aviso-mal { color: #fca5a5; }
:root.oscuro .sp-aviso-info { color: #93c5fd; }

/* Panel: progreso, pista y lista de palabras */
.sp-panel { display: flex; flex-direction: column; gap: .5rem; min-height: 0; padding: .6rem; border-radius: 1.4rem; background: #ffffffcc; box-shadow: inset 0 0 0 2px #c7d2fe, 0 14px 28px -20px #4f46e5; container-type: inline-size; }
:root.oscuro .sp-panel { background: #ffffff0d; box-shadow: inset 0 0 0 2px #3730a3; }
.sp-btn-pista { margin-left: auto; }
.sp-consigna { flex: none; margin-bottom: .45rem; }
.sp-consigna h2 { font-size: clamp(1rem, 3.2vmin, 1.35rem); text-wrap: auto; }
.sp-juego { flex: 1; min-height: 0; display: grid; gap: .55rem; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; }
@media (orientation: landscape) and (min-width: 600px) {
  .sp-juego { grid-template-columns: minmax(0, 1fr) clamp(11rem, 38%, 28rem); grid-template-rows: minmax(0, 1fr); gap: .8rem; }
}

/* Tablero cuadrado: toma el mayor cuadrado posible del espacio libre */
.sp-tablero { min-height: 0; display: flex; flex-direction: column; gap: .3rem; }
.sp-rotulo { flex: none; height: 2.5rem; margin: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; white-space: nowrap; font-weight: 900; font-size: 1.5rem; letter-spacing: .12em; color: #0c4a6e; }
:root.oscuro .sp-rotulo { color: #e0f2fe; }
.sp-area { position: relative; flex: 1; min-height: 0; container-type: size; display: grid; place-items: center; }
.sp-grid { position: relative; display: grid; width: min(100cqw, 100cqh); aspect-ratio: 1; gap: var(--gap); padding: var(--pad); border-radius: clamp(.9rem, 4cqmin, 1.6rem); background: #7dd3fc; box-shadow: inset 0 0 0 2px #38bdf8, 0 18px 36px -22px #0369a1; touch-action: none; user-select: none; font-size: calc(min(100cqw, 100cqh) / var(--n) * .52);
  --pad: clamp(3px, 1.2cqmin, 10px); --gap: clamp(1px, .8cqmin, 4px); --c: calc((100% - 2 * var(--pad) - (var(--n) - 1) * var(--gap)) / var(--n)); }
.sp-grid.sp-facil { font-size: calc(min(100cqw, 100cqh) / var(--n) * .62); }
:root.oscuro .sp-grid { background: #0c4a6e; box-shadow: inset 0 0 0 2px #0369a1, 0 18px 36px -22px #000; }
.sp-grid:focus-visible { outline: 4px solid #1a76fa; outline-offset: 3px; }
.sp-celda { display: flex; align-items: center; justify-content: center; aspect-ratio: 1; border-radius: 22%; background: #ffffff; color: #0c4a6e; font-weight: 900; line-height: 1; transition: transform .12s, background-color .12s; }
:root.oscuro .sp-celda { background: #f0f9ff; }
/* Selección: una cápsula continua, del color que tendrá la palabra, de la primera a la última letra (se superpone con «multiply» para que las letras se lean) */
.sp-capsula { position: absolute; z-index: 3; pointer-events: none; mix-blend-mode: multiply; border-radius: 999px;
  left: calc(var(--pad) + var(--mx) * (var(--c) + var(--gap)) + var(--c) / 2); top: calc(var(--pad) + var(--my) * (var(--c) + var(--gap)) + var(--c) / 2);
  width: calc(var(--largo) * (var(--c) + var(--gap)) + var(--c)); height: var(--c); transform: translate(-50%, -50%) rotate(var(--ang));
  background: var(--cap); box-shadow: inset 0 0 0 3px color-mix(in srgb, var(--cap) 45%, #0c4a6e); }
.sp-pista { box-shadow: 0 0 0 3px #f59e0b; position: relative; z-index: 1; }
.sp-ancla { box-shadow: 0 0 0 3px #7c3aed; }
.sp-grid:focus-visible .sp-cursor { outline: 3px dashed #7c3aed; outline-offset: 1px; position: relative; z-index: 2; }
:root.oscuro .sp-grid:focus-visible .sp-cursor { outline-color: #c4b5fd; }

/* Aviso: ocupa el rótulo de arriba cuando no hay letras elegidas */
.sp-rotulo.sp-aviso { letter-spacing: 0; font-size: 1.15rem; }
.sp-aviso-ok { color: #047857; }
.sp-aviso-mal { color: #b91c1c; }
.sp-aviso-info { color: #0f4fb8; }
:root.oscuro .sp-aviso-ok { color: #6ee7b7; }
:root.oscuro .sp-aviso-mal { color: #fca5a5; }
:root.oscuro .sp-aviso-info { color: #93c5fd; }

/* Panel: progreso, pista y lista de palabras */
.sp-panel { display: flex; flex-direction: column; gap: .5rem; min-height: 0; padding: .6rem; border-radius: 1.4rem; background: #ffffffcc; box-shadow: inset 0 0 0 2px #c7d2fe, 0 14px 28px -20px #4f46e5; container-type: inline-size; }
:root.oscuro .sp-panel { background: #ffffff0d; box-shadow: inset 0 0 0 2px #3730a3; }
.sp-cab { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.sp-pill { display: inline-flex; align-items: center; border-radius: 999px; padding: .1rem .8rem; background: #ffffff; color: #3730a3; font-weight: 900; font-size: 1rem; box-shadow: inset 0 0 0 2px #c7d2fe; }
:root.oscuro .sp-pill { background: #ffffff14; color: #c7d2fe; }
.sp-btn-pista { display: inline-flex; align-items: center; gap: .35rem; min-height: 2.75rem; padding: 0 .9rem; border-radius: 999px; background: #fde047; color: #713f12; border: 2px solid #facc15; font-weight: 900; font-size: .95rem; transition: transform .15s, opacity .2s; }
.sp-btn-pista:disabled { opacity: .4; }
.sp-btn-pista:not(:disabled):active { transform: translateY(2px); }
.sp-lista { flex: 1; min-height: 0; display: flex; flex-wrap: wrap; align-content: flex-start; gap: .4rem; margin: 0; padding: 0; list-style: none; overflow-y: auto; }
.sp-palabra { display: inline-flex; align-items: center; gap: .35rem; padding: .3rem .7rem; border-radius: .9rem; background: #ffffff; color: #1e293b; border: 2px solid #e0e7ff; font-weight: 800; font-size: clamp(.9rem, 3.4cqw, 1.2rem); }
:root.oscuro .sp-palabra { background: #ffffff14; color: #f1f5f9; border-color: #3730a3; }
.sp-palabra.sp-hecha { color: #1d2330; border-color: #15803d; text-decoration: line-through; text-decoration-thickness: 2px; }
.sp-terminar { align-self: flex-end; min-height: 2.75rem; min-width: 6.5rem; padding: 0 1rem; border-radius: 999px; background: transparent; color: #475569; border: 2px solid #cbd5e1; font-weight: 800; font-size: .95rem; }
.sp-terminar.sp-seguro { background: #b91c1c; border-color: #b91c1c; color: #ffffff; }
.sp-terminar:not(.sp-seguro):hover { background: #e2e8f0; }
:root.oscuro .sp-terminar:hover { background: #ffffff14; }
@media (orientation: landscape) and (min-width: 600px) { .sp-lista { flex-direction: column; flex-wrap: nowrap; } .sp-palabra { font-size: clamp(.9rem, 6cqw, 1.3rem); } }
/* Palabra hallada: un trazo de color la subraya con un barrido de la primera a la última letra, las letras rebotan en cadena y la palabra de la lista salta. */
@keyframes sp-barre { from { clip-path: inset(-4px 100% -4px -4px); } to { clip-path: inset(-4px -4px -4px -4px); } }
@keyframes sp-rebota { 0% { transform: scale(1); } 45% { transform: scale(1.28); } 100% { transform: none; } }
@keyframes sp-salta { 0% { transform: scale(.6) translateY(6px); opacity: 0; } 60% { transform: scale(1.12); opacity: 1; } 100% { transform: none; } }
@keyframes sp-late { 50% { transform: scale(1.12); } }
.sp-hallada { position: absolute; z-index: 2; pointer-events: none; border-radius: 999px;
  left: calc(var(--pad) + var(--mx) * (var(--c) + var(--gap)) + var(--c) / 2); top: calc(var(--pad) + var(--my) * (var(--c) + var(--gap)) + var(--c) / 2);
  width: calc(var(--largo) * (var(--c) + var(--gap)) + var(--c)); height: var(--c); transform: translate(-50%, -50%) rotate(var(--ang));
  box-shadow: inset 0 0 0 3px color-mix(in srgb, var(--cap) 70%, #0c4a6e), 0 0 0 2px #fff; animation: sp-barre .5s cubic-bezier(.3,.8,.3,1) backwards; }
.sp-celda.sp-ganada { animation: sp-rebota .4s cubic-bezier(.3,1.5,.5,1) backwards; }
.sp-palabra.sp-hecha { animation: sp-salta .5s cubic-bezier(.3,1.5,.5,1); }
.sp-ancla { animation: sp-late .8s ease-in-out infinite; }
@media (max-width: 640px) { .tarjeta.sp { padding: .3rem; } }
@media (prefers-reduced-motion: reduce) { .sp-hallada, .sp-celda.sp-ganada, .sp-palabra.sp-hecha, .sp-ancla { animation: none !important; } }
@media (orientation: landscape) and (max-height: 500px) { .sp-consigna { order: 1; flex: 1 1 0; } .sp-fila .sp-btn-pista { order: 3; margin-left: 0; } .sp-rotulo { height: 1.9rem; font-size: 1.2rem; } }
`;
