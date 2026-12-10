// Pantalla de inicio: inicio de sesión único con usuario (o correo) y contraseña. No muestra las
// cuentas que ya entraron en este equipo: cada vez se escribe la contraseña. El progreso guardado en
// el equipo se recupera al volver a entrar con la misma cuenta.
import { BookOpenCheck, Cloud, KeyRound, WifiOff } from 'lucide-react';
import { Logo } from '../../ui/componentes/Iconos.jsx';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import EntrarCuenta from './EntrarCuenta.jsx';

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

export default function ProfileSelect() {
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
            <span className="mx-auto mt-4 grid size-12 place-items-center rounded-2xl bg-marca-50 text-marca-700" aria-hidden="true">
              <KeyRound className="size-6" />
            </span>
            <h1 className="mt-4 font-display text-2xl font-black sm:text-3xl">Entra con tu cuenta Prolipa</h1>
            <p className="mt-1 text-sm text-suave">Estudiantes y docentes: tu usuario Prolipa. Administradores: tu correo.</p>
          </div>
          <div className="mt-8">
            <EntrarCuenta />
          </div>
        </div>
      </main>
    </div>
  );
}
