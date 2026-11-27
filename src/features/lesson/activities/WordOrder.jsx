import { useMemo, useState } from 'react';
import Boton from '../../../components/ui/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../../components/ui/Comunes.jsx';
import { useSpeechSynthesis } from '../../../hooks/useSpeechSynthesis.js';
import { mezclar, normalizar } from '../../../utils/text.js';
import { sonar } from '../../../utils/sound.js';
import Encabezado from './Encabezado.jsx';

/** Construir una frase tocando palabras en orden (formación de oraciones en inglés/español). */
export default function WordOrder({ actividad, onComplete }) {
  const palabras = useMemo(() => {
    const base = actividad.frase.split(/\s+/).map((texto, id) => ({ id, texto }));
    let m = mezclar(base);
    // evita que salga ya ordenada
    for (let k = 0; k < 5 && m.every((p, i) => p.id === i); k++) m = mezclar(base);
    return m;
  }, [actividad.frase]);
  const [elegidas, setElegidas] = useState([]);
  const [resultado, setResultado] = useState(null);
  const [intentos, setIntentos] = useState(0);
  const { hablar } = useSpeechSynthesis();
  const lang = actividad.idioma || 'en-US';

  const respuesta = elegidas.map((id) => palabras.find((p) => p.id === id).texto).join(' ');
  const comprobar = () => {
    const ok = normalizar(respuesta) === normalizar(actividad.frase);
    setResultado(ok ? 'ok' : 'error');
    setIntentos((n) => n + 1);
    sonar(ok ? 'correcto' : 'incorrecto');
    if (ok) hablar(actividad.frase, { lang });
  };

  return (
    <div className="tarjeta">
      <Encabezado tipo="🧱 Ordenar palabras" instruccion={actividad.instruccion} />
      {actividad.traduccion && (
        <p className="mb-4 flex items-center gap-2 text-lg">
          <span className="chip bg-marca-100 text-marca-700">Significa</span> «{actividad.traduccion}»
        </p>
      )}

      <div className="flex min-h-20 flex-wrap items-center gap-2 border-b-2 border-slate-300 pb-3" aria-label="Tu frase" aria-live="polite">
        {elegidas.map((id) => (
          <button
            key={id}
            type="button"
            disabled={resultado === 'ok'}
            onClick={() => {
              setResultado(null);
              setElegidas((e) => e.filter((x) => x !== id));
            }}
            className="animate-pop rounded-xl border-2 border-b-4 border-marca-300 bg-marca-50 px-4 py-2 text-lg font-semibold"
          >
            {palabras.find((p) => p.id === id).texto}
          </button>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Palabras disponibles">
        {palabras.map((p) => {
          const usada = elegidas.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              disabled={usada || resultado === 'ok'}
              onClick={() => {
                sonar('click');
                setResultado(null);
                setElegidas((e) => [...e, p.id]);
              }}
              className={`rounded-xl border-2 border-b-4 px-4 py-2 text-lg font-semibold ${usada ? 'border-slate-200 bg-slate-200 text-transparent' : 'border-slate-200 bg-white'}`}
            >
              {p.texto}
            </button>
          );
        })}
      </div>

      {resultado ? (
        <Retroalimentacion
          tipo={resultado}
          titulo={resultado === 'ok' ? '¡Frase correcta!' : 'Casi… revisa el orden'}
          accion={
            resultado === 'ok' ? (
              <div className="flex gap-2">
                <BotonEscuchar texto={actividad.frase} lang={lang} />
                <Boton variante="exito" onClick={() => onComplete({ aciertos: intentos === 1 ? 1 : 0.5, total: 1, detalle: { intentos } })}>
                  Continuar
                </Boton>
              </div>
            ) : (
              <Boton variante="peligro" onClick={() => setResultado(null)}>
                Intentar
              </Boton>
            )
          }
        />
      ) : (
        <Boton className="mt-6 w-full" tamano="lg" disabled={elegidas.length !== palabras.length} onClick={comprobar}>
          Comprobar
        </Boton>
      )}
    </div>
  );
}
