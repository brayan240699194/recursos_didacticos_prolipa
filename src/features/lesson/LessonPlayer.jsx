import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { estrellasDesdePuntaje } from '../../dominio/progreso/gamificacion.js';
import { BarraProgreso, Modal } from '../../ui/componentes/Comunes.jsx';
import { IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import ActivityRenderer, { esJuego } from './ActivityRenderer.jsx';
import LessonComplete from './LessonComplete.jsx';

// La clave por lección obliga a React a reiniciar todo el estado al cambiar de lección.
export default function LessonPlayer() {
  const { leccionId } = useParams();
  return <Reproductor key={leccionId} leccionId={leccionId} />;
}

function Reproductor({ leccionId }) {
  const navigate = useNavigate();
  const { getLeccion, estaDesbloqueada, insignias, modulosPorLeccion, getMateria } = useCurriculum();
  const { progreso, completarLeccion, registrarIntento } = useProgress();
  const [indice, setIndice] = useState(0);
  const [resultados, setResultados] = useState([]);
  const [final, setFinal] = useState(null);
  const [confirmarSalida, setConfirmarSalida] = useState(false);

  const info = getLeccion(leccionId);
  if (!info || (!final && !estaDesbloqueada(leccionId, progreso.lecciones))) return <Navigate to="/" replace />;
  const { leccion } = info;
  const actividades = leccion.actividades;
  const materia = getMateria(leccion.modulo);
  const volver = () => navigate(`/materia/${leccion.modulo}`);

  const alCompletar = (res) => {
    const actividad = actividades[indice];
    registrarIntento({ leccionId, actividadIndice: indice, actividadTipo: actividad.tipo, ...res });
    const nuevos = [...resultados, res];
    setResultados(nuevos);
    if (indice + 1 < actividades.length) {
      setIndice(indice + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // Puntaje = promedio del porcentaje de aciertos de cada actividad
    const ratio = nuevos.reduce((s, r) => s + (r.total ? r.aciertos / r.total : 1), 0) / nuevos.length;
    const estrellas = estrellasDesdePuntaje(ratio);
    const recompensa = completarLeccion(leccion, estrellas, insignias, modulosPorLeccion);
    setFinal({ estrellas, ratio, ...recompensa });
  };

  if (final)
    return (
      <LessonComplete
        leccion={leccion}
        resultado={final}
        onContinuar={volver}
        onRepetir={() => {
          setFinal(null);
          setIndice(0);
          setResultados([]);
        }}
      />
    );

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-borde bg-white/95 backdrop-blur">
        <div className="flex h-16 w-full items-center gap-4 px-4 sm:px-6 lg:px-8">
          <button type="button" onClick={() => setConfirmarSalida(true)} className="rounded-xl p-2 text-suave hover:bg-slate-100" aria-label="Salir de la lección">
            <X className="size-6" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 font-extrabold">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md" style={{ background: tinte(materia.color), color: materia.color }}>
                  <IconoMateria materia={materia} className="size-3.5" />
                </span>
                <span className="truncate">{leccion.titulo}</span>
              </span>
              <span className="shrink-0 font-bold text-suave">
                {indice + 1} / {actividades.length}
              </span>
            </div>
            <BarraProgreso valor={(indice + 0.15) / actividades.length} color={materia.color} etiqueta="Avance de la lección" />
          </div>
        </div>
      </header>

      <main className={`w-full ${esJuego(actividades[indice]?.tipo) ? 'px-2 py-3 sm:px-4 sm:py-5' : 'px-4 py-6 sm:px-6 lg:px-8'}`}>
        <div key={indice} className="animate-entrar">
          <ActivityRenderer actividad={actividades[indice]} onComplete={alCompletar} />
        </div>
      </main>

      <Modal abierto={confirmarSalida} onCerrar={() => setConfirmarSalida(false)} titulo="¿Salir de la lección?">
        <p className="font-semibold text-suave">Si sales ahora, perderás el avance de esta lección.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Boton variante="secundario" onClick={() => setConfirmarSalida(false)}>
            Seguir aquí
          </Boton>
          <Boton variante="peligro" onClick={volver}>
            Salir
          </Boton>
        </div>
      </Modal>
    </div>
  );
}
