import { useEffect, useState } from 'react';
import { Flame, RotateCcw, Target, Trophy, Zap } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { Estrellas } from '../../ui/componentes/Comunes.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';

const MENSAJES = {
  3: ['¡Excelente trabajo!', '¡Perfecto!', '¡Lo dominaste!'],
  2: ['¡Muy bien!', '¡Gran trabajo!', '¡Vas muy bien!'],
  1: ['¡Lo lograste!', '¡Sigue practicando!', '¡Cada intento cuenta!'],
};

function Contador({ hasta, duracion = 900 }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let frame;
    const inicio = performance.now();
    const paso = (t) => {
      const p = Math.min(1, (t - inicio) / duracion);
      setN(Math.round(hasta * p));
      if (p < 1) frame = requestAnimationFrame(paso);
    };
    frame = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(frame);
  }, [hasta, duracion]);
  return n;
}

export default function LessonComplete({ leccion, resultado, onContinuar, onRepetir }) {
  const { insignias, getMateria } = useCurriculum();
  const materia = getMateria(leccion.modulo);
  const [mensaje] = useState(() => {
    const lista = MENSAJES[resultado.estrellas];
    return lista[Math.floor(Math.random() * lista.length)];
  });
  const nuevas = insignias.filter((i) => resultado.nuevasInsignias?.includes(i.id));

  useEffect(() => {
    sonar('victoria');
  }, []);

  const datos = [
    { icono: Zap, valor: <>+<Contador hasta={resultado.xp} /></>, etiqueta: 'XP ganados', color: 'text-amber-500' },
    { icono: Target, valor: `${Math.round(resultado.ratio * 100)} %`, etiqueta: 'Aciertos', color: 'text-emerald-600' },
    { icono: Flame, valor: resultado.racha, etiqueta: resultado.racha === 1 ? 'Día de racha' : 'Días de racha', color: 'text-orange-500' },
  ];

  return (
    <div className="flex min-h-dvh items-center justify-center p-4 sm:p-6">
      <Confetti activo />
      <div className="tarjeta w-full max-w-lg animate-pop text-center shadow-elevada">
        <span className="mx-auto flex size-20 items-center justify-center rounded-full text-white" style={{ background: materia.color }}>
          <Trophy className="size-10" aria-hidden="true" />
        </span>
        <h1 className="mt-5 text-3xl font-black">{mensaje}</h1>
        <p className="mt-1 font-semibold text-suave">
          Terminaste «{leccion.titulo}» · {materia.nombre}
        </p>
        <div className="mt-4">
          <Estrellas cantidad={resultado.estrellas} tamano="size-10" />
        </div>

        <div className="mt-6 grid grid-cols-3 divide-x divide-borde rounded-2xl border border-borde" aria-live="polite">
          {datos.map(({ icono: Icono, valor, etiqueta, color }) => (
            <div key={etiqueta} className="p-3">
              <Icono className={`mx-auto size-5 ${color}`} aria-hidden="true" />
              <p className="mt-1 text-2xl font-black">{valor}</p>
              <p className="text-xs font-bold text-suave">{etiqueta}</p>
            </div>
          ))}
        </div>

        {nuevas.length > 0 && (
          <div className="mt-5 rounded-2xl bg-amber-50 p-4">
            <p className="etiqueta text-amber-700">Nueva insignia</p>
            <div className="mt-2 flex flex-wrap justify-center gap-4">
              {nuevas.map((i) => (
                <div key={i.id} className="flex items-center gap-2">
                  <span className="flex size-10 items-center justify-center rounded-full bg-amber-100 text-xl" aria-hidden="true">
                    {i.icono}
                  </span>
                  <span className="font-black">{i.nombre}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2">
          <Boton tamano="lg" onClick={onContinuar} autoFocus>
            Continuar
          </Boton>
          <Boton variante="fantasma" onClick={onRepetir}>
            <RotateCcw className="size-4" aria-hidden="true" /> Jugar de nuevo
          </Boton>
        </div>
      </div>
    </div>
  );
}
