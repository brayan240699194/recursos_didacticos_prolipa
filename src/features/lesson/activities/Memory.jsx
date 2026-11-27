import { useEffect, useMemo, useState } from 'react';
import Boton from '../../../components/ui/Boton.jsx';
import { useSpeechSynthesis } from '../../../hooks/useSpeechSynthesis.js';
import { mezclar } from '../../../utils/text.js';
import { sonar } from '../../../utils/sound.js';
import Encabezado from './Encabezado.jsx';

/**
 * Juego de memoria (parejas). Sirve para vocabulario de inglés, señas, conceptos…
 * { tipo: "memoria", titulo, instruccion, idioma?, pares: [["cat", "🐱"], ["dog", "🐶"]] }
 * Si hay "idioma", al voltear la primera carta de cada par se pronuncia.
 */
export default function Memory({ actividad, onComplete }) {
  const cartas = useMemo(
    () => mezclar(actividad.pares.flatMap(([a, b], par) => [{ id: `${par}a`, par, texto: a, lado: 0 }, { id: `${par}b`, par, texto: b, lado: 1 }])),
    [actividad.pares],
  );
  const [abiertas, setAbiertas] = useState([]);
  const [encontradas, setEncontradas] = useState([]);
  const [movimientos, setMovimientos] = useState(0);
  const { hablar } = useSpeechSynthesis();
  const terminado = encontradas.length === actividad.pares.length;

  useEffect(() => {
    if (abiertas.length !== 2) return undefined;
    const [a, b] = abiertas.map((id) => cartas.find((c) => c.id === id));
    const t = setTimeout(
      () => {
        if (a.par === b.par) {
          setEncontradas((e) => [...e, a.par]);
          sonar('correcto');
        }
        setAbiertas([]);
      },
      a.par === b.par ? 350 : 900,
    );
    return () => clearTimeout(t);
  }, [abiertas, cartas]);

  const voltear = (c) => {
    if (abiertas.length === 2 || abiertas.includes(c.id) || encontradas.includes(c.par)) return;
    sonar('click');
    if (actividad.idioma && c.lado === 0) hablar(c.texto, { lang: actividad.idioma });
    if (abiertas.length === 1) setMovimientos((m) => m + 1);
    setAbiertas((x) => [...x, c.id]);
  };

  const n = actividad.pares.length;
  const aciertos = Math.max(0, Math.min(n, n - Math.max(0, movimientos - n - 2) / 2));

  return (
    <div className="tarjeta">
      <Encabezado tipo="🃏 Memoria" titulo={actividad.titulo} instruccion={actividad.instruccion || 'Encuentra las parejas.'} />
      <p className="mb-3 text-sm font-semibold text-slate-500" aria-live="polite">
        Parejas: {encontradas.length}/{n} · Intentos: {movimientos}
      </p>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {cartas.map((c) => {
          const visible = abiertas.includes(c.id) || encontradas.includes(c.par);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => voltear(c)}
              aria-label={visible ? c.texto : 'Carta boca abajo'}
              className={`flex aspect-[4/3] items-center justify-center rounded-2xl border-b-4 p-1 text-center font-bold transition ${
                encontradas.includes(c.par)
                  ? 'border-emerald-600 bg-emerald-100'
                  : visible
                    ? 'animate-pop border-marca-300 bg-white ring-2 ring-marca-300'
                    : 'border-marca-800 bg-marca-600 text-white hover:bg-marca-500'
              } ${[...c.texto].length <= 3 ? 'text-4xl' : 'text-base sm:text-lg'}`}
            >
              {visible ? c.texto : '❔'}
            </button>
          );
        })}
      </div>
      {terminado && (
        <Boton className="mt-6 w-full" variante="exito" tamano="lg" onClick={() => onComplete({ aciertos, total: n, detalle: { movimientos } })}>
          ¡Terminé! Continuar
        </Boton>
      )}
    </div>
  );
}
