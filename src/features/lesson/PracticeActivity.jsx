import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CircleCheck, RotateCcw } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { puntajeMaxDe, puntajeObtenido } from '../../dominio/progreso/puntaje.js';
import Boton from '../../ui/componentes/Boton.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { Distintivo, IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import ActivityRenderer, { esJuego } from './ActivityRenderer.jsx';
import { useReporteIntento } from './useReporteIntento.js';

// Práctica libre de un solo recurso (desde la pestaña "Recursos" de una asignatura). Da 5 XP.
const XP_PRACTICA = 5;

const puntosDe = (res, actividad) => String(puntajeObtenido(res, puntajeMaxDe(actividad))).replace('.', ',');

// La clave por ruta reinicia el estado al pasar de un recurso a otro del mismo tipo.
export default function PracticeActivity() {
  const { leccionId, indice } = useParams();
  return <Practica key={`${leccionId}/${indice}`} leccionId={leccionId} indice={indice} />;
}

function Practica({ leccionId, indice }) {
  const navigate = useNavigate();
  const { getLeccion, getMateria } = useCurriculum();
  const { ganarXp, registrarIntento } = useProgress();
  const [hecho, setHecho] = useState(null);
  const [intento, setIntento] = useState(0);
  const reportar = useReporteIntento(intento);

  const info = getLeccion(leccionId);
  const actividad = info?.leccion.actividades[Number(indice)];
  if (!actividad) return <Navigate to="/" replace />;
  const materia = getMateria(info.leccion.modulo);
  const volver = () => navigate(`/materia/${materia.id}?vista=recursos`);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-borde bg-white/95 backdrop-blur">
        <div className="cab-juego flex h-16 w-full items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button type="button" onClick={volver} className="rounded-xl p-2 text-suave hover:bg-slate-100" aria-label="Volver a recursos">
            <ArrowLeft className="size-6" />
          </button>
          <Distintivo className="size-8" />
          <span className="flex size-8 items-center justify-center rounded-lg" style={{ background: tinte(materia.color), color: materia.color }}>
            <IconoMateria materia={materia} className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="etiqueta">Modo práctica · {materia.nombre}</p>
            <p className="truncate font-black">{info.leccion.titulo}</p>
          </div>
        </div>
      </header>

      <main className={`w-full ${!hecho && esJuego(actividad?.tipo) ? 'main-juego h-[calc(100dvh-4rem-1px)] px-2 py-2 sm:px-4 sm:py-3' : 'px-4 py-6 sm:px-6 lg:px-8'}`}>
        {hecho ? (
          <div className="tarjeta mx-auto mt-8 max-w-sm animate-pop text-center shadow-elevada">
            <Confetti activo />
            <CircleCheck className="mx-auto size-16 text-emerald-500" aria-hidden="true" />
            <h1 className="mt-3 text-2xl font-black">¡Práctica completada!</h1>
            <p className="mt-1 font-semibold text-suave">
              {Math.round((hecho.aciertos / (hecho.total || 1)) * 100)} % de aciertos · {puntosDe(hecho, actividad)} de {puntajeMaxDe(actividad)} puntos · +{XP_PRACTICA} XP
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <Boton onClick={volver}>Volver a recursos</Boton>
              <Boton
                variante="fantasma"
                onClick={() => {
                  setHecho(null);
                  setIntento((n) => n + 1);
                }}
              >
                <RotateCcw className="size-4" aria-hidden="true" /> Practicar otra vez
              </Boton>
            </div>
          </div>
        ) : (
          <ActivityRenderer
            key={intento}
            ajustar
            actividad={actividad}
            onComplete={(res) => {
              const armado = reportar({ leccion: info.leccion, actividad, indice: Number(indice), materia, resultado: res, practica: true });
              registrarIntento({ leccionId, actividadIndice: Number(indice), actividadTipo: actividad.tipo, practica: true, ...res, ...(armado ? { puntaje: armado.puntaje, puntajeMax: armado.puntajeMax } : {}) });
              ganarXp(XP_PRACTICA);
              setHecho(res);
            }}
          />
        )}
      </main>
    </div>
  );
}
