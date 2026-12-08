import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Keyboard, Puzzle, Repeat } from 'lucide-react';
import Boton from '../../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../../ui/componentes/Comunes.jsx';
import Confetti from '../../../ui/componentes/Confetti.jsx';
import { sonar } from '../../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from '../../games/comun.jsx';

/**
 * Desarrollo del pensamiento: descubrir el patrón y elegir lo que sigue.
 * { tipo: "patron", titulo, instruccion, retos: [{ secuencia: ["🔴","🔵","🔴"], opciones: ["🔵","🟢"], correcta: 0, explicacion? }] }
 *
 * Flujo de minijuego: inicio → retos con 3 vidas → fin. Cada acierto da 100 puntos + bonus por rapidez
 * (hasta +50 si respondes en pocos segundos) + bonus por racha. Un error quita una vida y muestra la
 * respuesta correcta y la explicación; sin vidas, el juego termina. `aciertos` = retos acertados (igual que antes).
 */
const VIDAS = 3;
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}
const esTactil = () => typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

/** Menor bloque que se repite en la secuencia completa (con la respuesta). 0 si no hay repetición clara. */
function periodo(sec) {
  for (let p = 1; p <= sec.length / 2; p++) if (sec.every((x, k) => x === sec[k % p])) return p;
  return 0;
}

function puntosReto(segundos, racha) {
  const rapidez = Math.round(Math.max(0, Math.min(1, (12 - segundos) / 9)) * 50);
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 20;
  return { base: 100, rapidez, racha: bonoRacha, total: 100 + rapidez + bonoRacha };
}

export default function Pattern({ actividad, onComplete }) {
  const retos = actividad.retos;
  const total = retos.length;
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio');
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const [vidas, setVidas] = useState(VIDAS);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [ganado, setGanado] = useState(null); // desglose de puntos del último acierto
  const [confeti, setConfeti] = useState(0);
  const inicioReto = useRef(0);

  const reto = retos[i];
  const verificado = eleccion !== null;
  const ok = verificado && eleccion === reto.correcta;
  const completa = useMemo(() => (reto ? [...reto.secuencia, reto.opciones[reto.correcta]] : []), [reto]);
  const p = verificado ? periodo(completa) : 0;
  const ultima = i + 1 >= total || vidas <= 0;

  const empezarReto = () => {
    inicioReto.current = performance.now();
  };

  const elegir = (k) => {
    if (fase !== 'juego' || verificado || k < 0 || k >= reto.opciones.length) return;
    setEleccion(k);
    if (k === reto.correcta) {
      const seg = (performance.now() - inicioReto.current) / 1000;
      const r = racha + 1;
      const pts = puntosReto(seg, r);
      setRacha(r);
      setMejorRacha((m) => Math.max(m, r));
      setAciertos((a) => a + 1);
      setPuntos((x) => x + pts.total);
      setGanado(pts);
      if (r > 0 && r % 3 === 0) setConfeti((c) => c + 1);
      sonar('correcto');
      vibrar(30);
    } else {
      const v = vidas - 1;
      setVidas(v);
      setRacha(0);
      setFallos((f) => f + 1);
      setGanado(null);
      sonar('incorrecto');
      vibrar([80, 40, 80]);
    }
  };

  const siguiente = () => {
    if (!verificado) return;
    if (ultima) return setFase('fin');
    setI(i + 1);
    setEleccion(null);
    setGanado(null);
    empezarReto();
  };

  // Teclado: 1-6 o A-F elige · Enter continúa
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.key.toLowerCase();
      let k = -1;
      if (/^[1-6]$/.test(t)) k = Number(t) - 1;
      else if (/^[a-f]$/.test(t)) k = t.charCodeAt(0) - 97;
      if (k >= 0 && !verificado) {
        e.preventDefault();
        elegir(k);
      } else if (e.key === 'Enter' && verificado && !e.target.closest?.('button, a')) {
        e.preventDefault();
        siguiente();
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    setFase('juego');
    empezarReto();
  };

  const reiniciar = () => {
    setI(0);
    setEleccion(null);
    setAciertos(0);
    setVidas(VIDAS);
    setPuntos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setGanado(null);
    empezar();
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Puzzle}
        titulo={actividad.titulo || 'Descubre el patrón'}
        instruccion={actividad.instruccion || 'Observa la secuencia y elige lo que sigue.'}
        color="#4f46e5"
        reglas={[`${total} retos`, '3 vidas', 'Rápido = más puntos']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : mejorRacha > 1 ? `¡Mejor racha: ${mejorRacha}!` : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos, mejorRacha, fallos, vidasRestantes: Math.max(0, vidas), respondidos: i + 1 } })}
      />
    );

  const largo = (t) => [...String(t)].length > 3;

  return (
    <div className="tarjeta ptn">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} maxVidas={VIDAS} combo={racha} progreso={`${i + 1}/${total}`} />

      <div className="mb-3 flex items-center gap-2">
        {actividad.instruccion && <BotonEscuchar texto={actividad.instruccion} etiqueta="Escuchar instrucción" />}
        <div className="min-w-0">
          <p className="etiqueta text-indigo-700">Reto {i + 1} · ¿Qué sigue?</p>
          {actividad.titulo && <h2 className="text-xl leading-tight font-black sm:text-2xl">{actividad.titulo}</h2>}
        </div>
      </div>

      <div
        key={i}
        className="relative flex flex-wrap items-center justify-center gap-2 rounded-3xl border-2 border-indigo-200 bg-indigo-50 p-4 sm:gap-3 sm:p-5"
        aria-label={`Secuencia: ${reto.secuencia.join(', ')}, ¿qué sigue?`}
      >
        {reto.secuencia.map((s, k) => {
          const banda = p > 0 && Math.floor(k / p) % 2 === 1;
          return (
            <span
              key={k}
              className={`ptn-ficha flex min-w-14 items-center justify-center rounded-2xl px-2 font-bold shadow-sm sm:min-w-16 ${largo(s) ? 'h-14 text-lg sm:h-16' : 'size-14 text-3xl sm:size-16 sm:text-4xl'} ${
                banda ? 'bg-indigo-100 ring-2 ring-indigo-300' : 'bg-white'
              }`}
              style={{ animationDelay: `${k * 70}ms` }}
              aria-hidden="true"
            >
              {s}
            </span>
          );
        })}
        <span
          className={`relative flex min-w-14 items-center justify-center rounded-2xl border-4 px-2 font-bold sm:min-w-16 ${largo(reto.opciones[reto.correcta]) ? 'h-14 text-lg sm:h-16' : 'size-14 text-3xl sm:size-16 sm:text-4xl'} ${
            verificado ? (ok ? 'ptn-aterriza border-emerald-500 bg-emerald-50' : 'ptn-aterriza border-amber-500 bg-amber-50') : 'animate-latido border-dashed border-indigo-400 bg-white text-indigo-700'
          }`}
          aria-hidden="true"
        >
          {verificado ? reto.opciones[reto.correcta] : '?'}
          {ok && ganado && <Chispas x="50%" y="0%" color="#10b981" texto={`+${ganado.total}`} />}
        </span>
      </div>

      {verificado && p > 0 && (
        <p className="mt-2 flex animate-entrar flex-wrap items-center justify-center gap-1.5 text-sm font-extrabold text-indigo-800">
          <Repeat className="size-4" aria-hidden="true" /> Se repite: <span className="rounded-lg bg-indigo-100 px-2 py-0.5 text-base">{completa.slice(0, p).join(' ')}</span>
        </p>
      )}

      <div className="mt-6 flex flex-wrap justify-center gap-3" role="group" aria-label="Opciones">
        {reto.opciones.map((op, k) => {
          const esCorrecta = verificado && k === reto.correcta;
          const esMala = verificado && k === eleccion && !ok;
          return (
            <button
              key={`${i}-${k}`}
              type="button"
              onClick={() => elegir(k)}
              disabled={verificado}
              aria-label={`Opción ${LETRAS[k] || k + 1}: ${op}`}
              className={`${verificado ? '' : 'ptn-opcion'} relative flex h-20 min-w-20 items-center justify-center rounded-2xl border-2 border-b-[6px] px-3 font-bold transition select-none disabled:cursor-default ${largo(op) ? 'text-xl' : 'text-4xl'} ${
                esCorrecta
                  ? 'ptn-brilla border-emerald-500 bg-emerald-50'
                  : esMala
                    ? 'animate-temblor border-rose-500 bg-rose-50'
                    : verificado
                      ? 'border-slate-200 bg-white opacity-50'
                      : 'border-slate-300 bg-white hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-indigo-50 active:translate-y-0.5 active:border-b-2'
              }`}
              style={{ animationDelay: verificado ? undefined : `${reto.secuencia.length * 70 + k * 60}ms` }}
            >
              {!tactil && !verificado && (
                <span className="absolute top-1 left-1.5 text-xs font-black text-suave" aria-hidden="true">
                  {LETRAS[k]}
                </span>
              )}
              {op}
            </button>
          );
        })}
      </div>

      {verificado ? (
        <Retroalimentacion
          tipo={ok ? 'ok' : 'error'}
          titulo={ok ? '¡Descubriste el patrón!' : vidas <= 0 ? 'Se acabaron las vidas' : 'Observa otra vez la secuencia'}
          accion={
            <Boton variante={ok ? 'exito' : 'primario'} onClick={siguiente} autoFocus>
              {ultima ? 'Ver resultados' : 'Siguiente'}
            </Boton>
          }
        >
          {ok && ganado && (
            <span className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
              <span>+{ganado.base} acierto</span>
              {ganado.rapidez > 0 && <span>+{ganado.rapidez} rapidez</span>}
              {ganado.racha > 0 && (
                <span className="inline-flex items-center gap-0.5">
                  <Flame className="size-4" aria-hidden="true" /> +{ganado.racha} racha
                </span>
              )}
            </span>
          )}
          {!ok && <span className="block">La respuesta era {reto.opciones[reto.correcta]}.</span>}
          {reto.explicacion && <span className="block">💡 {reto.explicacion}</span>}
        </Retroalimentacion>
      ) : (
        !tactil && (
          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
            <Keyboard className="size-4" aria-hidden="true" /> Teclas: {LETRAS.slice(0, reto.opciones.length).join(', ')} o 1-{reto.opciones.length} para elegir · Enter para seguir
          </p>
        )
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
@keyframes ptn-entra { from { opacity: 0; transform: translateY(14px) scale(.85) } to { opacity: 1; transform: none } }
.ptn-ficha, .ptn-opcion { animation: ptn-entra .35s cubic-bezier(.34, 1.56, .64, 1) backwards }
@keyframes ptn-aterriza { 0% { transform: translateY(-36px) scale(.6); opacity: 0 } 60% { transform: translateY(4px) scale(1.12); opacity: 1 } 100% { transform: none } }
.ptn-aterriza { animation: ptn-aterriza .45s ease-out }
@keyframes ptn-brilla { 0%, 100% { box-shadow: 0 0 0 0 rgb(16 185 129 / .5) } 50% { box-shadow: 0 0 0 8px rgb(16 185 129 / 0) } }
.ptn-brilla { animation: ptn-brilla 1s ease-out 2 }
.ptn button:focus-visible { outline: 3px solid #4f46e5; outline-offset: 2px }
@media (prefers-reduced-motion: reduce) {
  .ptn-ficha, .ptn-opcion, .ptn-aterriza, .ptn-brilla { animation: none }
}
`;
