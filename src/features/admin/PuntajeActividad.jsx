// Puntaje máximo de un juego: lo fija quien lo crea, de 1 a 10 puntos. El estudiante obtiene una parte
// de ese máximo según sus aciertos y el docente lo ve en «Reportes».
import { useState } from 'react';
import { Star } from 'lucide-react';
import { PUNTAJE_MAXIMO, PUNTAJE_MINIMO, puntajeMaxDe } from '../../dominio/progreso/puntaje.js';
import { inp } from './compartido.jsx';

const RAPIDOS = [10, 8, 5];

/** Selector del puntaje máximo. `valor` es el número actual; `onChange(numero)` entrega siempre un valor entre 1 y 10. */
export function SelectorPuntaje({ valor, onChange, compacto = false }) {
  const [texto, setTexto] = useState(String(valor).replace('.', ','));
  const poner = (n) => {
    setTexto(String(n).replace('.', ','));
    onChange(n);
  };
  const escribir = (v) => {
    setTexto(v);
    const n = Number(v.replace(',', '.'));
    if (v.trim() && Number.isFinite(n) && n >= PUNTAJE_MINIMO && n <= PUNTAJE_MAXIMO) onChange(Math.round(n * 10) / 10);
  };
  const invalido = !(Number(texto.replace(',', '.')) >= PUNTAJE_MINIMO && Number(texto.replace(',', '.')) <= PUNTAJE_MAXIMO);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          className={`${inp} w-24`}
          inputMode="decimal"
          aria-label="Puntaje máximo del juego"
          aria-invalid={invalido}
          value={texto}
          onChange={(e) => escribir(e.target.value)}
          onBlur={() => poner(invalido ? valor : Number(texto.replace(',', '.')))}
        />
        {!compacto && <span className="text-sm font-bold text-suave">de {PUNTAJE_MAXIMO} puntos como máximo</span>}
        <span className="ml-auto flex gap-1.5">
          {RAPIDOS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => poner(n)}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${Number(valor) === n ? 'bg-marca-600 text-white' : 'border border-borde text-suave hover:bg-marca-50'}`}
            >
              {n}
            </button>
          ))}
        </span>
      </div>
      <p className={`mt-1.5 text-xs ${compacto && !invalido ? 'hidden' : ''} ${invalido ? 'font-bold text-rose-600' : 'text-suave'}`}>
        {invalido ? `Escribe un número entre ${PUNTAJE_MINIMO} y ${PUNTAJE_MAXIMO}.` : `Quien acierta todo gana ${String(valor).replace('.', ',')} puntos; si acierta la mitad, gana la mitad.`}
      </p>
    </div>
  );
}

/** Tarjeta para el editor de una actividad. */
export default function PuntajeActividad({ act, onChange }) {
  return (
    <div className="rounded-xl border border-borde p-3">
      <p className="flex items-center gap-1.5 text-sm font-bold">
        <Star className="size-4 text-amber-500" aria-hidden="true" /> ¿Sobre cuánto se califica este juego? (nota máxima)
      </p>
      <div className="mt-2">
        <SelectorPuntaje valor={puntajeMaxDe(act)} onChange={(n) => onChange({ ...act, puntajeMax: n })} />
      </div>
    </div>
  );
}
