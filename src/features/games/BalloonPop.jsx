import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Flame, Keyboard, PartyPopper } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { AvanceAuto, Chispas, FinJuego, InicioJuego, Marcador, msAvance, useCuentaRegresiva } from './comun.jsx';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// ¡Explota el globo! Cada respuesta flota en un globo: revienta el correcto antes de que
// se acabe el tiempo. 3 vidas, combos (racha) y bonificación por rapidez.
// - Globo equivocado: se desinfla, −1 vida y se puede seguir intentando (el acierto ya no cuenta).
// - Se acaba el tiempo: −1 vida, se ilumina el globo correcto y se muestra la explicación.
// - Tras cada pregunta resuelta se muestra la explicación (si la hay) con un botón «Siguiente».
// { tipo: "globos", titulo, instruccion?, segundos?: 15, preguntas: [{ pregunta, opciones, correcta, explicacion? }] }
// (Mismo formato que "opcion-multiple": cualquier cuestionario se puede convertir en juego cambiando el tipo.)

// Colores con texto blanco legible (contraste ≥ 4.5:1)
const COLORES = ['#dc2626', '#2563eb', '#15803d', '#b45309', '#7e22ce', '#be185d'];
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];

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

/** Tecla → posición (1-6 o A-F). */
function teclaAPosicion(tecla, n) {
  const t = String(tecla || '').toLowerCase();
  let k = -1;
  if (/^[1-6]$/.test(t)) k = Number(t) - 1;
  else if (/^[a-f]$/.test(t)) k = t.charCodeAt(0) - 97;
  return k >= 0 && k < n ? k : -1;
}

function Globo({ texto, color, estado, onClick, retraso, tecla, refBoton }) {
  const largo = [...texto].length;
  const fuente = largo <= 3 ? 'text-3xl' : largo <= 10 ? 'text-lg' : largo <= 18 ? 'text-sm' : 'text-xs';
  const clase = estado === 'desinflado' ? 'gl-desinflado' : estado === 'pista' ? 'gl-pista' : '';
  return (
    <button
      ref={refBoton}
      type="button"
      onClick={onClick}
      disabled={estado !== 'normal'}
      aria-label={`${tecla ? `${tecla}: ` : ''}${texto}${estado === 'desinflado' ? ' (no es)' : estado === 'pista' ? ' (respuesta correcta)' : ''}`}
      className={`gl-globo group relative flex flex-col items-center focus-visible:outline-none ${clase}`}
      style={{
        animation:
          estado === 'reventado'
            ? 'reventar .35s ease-out forwards'
            : estado === 'normal' || estado === 'pista'
              ? `globo ${2.6 + retraso}s ease-in-out ${retraso}s infinite`
              : undefined,
      }}
    >
      <span
        className={`relative flex h-28 w-24 items-center justify-center rounded-[50%_50%_46%_46%] p-2 text-center leading-tight font-black text-[#ffffff] shadow-[inset_-8px_-10px_0_rgb(0_0_0/0.14)] transition group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-marca-300 sm:h-32 sm:w-28 ${fuente}`}
        style={{ background: color }}
      >
        <span className="absolute top-4 left-5 h-5 w-3 rotate-[25deg] rounded-full bg-[#ffffff]/40" aria-hidden="true" />
        {tecla && (
          <span className="absolute -top-1 -right-1 flex size-7 items-center justify-center rounded-full bg-[#0f172a] text-xs font-black text-[#ffffff] shadow" aria-hidden="true">
            {tecla}
          </span>
        )}
        <span className="relative [text-shadow:0_1px_2px_rgb(0_0_0/0.35)]">{texto}</span>
      </span>
      <span className="-mt-1 size-0 border-x-[7px] border-t-[9px] border-x-transparent" style={{ borderTopColor: color }} aria-hidden="true" />
      <span className="gl-hilo h-10 w-px" aria-hidden="true" />
    </button>
  );
}

export default function BalloonPop({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const preguntas = actividad.preguntas || [];
  const segundos = actividad.segundos ?? 15;
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('jugar'); // jugar | resuelta | sinvidas
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [agotadas, setAgotadas] = useState(0);
  const [estados, setEstados] = useState({}); // índice opción -> 'reventado' | 'desinflado' | 'pista'
  const [fallo, setFallo] = useState(false);
  const [chispa, setChispa] = useState(null);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [resultado, setResultado] = useState(null); // 'ok' | 'tiempo'
  const [confeti, setConfeti] = useState(0);
  const [partida, setPartida] = useState(0);
  const p = preguntas[i];
  const orden = useMemo(() => (p ? mezclar(p.opciones.map((texto, k) => ({ texto, k }))) : []), [p, partida]); // eslint-disable-line react-hooks/exhaustive-deps

  const globos = useRef({});
  const cielo = useRef(null);
  const botonSeguir = useRef(null);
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

  const avanzar = () => {
    if (i + 1 >= preguntas.length) return setFase('fin');
    setI(i + 1);
    setEstados({});
    setFallo(false);
    setResultado(null);
    setAviso(null);
    setChispa(null);
    ultimoTic.current = null;
    setEtapa('jugar');
  };

  const tiempo = useCuentaRegresiva(
    segundos,
    fase === 'juego' && etapa === 'jugar',
    () => {
      sonar('choque');
      vibrar([90, 40, 90]);
      const v = vidas - 1;
      setVidas(v);
      setRacha(0);
      setAgotadas((n) => n + 1);
      setEstados((s) => ({ ...s, [p.correcta]: 'pista' }));
      setResultado('tiempo');
      if (v <= 0) {
        setEtapa('sinvidas');
        setAviso({ tipo: 'mal', texto: `¡Se acabó el tiempo y las vidas! Era «${p.opciones[p.correcta]}».` });
        esperar(() => setFase('fin'), reducido ? 1200 : 2200);
      } else {
        setEtapa('resuelta');
        setAviso({ tipo: 'mal', texto: `¡Se acabó el tiempo! −1 vida. La respuesta era «${p.opciones[p.correcta]}».` });
      }
    },
    `${partida}-${i}`,
  );
  const segRestantes = Math.ceil((tiempo ?? 1) * segundos);

  // Tic-tac en los últimos 3 segundos
  useEffect(() => {
    if (fase !== 'juego' || etapa !== 'jugar' || segRestantes > 3 || segRestantes <= 0) return;
    if (ultimoTic.current === segRestantes) return;
    ultimoTic.current = segRestantes;
    sonar('paso');
  }, [fase, etapa, segRestantes]);

  // Al resolverse, el foco va a «Siguiente» (Enter avanza sin buscar el botón)
  useEffect(() => {
    if (etapa === 'resuelta') esperar(() => botonSeguir.current?.focus({ preventScroll: true }), 40);
  }, [etapa]);

  const tocar = (k) => {
    if (fase !== 'juego' || etapa !== 'jugar' || estados[k]) return;
    const el = globos.current[k];
    const caja = el?.getBoundingClientRect();
    const padre = cielo.current?.getBoundingClientRect();
    if (k === p.correcta) {
      const nuevaRacha = fallo ? 1 : racha + 1;
      const base = fallo ? 40 : 100;
      const rapidez = fallo ? 0 : Math.round((tiempo || 0) * 50);
      const extra = nuevaRacha > 1 ? Math.min(nuevaRacha, 5) * 20 : 0;
      const ganados = base + rapidez + extra;
      sonar('pop'); sonar('moneda');
      esperar(() => sonar('correcto'), 110);
      vibrar([30, 30, 60]);
      setEstados((s) => ({ ...s, [k]: 'reventado' }));
      if (caja && padre) setChispa({ x: caja.left - padre.left + caja.width / 2, y: caja.top - padre.top + 50, texto: '¡Bien!', id: Date.now() });
      setPuntos((x) => x + ganados);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      if (!fallo) setAciertos((a) => a + 1);
      if (nuevaRacha >= 3 && nuevaRacha % 3 === 0) setConfeti((c) => c + 1);
      setResultado('ok');
      setEtapa('resuelta');
      setAviso({ tipo: 'ok', texto: `¡PUM!${nuevaRacha > 1 ? ` · ¡${nuevaRacha} seguidos!` : ''}` });
      // Sin explicación que leer: avanza sola
      if (!p.explicacion) esperar(() => avanzar(), reducido ? 700 : 1100);
    } else {
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setEstados((s) => ({ ...s, [k]: 'desinflado' }));
      setFallo(true);
      setRacha(0);
      setFallos((f) => f + 1);
      const v = vidas - 1;
      setVidas(v);
      if (v <= 0) {
        setEtapa('sinvidas');
        setAviso({ tipo: 'mal', texto: '¡Se acabaron las vidas!' });
        esperar(() => setFase('fin'), reducido ? 900 : 1400);
      } else {
        setAviso({ tipo: 'mal', texto: `«${p.opciones[k]}» no es. −1 vida. ¡Busca otro globo!` });
      }
    }
  };

  // Teclado: 1-6 / A-F revientan · Enter = siguiente
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      if (etapa === 'jugar') {
        const pos = teclaAPosicion(e.key, orden.length);
        if (pos >= 0) {
          e.preventDefault();
          tocar(orden[pos].k);
        }
      } else if (etapa === 'resuelta' && e.key === 'Enter' && !e.target.closest?.('button, a')) {
        e.preventDefault();
        avanzar();
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    setI(0);
    setVidas(maxVidas);
    setPuntos(0);
    setRacha(0);
    setMejorRacha(0);
    setAciertos(0);
    setFallos(0);
    setAgotadas(0);
    setEstados({});
    setFallo(false);
    setResultado(null);
    setAviso(null);
    setChispa(null);
    setEtapa('jugar');
    ultimoTic.current = null;
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (!preguntas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={PartyPopper}
        titulo={actividad.titulo || '¡Explota el globo!'}
        instruccion={actividad.instruccion || 'Lee la pregunta y revienta el globo con la respuesta correcta.'}
        color="#be185d"
        reglas={[`${maxVidas} vidas`, `${segundos} s por pregunta`, 'Rápido = más puntos', 'Combos por rachas']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={preguntas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : mejorRacha > 2 ? `¡Todos los globos! Mejor racha: ${mejorRacha}.` : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: preguntas.length, detalle: { puntos, mejorRacha, fallos, agotadas } })}
      />
    );

  const urgente = etapa === 'jugar' && (tiempo ?? 1) < 0.25;

  return (
    <div className="tarjeta ki-globo overflow-hidden" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} maxVidas={maxVidas} combo={racha} tiempo={etapa === 'jugar' ? tiempo : resultado === 'tiempo' ? 0 : tiempo} progreso={`${i + 1}/${preguntas.length}`} />
      <div className="gl-cinta flex items-center gap-3 rounded-2xl p-3">
        <BotonEscuchar texto={p.pregunta} lang={actividad.idioma} etiqueta="Escuchar pregunta" />
        <p className="flex-1 text-lg font-black sm:text-xl">{p.pregunta}</p>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> {racha}
          </span>
        )}
      </div>

      <div
        ref={cielo}
        className={`gl-cielo escenario escenario-lleno [--ratio:1.2] relative mt-3 flex min-h-[300px] flex-wrap items-end justify-center gap-x-4 gap-y-2 overflow-hidden rounded-3xl px-2 pt-10 pb-0 sm:min-h-[340px] sm:gap-x-8 ${urgente ? 'gl-urgente' : ''}`}
      >
        <span className="gl-sol pointer-events-none absolute top-4 right-5 size-12 rounded-full" aria-hidden="true" />
        <span className="gl-nube gl-nube-1 pointer-events-none absolute top-6 left-6 h-6 w-16 rounded-full" aria-hidden="true" />
        <span className="gl-nube gl-nube-2 pointer-events-none absolute top-16 right-16 h-5 w-12 rounded-full" aria-hidden="true" />
        {orden.map(({ texto, k }, n) => (
          <Globo
            key={`${i}-${k}`}
            refBoton={(el) => (globos.current[k] = el)}
            texto={texto}
            tecla={tactil ? null : LETRAS[n]}
            color={COLORES[(k + i) % COLORES.length]}
            estado={estados[k] || (etapa === 'jugar' ? 'normal' : 'apagado')}
            retraso={n * 0.35}
            onClick={() => tocar(k)}
          />
        ))}
        {chispa && <Chispas key={chispa.id} x={chispa.x} y={chispa.y} texto={chispa.texto} color="#ec4899" />}
        {chispa && !reducido && (
          <span key={`pum-${chispa.id}`} className="gl-pum pointer-events-none absolute z-20 text-3xl font-black" style={{ left: chispa.x, top: chispa.y - 20 }} aria-hidden="true">
            ¡PUM!
          </span>
        )}
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'gl-verde' : aviso?.tipo === 'mal' ? 'gl-rojo' : 'text-suave'}`}
      >
        {aviso?.texto || (urgente ? `¡Rápido! Quedan ${segRestantes} s` : '')}
      </p>

      {etapa === 'resuelta' && (resultado === 'tiempo' || p.explicacion) && (
        <div className="gl-entra gl-explica mx-auto mt-2 max-w-lg rounded-2xl p-3 text-center">
          {p.explicacion && <p className="font-bold text-amber-900">{p.explicacion}</p>}
          <AvanceAuto ref={botonSeguir} ultima={i + 1 >= preguntas.length} ms={msAvance(p.explicacion)} onAvanzar={avanzar} className="mt-2" />
        </div>
      )}

      {!tactil && etapa === 'jugar' && (
        <p className="mt-1 flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
          <Keyboard className="size-4" aria-hidden="true" /> Teclas: A-{LETRAS[orden.length - 1]} o 1-{orden.length} para reventar
        </p>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Estilo infantil (índigo): fondo suave, cinta de la pregunta, chips amarillos y cielo enmarcado. */
.tarjeta.ki-globo, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-globo { background: linear-gradient(160deg, #e0e7ff 0%, #fef9c3 60%, #fdf2f8 100%) !important; border: 2px solid #c7d2fe !important; }
:root.oscuro .tarjeta.ki-globo, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-globo { background: linear-gradient(160deg, #1c1f45 0%, #1e1b3a 60%, #2a2118 100%) !important; border-color: #3730a3 !important; }
.ki-globo > .space-y-2 > div > span.tabular-nums { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; padding: .1rem .7rem; font-weight: 900; }
.ki-globo .gl-cinta { background: #4f46e5; color: #ffffff; box-shadow: 0 8px 18px -6px #3730a3; }
.ki-globo .gl-cinta button { background: #ffffff; color: #4f46e5; }
.ki-globo .gl-cielo { border: 2px solid #818cf8; box-shadow: 0 11px 24px -9px #4f46e5; margin-bottom: 7px; }
.ki-globo .gl-cielo.gl-urgente { box-shadow: 0 11px 24px -9px #4f46e5, inset 0 0 0 4px #f43f5e88; }
:root.oscuro .ki-globo .gl-cielo { border-color: #4338ca; box-shadow: 0 11px 24px -9px #312e81; }
.ki-globo .gl-explica { background: #ffffff; border: 2px solid #fde047; box-shadow: 0 9px 20px -7px #facc15; }
:root.oscuro .ki-globo .gl-explica { background: #23262b; border-color: #a16207; box-shadow: 0 9px 20px -7px #713f12; }
:root.oscuro .ki-globo .gl-explica .text-amber-900 { color: #fde68a; }
@media (max-width: 640px) { .tarjeta.ki-globo { padding: .5rem; border-width: 2px !important; } .ki-globo .gl-cielo { border-width: 2px; } }
.gl-cielo { background: linear-gradient(#7dd3fc, #e0f2fe 65%, #f0f9ff); }
:root.oscuro .gl-cielo { background: linear-gradient(#0b1430, #1d2b55 70%, #2a3a6a); }
.gl-sol { background: radial-gradient(circle, #fde047 55%, #fde04700 72%); }
:root.oscuro .gl-sol { background: radial-gradient(circle, #e2e8f0 50%, #e2e8f000 70%); }
.gl-nube { background: #ffffffd9; box-shadow: 14px -6px 0 2px #ffffffd9; }
:root.oscuro .gl-nube { background: #94a3b833; box-shadow: 14px -6px 0 2px #94a3b833; }
.gl-hilo { background: #64748b; }
:root.oscuro .gl-hilo { background: #94a3b8; }
.gl-verde { color: #047857; }
.gl-rojo { color: #b91c1c; }
:root.oscuro .gl-verde { color: #6ee7b7; }
:root.oscuro .gl-rojo { color: #fca5a5; }
.gl-globo:disabled { cursor: default; }
@keyframes gl-nube { from { transform: translateX(0) } to { transform: translateX(26px) } }
.gl-nube-1 { animation: gl-nube 7s ease-in-out infinite alternate; }
.gl-nube-2 { animation: gl-nube 9s ease-in-out infinite alternate-reverse; }
@keyframes gl-desinfla { 0% { transform: scale(1) rotate(0) } 20% { transform: scale(1.05) rotate(-8deg) } 45% { transform: scale(.92) rotate(7deg) } 100% { transform: scale(.78) translateY(24px) rotate(-4deg) } }
.gl-desinflado { animation: gl-desinfla .6s ease-out forwards; opacity: .45; filter: grayscale(1); }
@keyframes gl-pista { 0%, 100% { filter: drop-shadow(0 0 0 #34d399) } 50% { filter: drop-shadow(0 0 14px #34d399) } }
.gl-pista > span:first-child { animation: gl-pista 1s ease-in-out infinite; outline: 4px solid #34d399; outline-offset: 3px; }
.gl-globo:not(.gl-pista):disabled:not(.gl-desinflado) { opacity: .55; }
.gl-urgente { box-shadow: inset 0 0 0 4px #f43f5e88; }
@keyframes gl-pum { 0% { transform: translate(-50%, 0) scale(.4) rotate(-10deg); opacity: 0 } 25% { transform: translate(-50%, -14px) scale(1.15) rotate(4deg); opacity: 1 } 100% { transform: translate(-50%, -46px) scale(1); opacity: 0 } }
.gl-pum { color: #be185d; -webkit-text-stroke: 1.5px #ffffff; animation: gl-pum .8s ease-out forwards; }
@keyframes gl-entra { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
.gl-entra { animation: gl-entra .25s ease-out; }
@media (prefers-reduced-motion: reduce) {
  .gl-nube-1, .gl-nube-2, .gl-pum, .gl-entra, .gl-pista > span:first-child { animation: none; }
  .gl-desinflado { animation: none; transform: scale(.85); }
}
`;
