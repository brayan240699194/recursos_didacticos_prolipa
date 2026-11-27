import { useEffect, useMemo, useState } from 'react';
import { Bot, Flag, Rocket, Trophy } from 'lucide-react';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';

// Carrera de preguntas: tu cohete avanza con cada respuesta correcta; el rival avanza solo con el tiempo.
// ¡Llega primero a la meta! (Mismo formato de preguntas que "opcion-multiple".)
// { tipo: "carrera", titulo, instruccion?, rival?: 8 (segundos que tarda el rival en avanzar), preguntas: [...] }
const FORMAS = [
  { color: '#ef4444', forma: '▲' },
  { color: '#2563eb', forma: '◆' },
  { color: '#eab308', forma: '●' },
  { color: '#16a34a', forma: '■' },
];

function Pista({ icono: Icono, nombre, avance, total, color }) {
  const pct = Math.min(1, avance / total) * 100;
  return (
    <div className="relative h-12 rounded-full bg-white/60 ring-1 ring-black/5">
      <div className="absolute inset-y-0 right-3 flex items-center text-slate-400" aria-hidden="true">
        <Flag className="size-5" />
      </div>
      <div className="absolute top-1/2 transition-[left] duration-700 ease-out" style={{ left: `calc(${pct}% * 0.86)`, transform: 'translateY(-50%)' }}>
        <span className="flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1.5 text-xs font-black text-white shadow" style={{ background: color }}>
          <span className="flex size-7 items-center justify-center rounded-full bg-white/25">
            <Icono className="size-4" aria-hidden="true" />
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
  const [fase, setFase] = useState('inicio');
  const [partida, setPartida] = useState(0);
  const preguntas = useMemo(() => mezclar(actividad.preguntas), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [yo, setYo] = useState(0);
  const [rival, setRival] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const p = preguntas[i % total];
  // Las opciones se barajan en cada pregunta (la correcta no siempre queda en el mismo lugar)
  const opciones = useMemo(() => mezclar(p.opciones.map((texto, k) => ({ texto, k }))), [p, i]);

  // El rival avanza con el tiempo
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const id = setInterval(() => setRival((r) => r + 0.25), (segRival * 1000) / 4);
    return () => clearInterval(id);
  }, [fase, segRival, partida]);

  useEffect(() => {
    if (fase === 'juego' && (yo >= total || rival >= total)) {
      const t = setTimeout(() => setFase('fin'), 600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [yo, rival, total, fase]);

  const responder = (k) => {
    if (eleccion !== null || fase !== 'juego') return;
    setEleccion(k);
    if (k === p.correcta) {
      sonar('correcto');
      const c = combo + 1;
      setCombo(c);
      setYo((y) => y + 1);
      setAciertos((a) => a + 1);
      setPuntos((x) => x + 100 + (c > 1 ? c * 25 : 0));
    } else {
      sonar('incorrecto');
      setCombo(0);
    }
    setTimeout(() => {
      setEleccion(null);
      setI((n) => n + 1);
    }, k === p.correcta ? 450 : 1300);
  };

  const reiniciar = () => {
    setI(0);
    setYo(0);
    setRival(0);
    setAciertos(0);
    setPuntos(0);
    setCombo(0);
    setEleccion(null);
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Rocket}
        titulo={actividad.titulo || 'Carrera de preguntas'}
        instruccion={actividad.instruccion || 'Cada respuesta correcta acerca tu cohete a la meta. ¡Gánale al robot!'}
        color="#f97316"
        reglas={[`${total} pasos hasta la meta`, `El rival avanza cada ${segRival} s`]}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin') {
    const gane = yo >= total;
    return (
      <FinJuego
        aciertos={gane ? total : Math.min(aciertos, total)}
        total={total}
        puntos={puntos + (gane ? 300 : 0)}
        mensaje={gane ? '¡Ganaste la carrera! 🏁' : 'El robot llegó primero… ¡revancha!'}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos: gane ? total : Math.min(aciertos, total), total, detalle: { gane, puntos } })}
      />
    );
  }

  return (
    <div className="tarjeta">
      <Marcador puntos={puntos} combo={combo} progreso={`${yo}/${total}`} />
      <div className="space-y-2 rounded-3xl bg-linear-to-r from-orange-100 via-amber-50 to-emerald-100 p-3">
        <Pista icono={Rocket} nombre="Tú" avance={yo} total={total} color="#f97316" />
        <Pista icono={Bot} nombre="Robot" avance={Math.floor(rival)} total={total} color="#64748b" />
      </div>

      <div className="mt-5 flex items-start gap-3">
        <BotonEscuchar texto={p.pregunta} lang={actividad.idioma} etiqueta="Escuchar pregunta" />
        <p className="text-xl font-black sm:text-2xl">{p.pregunta}</p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {opciones.map(({ texto: op, k }, pos) => {
          const f = FORMAS[pos % FORMAS.length];
          const mostrar = eleccion !== null;
          const bien = k === p.correcta;
          return (
            <button
              key={`${i}-${k}`}
              type="button"
              onClick={() => responder(k)}
              disabled={eleccion !== null}
              className={`flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg font-extrabold text-white shadow-[0_5px_0_0_rgb(0_0_0/0.18)] transition active:translate-y-1 active:shadow-none ${
                mostrar && !bien ? 'opacity-35' : ''
              } ${mostrar && bien ? 'ring-4 ring-emerald-300' : ''}`}
              style={{ background: f.color }}
            >
              <span className="text-2xl" aria-hidden="true">
                {mostrar && bien ? <Trophy className="size-6" /> : f.forma}
              </span>
              {op}
            </button>
          );
        })}
      </div>
      {eleccion !== null && eleccion !== p.correcta && p.explicacion && (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-900" role="status">
          {p.explicacion}
        </p>
      )}
    </div>
  );
}
