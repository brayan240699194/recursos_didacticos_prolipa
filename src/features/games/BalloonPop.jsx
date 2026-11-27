import { useMemo, useState } from 'react';
import { PartyPopper } from 'lucide-react';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { Chispas, FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';

// ¡Explota el globo! Cada respuesta flota en un globo: revienta el correcto antes de que
// se acabe el tiempo. Vidas, combos y bonificación por rapidez.
// { tipo: "globos", titulo, instruccion?, segundos?: 15, preguntas: [{ pregunta, opciones, correcta, explicacion? }] }
// (Mismo formato que "opcion-multiple": cualquier cuestionario se puede convertir en juego cambiando el tipo.)
const COLORES = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899'];

function Globo({ texto, color, estado, onClick, retraso }) {
  const largo = [...texto].length;
  const fuente = largo <= 3 ? 'text-3xl' : largo <= 10 ? 'text-lg' : largo <= 18 ? 'text-sm' : 'text-xs';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={estado !== 'normal'}
      aria-label={texto}
      className="group relative flex flex-col items-center focus-visible:outline-none"
      style={{
        animation: estado === 'reventado' ? 'reventar .35s ease-out forwards' : `globo ${2.6 + retraso}s ease-in-out ${retraso}s infinite`,
        opacity: estado === 'desinflado' ? 0.35 : 1,
        filter: estado === 'desinflado' ? 'grayscale(1)' : undefined,
      }}
    >
      <span
        className={`relative flex h-28 w-24 items-center justify-center rounded-[50%_50%_46%_46%] p-2 text-center leading-tight font-black text-white shadow-[inset_-8px_-10px_0_rgb(0_0_0/0.12)] transition group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-marca-300 sm:h-32 sm:w-28 ${fuente}`}
        style={{ background: color }}
      >
        <span className="absolute top-4 left-5 h-5 w-3 rotate-[25deg] rounded-full bg-white/40" aria-hidden="true" />
        <span className="relative drop-shadow-sm">{texto}</span>
      </span>
      <span className="-mt-1 size-0 border-x-[7px] border-t-[9px] border-x-transparent" style={{ borderTopColor: color }} aria-hidden="true" />
      <span className="h-10 w-px bg-slate-400" aria-hidden="true" />
    </button>
  );
}

export default function BalloonPop({ actividad, onComplete }) {
  const preguntas = actividad.preguntas;
  const segundos = actividad.segundos ?? 15;
  const [fase, setFase] = useState('inicio');
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [estados, setEstados] = useState({}); // índice opción -> 'reventado' | 'desinflado'
  const [fallo, setFallo] = useState(false);
  const [chispa, setChispa] = useState(null);
  const [bloqueado, setBloqueado] = useState(false);
  const [partida, setPartida] = useState(0);
  const p = preguntas[i];
  const orden = useMemo(() => mezclar(p.opciones.map((texto, k) => ({ texto, k }))), [p, partida]); // eslint-disable-line react-hooks/exhaustive-deps

  const terminar = (vidasRestantes, aciertosFinal) => {
    if (vidasRestantes <= 0 || i + 1 >= preguntas.length) setFase('fin');
    else {
      setI(i + 1);
      setEstados({});
      setFallo(false);
    }
    setBloqueado(false);
    return aciertosFinal;
  };

  const tiempo = useCuentaRegresiva(segundos, fase === 'juego' && !bloqueado, () => {
    sonar('incorrecto');
    const v = vidas - 1;
    setVidas(v);
    setCombo(0);
    setBloqueado(true);
    setEstados({ [p.correcta]: 'pista' });
    setTimeout(() => terminar(v, aciertos), 1100);
  }, `${partida}-${i}`);

  const tocar = (k, e) => {
    if (bloqueado || estados[k]) return;
    const caja = e.currentTarget.getBoundingClientRect();
    const padre = e.currentTarget.closest('[data-cielo]').getBoundingClientRect();
    if (k === p.correcta) {
      const nuevoCombo = combo + 1;
      const ganados = 100 + Math.round((tiempo || 0) * 50) + (nuevoCombo > 1 ? nuevoCombo * 20 : 0);
      sonar('correcto');
      setEstados((s) => ({ ...s, [k]: 'reventado' }));
      setChispa({ x: caja.left - padre.left + caja.width / 2, y: caja.top - padre.top + 50, texto: `+${ganados}`, id: Date.now() });
      setPuntos((x) => x + ganados);
      setCombo(nuevoCombo);
      const a = fallo ? aciertos : aciertos + 1;
      setAciertos(a);
      setBloqueado(true);
      setTimeout(() => terminar(vidas, a), 700);
    } else {
      sonar('incorrecto');
      setEstados((s) => ({ ...s, [k]: 'desinflado' }));
      setFallo(true);
      setCombo(0);
      const v = vidas - 1;
      setVidas(v);
      if (v <= 0) {
        setBloqueado(true);
        setTimeout(() => setFase('fin'), 700);
      }
    }
  };

  const reiniciar = () => {
    setI(0);
    setVidas(3);
    setPuntos(0);
    setCombo(0);
    setAciertos(0);
    setEstados({});
    setFallo(false);
    setBloqueado(false);
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={PartyPopper}
        titulo={actividad.titulo || '¡Explota el globo!'}
        instruccion={actividad.instruccion || 'Lee la pregunta y revienta el globo con la respuesta correcta.'}
        color="#ec4899"
        reglas={['3 vidas', `${segundos} s por pregunta`, 'Combos por rachas']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={preguntas.length}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: preguntas.length, detalle: { puntos } })}
      />
    );

  return (
    <div className="tarjeta overflow-hidden">
      <Marcador puntos={puntos} vidas={vidas} combo={combo} tiempo={tiempo} progreso={`${i + 1}/${preguntas.length}`} />
      <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
        <BotonEscuchar texto={p.pregunta} lang={actividad.idioma} etiqueta="Escuchar pregunta" />
        <p className="text-lg font-black sm:text-xl">{p.pregunta}</p>
      </div>

      <div
        data-cielo
        className="relative mt-3 flex min-h-[300px] flex-wrap items-end justify-center gap-x-4 gap-y-2 overflow-hidden rounded-3xl bg-linear-to-b from-sky-100 via-sky-50 to-white px-2 pt-8 pb-0 sm:gap-x-8"
      >
        <span className="pointer-events-none absolute top-6 left-6 h-6 w-16 rounded-full bg-white/80" aria-hidden="true" />
        <span className="pointer-events-none absolute top-14 right-10 h-5 w-12 rounded-full bg-white/70" aria-hidden="true" />
        {orden.map(({ texto, k }, n) => (
          <div key={`${i}-${k}`} className={estados[k] === 'pista' ? 'rounded-3xl ring-4 ring-emerald-400' : ''}>
            <Globo texto={texto} color={COLORES[(k + i) % COLORES.length]} estado={estados[k] === 'pista' ? 'normal' : estados[k] || 'normal'} retraso={n * 0.35} onClick={(e) => tocar(k, e)} />
          </div>
        ))}
        {chispa && <Chispas key={chispa.id} x={chispa.x} y={chispa.y} texto={chispa.texto} />}
      </div>
      {bloqueado && estados[p.correcta] === 'pista' && (
        <p className="mt-3 text-center font-bold text-amber-700" role="status">
          ¡Se acabó el tiempo! La respuesta era «{p.opciones[p.correcta]}».
        </p>
      )}
    </div>
  );
}
