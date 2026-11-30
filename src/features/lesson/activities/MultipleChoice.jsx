import { lazy, Suspense, useState } from 'react';
import Boton from '../../../components/ui/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../../components/ui/Comunes.jsx';
import { sonar } from '../../../utils/sound.js';
import Encabezado from './Encabezado.jsx';
const TestVision = lazy(() => import('../../camara/TestVision.jsx'));
import TutorAyuda, { SelectorTutor, useTutorActivo } from './Tutor.jsx';

/**
 * Preguntas de opción múltiple con retroalimentación inmediata.
 * Se usa sola (tipo "opcion-multiple") o embebida en lectura, escucha y simuladores.
 */
export function Preguntas({ preguntas, onFin, lang = 'es-EC' }) {
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [verificado, setVerificado] = useState(false);
  const [detalle, setDetalle] = useState([]);
  const [conTutor, setConTutor] = useTutorActivo();
  const p = preguntas[i];
  const correcta = eleccion === p.correcta;

  const comprobar = () => {
    setVerificado(true);
    sonar(correcta ? 'correcto' : 'incorrecto');
    setDetalle((d) => [...d, { pregunta: p.pregunta, elegida: p.opciones[eleccion], correcta }]);
  };

  const siguiente = () => {
    if (i + 1 < preguntas.length) {
      setI(i + 1);
      setEleccion(null);
      setVerificado(false);
    } else {
      onFin({ aciertos: detalle.filter((d) => d.correcta).length, total: preguntas.length, detalle });
    }
  };

  return (
    <div>
      <SelectorTutor activo={conTutor} onChange={setConTutor} />
      <div className="mb-4 flex items-start gap-2">
        <BotonEscuchar texto={`${p.pregunta}. ${p.opciones.join('. ')}`} lang={lang} etiqueta="Escuchar pregunta" />
        <p className="text-xl font-bold">
          <span className="sr-only">Pregunta {i + 1} de {preguntas.length}: </span>
          {p.pregunta}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={p.pregunta}>
        {p.opciones.map((op, k) => {
          let estilo = 'border-slate-200 bg-white hover:bg-marca-50';
          if (eleccion === k) estilo = 'border-marca-500 bg-marca-50 ring-2 ring-marca-300';
          if (verificado && k === p.correcta) estilo = 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-300';
          else if (verificado && eleccion === k) estilo = 'border-rose-400 bg-rose-50 animate-temblor';
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={eleccion === k}
              disabled={verificado}
              onClick={() => {
                sonar('click');
                setEleccion(k);
              }}
              className={`flex min-h-16 items-center gap-3 rounded-2xl border-2 border-b-4 p-4 text-left text-lg font-semibold transition ${estilo}`}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-500">
                {String.fromCharCode(65 + k)}
              </span>
              {op}
            </button>
          );
        })}
      </div>

      {verificado ? (
        <Retroalimentacion
          tipo={correcta ? 'ok' : 'error'}
          titulo={correcta ? '¡Correcto!' : `La respuesta era: ${p.opciones[p.correcta]}`}
          accion={
            <Boton variante={correcta ? 'exito' : 'peligro'} onClick={siguiente} autoFocus>
              Continuar
            </Boton>
          }
        >
          {p.explicacion}
        </Retroalimentacion>
      ) : (
        <Boton className="mt-6 w-full" tamano="lg" disabled={eleccion === null} onClick={comprobar}>
          Comprobar
        </Boton>
      )}

      {conTutor && <TutorAyuda pregunta={p} eleccion={eleccion} verificado={verificado} lang={lang} />}
    </div>
  );
}

export default function MultipleChoice({ actividad, onComplete }) {
  if (actividad.vision)
    return (
      <Suspense fallback={<div className="tarjeta">Preparando…</div>}>
        <TestVision actividad={actividad} onComplete={onComplete} />
      </Suspense>
    );
  return (
    <div className="tarjeta">
      <Encabezado tipo="❓ Preguntas" titulo={actividad.titulo} />
      <Preguntas preguntas={actividad.preguntas} lang={actividad.idioma} onFin={onComplete} />
    </div>
  );
}
