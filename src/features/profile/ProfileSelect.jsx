// Pantalla de inicio: solo se entra con la cuenta Prolipa. Los estudiantes que ya entraron en este
// equipo aparecen en una lista para volver con un toque (computadoras compartidas del laboratorio).
// Mismo estilo que el acceso del docente (Login.jsx): panel de marca sobrio y formulario limpio.
import { useState } from 'react';
import { ArrowRight, BookOpenCheck, Cloud, KeyRound, UserPlus, WifiOff } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { Avatar } from '../../ui/componentes/Comunes.jsx';
import { Logo } from '../../ui/componentes/Iconos.jsx';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import EntrarCuenta, { BOTON_SECUNDARIO } from './EntrarCuenta.jsx';

const VENTAJAS = [
  { Icono: BookOpenCheck, texto: 'Lecciones y juegos de 1.º de Básica a 3.º de Bachillerato.' },
  { Icono: Cloud, texto: 'Tu progreso se guarda en tu cuenta Prolipa y lo ves en cualquier equipo.' },
  { Icono: WifiOff, texto: 'Después de entrar, también funciona sin internet.' },
];

/** Panel de marca (solo en pantallas anchas). */
function PanelMarca() {
  return (
    <aside className="relative hidden overflow-hidden bg-linear-to-br from-[#1b1f3b] via-[#16264f] to-[#0e3a72] px-10 py-12 text-[#ffffff] lg:flex lg:flex-col lg:items-center lg:justify-center">
      <span className="absolute -top-24 -right-24 size-96 rounded-full bg-[#ffffff]/5" aria-hidden="true" />
      <span className="absolute -bottom-32 -left-20 size-80 rounded-full bg-[#ffffff]/5" aria-hidden="true" />
      <div className="relative max-w-sm text-center">
        <Logo compacto sobreColor />
        <h1 className="mt-6 font-display text-4xl font-black">Prolipa</h1>
        <p className="mt-2 text-sm text-[#ffffff]/70">Recursos didácticos</p>
        <hr className="mx-auto my-8 w-12 border-[#ffffff]/25" />
        <h2 className="text-lg font-extrabold">Aprende jugando</h2>
        <ul className="mt-5 space-y-3 text-left text-sm text-[#ffffff]/80">
          {VENTAJAS.map(({ Icono, texto }) => (
            <li key={texto} className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#ffffff]/10" aria-hidden="true">
                <Icono className="size-4" />
              </span>
              <span className="pt-1.5">{texto}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

const TITULOS = {
  lista: ['¿Quién va a aprender hoy?', 'Elige tu perfil o entra con otra cuenta.'],
  cuenta: ['Entra con tu cuenta Prolipa', 'Estudiantes y docentes: tu usuario Prolipa. Administradores: tu correo.'],
};

export default function ProfileSelect() {
  const { perfiles, seleccionarPerfil } = useProgress();
  const { grados } = useCurriculum();
  // Solo los perfiles con cuenta: los perfiles locales antiguos se conservan, pero ya no se usan.
  const conCuenta = perfiles.filter((p) => p.cuenta);
  const [modo, setModo] = useState(conCuenta.length ? 'lista' : 'cuenta'); // lista | cuenta

  return (
    <div className="grid min-h-dvh bg-fondo lg:grid-cols-[42%_1fr]">
      <PanelMarca />

      <main className="relative flex flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div className="absolute top-4 right-4">
          <BotonTema />
        </div>

        <div className="w-full max-w-md">
          <div className="text-center">
            <span className="lg:hidden">
              <Logo compacto />
            </span>
            {modo === 'cuenta' && (
              <span className="mx-auto mt-4 grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-700" aria-hidden="true">
                <KeyRound className="size-6" />
              </span>
            )}
            <h1 className="mt-4 font-display text-2xl font-black sm:text-3xl">{TITULOS[modo][0]}</h1>
            <p className="mt-1 text-sm text-suave">{TITULOS[modo][1]}</p>
          </div>

          {modo === 'cuenta' ? (
            <div className="mt-8">
              <EntrarCuenta onCancelar={conCuenta.length ? () => setModo('lista') : undefined} />
            </div>
          ) : (
            <section className="mt-8" aria-label="Perfiles de este equipo">
              <ul className="divide-y divide-borde overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta">
                {conCuenta.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => seleccionarPerfil(p.id)} className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
                      <Avatar nombre={p.nombre} color={p.avatar} emoji={p.emoji} tamano="size-11 text-base" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-extrabold">{p.nombre}</span>
                        <span className="block truncate text-sm text-suave">
                          {grados.find((g) => g.id === p.grado)?.nombre} · {p.cuenta.usuario}
                        </span>
                      </span>
                      <ArrowRight className="size-4 text-suave transition group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className={`${BOTON_SECUNDARIO} mt-3 w-full`} onClick={() => setModo('cuenta')}>
                <UserPlus className="size-4" aria-hidden="true" /> Entrar con otra cuenta
              </button>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
