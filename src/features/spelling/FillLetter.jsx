import { useState } from 'react';
import Boton from '../../components/ui/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../components/ui/Comunes.jsx';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';

// Completar la letra que falta (b/v, c/s/z, g/j, ll/y, h, r/rr…).
// { tipo: "completar-letra", titulo, instruccion, items: [{ plantilla: "_apato", opciones: ["z","s"], respuesta: "z", pista?, regla? }] }
// Cada "_" de la plantilla se reemplaza por la respuesta.
export default function FillLetter({ actividad, onComplete }) {
  const items = actividad.items;
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const { hablar } = useSpeechSynthesis();
  const item = items[i];
  const palabra = item.plantilla.split('_').join(item.respuesta);
  const ok = eleccion === item.respuesta;
  const partes = item.plantilla.split('_');

  const elegir = (op) => {
    if (eleccion) return;
    setEleccion(op);
    const bien = op === item.respuesta;
    sonar(bien ? 'correcto' : 'incorrecto');
    if (bien) setAciertos((a) => a + 1);
    hablar(palabra);
  };

  const siguiente = () => {
    if (i + 1 < items.length) {
      setI(i + 1);
      setEleccion(null);
    } else onComplete({ aciertos, total: items.length });
  };

  return (
    <div className="tarjeta">
      <Encabezado tipo={`Completa la palabra · ${i + 1} de ${items.length}`} titulo={actividad.titulo} instruccion={actividad.instruccion || '¿Qué letra falta?'} />

      <div className="flex flex-col items-center gap-3 rounded-2xl bg-slate-50 px-4 py-8">
        {item.pista && <p className="text-5xl" aria-hidden="true">{item.pista}</p>}
        <p className="flex flex-wrap items-center justify-center text-4xl font-black tracking-wide sm:text-5xl" aria-label={eleccion ? palabra : item.plantilla.split('_').join(' espacio ')}>
          {partes.map((p, k) => (
            <span key={k} className="flex items-center">
              {p}
              {k < partes.length - 1 && (
                <span
                  className={`mx-1 inline-flex min-w-[1.3em] justify-center rounded-xl border-b-4 px-1.5 ${
                    !eleccion ? 'border-marca-400 bg-marca-50 text-marca-300' : ok ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-rose-400 bg-rose-50 text-rose-600'
                  }`}
                >
                  {eleccion ? item.respuesta : '?'}
                </span>
              )}
            </span>
          ))}
        </p>
        {eleccion && <BotonEscuchar texto={palabra} etiqueta="Escuchar palabra" />}
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {item.opciones.map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => elegir(op)}
            disabled={Boolean(eleccion)}
            className={`min-w-20 rounded-2xl border-2 px-6 py-4 text-3xl font-black transition ${
              eleccion && op === item.respuesta
                ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                : eleccion === op
                  ? 'animate-temblor border-rose-400 bg-rose-50 text-rose-600'
                  : 'border-borde bg-white shadow-[0_3px_0_0_var(--color-borde)] hover:border-marca-300'
            }`}
          >
            {op}
          </button>
        ))}
      </div>

      {eleccion && (
        <Retroalimentacion
          tipo={ok ? 'ok' : 'error'}
          titulo={ok ? `¡Correcto! Se escribe «${palabra}»` : `Se escribe «${palabra}»`}
          accion={
            <Boton variante={ok ? 'exito' : 'primario'} onClick={siguiente} autoFocus>
              Continuar
            </Boton>
          }
        >
          {item.regla}
        </Retroalimentacion>
      )}
    </div>
  );
}
