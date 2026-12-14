import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, Delete, Flame, Keyboard, Target } from 'lucide-react';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import { MODOS, generarEjercicio } from '../../dominio/juegos/calculo.js';

// Cálculo relámpago: resuelve todos los ejercicios que puedas antes de que se acabe el tiempo.
// Los ejercicios se generan solos (infinitos). Teclado en pantalla + teclado físico.
// { tipo: "calculo-rapido", titulo, modo: suma|resta|multiplicacion|division|mixto|potencias|raices|ecuaciones|porcentajes|enteros,
//   rango?: [min, max], segundos?: 60, meta?: 10, vidas?: 3 }
// vidas (opcional, por defecto 3; 0 = sin vidas): cada respuesta equivocada quita una, muestra la
// respuesta correcta y pasa a otro ejercicio; sin vidas, termina la partida.
// Puntos: 100 + rapidez (hasta +50 si respondes en ~2 s) + racha (+20 por nivel, máx. +100).
const TECLAS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '−', '0', '⌫'];

const esTactil = () => typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

function puntosEjercicio(segundos, racha) {
  const rapidez = Math.round(Math.max(0, Math.min(1, (8 - segundos) / 6)) * 50);
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 20;
  return { rapidez, racha: bonoRacha, total: 100 + rapidez + bonoRacha };
}

export default function MentalMath({ actividad, onComplete }) {
  const [min, max] = actividad.rango || [1, 10];
  const segundos = actividad.segundos ?? 60;
  const meta = actividad.meta ?? 10;
  const modo = actividad.modo || 'mixto';
  const maxVidas = Math.max(0, Math.round(actividad.vidas ?? 3));
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio');
  const [ejercicio, setEjercicio] = useState(() => generarEjercicio(modo, { min, max }));
  const [entrada, setEntrada] = useState('');
  const [aciertos, setAciertos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [fallos, setFallos] = useState(0);
  const [feedback, setFeedback] = useState(null); // 'ok' | 'error'
  const [revelado, setRevelado] = useState(null); // ejercicio fallado con su respuesta
  const [chispa, setChispa] = useState(null); // { id, texto }
  const [aviso, setAviso] = useState('');
  const [confeti, setConfeti] = useState(0);
  const [partida, setPartida] = useState(0);
  const inicioEj = useRef(0);
  const metaCelebrada = useRef(false);
  const ultimoTic = useRef(null);
  const timers = useRef(new Set());

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const tiempo = useCuentaRegresiva(
    segundos,
    fase === 'juego',
    () => {
      sonar('choque');
      setFase('fin');
    },
    partida,
  );
  const restantes = tiempo == null ? null : Math.ceil(tiempo * segundos);
  const urgente = restantes != null && restantes <= 5;

  // Tic-tac en los últimos 5 segundos
  useEffect(() => {
    if (fase !== 'juego' || restantes == null || restantes > 5 || restantes <= 0 || ultimoTic.current === restantes) return;
    ultimoTic.current = restantes;
    sonar('paso');
  }, [fase, restantes]);

  const nuevo = () => {
    let e = generarEjercicio(modo, { min, max });
    if (e.texto === ejercicio.texto) e = generarEjercicio(modo, { min, max });
    setEjercicio(e);
    setEntrada('');
    inicioEj.current = performance.now();
  };

  const comprobar = (valor) => {
    if (fase !== 'juego' || valor === '' || valor === '-') return;
    if (Number(valor) === ejercicio.respuesta) {
      const c = combo + 1;
      const n = aciertos + 1;
      const pts = puntosEjercicio((performance.now() - inicioEj.current) / 1000, c);
      sonar('correcto');
      vibrar(25);
      setFeedback('ok');
      setAciertos(n);
      setCombo(c);
      setMejorRacha((m) => Math.max(m, c));
      setPuntos((p) => p + pts.total);
      setChispa({ id: Date.now(), texto: '¡Bien!' });
      setRevelado(null);
      if (n >= meta && !metaCelebrada.current) {
        metaCelebrada.current = true;
        setConfeti((k) => k + 1);
        esperar(() => sonar('victoria'), 200);
        setAviso(`¡Meta alcanzada! ${n} correctas. ¡Sigue sumando puntos!`);
      } else setAviso(`¡Correcto!${c > 1 ? ` · racha de ${c}` : ''}`);
      esperar(() => setFeedback(null), 250);
      nuevo();
    } else {
      sonar('incorrecto');
      vibrar([80, 40, 80]);
      setFeedback('error');
      setCombo(0);
      setFallos((f) => f + 1);
      const respuesta = `${ejercicio.texto} = ${ejercicio.respuesta}`;
      setRevelado(respuesta);
      if (maxVidas > 0) {
        const v = vidas - 1;
        setVidas(v);
        setAviso(v <= 0 ? `Era ${respuesta}. Se acabaron las vidas.` : `Era ${respuesta}. −1 vida.`);
        if (v <= 0) {
          esperar(() => setFase('fin'), 1100);
          return;
        }
        esperar(() => {
          setFeedback(null);
          nuevo();
        }, 700);
      } else {
        // Sin vidas: se reintenta el mismo ejercicio, como antes
        setAviso('Casi. Inténtalo otra vez.');
        esperar(() => {
          setFeedback(null);
          setRevelado(null);
          setEntrada('');
        }, 400);
      }
    }
  };

  const tecla = (t) => {
    if (fase !== 'juego' || feedback === 'error') return;
    if (t === '⌫') return setEntrada((x) => x.slice(0, -1));
    if (t === '−' || t === '-') return setEntrada((x) => (x.startsWith('-') ? x.slice(1) : `-${x}`));
    if (t === 'ok') return comprobar(entrada);
    const v = (entrada + t).slice(0, 6);
    setEntrada(v);
    // envío automático en cuanto la respuesta escrita es la correcta (más ágil, sin pulsar "Comprobar")
    if (Number(v) === ejercicio.respuesta && String(ejercicio.respuesta).length === v.length) esperar(() => comprobar(v), 60);
  };

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const alPulsar = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) tecla(e.key);
      else if (e.key === 'Backspace') tecla('⌫');
      else if (e.key === '-') tecla('−');
      else if (e.key === 'Enter') {
        e.preventDefault();
        tecla('ok');
      }
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  });

  const empezar = () => {
    inicioEj.current = performance.now();
    setFase('juego');
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    metaCelebrada.current = false;
    ultimoTic.current = null;
    setAciertos(0);
    setPuntos(0);
    setCombo(0);
    setMejorRacha(0);
    setVidas(maxVidas);
    setFallos(0);
    setFeedback(null);
    setRevelado(null);
    setChispa(null);
    setAviso('');
    setEntrada('');
    setEjercicio(generarEjercicio(modo, { min, max }));
    setPartida((n) => n + 1);
    empezar();
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Calculator}
        titulo={actividad.titulo || 'Cálculo relámpago'}
        instruccion={actividad.instruccion || `Resuelve todas las operaciones que puedas en ${segundos} segundos.`}
        color="#6d28d9"
        reglas={[MODOS[modo] || modo, `${segundos} segundos`, `Meta: ${meta}`, ...(maxVidas > 0 ? [`${maxVidas} vidas`] : [])]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={Math.min(aciertos, meta)}
        total={meta}
        puntos={puntos}
        mensaje={
          maxVidas > 0 && vidas <= 0
            ? `¡Se acabaron las vidas! ${aciertos} correctas`
            : aciertos >= meta
              ? `¡${aciertos} correctas! Meta superada`
              : `¡${aciertos} correctas!`
        }
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos: Math.min(aciertos, meta), total: meta, detalle: { correctas: aciertos, puntos, mejorRacha, fallos, vidasRestantes: maxVidas > 0 ? Math.max(0, vidas) : null } })
        }
      />
    );

  const progresoMeta = Math.min(1, aciertos / meta);

  return (
    <div className="tarjeta mmt">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} combo={combo} tiempo={tiempo} vidas={maxVidas > 0 ? vidas : undefined} maxVidas={maxVidas || 3} progreso={`${restantes ?? ''} s`} />

      {/* Barra de meta */}
      <div className="mb-3 flex items-center gap-2" aria-label={`Meta: ${Math.min(aciertos, meta)} de ${meta}`}>
        <Target className={`size-5 shrink-0 ${aciertos >= meta ? 'text-amber-600' : 'text-violet-700'}`} aria-hidden="true" />
        <div className="mmt-meta h-3 flex-1 overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${aciertos >= meta ? 'bg-[#f59e0b]' : 'bg-[#7c3aed]'}`}
            style={{ width: `${progresoMeta * 100}%` }}
          />
        </div>
        <span className="mmt-chip text-sm font-black tabular-nums">
          {aciertos}/{meta}
        </span>
      </div>

      <div
        className={`mmt-pizarra escenario escenario-lleno [--ratio:1.15] relative flex flex-col items-center justify-center gap-3 rounded-3xl bg-linear-to-br from-[#6d28d9] to-[#4338ca] px-4 py-7 text-[#ffffff] transition ${feedback === 'error' ? 'animate-temblor' : ''} ${feedback === 'ok' ? 'mmt-ok' : ''}`}
      >
        {urgente && <span className="mmt-urgente pointer-events-none absolute inset-0 rounded-3xl" aria-hidden="true" />}
        {combo > 2 && (
          <span key={combo} className="absolute top-3 right-3 flex animate-[rebote_.3s_ease-out] items-center gap-1 rounded-full bg-[#f59e0b] px-2.5 py-1 text-sm font-black text-[#1f1300]">
            <Flame className="size-4" aria-hidden="true" /> ×{combo}
          </span>
        )}
        {chispa && <Chispas key={chispa.id} x="50%" y="30%" color="#facc15" texto={chispa.texto} />}
        <p key={ejercicio.texto} className="mmt-entra text-center text-3xl font-black tabular-nums sm:text-5xl lg:text-7xl">
          {ejercicio.texto}
        </p>
        <p
          className={`min-w-32 rounded-2xl px-6 py-2 text-center text-4xl font-black tabular-nums lg:text-6xl transition-colors ${feedback === 'error' ? 'bg-[#be123c]' : feedback === 'ok' ? 'bg-[#047857]' : 'bg-[#ffffff]/15'}`}
          aria-label="Tu respuesta"
        >
          {entrada || <span className="text-[#ffffff]/60">?</span>}
        </p>
        <p className="min-h-6 text-center text-base font-extrabold text-[#fde68a]">{revelado ? `Era ${revelado}` : ''}</p>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {aviso}
      </p>

      <div className="mx-auto mt-4 grid max-w-xs grid-cols-3 gap-2">
        {TECLAS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => tecla(t)}
            aria-label={t === '⌫' ? 'Borrar' : t === '−' ? 'Cambiar signo' : t}
            className="mmt-tecla flex h-14 items-center justify-center rounded-2xl text-2xl font-black transition select-none"
          >
            {t === '⌫' ? <Delete className="size-6" /> : t}
          </button>
        ))}
        <button
          type="button"
          onClick={() => tecla('ok')}
          className="mmt-comprobar col-span-3 h-14 rounded-2xl bg-[#047857] text-xl font-black text-[#ffffff] shadow-[0_4px_0_0_#064e3b] transition select-none active:translate-y-1 active:shadow-none"
        >
          Comprobar
        </button>
      </div>
      {!tactil && (
        <p className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold text-suave">
          <Keyboard className="size-4" aria-hidden="true" /> Escribe con el teclado · Enter comprobar · Retroceso borrar · − cambia el signo
        </p>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Estilo infantil (naranja): fondo suave, chips amarillos, pizarra enmarcada y teclado de colores que se hunde. */
.tarjeta.mmt, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.mmt { background: linear-gradient(160deg, #ffedd5 0%, #fef9c3 60%, #fdf2f8 100%) !important; border: 2px solid #fed7aa !important; }
:root.oscuro .tarjeta.mmt, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.mmt { background: linear-gradient(160deg, #2e1d10 0%, #1e1b3a 60%, #2a2118 100%) !important; border-color: #9a3412 !important; }
.mmt > .space-y-2 > div > span.tabular-nums, .mmt .mmt-chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; padding: .1rem .7rem; font-weight: 900; }
.mmt .mmt-meta { background: #ffffff; border: 2px solid #fdba74; }
:root.oscuro .mmt .mmt-meta { background: #23262b; border-color: #9a3412; }
.mmt .mmt-meta > div { background: linear-gradient(90deg, #fb923c, #f97316) !important; }
.mmt .mmt-pizarra { background: linear-gradient(160deg, #f97316, #ea580c) !important; border: 2px solid #fdba74; box-shadow: 0 11px 24px -9px #c2410c; margin-bottom: 7px; }
:root.oscuro .mmt .mmt-pizarra { background: linear-gradient(160deg, #c2410c, #9a3412) !important; border-color: #ea580c; box-shadow: 0 11px 24px -9px #7c2d12; }
.mmt .mmt-tecla { --k: #ef4444; border: 2px solid var(--k); background: color-mix(in srgb, var(--k) 14%, #ffffff); color: #1e293b; box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); --tw-ring-shadow: 0 0 #0000; }
:root.oscuro .mmt .mmt-tecla { background: color-mix(in srgb, var(--k) 22%, #23262b); color: #f1f5f9; }
.mmt .mmt-tecla:nth-child(6n+2) { --k: #f97316; } .mmt .mmt-tecla:nth-child(6n+3) { --k: #eab308; } .mmt .mmt-tecla:nth-child(6n+4) { --k: #22c55e; }
.mmt .mmt-tecla:nth-child(6n+5) { --k: #3b82f6; } .mmt .mmt-tecla:nth-child(6n+6) { --k: #a855f7; }
.mmt .mmt-tecla:active { transform: translateY(3px); box-shadow: none; }
.mmt .mmt-comprobar { background: #22c55e; box-shadow: 0 9px 20px -7px #15803d; border: 2px solid #86efac; }
@media (max-width: 640px) { .tarjeta.mmt { padding: .5rem; border-width: 2px !important; } .mmt .mmt-pizarra { border-width: 2px; } }
@keyframes mmt-entra { from { opacity: 0; transform: translateY(10px) scale(.9) } to { opacity: 1; transform: none } }
.mmt-entra { animation: mmt-entra .22s ease-out }
@keyframes mmt-ok { 0% { transform: scale(1) } 40% { transform: scale(1.03) } 100% { transform: scale(1) } }
.mmt-ok { animation: mmt-ok .25s ease-out }
@keyframes mmt-urgente { 0%, 100% { box-shadow: 0 0 0 0 rgb(225 29 72 / .0) } 50% { box-shadow: 0 0 0 6px rgb(225 29 72 / .55) } }
.mmt-urgente { animation: mmt-urgente .8s ease-in-out infinite }
.mmt button:focus-visible { outline: 3px solid #6d28d9; outline-offset: 2px }
@media (prefers-reduced-motion: reduce) {
  .mmt-entra, .mmt-ok, .mmt-urgente { animation: none }
}
`;
