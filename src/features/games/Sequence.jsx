import { useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { ArrowDown, ArrowUp, Check, GripVertical, Keyboard, ListOrdered, Lock } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { Retroalimentacion } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Ordena la secuencia: líneas de tiempo, pasos de un proceso, números de menor a mayor…
// Arrastra las tarjetas (o usa las flechas) y comprueba. Dos intentos (los corazones del marcador);
// las bien ubicadas se fijan y ya no se mueven (las demás pasan por encima sin desplazarlas).
// { tipo: "ordenar", titulo, instruccion, inicio?: "Más antiguo", fin?: "Más reciente",
//   items: [{ texto, dato? }]   ← en el ORDEN CORRECTO; "dato" (ej. un año) se revela al comprobar }
//
// Puntos: 100 por tarjeta en su sitio al primer intento (50 al segundo) + tramo seguido bien ubicado
// (+20 por tarjeta encadenada) + rapidez y +200 de orden perfecto al primer intento.
// La nota (aciertos/total) sigue siendo la misma de siempre.
const INTENTOS = 2;
const PASO_REVELA = 90; // ms entre tarjeta y tarjeta al comprobar

const esTactil = () => typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

/** Tramo más largo de posiciones correctas seguidas. */
function tramoMayor(bien) {
  let m = 0;
  let c = 0;
  for (const b of bien) {
    c = b ? c + 1 : 0;
    m = Math.max(m, c);
  }
  return m;
}

export default function Sequence({ actividad, onComplete }) {
  const correcto = actividad.items;
  const n = correcto.length;
  const tactil = useMemo(esTactil, []);
  const [partida, setPartida] = useState(0);
  const inicial = useMemo(() => {
    let m = mezclar(correcto.map((it, k) => ({ ...it, k })));
    for (let t = 0; t < 5 && m.every((x, idx) => x.k === idx); t++) m = mezclar(m);
    return m;
  }, [correcto, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fase, setFase] = useState('inicio');
  const [orden, setOrden] = useState(inicial);
  const [fijas, setFijas] = useState([]); // índices de posición ya correctos (tras comprobar)
  const [intentos, setIntentos] = useState(0);
  const [resultado, setResultado] = useState(null);
  const [arrastre, setArrastre] = useState(null); // { desde, y0, dy, alto }
  const [puntos, setPuntos] = useState(0);
  const [tramo, setTramo] = useState(0);
  const [confeti, setConfeti] = useState(0);
  const listaRef = useRef(null);
  const inicioT = useRef(0);
  const timers = useRef(new Set());

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const libres = () => orden.map((_, p) => p).filter((p) => !fijas.includes(p));

  /** Mueve entre las posiciones libres: las tarjetas fijas (verdes) se quedan donde están. */
  const reordenar = (lib, a, b) => {
    if (a < 0 || b < 0 || a >= lib.length || b >= lib.length || a === b) return;
    const items = lib.map((p) => orden[p]);
    const [x] = items.splice(a, 1);
    items.splice(b, 0, x);
    const nuevo = [...orden];
    lib.forEach((p, k) => (nuevo[p] = items[k]));
    setOrden(nuevo);
    setResultado(null);
    sonar('click');
  };

  /** Destino (índice dentro de las libres) más cercano a la posición `hacia`. */
  const destinoLibre = (lib, desde, hacia) => (hacia > desde ? lib.filter((p) => p <= hacia).length - 1 : lib.findIndex((p) => p >= hacia));

  const mover = (desde, hacia) => {
    if (hacia < 0 || hacia >= orden.length || desde === hacia || fijas.includes(desde)) return;
    const lib = libres();
    reordenar(lib, lib.indexOf(desde), destinoLibre(lib, desde, hacia));
  };

  const moverPaso = (idx, dir) => {
    if (fijas.includes(idx) || resultado?.final) return;
    const lib = libres();
    const a = lib.indexOf(idx);
    reordenar(lib, a, a + dir);
  };

  const comprobar = () => {
    if (resultado) return;
    const bien = orden.map((x, idx) => x.k === idx);
    const num = intentos + 1;
    const nBien = bien.filter(Boolean).length;
    const nuevas = nBien - fijas.length;
    const todo = nBien === n;
    const t = tramoMayor(bien);
    const seg = (performance.now() - inicioT.current) / 1000;
    const rapidez = todo && num === 1 ? Math.round(Math.max(0, Math.min(1, (n * 8 - seg) / (n * 6))) * 100) : 0;
    const ganados = nuevas * (num === 1 ? 100 : 50) + Math.max(0, t - 1) * 20 + rapidez + (todo && num === 1 ? 200 : 0);
    setIntentos(num);
    setFijas(bien.map((b, idx) => (b ? idx : -1)).filter((x) => x >= 0));
    setTramo(t);
    setPuntos((p) => p + ganados);
    setResultado({ todo, bien: nBien, final: todo || num >= INTENTOS, ganados, rapidez });
    // Revelado en cascada: cada tarjeta suena al ponerse verde
    bien.forEach((b, idx) => b && esperar(() => sonar('paso'), idx * PASO_REVELA));
    esperar(() => {
      sonar(todo ? 'victoria' : 'incorrecto');
      vibrar(todo ? [30, 30, 70] : [80, 40, 80]);
      if (todo) setConfeti((c) => c + 1);
    }, n * PASO_REVELA);
    if (!todo && num >= INTENTOS)
      esperar(() => {
        setOrden(correcto.map((it, k) => ({ ...it, k })));
        setResultado((r) => r && { ...r, mostrado: true });
        sonar('luz');
      }, n * PASO_REVELA + 700);
  };

  const aciertosFinales = () => (resultado?.todo ? (intentos === 1 ? n : Math.ceil(n * 0.7)) : (resultado?.bien ?? 0));

  // Arrastre vertical con @use-gesture (bind(idx) en el asa). Sin filterTaps a propósito: la tarjeta se
  // «levanta» al presionar, como antes; un toque sin mover no cambia nada (pasos = 0). El índice de origen
  // y la Y inicial viajan en `memo`, para no depender del momento en que React re-renderiza.
  const alturaFila = () => (listaRef.current?.firstElementChild?.getBoundingClientRect().height || 64) + 8;
  const bind = useDrag(
    ({ args: [idx], first, last, xy: [, y], event, memo }) => {
      if (first) {
        if (fijas.includes(idx) || resultado?.final) return undefined;
        const alto = alturaFila();
        setArrastre({ desde: idx, y0: y, dy: 0, alto });
        return { desde: idx, y0: y, alto };
      }
      if (!memo) return memo;
      if (last) {
        if (event?.type !== 'pointercancel') {
          const pasos = Math.round((y - memo.y0) / memo.alto);
          mover(memo.desde, Math.max(0, Math.min(orden.length - 1, memo.desde + pasos)));
        }
        setArrastre(null);
        return memo;
      }
      setArrastre({ desde: memo.desde, y0: memo.y0, dy: y - memo.y0, alto: memo.alto });
      return memo;
    },
    { pointer: { capture: true, keys: false } },
  );

  // Posición donde caería la tarjeta arrastrada (para marcar el hueco)
  let hueco = -1;
  if (arrastre) {
    const hacia = Math.max(0, Math.min(orden.length - 1, arrastre.desde + Math.round(arrastre.dy / arrastre.alto)));
    if (hacia !== arrastre.desde) {
      const lib = libres();
      hueco = lib[destinoLibre(lib, arrastre.desde, hacia)] ?? -1;
      if (hueco === arrastre.desde) hueco = -1;
    }
  }

  const empezar = () => {
    inicioT.current = performance.now();
    setFase('juego');
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setPartida((p) => p + 1);
    setFijas([]);
    setIntentos(0);
    setResultado(null);
    setArrastre(null);
    setPuntos(0);
    setTramo(0);
    empezar();
  };

  // Al repetir, `inicial` se recalcula con la nueva partida
  useEffect(() => {
    setOrden(inicial);
  }, [inicial]);

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={ListOrdered}
        titulo={actividad.titulo || 'Ordena la secuencia'}
        instruccion={actividad.instruccion || 'Arrastra las tarjetas para ponerlas en el orden correcto.'}
        color="#0369a1"
        reglas={[`${n} tarjetas`, '2 intentos', 'Rápido = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin') {
    const aciertos = aciertosFinales();
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        puntos={puntos}
        mensaje={resultado?.todo ? (intentos === 1 ? '¡Orden perfecto a la primera!' : '¡Lo ordenaste!') : 'Ya conoces el orden correcto'}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { intentos, puntos, mejorTramo: tramo, perfecto: !!resultado?.todo && intentos === 1 } })}
      />
    );
  }

  const vidas = INTENTOS - intentos;

  return (
    <div className="tarjeta sec">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={Math.max(0, vidas)} maxVidas={INTENTOS} combo={tramo} progreso={`${fijas.length}/${n} fijas`} />
      <div className="sec-cinta mb-3">
        <p className="etiqueta">Ordena la secuencia</p>
        {actividad.titulo && <h2 className="mt-0.5 text-xl leading-tight font-black sm:text-2xl">{actividad.titulo}</h2>}
      </div>
      {/* La lista es el «escenario»: en pantallas horizontales va a la izquierda y el resto a la derecha. */}
      <div className="escenario sec-lista [--ratio:1.5]">
      {actividad.inicio && (
        <p className="mb-2 flex items-center gap-1.5 text-sm font-black text-sky-700">
          <ArrowUp className="size-4" aria-hidden="true" /> {actividad.inicio}
        </p>
      )}
      <ol key={`${partida}-${intentos}`} ref={listaRef} className="space-y-2 select-none" aria-label="Tarjetas para ordenar">
        {orden.map((it, idx) => {
          const fija = fijas.includes(idx);
          const mal = resultado && !fija && !resultado.todo && !resultado.mostrado;
          const arrastrando = arrastre?.desde === idx;
          const bloqueada = fija || resultado?.final;
          const revelar = resultado ? (fija ? 'sec-ok' : mal ? 'sec-mal' : '') : '';
          return (
            <li
              key={it.k}
              className={`flex items-center gap-2 rounded-2xl border-2 p-1.5 pr-2 transition-[box-shadow,border-color] ${arrastrando ? 'relative z-10 shadow-elevada ring-4 ring-sky-200' : ''} ${
                fija ? 'border-emerald-500 bg-emerald-50' : mal ? 'border-rose-400 bg-white' : resultado?.mostrado ? 'border-sky-400 bg-sky-50' : hueco === idx ? 'border-dashed border-sky-500 bg-sky-50' : 'sec-libre'
              } ${revelar}`}
              style={arrastrando ? { transform: `translateY(${arrastre.dy}px) scale(1.03) rotate(-0.6deg)` } : { animationDelay: `${idx * PASO_REVELA}ms` }}
            >
              <button
                type="button"
                {...bind(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    moverPaso(idx, e.key === 'ArrowUp' ? -1 : 1);
                  }
                }}
                disabled={bloqueada}
                className={`sec-num relative flex size-12 shrink-0 touch-none items-center justify-center gap-0.5 rounded-xl text-base font-black ${
                  fija ? 'bg-[#047857] text-[#ffffff]' : bloqueada ? 'bg-sky-100 text-sky-800' : 'cursor-grab bg-sky-100 text-sky-800 hover:bg-sky-200 active:cursor-grabbing'
                }`}
                aria-label={bloqueada ? `Posición ${idx + 1}: ${it.texto}${fija ? ', correcta' : ''}` : `Posición ${idx + 1}: ${it.texto}. Arrastra o usa flechas arriba y abajo para moverla`}
              >
                {fija ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : !bloqueada && <GripVertical className="size-4 opacity-70" aria-hidden="true" />}
                {idx + 1}
              </button>
              <span className="min-w-0 flex-1 py-1 leading-snug font-extrabold break-words">{it.texto}</span>
              {resultado && it.dato && (fija || resultado.final) && <span className="chip shrink-0 bg-sky-100 text-sky-800">{it.dato}</span>}
              {fija && !resultado?.final && <Lock className="size-4 shrink-0 text-emerald-700" aria-label="Fija" />}
              {!bloqueada && (
                <span className="flex shrink-0 gap-1">
                  <button type="button" onClick={() => moverPaso(idx, -1)} className="flex size-12 items-center justify-center rounded-xl text-suave hover:bg-slate-100" aria-label={`Subir ${it.texto}`}>
                    <ArrowUp className="size-5" />
                  </button>
                  <button type="button" onClick={() => moverPaso(idx, 1)} className="flex size-12 items-center justify-center rounded-xl text-suave hover:bg-slate-100" aria-label={`Bajar ${it.texto}`}>
                    <ArrowDown className="size-5" />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {actividad.fin && (
        <p className="mt-2 flex items-center gap-1.5 text-sm font-black text-sky-700">
          <ArrowDown className="size-4" aria-hidden="true" /> {actividad.fin}
        </p>
      )}
      </div>

      {resultado ? (
        <Retroalimentacion
          tipo={resultado.todo ? 'ok' : 'error'}
          titulo={resultado.todo ? '¡Orden perfecto!' : resultado.final ? 'Este es el orden correcto' : `${resultado.bien} de ${n} en su lugar`}
          accion={
            resultado.final ? (
              <Boton variante={resultado.todo ? 'exito' : 'primario'} onClick={() => setFase('fin')} autoFocus>
                Ver resultados
              </Boton>
            ) : (
              <Boton variante="aviso" onClick={() => setResultado(null)} autoFocus>
                Corregir
              </Boton>
            )
          }
        >
          {!resultado.final && 'Las tarjetas en verde ya están bien y no se mueven. Ordena las demás (último intento).'}
        </Retroalimentacion>
      ) : (
        <>
          <Boton tamano="lg" className="sec-comprobar mt-5 w-full" onClick={comprobar}>
            Comprobar
          </Boton>
          {!tactil && (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs font-bold text-suave">
              <Keyboard className="size-4 shrink-0" aria-hidden="true" /> Tab hasta el número de una tarjeta · flechas ↑ ↓ para moverla
            </p>
          )}
        </>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Estilo infantil (violeta): fondo suave, cinta de consigna, chips amarillos, lista enmarcada y tarjetas de colores. */
.tarjeta.sec, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.sec { background: linear-gradient(160deg, #ede9fe 0%, #fef9c3 60%, #fff7ed 100%) !important; border: 2px solid #ddd6fe !important; }
:root.oscuro .tarjeta.sec, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.sec { background: linear-gradient(160deg, #221b3d 0%, #1e1b3a 60%, #2a2118 100%) !important; border-color: #5b21b6 !important; }
.sec > .space-y-2 > div > span.tabular-nums { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; padding: .1rem .7rem; font-weight: 900; }
.sec .sec-cinta { background: #7c3aed; color: #fff; border-radius: 1.25rem; padding: .5rem .9rem; box-shadow: 0 8px 18px -6px #5b21b6; }
.sec .sec-cinta .etiqueta { color: #ddd6fe; }
.sec .sec-lista { background: #ffffff; border: 2px solid #a78bfa; border-radius: 1.5rem; box-shadow: 0 11px 24px -9px #7c3aed; padding: .6rem; margin-bottom: 7px; }
:root.oscuro .sec .sec-lista { background: #23262b; border-color: #6d28d9; box-shadow: 0 11px 24px -9px #4c1d95; }
.sec .sec-lista .text-sky-700 { color: #6d28d9; }
:root.oscuro .sec .sec-lista .text-sky-700 { color: #c4b5fd; }
.sec li.sec-libre { --k: #ef4444; border-width: 2px; border-color: var(--k); background: color-mix(in srgb, var(--k) 12%, #ffffff); box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 65%, transparent); }
:root.oscuro .sec li.sec-libre { background: color-mix(in srgb, var(--k) 20%, #23262b); }
.sec li:nth-child(6n+2) { --k: #f97316; } .sec li:nth-child(6n+3) { --k: #eab308; } .sec li:nth-child(6n+4) { --k: #14b8a6; }
.sec li:nth-child(6n+5) { --k: #3b82f6; } .sec li:nth-child(6n+6) { --k: #a855f7; }
.sec li.sec-libre .sec-num { background: var(--k); color: #ffffff; box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, #000); }
.sec li.sec-libre .sec-num:active { transform: translateY(2px); box-shadow: none; }
.sec li.border-emerald-500 { background: #15803d; border-color: #15803d; border-width: 2px; color: #ffffff; box-shadow: 0 7px 16px -5px #15803d; }
.sec li.border-emerald-500 .text-emerald-700 { color: #ffffff; }
.sec .sec-comprobar { box-shadow: 0 9px 20px -7px #1e40af; }
.sec .sec-comprobar:active { transform: translateY(3px); box-shadow: none; }
@media (max-width: 640px) { .tarjeta.sec { padding: .5rem; border-width: 2px !important; } .sec .sec-lista { padding: .35rem; border-width: 2px; } }
@keyframes sec-ok { 0% { transform: scale(1) } 40% { transform: scale(1.04); box-shadow: 0 0 0 6px rgb(16 185 129 / .3) } 100% { transform: scale(1) } }
.sec-ok { animation: sec-ok .45s ease-out backwards }
@keyframes sec-mal { 0%, 100% { transform: translateX(0) } 25%, 75% { transform: translateX(-6px) } 50% { transform: translateX(6px) } }
.sec-mal { animation: sec-mal .4s ease-in-out backwards }
.sec button:focus-visible { outline: 3px solid #0369a1; outline-offset: 2px }
@media (prefers-reduced-motion: reduce) {
  .sec-ok, .sec-mal { animation: none }
}
`;
