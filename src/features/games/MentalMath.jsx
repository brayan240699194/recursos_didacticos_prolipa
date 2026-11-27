import { useEffect, useState } from 'react';
import { Calculator, Delete } from 'lucide-react';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import { MODOS, generarEjercicio } from './calculo.js';

// Cálculo relámpago: resuelve todos los ejercicios que puedas antes de que se acabe el tiempo.
// Los ejercicios se generan solos (infinitos). Teclado en pantalla + teclado físico.
// { tipo: "calculo-rapido", titulo, modo: suma|resta|multiplicacion|division|mixto|potencias|raices|ecuaciones|porcentajes|enteros,
//   rango?: [min, max], segundos?: 60, meta?: 10 }
const TECLAS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '−', '0', '⌫'];

export default function MentalMath({ actividad, onComplete }) {
  const [min, max] = actividad.rango || [1, 10];
  const segundos = actividad.segundos ?? 60;
  const meta = actividad.meta ?? 10;
  const modo = actividad.modo || 'mixto';
  const [fase, setFase] = useState('inicio');
  const [ejercicio, setEjercicio] = useState(() => generarEjercicio(modo, { min, max }));
  const [entrada, setEntrada] = useState('');
  const [aciertos, setAciertos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [feedback, setFeedback] = useState(null); // 'ok' | 'error'
  const [partida, setPartida] = useState(0);

  const tiempo = useCuentaRegresiva(segundos, fase === 'juego', () => setFase('fin'), partida);

  const nuevo = () => {
    let e = generarEjercicio(modo, { min, max });
    if (e.texto === ejercicio.texto) e = generarEjercicio(modo, { min, max });
    setEjercicio(e);
    setEntrada('');
  };

  const comprobar = (valor) => {
    if (valor === '' || valor === '-') return;
    if (Number(valor) === ejercicio.respuesta) {
      const c = combo + 1;
      sonar('correcto');
      setFeedback('ok');
      setAciertos((a) => a + 1);
      setCombo(c);
      setPuntos((p) => p + 100 + (c > 1 ? c * 15 : 0));
      setTimeout(() => setFeedback(null), 250);
      nuevo();
    } else {
      sonar('incorrecto');
      setFeedback('error');
      setCombo(0);
      setTimeout(() => {
        setFeedback(null);
        setEntrada('');
      }, 400);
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
    if (Number(v) === ejercicio.respuesta && String(ejercicio.respuesta).length === v.length) setTimeout(() => comprobar(v), 60);
  };

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const alPulsar = (e) => {
      if (/^\d$/.test(e.key)) tecla(e.key);
      else if (e.key === 'Backspace') tecla('⌫');
      else if (e.key === '-') tecla('−');
      else if (e.key === 'Enter') tecla('ok');
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  });

  const reiniciar = () => {
    setAciertos(0);
    setPuntos(0);
    setCombo(0);
    setEntrada('');
    setEjercicio(generarEjercicio(modo, { min, max }));
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Calculator}
        titulo={actividad.titulo || 'Cálculo relámpago'}
        instruccion={actividad.instruccion || `Resuelve todas las operaciones que puedas en ${segundos} segundos.`}
        color="#7c3aed"
        reglas={[MODOS[modo] || modo, `${segundos} segundos`, `Meta: ${meta}`]}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={Math.min(aciertos, meta)}
        total={meta}
        puntos={puntos}
        mensaje={aciertos >= meta ? `¡${aciertos} correctas! Meta superada` : `¡${aciertos} correctas!`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos: Math.min(aciertos, meta), total: meta, detalle: { correctas: aciertos, puntos } })}
      />
    );

  return (
    <div className="tarjeta">
      <Marcador puntos={puntos} combo={combo} tiempo={tiempo} progreso={`${aciertos}/${meta}`} />
      <div
        className={`flex flex-col items-center gap-3 rounded-3xl bg-linear-to-br from-violet-600 to-indigo-600 px-4 py-7 text-white transition ${feedback === 'error' ? 'animate-temblor' : ''} ${feedback === 'ok' ? 'scale-[1.02]' : ''}`}
      >
        <p className="text-center text-3xl font-black tabular-nums sm:text-5xl" aria-live="polite">
          {ejercicio.texto}
        </p>
        <p
          className={`min-w-32 rounded-2xl px-6 py-2 text-center text-4xl font-black tabular-nums ${feedback === 'error' ? 'bg-rose-500' : feedback === 'ok' ? 'bg-emerald-500' : 'bg-white/15'}`}
          aria-label="Tu respuesta"
        >
          {entrada || <span className="text-white/40">?</span>}
        </p>
      </div>

      <div className="mx-auto mt-4 grid max-w-xs grid-cols-3 gap-2">
        {TECLAS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => tecla(t)}
            aria-label={t === '⌫' ? 'Borrar' : t === '−' ? 'Cambiar signo' : t}
            className="flex h-14 items-center justify-center rounded-2xl bg-white text-2xl font-black shadow-[0_4px_0_0_var(--color-borde)] ring-1 ring-borde transition active:translate-y-1 active:shadow-none"
          >
            {t === '⌫' ? <Delete className="size-6" /> : t}
          </button>
        ))}
        <button
          type="button"
          onClick={() => tecla('ok')}
          className="col-span-3 h-14 rounded-2xl bg-emerald-500 text-xl font-black text-white shadow-[0_4px_0_0_#047857] active:translate-y-1 active:shadow-none"
        >
          Comprobar
        </button>
      </div>
    </div>
  );
}
