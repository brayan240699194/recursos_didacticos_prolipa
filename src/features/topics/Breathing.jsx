import { useEffect, useMemo, useRef, useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';

// Inteligencia emocional: respiración guiada (técnica de autorregulación para calmarse).
// { tipo: "respiracion", titulo, instruccion, ciclos: 3, inhalar: 4, sostener: 2, exhalar: 5,
//   antes?: { pregunta, opciones }   (termómetro emocional opcional) }
export default function Breathing({ actividad, onComplete }) {
  const ciclos = actividad.ciclos ?? 3;
  const fases = useMemo(
    () =>
      [
        { id: 'inhalar', texto: 'Inhala', seg: actividad.inhalar ?? 4, escala: 1, color: 'bg-sky-300' },
        { id: 'sostener', texto: 'Sostén', seg: actividad.sostener ?? 2, escala: 1, color: 'bg-violet-300' },
        { id: 'exhalar', texto: 'Exhala', seg: actividad.exhalar ?? 5, escala: 0.45, color: 'bg-emerald-300' },
      ].filter((f) => f.seg > 0),
    [actividad.inhalar, actividad.sostener, actividad.exhalar],
  );

  const [emocionAntes, setEmocionAntes] = useState(null);
  const [emocionDespues, setEmocionDespues] = useState(null);
  const [activo, setActivo] = useState(false);
  const [ciclo, setCiclo] = useState(0);
  const [fase, setFase] = useState(0);
  const [restante, setRestante] = useState(fases[0].seg);
  const [terminado, setTerminado] = useState(false);
  const { hablar } = useSpeechSynthesis();
  const timer = useRef(null);
  const termometro = actividad.termometro || ['😡', '😟', '😐', '🙂', '😌'];

  useEffect(() => {
    if (!activo) return undefined;
    timer.current = setTimeout(() => {
      if (restante > 1) return setRestante(restante - 1);
      const sig = fase + 1;
      if (sig < fases.length) {
        setFase(sig);
        setRestante(fases[sig].seg);
        hablar(fases[sig].texto);
      } else if (ciclo + 1 < ciclos) {
        setCiclo(ciclo + 1);
        setFase(0);
        setRestante(fases[0].seg);
        hablar(fases[0].texto);
      } else {
        setActivo(false);
        setTerminado(true);
        hablar('Muy bien. ¿Cómo te sientes ahora?');
      }
    }, 1000);
    return () => clearTimeout(timer.current);
  }, [activo, restante, fase, ciclo, ciclos, fases, hablar]);

  const f = fases[fase];
  const empezar = () => {
    setCiclo(0);
    setFase(0);
    setRestante(fases[0].seg);
    setTerminado(false);
    setActivo(true);
    hablar(fases[0].texto);
  };

  return (
    <div className="tarjeta text-center">
      <Encabezado tipo="🌬️ Inteligencia emocional" titulo={actividad.titulo} instruccion={actividad.instruccion} />

      {!activo && !terminado && (
        <div className="mb-4">
          <p className="mb-2 font-semibold">¿Cómo te sientes ahora?</p>
          <div className="flex justify-center gap-2">
            {termometro.map((e, k) => (
              <button key={k} type="button" onClick={() => setEmocionAntes(k)} aria-pressed={emocionAntes === k} className={`rounded-2xl p-2 text-4xl ${emocionAntes === k ? 'bg-marca-100 ring-2 ring-marca-400' : ''}`}>
                {e}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="relative mx-auto my-6 flex size-64 items-center justify-center" aria-live="polite">
        <div
          className={`absolute inset-0 rounded-full ${activo ? f.color : 'bg-sky-100'} opacity-70`}
          style={{
            transform: `scale(${activo ? f.escala : 0.6})`,
            transition: `transform ${activo ? f.seg : 0.4}s ease-in-out, background-color .5s`,
          }}
        />
        <div className="relative">
          {activo ? (
            <>
              <p className="text-3xl font-extrabold">{f.texto}</p>
              <p className="text-5xl font-extrabold">{restante}</p>
              <p className="text-sm font-semibold text-slate-600">
                Ciclo {ciclo + 1} de {ciclos}
              </p>
            </>
          ) : (
            <span className="text-6xl" aria-hidden="true">{terminado ? '😌' : '🎈'}</span>
          )}
        </div>
      </div>

      {!activo && !terminado && (
        <Boton tamano="lg" onClick={empezar}>
          ▶️ Empezar a respirar
        </Boton>
      )}

      {terminado && (
        <div className="animate-entrar">
          <p className="mb-2 font-semibold">¿Y ahora cómo te sientes?</p>
          <div className="mb-4 flex justify-center gap-2">
            {termometro.map((e, k) => (
              <button key={k} type="button" onClick={() => setEmocionDespues(k)} aria-pressed={emocionDespues === k} className={`rounded-2xl p-2 text-4xl ${emocionDespues === k ? 'bg-marca-100 ring-2 ring-marca-400' : ''}`}>
                {e}
              </button>
            ))}
          </div>
          {actividad.mensajeFinal && <p className="mb-4 text-slate-600">{actividad.mensajeFinal}</p>}
          <div className="flex flex-wrap justify-center gap-2">
            <Boton variante="secundario" onClick={empezar}>
              🔁 Otra vez
            </Boton>
            <Boton variante="exito" onClick={() => onComplete({ aciertos: 1, total: 1, detalle: { emocionAntes, emocionDespues } })}>
              Continuar
            </Boton>
          </div>
        </div>
      )}
    </div>
  );
}
