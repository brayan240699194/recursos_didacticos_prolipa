import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { CircleAlert } from 'lucide-react';
import { CurriculoDelCurso, CurriculumProvider, useCurriculum } from './contexto/CurriculumContext.jsx';
import { ProgressProvider, useProgress } from './contexto/ProgressContext.jsx';
import { filtroDeCurso } from '../dominio/cuentas/cuentas.js';
import AppShell from '../ui/layout/AppShell.jsx';
import Cargando from '../ui/componentes/Cargando.jsx';
import GuardiaSalida from '../ui/componentes/GuardiaSalida.jsx';
import ProfileSelect from '../features/profile/ProfileSelect.jsx';
import Home from '../features/home/Home.jsx';

// Carga diferida: en equipos de bajos recursos solo se descarga/parsea lo que se usa.
const Admin = lazy(() => import('../features/admin/Admin.jsx'));
const SubjectPage = lazy(() => import('../features/home/SubjectPage.jsx'));
const Progress = lazy(() => import('../features/home/Progress.jsx'));
const Profile = lazy(() => import('../features/profile/Profile.jsx'));
const LessonPlayer = lazy(() => import('../features/lesson/LessonPlayer.jsx'));
const PracticeActivity = lazy(() => import('../features/lesson/PracticeActivity.jsx'));
const Pareja = lazy(() => import('../features/pareja/Pareja.jsx'));

function Rutas() {
  const { cargando, error } = useCurriculum();
  const { perfil } = useProgress();
  const { pathname } = useLocation();

  if (pathname.startsWith('/admin'))
    return (
      <Suspense fallback={<Cargando />}>
        <Admin />
      </Suspense>
    );

  if (error)
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <CircleAlert className="mx-auto size-12 text-rose-500" />
        <h1 className="mt-4 text-xl font-black">No se pudo cargar el contenido</h1>
        <p className="mt-2 text-suave">
          Revisa que el archivo <code>curriculo-data.json</code> exista y sea válido. Abre la app una vez con internet para guardarla en este equipo.
        </p>
      </div>
    );
  if (cargando) return <Cargando />;
  // Solo se entra con la cuenta Prolipa: un perfil local antiguo (sin cuenta) vuelve al inicio.
  if (!perfil?.cuenta) return <ProfileSelect />;

  return (
    <Suspense fallback={<Cargando />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Home />} />
          <Route path="materia/:materiaId" element={<SubjectPage />} />
          <Route path="progreso" element={<Progress />} />
          <Route path="perfil" element={<Profile />} />
        </Route>
        <Route path="leccion/:leccionId" element={<LessonPlayer />} />
        <Route path="practica/:leccionId/:indice" element={<PracticeActivity />} />
        <Route path="pareja" element={<Pareja />} />
        <Route path="pareja/:codigo" element={<Pareja />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

/** El estudiante solo ve las asignaturas que su docente asignó a su curso (si asignó alguna). */
function ContenidoDelCurso({ children }) {
  const { perfil } = useProgress();
  return (
    <CurriculoDelCurso grado={perfil?.grado} materias={filtroDeCurso(perfil)}>
      {children}
    </CurriculoDelCurso>
  );
}

// Modo incrustado en la Plataforma Prolipa (#/embed): solo el juego, sin currículo ni login.
const Embebido = lazy(() => import('../features/plataforma/Embebido.jsx'));
const esEmbebido = () => window.location.hash.startsWith('#/embed');

export default function App() {
  if (esEmbebido())
    return (
      <ProgressProvider>
        <Suspense fallback={<Cargando />}>
          <Embebido />
        </Suspense>
      </ProgressProvider>
    );
  return (
    // HashRouter: funciona en cualquier hosting estático, subcarpeta o servidor escolar sin configurar rutas.
    <HashRouter>
      <CurriculumProvider>
        <ProgressProvider>
          <ContenidoDelCurso>
            <Rutas />
            <GuardiaSalida />
          </ContenidoDelCurso>
        </ProgressProvider>
      </CurriculumProvider>
    </HashRouter>
  );
}
