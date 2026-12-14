import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Flame, Keyboard, Rocket, Trophy } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { PALETAS, cssMarcoInfantil } from './marcoInfantil.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Carrera de preguntas: tu cohete avanza con cada respuesta correcta; el rival avanza solo con el tiempo.
// ¡Llega primero a la meta! (Mismo formato de preguntas que "opcion-multiple".)
// - Cuenta regresiva 3-2-1 antes de salir.
// - 3 vidas: cada respuesta equivocada quita una (evita contestar al azar a toda velocidad).
//   Mientras se muestra la corrección, el robot se detiene para que se pueda leer.
// - Puntos: base + rapidez (contestar pronto) + racha; +300 al ganar.
// { tipo: "carrera", titulo, instruccion?, rival?: 8 (segundos que tarda el rival en avanzar), preguntas: [...] }
// Colores con texto blanco legible (contraste ≥ 4.5:1)
const FORMAS = [
  { color: '#dc2626', sombra: '#991b1b', forma: '▲' },
  { color: '#2563eb', sombra: '#1e40af', forma: '◆' },
  { color: '#b45309', sombra: '#78350f', forma: '●' },
  { color: '#15803d', sombra: '#14532d', forma: '■' },
];
const LETRAS = ['A', 'B', 'C', 'D'];
const SEG_RAPIDEZ = 8; // en cuántos segundos se agota el bonus por rapidez

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

function teclaAOpcion(tecla, n) {
  const t = String(tecla || '').toLowerCase();
  let k = -1;
  if (/^[1-4]$/.test(t)) k = Number(t) - 1;
  else if (/^[a-d]$/.test(t)) k = t.charCodeAt(0) - 97;
  return k >= 0 && k < n ? k : -1;
}

function Pista({ icono: Icono, nombre, avance, total, color, turbo, tropiezo, carga }) {
  const pct = Math.min(1, avance / total) * 100;
  return (
    <div className="rc-pista relative h-14 overflow-hidden rounded-2xl">
      {/* Marcas de cada paso */}
      <div className="absolute inset-y-0 right-10 left-3 flex justify-between" aria-hidden="true">
        {Array.from({ length: total + 1 }, (_, n) => (
          <span key={n} className="rc-marca h-full w-0.5" />
        ))}
      </div>
      <div className="rc-meta absolute inset-y-0 right-0 w-8" aria-hidden="true" />
      {carga != null && (
        <div className="absolute inset-x-3 bottom-1 h-1 overflow-hidden rounded-full bg-[#0f172a]/10" aria-hidden="true">
          <div className="h-full rounded-full bg-[#64748b] transition-[width] duration-500 ease-linear" style={{ width: `${carga * 100}%` }} />
        </div>
      )}
      <div className="absolute top-1/2 transition-[left] duration-700 ease-out" style={{ left: `calc(${pct}% * 0.82)`, transform: 'translateY(-50%)' }}>
        <span key={`t${tropiezo}`} className={`relative flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1.5 text-xs font-black text-[#ffffff] shadow ${tropiezo ? 'rc-tropiezo' : ''}`} style={{ background: color }}>
          {turbo > 0 && <span key={`f${turbo}`} className="rc-fuego absolute top-1/2 -left-7 h-4 w-8 rounded-full" aria-hidden="true" />}
          <span className="flex size-8 items-center justify-center rounded-full bg-[#ffffff]/25">
            <Icono className="size-5" aria-hidden="true" />
          </span>
          {nombre}
        </span>
      </div>
    </div>
  );
}

export default function Race({ actividad, onComplete }) {
  const total = actividad.preguntas.length;
  const segRival = actividad.rival ?? 8;
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio');
  const [etapa, setEtapa] = useState('cuenta'); // cuenta | jugar
  const [cuenta, setCuenta] = useState(3);
  const [partida, setPartida] = useState(0);
  const preguntas = useMemo(() => mezclar(actividad.preguntas), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [yo, setYo] = useState(0);
  const [rival, setRival] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [aviso, setAviso] = useState(null); // { tipo, texto }
  const [turbo, setTurbo] = useState(0);
  const [tropiezo, setTropiezo] = useState(0);
  const [confeti, setConfeti] = useState(0);
  const p = preguntas[i % total];
  // Las opciones se barajan en cada pregunta (la correcta no siempre queda en el mismo lugar)
  const opciones = useMemo(() => mezclar(p.opciones.map((texto, k) => ({ texto, k }))), [p, i]);
  const pausaRival = useRef(false);
  const inicioPregunta = useRef(0);
  const timers = useRef(new Set());
  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Cuenta regresiva 3-2-1-¡Ya!
  useEffect(() => {
    if (fase !== 'juego' || etapa !== 'cuenta') return undefined;
    if (cuenta <= 0) {
      sonar('luz');
      setEtapa('jugar');
      inicioPregunta.current = performance.now();
      return undefined;
    }
    sonar('paso');
    const t = setTimeout(() => setCuenta((c) => c - 1), 700);
    return () => clearTimeout(t);
  }, [fase, etapa, cuenta]);

  // Cada pregunta nueva reinicia el reloj del bonus por rapidez
  useEffect(() => {
    inicioPregunta.current = performance.now();
  }, [i]);

  // El rival avanza con el tiempo (se detiene mientras se lee una corrección)
  useEffect(() => {
    if (fase !== 'juego' || etapa !== 'jugar') return undefined;
    const id = setInterval(() => {
      if (!pausaRival.current) setRival((r) => r + 0.25);
    }, (segRival * 1000) / 4);
    return () => clearInterval(id);
  }, [fase, etapa, segRival, partida]);

  const terminado = yo >= total || rival >= total || vidas <= 0;
  useEffect(() => {
    if (fase === 'juego' && terminado) {
      if (yo >= total) setConfeti((c) => c + 1);
      setAviso(yo >= total ? { tipo: 'ok', texto: '¡Meta! 🏁' } : vidas <= 0 ? { tipo: 'mal', texto: '¡Se acabaron las vidas!' } : { tipo: 'mal', texto: '¡El robot llegó a la meta!' });
      const t = setTimeout(() => setFase('fin'), 900);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [terminado, fase]); // eslint-disable-line react-hooks/exhaustive-deps

  const responder = (k) => {
    if (eleccion !== null || fase !== 'juego' || etapa !== 'jugar' || terminado) return;
    setEleccion(k);
    if (k === p.correcta) {
      const s = (performance.now() - inicioPregunta.current) / 1000;
      const c = combo + 1;
      const rapidez = Math.max(0, Math.round(50 * (1 - s / SEG_RAPIDEZ)));
      const extra = c > 1 ? Math.min(c, 5) * 25 : 0;
      const ganados = 100 + rapidez + extra;
      sonar('moneda');
      esperar(() => sonar('correcto'), 100);
      vibrar([30, 30, 60]);
      setCombo(c);
      setMejorRacha((m) => Math.max(m, c));
      setYo((y) => y + 1);
      setAciertos((a) => a + 1);
      setPuntos((x) => x + ganados);
      setTurbo((t) => t + 1);
      if (c >= 3 && c % 3 === 0) setConfeti((n) => n + 1);
      setAviso({ tipo: 'ok', texto: `¡Turbo!${p.explicacion ? ` · ${p.explicacion}` : ''}` });
      esperar(() => {
        setEleccion(null);
        setI((n) => n + 1);
      }, 550);
    } else {
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setCombo(0);
      setFallos((f) => f + 1);
      setTropiezo((t) => t + 1);
      const v = vidas - 1;
      setVidas(v);
      pausaRival.current = true;
      setAviso({ tipo: 'mal', texto: `${v <= 0 ? '¡Sin vidas!' : '−1 vida.'} La respuesta era «${p.opciones[p.correcta]}».` });
      if (v > 0)
        esperar(() => {
          pausaRival.current = false;
          setEleccion(null);
          setI((n) => n + 1);
        }, p.explicacion ? 2600 : 1600);
    }
  };

  // Teclado: 1-4 / A-D
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      const pos = teclaAOpcion(e.key, opciones.length);
      if (pos < 0) return;
      e.preventDefault();
      responder(opciones[pos].k);
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    setCuenta(3);
    setEtapa('cuenta');
    setFase('juego');
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    pausaRival.current = false;
    setI(0);
    setYo(0);
    setRival(0);
    setVidas(3);
    setAciertos(0);
    setFallos(0);
    setPuntos(0);
    setCombo(0);
    setMejorRacha(0);
    setEleccion(null);
    setAviso(null);
    setTurbo(0);
    setTropiezo(0);
    setPartida((n) => n + 1);
    empezar();
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Rocket}
        titulo={actividad.titulo || 'Carrera de preguntas'}
        instruccion={actividad.instruccion || 'Cada respuesta correcta acerca tu cohete a la meta. ¡Gánale al robot!'}
        color="#c2410c"
        reglas={[`${total} pasos hasta la meta`, `El rival avanza cada ${segRival} s`, '3 vidas', 'Rápido = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin') {
    const gane = yo >= total;
    return (
      <FinJuego
        aciertos={gane ? total : Math.min(aciertos, total)}
        total={total}
        puntos={puntos + (gane ? 300 : 0)}
        mensaje={gane ? `¡Ganaste la carrera! 🏁${mejorRacha > 2 ? ` Mejor racha: ${mejorRacha}.` : ''}` : vidas <= 0 ? '¡Se acabaron las vidas! ¡Revancha!' : 'El robot llegó primero… ¡revancha!'}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos: gane ? total : Math.min(aciertos, total), total, detalle: { gane, puntos: puntos + (gane ? 300 : 0), mejorRacha, fallos, vidas } })
        }
      />
    );
  }

  const rivalPasos = Math.floor(rival);
  const ventaja = yo - rivalPasos;
  const mostrar = eleccion !== null;

  return (
    <div className="tarjeta ki-carrera">
      <style>{cssMarcoInfantil('ki-carrera', PALETAS.naranja)}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={combo} progreso={`${yo}/${total}`} />
      <div className="rc-circuito relative space-y-2 rounded-3xl p-3">
        <Pista icono={Rocket} nombre="Tú" avance={yo} total={total} color="#c2410c" turbo={turbo} tropiezo={tropiezo} />
        <Pista icono={Bot} nombre="Robot" avance={rivalPasos} total={total} color="#475569" carga={etapa === 'jugar' ? rival % 1 : 0} />
        {etapa === 'cuenta' && (
          <div className="absolute inset-0 flex items-center justify-center rounded-3xl bg-[#0f172a]/45" aria-live="assertive">
            <span key={cuenta} className="rc-cuenta text-6xl font-black text-[#ffffff] [text-shadow:0_3px_0_#0f172a]">
              {cuenta > 0 ? cuenta : '¡Ya!'}
            </span>
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
        <span className={`chip ${ventaja > 0 ? 'bg-emerald-100 text-emerald-800' : ventaja < 0 ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-suave'}`}>
          {ventaja > 0 ? `¡Le llevas ${ventaja} ${ventaja === 1 ? 'paso' : 'pasos'}!` : ventaja < 0 ? `El robot te lleva ${-ventaja}` : 'Empatados'}
        </span>
        {combo > 1 && (
          <span key={combo} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{combo} seguidas!
          </span>
        )}
      </div>

      <div className="ki-consigna mt-4 flex items-start gap-3">
        <BotonEscuchar texto={p.pregunta} lang={actividad.idioma} etiqueta="Escuchar pregunta" />
        <p key={i} className="rc-entra text-xl font-black sm:text-2xl">
          {p.pregunta}
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {opciones.map(({ texto: op, k }, pos) => {
          const f = FORMAS[pos % FORMAS.length];
          const bien = k === p.correcta;
          const elegida = eleccion === k;
          return (
            <button
              key={`${i}-${k}`}
              type="button"
              onClick={() => responder(k)}
              disabled={mostrar || etapa !== 'jugar'}
              aria-label={`${tactil ? '' : `${LETRAS[pos]}: `}${op}`}
              className={`relative flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg font-extrabold text-[#ffffff] shadow-[0_5px_0_0_var(--rc-sombra)] transition active:translate-y-1 active:shadow-none disabled:cursor-default ${
                mostrar && !bien ? 'opacity-35' : ''
              } ${mostrar && bien ? 'rc-bien ring-4 ring-emerald-300' : ''} ${elegida && !bien ? 'animate-temblor ring-4 ring-rose-400 opacity-80!' : ''}`}
              style={{ background: f.color, '--rc-sombra': f.sombra }}
            >
              <span className="text-2xl" aria-hidden="true">
                {mostrar && bien ? <Trophy className="size-6" /> : f.forma}
              </span>
              <span className="flex-1">{op}</span>
              {!tactil && (
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[#ffffff]/25 text-sm font-black" aria-hidden="true">
                  {LETRAS[pos]}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-base font-black sm:text-lg ${aviso?.tipo === 'ok' ? 'rc-verde' : aviso?.tipo === 'mal' ? 'rc-rojo' : 'text-suave'}`}
      >
        {aviso?.texto || ''}
      </p>
      {mostrar && eleccion !== p.correcta && p.explicacion && (
        <p className="rc-entra mt-2 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900">💡 {p.explicacion}</p>
      )}
      {!tactil && (
        <p className="mt-1 flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
          <Keyboard className="size-4" aria-hidden="true" /> Teclas: A-{LETRAS[opciones.length - 1]} o 1-{opciones.length}
        </p>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
.rc-circuito { background: linear-gradient(90deg, #ffedd5, #fef3c7 50%, #d1fae5); border: 2px solid #fb923c; box-shadow: 0 11px 24px -9px #c2410c; }
:root.oscuro .rc-circuito { background: linear-gradient(90deg, #2a1708, #2a2410 50%, #0b2a20); border-color: #c2410c; box-shadow: 0 11px 24px -9px #7c2d12; }
.rc-pista { background: #475569; box-shadow: inset 0 -4px 0 #334155; }
:root.oscuro .rc-pista { background: #1e293b; box-shadow: inset 0 -4px 0 #0f172a; }
.rc-marca { background: repeating-linear-gradient(#ffffff55 0 6px, transparent 6px 12px); }
.rc-meta { background: repeating-conic-gradient(#0f172a 0 25%, #ffffff 0 50%) 0 0 / 12px 12px; }
.rc-verde { color: #047857; }
.rc-rojo { color: #b91c1c; }
:root.oscuro .rc-verde { color: #6ee7b7; }
:root.oscuro .rc-rojo { color: #fca5a5; }
@keyframes rc-fuego { 0% { opacity: 1; transform: translateY(-50%) scaleX(1.4) } 100% { opacity: 0; transform: translateY(-50%) scaleX(.4) } }
.rc-fuego { background: linear-gradient(90deg, #fde04700, #fde047, #f97316); animation: rc-fuego .9s ease-out forwards; transform-origin: right center; }
@keyframes rc-tropiezo { 0%, 100% { transform: rotate(0) } 25% { transform: rotate(-12deg) translateY(3px) } 60% { transform: rotate(8deg) } }
.rc-tropiezo { animation: rc-tropiezo .55s ease-in-out; }
@keyframes rc-cuenta { 0% { transform: scale(2); opacity: 0 } 30% { transform: scale(1); opacity: 1 } 100% { transform: scale(.9); opacity: .9 } }
.rc-cuenta { animation: rc-cuenta .7s ease-out; }
@keyframes rc-bien { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.04) } }
.rc-bien { animation: rc-bien .4s ease-out; }
@keyframes rc-entra { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
.rc-entra { animation: rc-entra .25s ease-out; }
@media (prefers-reduced-motion: reduce) {
  .rc-fuego, .rc-tropiezo, .rc-cuenta, .rc-bien, .rc-entra { animation: none; }
  .rc-fuego { opacity: 0; }
}
`;
