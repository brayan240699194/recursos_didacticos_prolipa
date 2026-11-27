import { useState } from 'react';
import Boton from '../../../components/ui/Boton.jsx';
import { Retroalimentacion } from '../../../components/ui/Comunes.jsx';
import { sonar } from '../../../utils/sound.js';
import Encabezado from './Encabezado.jsx';

/**
 * Desarrollo del pensamiento: descubrir el patrón y elegir lo que sigue.
 * { tipo: "patron", titulo, instruccion, retos: [{ secuencia: ["🔴","🔵","🔴"], opciones: ["🔵","🟢"], correcta: 0, explicacion? }] }
 */
export default function Pattern({ actividad, onComplete }) {
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const reto = actividad.retos[i];
  const verificado = eleccion !== null;
  const ok = eleccion === reto.correcta;

  const elegir = (k) => {
    if (verificado) return;
    setEleccion(k);
    const bien = k === reto.correcta;
    sonar(bien ? 'correcto' : 'incorrecto');
    if (bien) setAciertos((a) => a + 1);
  };

  const siguiente = () => {
    if (i + 1 < actividad.retos.length) {
      setI(i + 1);
      setEleccion(null);
    } else onComplete({ aciertos, total: actividad.retos.length });
  };

  return (
    <div className="tarjeta">
      <Encabezado tipo={`🧩 Patrones · ${i + 1}/${actividad.retos.length}`} titulo={actividad.titulo} instruccion={actividad.instruccion} />
      <div className="flex flex-wrap items-center justify-center gap-2 rounded-3xl bg-indigo-50 p-4" aria-label={`Secuencia: ${reto.secuencia.join(', ')}, ¿qué sigue?`}>
        {reto.secuencia.map((s, k) => (
          <span key={k} className="flex size-14 items-center justify-center rounded-2xl bg-white text-3xl font-bold shadow-sm sm:size-16">
            {s}
          </span>
        ))}
        <span
          className={`flex size-14 items-center justify-center rounded-2xl border-4 border-dashed text-3xl font-bold sm:size-16 ${
            verificado ? (ok ? 'border-emerald-400 bg-emerald-50' : 'border-rose-400 bg-rose-50') : 'animate-latido border-indigo-300 bg-white'
          }`}
        >
          {verificado ? reto.opciones[reto.correcta] : '?'}
        </span>
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {reto.opciones.map((op, k) => (
          <button
            key={k}
            type="button"
            onClick={() => elegir(k)}
            disabled={verificado}
            className={`flex size-20 items-center justify-center rounded-2xl border-2 border-b-4 bg-white text-4xl font-bold transition ${
              verificado && k === reto.correcta ? 'border-emerald-500 bg-emerald-50' : verificado && k === eleccion ? 'animate-temblor border-rose-400' : 'border-slate-200 hover:bg-indigo-50'
            }`}
          >
            {op}
          </button>
        ))}
      </div>

      {verificado && (
        <Retroalimentacion
          tipo={ok ? 'ok' : 'error'}
          titulo={ok ? '¡Descubriste el patrón!' : 'Observa otra vez la secuencia'}
          accion={
            <Boton variante={ok ? 'exito' : 'peligro'} onClick={siguiente} autoFocus>
              Continuar
            </Boton>
          }
        >
          {reto.explicacion}
        </Retroalimentacion>
      )}
    </div>
  );
}
