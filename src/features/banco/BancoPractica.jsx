// Práctica con «Preguntas de tus libros Prolipa»: 10 preguntas del banco de la base de datos para
// la asignatura y el grado del perfil. Necesita conexión; si falla, muestra un aviso con «Reintentar».
import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CircleCheck, CloudOff, LoaderCircle, RotateCcw } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { practicaDelBanco } from '../../aplicacion/cuentas.js';
import Boton from '../../ui/componentes/Boton.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { IconoMateria, tinte } from '../../ui/componentes/Iconos.jsx';
import ActivityRenderer from '../lesson/ActivityRenderer.jsx';

const XP_PRACTICA = 5;
const CANTIDAD = 10;

export default function BancoPractica() {
  const { materiaId } = useParams();
  const navigate = useNavigate();
  const { getMateria, materias } = useCurriculum();
  const { perfil, ganarXp, registrarIntento } = useProgress();
  const materia = materias.some((m) => m.id === materiaId) ? getMateria(materiaId) : null;
  const [estado, setEstado] = useState({ fase: 'cargando' }); // cargando | error | juego | fin
  const [partida, setPartida] = useState(0);

  const idMateria = materia?.id;
  const nombreMateria = materia?.nombre;
  const cargar = useCallback(() => {
    if (!idMateria) return;
    let vigente = true;
    setEstado({ fase: 'cargando' });
    practicaDelBanco({ grado: perfil.grado, materia: idMateria, nombreMateria, cantidad: CANTIDAD })
      .then((actividad) => vigente && setEstado({ fase: 'juego', actividad }))
      .catch((e) => vigente && setEstado({ fase: 'error', mensaje: e.message }));
    return () => {
      vigente = false;
    };
  }, [idMateria, nombreMateria, perfil.grado]);

  useEffect(() => cargar(), [cargar, partida]);

  if (!materia) return <Navigate to="/" replace />;
  const volver = () => navigate(`/materia/${materia.id}?vista=recursos`);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-borde bg-white/95 backdrop-blur">
        <div className="flex h-16 w-full items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button type="button" onClick={volver} className="rounded-xl p-2 text-suave hover:bg-slate-100" aria-label="Volver a recursos">
            <ArrowLeft className="size-6" />
          </button>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg" style={{ background: tinte(materia.color), color: materia.color }}>
            <IconoMateria materia={materia} className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="etiqueta truncate">Modo práctica · {materia.nombre}</p>
            <p className="truncate font-black">Preguntas de tus libros Prolipa</p>
          </div>
        </div>
      </header>

      <main className="w-full px-4 py-6 sm:px-6 lg:px-8">
        {estado.fase === 'cargando' && (
          <div className="tarjeta mx-auto mt-8 max-w-sm text-center" role="status">
            <LoaderCircle className="mx-auto size-10 animate-spin text-marca-600" aria-hidden="true" />
            <p className="mt-3 font-bold text-suave">Buscando preguntas de tus libros…</p>
          </div>
        )}

        {estado.fase === 'error' && (
          <div className="tarjeta mx-auto mt-8 max-w-sm text-center" role="alert">
            <CloudOff className="mx-auto size-12 text-suave" aria-hidden="true" />
            <h1 className="mt-3 text-xl font-black">No pudimos traer las preguntas</h1>
            <p className="mt-1 font-semibold text-suave">{estado.mensaje} Revisa tu conexión a internet e inténtalo otra vez.</p>
            <div className="mt-5 flex flex-col gap-2">
              <Boton onClick={() => setPartida((n) => n + 1)}>
                <RotateCcw className="size-4" aria-hidden="true" /> Reintentar
              </Boton>
              <Boton variante="fantasma" onClick={volver}>
                Volver a recursos
              </Boton>
            </div>
          </div>
        )}

        {estado.fase === 'juego' && (
          <ActivityRenderer
            key={partida}
            actividad={estado.actividad}
            onComplete={(res) => {
              registrarIntento({ leccionId: `banco:${materia.id}`, actividadIndice: 0, actividadTipo: 'opcion-multiple', practica: true, banco: true, ...res });
              ganarXp(XP_PRACTICA);
              setEstado({ fase: 'fin', res });
            }}
          />
        )}

        {estado.fase === 'fin' && (
          <div className="tarjeta mx-auto mt-8 max-w-sm animate-pop text-center shadow-elevada">
            <Confetti activo />
            <CircleCheck className="mx-auto size-16 text-emerald-500" aria-hidden="true" />
            <h1 className="mt-3 text-2xl font-black">¡Práctica completada!</h1>
            <p className="mt-1 font-semibold text-suave">
              {Math.round((estado.res.aciertos / (estado.res.total || 1)) * 100)} % de aciertos · +{XP_PRACTICA} XP
            </p>
            <div className="mt-6 flex flex-col gap-2">
              <Boton onClick={volver}>Volver a recursos</Boton>
              <Boton variante="fantasma" onClick={() => setPartida((n) => n + 1)}>
                <RotateCcw className="size-4" aria-hidden="true" /> Practicar otra vez
              </Boton>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
