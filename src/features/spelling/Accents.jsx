import { useState } from 'react';
import Boton from '../../components/ui/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../components/ui/Comunes.jsx';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { esVocal, ponerTilde, quitarTildes } from './ortografia.js';

// Colocar la tilde: el niño toca la vocal que lleva tilde (o indica que no lleva).
// { tipo: "tildes", titulo, instruccion, items: [{ palabra: "arbol", correcta: "árbol", regla? }] }
export default function Accents({ actividad, onComplete }) {
  const items = actividad.items;
  const [i, setI] = useState(0);
  const [pos, setPos] = useState(null); // índice de la vocal con tilde, -1 = sin tilde, null = sin elegir
  const [verificado, setVerificado] = useState(false);
  const [aciertos, setAciertos] = useState(0);
  const item = items[i];
  const base = quitarTildes(item.palabra);
  const letras = [...base];
  const propuesta = pos === null ? null : ponerTilde(base, pos);
  const ok = propuesta === item.correcta;

  const comprobar = () => {
    setVerificado(true);
    sonar(ok ? 'correcto' : 'incorrecto');
    if (ok) setAciertos((a) => a + 1);
  };

  const siguiente = () => {
    if (i + 1 < items.length) {
      setI(i + 1);
      setPos(null);
      setVerificado(false);
    } else onComplete({ aciertos, total: items.length });
  };

  return (
    <div className="tarjeta">
      <Encabezado
        tipo={`Tildes · ${i + 1} de ${items.length}`}
        titulo={actividad.titulo}
        instruccion={actividad.instruccion || 'Toca la vocal que lleva tilde. Si la palabra no lleva tilde, elige «No lleva tilde».'}
      />

      <div className="flex flex-col items-center gap-4 rounded-2xl bg-slate-50 px-4 py-8">
        <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label={`Letras de la palabra ${base}`}>
          {letras.map((c, k) => {
            const vocal = esVocal(c);
            const marcada = pos === k;
            const mostrar = marcada ? ponerTilde(c, 0) : c;
            return vocal ? (
              <button
                key={k}
                type="button"
                disabled={verificado}
                onClick={() => {
                  sonar('click');
                  setPos(marcada ? null : k);
                }}
                aria-pressed={marcada}
                aria-label={`Vocal ${c}${marcada ? ' con tilde' : ''}`}
                className={`flex h-16 w-12 items-center justify-center rounded-xl border-2 text-4xl font-black transition sm:h-20 sm:w-14 sm:text-5xl ${
                  marcada ? 'border-marca-500 bg-marca-600 text-white' : 'border-marca-200 bg-white text-marca-700 hover:bg-marca-50'
                }`}
              >
                {mostrar}
              </button>
            ) : (
              <span key={k} className="flex h-16 w-10 items-center justify-center text-4xl font-black text-slate-600 sm:h-20 sm:w-12 sm:text-5xl">
                {c}
              </span>
            );
          })}
        </div>
        <BotonEscuchar texto={item.correcta} etiqueta="Escuchar cómo suena" />
      </div>

      <div className="mt-4 flex justify-center">
        <button
          type="button"
          disabled={verificado}
          onClick={() => setPos(pos === -1 ? null : -1)}
          aria-pressed={pos === -1}
          className={`rounded-xl border-2 px-5 py-2.5 font-extrabold transition ${pos === -1 ? 'border-marca-500 bg-marca-600 text-white' : 'border-borde bg-white text-suave hover:bg-slate-50'}`}
        >
          No lleva tilde
        </button>
      </div>

      {verificado ? (
        <Retroalimentacion
          tipo={ok ? 'ok' : 'error'}
          titulo={ok ? `¡Correcto! «${item.correcta}»` : `Se escribe «${item.correcta}»`}
          accion={
            <Boton variante={ok ? 'exito' : 'primario'} onClick={siguiente} autoFocus>
              Continuar
            </Boton>
          }
        >
          {item.regla}
        </Retroalimentacion>
      ) : (
        <Boton tamano="lg" className="mt-6 w-full" disabled={pos === null} onClick={comprobar}>
          Comprobar
        </Boton>
      )}
    </div>
  );
}
