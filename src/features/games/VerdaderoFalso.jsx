import { Suspense, lazy, useEffect, useState } from 'react';
import { Camera, Hand, ThumbsUp } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import { precargarCara } from '../camara/useCara.js';
import { enModoEvaluacion, publicarAyuda } from '../../dominio/comun/modoEvaluacion.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// «Verdadero o falso»: une «Deslizar» y «Sí o no con la cabeza». El estudiante ELIGE EL MANDO al empezar: deslizar o tocar la tarjeta,
// o responder con la cabeza (asiente = verdadero, niega = falso) frente a la cámara. «Cambiar modo» vuelve a esta pantalla.
// El id antiguo `camara-sino` abre este mismo componente y solo sugiere la cabeza.
// { tipo: "desliza", titulo, instruccion?, mando?: "deslizar" | "cabeza" (sugerido), afirmaciones: [{ texto, verdadero, explicacion? }] }

const Deslizar = lazy(() => import('./Swipe.jsx'));
const Cabeza = lazy(() => import('../camara/SiNoCabeza.jsx').then((m) => ({ default: m.JuegoSiNo })));

const COLOR = '#0f766e';
const hayCamara = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
export const MANDO_DE_TIPO = { 'camara-sino': 'cabeza' };

function ElegirMando({ actividad, sugerido, onElegir }) {
  const evaluando = enModoEvaluacion();
  const camara = hayCamara();
  const maxVidas = vidasJuego(actividad, 3);
  const instruccion = actividad.instruccion || 'Lee cada frase y decide si es verdadera o falsa. Elige cómo responder.';
  const reglas = [`${(actividad.afirmaciones || []).length} frases`, `${maxVidas} vidas`];

  useEffect(() => {
    if (!camara) return undefined;
    const pedir = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
    const cancelar = window.cancelIdleCallback || clearTimeout;
    const id = pedir(() => precargarCara());
    return () => cancelar(id);
  }, [camara]);

  const claveReglas = JSON.stringify(reglas);
  useEffect(() => {
    if (enModoEvaluacion()) publicarAyuda({ titulo: actividad?.titulo, instruccion, reglas: JSON.parse(claveReglas) });
  }, [actividad?.titulo, instruccion, claveReglas]);

  const opciones = [
    { id: 'deslizar', Icono: Hand, titulo: 'Deslizando o tocando', detalle: 'Arrastra la tarjeta, toca los botones o usa ← →', ok: true, aviso: '' },
    { id: 'cabeza', Icono: Camera, titulo: 'Con la cabeza', detalle: 'Asiente si es verdad, niega si es falso', ok: camara, aviso: 'No hay cámara disponible (se necesita HTTPS o localhost).' },
  ];
  const principal = opciones.find((o) => o.id === sugerido && o.ok)?.id || (evaluando ? null : 'deslizar');

  return (
    <div className="tarjeta intro-camara text-center">
      <div className="ic-izq">
        <span className="mx-auto flex size-20 items-center justify-center rounded-3xl text-white shadow-lg" style={{ background: COLOR }}>
          <ThumbsUp className="size-10" aria-hidden="true" />
        </span>
        {evaluando ? (
          <h2 className="mt-4 text-2xl font-black">¿Cómo quieres responder?</h2>
        ) : (
          <>
            <p className="etiqueta mt-4">Verdadero o falso</p>
            <h2 className="mt-1 text-3xl font-black">{actividad.titulo || '¿Verdadero o falso?'}</h2>
            <div className="mx-auto mt-3 flex max-w-md items-center justify-center gap-2">
              <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
              <p className="text-lg font-bold text-suave">{instruccion}</p>
            </div>
            <ul className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
              {reglas.map((r) => (
                <li key={r} className="chip bg-slate-100 text-suave">{r}</li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="ic-der">
        <p className="mx-auto mt-5 max-w-md text-base font-black">Elige cómo responder</p>
        <div className="mx-auto mt-3 grid max-w-md gap-3">
          {opciones.map(({ id, Icono, titulo, detalle, ok, aviso }) => (
            <div key={id}>
              <Boton tamano="lg" variante={id === principal ? 'primario' : 'secundario'} onClick={() => { sonar('correcto'); onElegir(id); }} disabled={!ok} autoFocus={id === principal} className="w-full">
                <Icono className="size-5" aria-hidden="true" /> {titulo}
              </Boton>
              <p className="mt-1 text-sm font-semibold text-suave">{ok ? detalle : aviso}</p>
            </div>
          ))}
        </div>
        {!evaluando && camara && <p className="mx-auto mt-4 max-w-md text-sm font-semibold text-suave">La cámara se usa solo en tu dispositivo: no se guarda ni se envía nada.</p>}
      </div>
    </div>
  );
}

export default function VerdaderoFalso({ actividad, onComplete }) {
  const [mando, setMando] = useState(null); // null (eligiendo) | 'deslizar' | 'cabeza'
  const [partida, setPartida] = useState(0);
  const sugerido = MANDO_DE_TIPO[actividad.tipo] || actividad.mando;
  if (!mando) return <ElegirMando actividad={actividad} sugerido={sugerido} onElegir={setMando} />;
  const volver = () => setMando(null);
  return (
    <Suspense fallback={null}>
      {mando === 'cabeza' ? (
        <Cabeza key={`c-${partida}`} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} camara volver={volver} pasarATocar={() => setMando('deslizar')} />
      ) : (
        <Deslizar key={`d-${partida}`} actividad={actividad} onComplete={onComplete} volver={volver} />
      )}
    </Suspense>
  );
}
