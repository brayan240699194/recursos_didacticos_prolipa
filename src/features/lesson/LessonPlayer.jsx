import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { local } from '../../aplicacion/almacenamiento.js';
import { estrellasDesdePuntaje } from '../../dominio/progreso/gamificacion.js';
import { BarraProgreso, Modal } from '../../ui/componentes/Comunes.jsx';
import { Distintivo, IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import ActivityRenderer, { esJuego } from './ActivityRenderer.jsx';
import LessonComplete from './LessonComplete.jsx';
import { useReporteIntento } from './useReporteIntento.js';

// La clave por lección obliga a React a reiniciar todo el estado al cambiar de lección.
export default function LessonPlayer() {
  const { leccionId } = useParams();
  return <Reproductor key={leccionId} leccionId={leccionId} />;
}

function Reproductor({ leccionId }) {
  const navigate = useNavigate();
  const { getLeccion, estaDesbloqueada, insignias, modulosPorLeccion, getMateria } = useCurriculum();
  const { perfil, progreso, completarLeccion, registrarIntento } = useProgress();
  // Avance guardado en este dispositivo: si el estudiante sale a mitad de la lección, retoma donde quedó.
  const claveAvance = `avance:${perfil.id}:${leccionId}`;
  const [guardado] = useState(() => {
    const a = local.get(claveAvance, null);
    return a && Number.isInteger(a.indice) && a.indice > 0 && Array.isArray(a.resultados) && a.resultados.length === a.indice ? a : null;
  });
  const [indice, setIndice] = useState(guardado?.indice ?? 0);
  const [resultados, setResultados] = useState(guardado?.resultados ?? []);
  const [retomado, setRetomado] = useState(Boolean(guardado));
  const [final, setFinal] = useState(null);
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  // Reloj de la actividad (hora de inicio y fin para el reporte del docente): arranca al cambiar de actividad o al repetir.
  const reportar = useReporteIntento(`${indice}-${final ? 'fin' : 'juego'}`);

  // El aviso de «retomar» flota sobre el juego y se oculta solo (así no cambia el alto de la pantalla).
  useEffect(() => {
    if (!retomado) return undefined;
    const t = setTimeout(() => setRetomado(false), 6000);
    return () => clearTimeout(t);
  }, [retomado]);

  const info = getLeccion(leccionId);
  if (!info || (!final && !estaDesbloqueada(leccionId, progreso.lecciones))) return <Navigate to="/" replace />;
  const { leccion } = info;
  const actividades = leccion.actividades;
  const materia = getMateria(leccion.modulo);
  const volver = () => navigate(`/materia/${leccion.modulo}`);
  const reiniciar = () => {
    local.remove(claveAvance);
    setIndice(0);
    setResultados([]);
    setRetomado(false);
  };
  // Sin actividades terminadas no hay nada que perder: se sale directo.
  const salir = () => (indice === 0 ? volver() : setConfirmarSalida(true));

  const alCompletar = (res) => {
    const actividad = actividades[indice];
    const intento = reportar({ leccion, actividad, indice, materia, resultado: res });
    registrarIntento({ leccionId, actividadIndice: indice, actividadTipo: actividad.tipo, ...res, ...(intento ? { puntaje: intento.puntaje, puntajeMax: intento.puntajeMax } : {}) });
    const nuevos = [...resultados, res];
    setResultados(nuevos);
    if (indice + 1 < actividades.length) {
      setIndice(indice + 1);
      setRetomado(false);
      local.set(claveAvance, { indice: indice + 1, resultados: nuevos });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // Puntaje = promedio del porcentaje de aciertos de cada actividad
    const ratio = nuevos.reduce((s, r) => s + (r.total ? r.aciertos / r.total : 1), 0) / nuevos.length;
    const estrellas = estrellasDesdePuntaje(ratio);
    local.remove(claveAvance);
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
          setRetomado(false);
        }}
      />
    );

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-borde bg-white/95 backdrop-blur">
        <div className="cab-juego flex h-16 w-full items-center gap-4 px-4 sm:px-6 lg:px-8">
          <button type="button" onClick={salir} className="rounded-xl p-2 text-suave hover:bg-slate-100" aria-label="Salir de la lección">
            <X className="size-6" />
          </button>
          <Distintivo className="size-8" />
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

      <main className={`w-full ${esJuego(actividades[indice]?.tipo) ? 'main-juego h-[calc(100dvh-4rem-1px)] px-2 py-2 sm:px-4 sm:py-3' : 'px-4 py-6 sm:px-6 lg:px-8'}`}>
        {retomado && (
          <p role="status" className="fixed inset-x-3 top-[4.5rem] z-30 mx-auto flex max-w-md flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-marca-300 bg-marca-50 px-3 py-2 text-center text-sm font-bold text-tinta shadow-elevada">
            Seguimos donde te quedaste (actividad {indice + 1} de {actividades.length}).
            <button type="button" className="underline" onClick={reiniciar}>
              Empezar de nuevo
            </button>
          </p>
        )}
        <div key={indice} className={`animate-entrar ${esJuego(actividades[indice]?.tipo) ? 'h-full' : ''}`}>
          <ActivityRenderer actividad={actividades[indice]} onComplete={alCompletar} ajustar />
        </div>
      </main>

      <Modal abierto={confirmarSalida} onCerrar={() => setConfirmarSalida(false)} titulo="¿Salir de la lección?">
        <p className="font-semibold text-suave">Tu avance se guarda: al volver seguirás en la actividad {indice + 1}. Lo ya terminado no se pierde.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Boton variante="secundario" onClick={() => setConfirmarSalida(false)}>
            Seguir aquí
          </Boton>
          <Boton variante="secundario" onClick={volver}>
            Salir
          </Boton>
        </div>
      </Modal>
    </div>
  );
}
