import { useRef, useState } from 'react';
import Boton from '../../components/ui/Boton.jsx';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { Preguntas } from '../lesson/activities/MultipleChoice.jsx';

// Comprensión auditiva: reproduce un diálogo (audio grabado opcional o voces sintetizadas
// con distinto tono por personaje) y luego hace preguntas.
const BASE = import.meta.env.BASE_URL;

export default function ListeningQuiz({ actividad, onComplete }) {
  const lang = actividad.idioma || 'en-US';
  const { hablar, cancelar, soportado } = useSpeechSynthesis();
  const [linea, setLinea] = useState(-1);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [veces, setVeces] = useState(0);
  const [mostrarTexto, setMostrarTexto] = useState(false);
  const [fase, setFase] = useState('escuchar');
  const detenerRef = useRef(false);
  const audioRef = useRef(null);

  const reproducir = async (lento = false) => {
    if (actividad.audio) {
      audioRef.current.playbackRate = lento ? 0.75 : 1;
      audioRef.current.currentTime = 0;
      audioRef.current.play();
      return;
    }
    detenerRef.current = false;
    setReproduciendo(true);
    for (let k = 0; k < actividad.dialogo.length; k++) {
      if (detenerRef.current) break;
      setLinea(k);
      const l = actividad.dialogo[k];
      await hablar(l.texto, { lang, voz: l.voz, lento });
      await new Promise((r) => setTimeout(r, 350));
    }
    setLinea(-1);
    setReproduciendo(false);
    setVeces((v) => v + 1);
  };

  const detener = () => {
    detenerRef.current = true;
    cancelar();
    setReproduciendo(false);
    setLinea(-1);
  };

  if (fase === 'preguntas')
    return (
      <div className="tarjeta">
        <Encabezado tipo="🎧 Comprensión auditiva" titulo={actividad.titulo} />
        <div className="mb-4 flex justify-end">
          <Boton variante="secundario" tamano="sm" onClick={() => reproducir()} disabled={reproduciendo}>
            🔁 Escuchar otra vez
          </Boton>
        </div>
        <Preguntas preguntas={actividad.preguntas} onFin={onComplete} />
      </div>
    );

  return (
    <div className="tarjeta">
      <Encabezado tipo="🎧 Comprensión auditiva" titulo={actividad.titulo} instruccion="Escucha con atención el diálogo. Después responderás preguntas." />

      {actividad.audio && (
        <audio
          ref={audioRef}
          src={`${BASE}${actividad.audio.replace(/^\//, '')}`}
          onEnded={() => setVeces((v) => v + 1)}
          controls
          className="mb-4 w-full"
          preload="auto"
        />
      )}

      {actividad.dialogo && (
        <ul className="space-y-3" lang={lang}>
          {actividad.dialogo.map((l, k) => {
            const derecha = k % 2 === 1;
            return (
              <li key={k} className={`flex items-end gap-2 ${derecha ? 'flex-row-reverse' : ''}`}>
                <span className={`flex size-12 shrink-0 items-center justify-center rounded-full text-3xl ${linea === k ? 'scale-110 bg-yellow-200' : 'bg-slate-100'}`} aria-hidden="true">
                  {l.avatar || '🙂'}
                </span>
                <div className={`max-w-[80%] rounded-3xl px-4 py-3 ${linea === k ? 'bg-yellow-100 ring-2 ring-yellow-300' : 'bg-slate-100'}`}>
                  <p className="text-xs font-bold text-slate-500">{l.personaje}</p>
                  <p className={`text-lg ${mostrarTexto ? '' : 'select-none blur-sm'}`} aria-hidden={!mostrarTexto}>
                    {l.texto}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {!actividad.audio && (
          <>
            <Boton tamano="lg" onClick={reproduciendo ? detener : () => reproducir()} disabled={!soportado}>
              {reproduciendo ? '⏹️ Detener' : veces ? '🔁 Escuchar otra vez' : '▶️ Escuchar diálogo'}
            </Boton>
            <Boton variante="secundario" tamano="lg" onClick={() => reproducir(true)} disabled={reproduciendo || !soportado}>
              🐢 Lento
            </Boton>
          </>
        )}
        {actividad.dialogo && (
          <Boton variante="fantasma" onClick={() => setMostrarTexto((m) => !m)} disabled={!veces && soportado}>
            {mostrarTexto ? '🙈 Ocultar texto' : '👀 Ver texto'}
          </Boton>
        )}
      </div>
      {!soportado && !actividad.audio && (
        <p className="mt-3 text-center text-sm text-amber-700">Este navegador no tiene voces. Lee el texto del diálogo.</p>
      )}

      <Boton
        className="mt-6 w-full"
        variante="exito"
        tamano="lg"
        disabled={(!veces && soportado) || reproduciendo}
        onClick={() => {
          detener();
          setFase('preguntas');
        }}
      >
        Responder preguntas →
      </Boton>
    </div>
  );
}
