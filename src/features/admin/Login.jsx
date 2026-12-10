// Ingreso al panel: panel de marca a la izquierda y formulario a la derecha. Dos formas de entrar:
//  - Docente con su cuenta Prolipa (usuario + contraseña de la base): abre «Mis cursos».
//  - Administrador con correo (Firebase): abre el panel completo. Solo si Firebase está configurado.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { Logo } from '../../ui/componentes/Iconos.jsx';
import { entrar, recuperarClave } from '../../aplicacion/contenido.js';
import { entrarPanel } from '../../aplicacion/cuentas.js';

const campo = 'w-full rounded-xl border border-borde bg-white py-3 pr-11 pl-11 text-sm shadow-tarjeta outline-none transition focus:border-marca-400 focus:ring-4 focus:ring-marca-100';
const BOTON_ENTRAR = 'mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#1b1f3b] to-[#0e3a72] px-4 py-3.5 text-sm font-extrabold text-white shadow-elevada transition hover:brightness-110 disabled:opacity-60';

/** Campo de contraseña con el botón para mostrarla u ocultarla. */
function CampoClave({ valor, onCambio }) {
  const [ver, setVer] = useState(false);
  return (
    <label className="relative block">
      <span className="sr-only">Contraseña</span>
      <Lock className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
      <input className={campo} type={ver ? 'text' : 'password'} autoComplete="current-password" placeholder="Contraseña" value={valor} onChange={(e) => onCambio(e.target.value)} required />
      <button type="button" onClick={() => setVer(!ver)} className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-suave hover:text-tinta" aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
        {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </label>
  );
}

/**
 * «Entrar con mi cuenta Prolipa» para docentes. `onListo({ token, usuario })` al entrar.
 * Lo usan la pantalla de ingreso y la sección «Mis cursos» del panel completo.
 */
export function FormularioProlipa({ onListo, compacto = false }) {
  const [usuario, setUsuario] = useState('');
  const [clave, setClave] = useState('');
  const [err, setErr] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e) => {
    e.preventDefault();
    setErr('');
    setEnviando(true);
    try {
      await onListo(await entrarPanel(usuario, clave)); // espera a que se abra el panel
    } catch (error) {
      setErr(error.message || 'No se pudo entrar. Intenta de nuevo.');
      setEnviando(false);
    }
  };
  return (
    <form onSubmit={enviar} className={compacto ? 'max-w-sm' : ''}>
      <div className="space-y-3">
        <label className="relative block">
          <span className="sr-only">Usuario</span>
          <User className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
          <input className={campo} autoComplete="username" autoCapitalize="none" spellCheck="false" placeholder="Usuario" value={usuario} onChange={(e) => setUsuario(e.target.value)} required />
        </label>
        <CampoClave valor={clave} onCambio={setClave} />
      </div>
      {err && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{err}</p>}
      <button disabled={enviando} className={BOTON_ENTRAR}>
        <ArrowRight className="size-4" aria-hidden="true" />
        {enviando ? 'Entrando…' : 'Entrar con mi cuenta Prolipa'}
      </button>
    </form>
  );
}

/** `conCorreo`: muestra también el ingreso de administradores (Firebase). */
export default function Login({ conCorreo = true, onDocente }) {
  const [modo, setModo] = useState('prolipa'); // prolipa | correo
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [err, setErr] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setErr('');
    setAviso('');
    setEnviando(true);
    try {
      await entrar(email.trim(), clave);
    } catch {
      setErr('Correo o contraseña incorrectos.');
      setEnviando(false);
    }
  };
  const olvide = async () => {
    setErr('');
    setAviso('');
    if (!email.trim()) return setErr('Escribe tu correo y vuelve a pulsar «Olvidé mi contraseña».');
    try {
      await recuperarClave(email.trim());
      setAviso(`Si ${email.trim()} tiene una cuenta, te llegará un correo para crear una contraseña nueva.`);
    } catch {
      setErr('No se pudo enviar el correo. Revisa la dirección e inténtalo otra vez.');
    }
  };

  return (
    <div className="grid min-h-dvh bg-fondo lg:grid-cols-[42%_1fr]">
      {/* Panel de marca */}
      <aside className="relative hidden overflow-hidden bg-linear-to-br from-[#1b1f3b] via-[#16264f] to-[#0e3a72] px-10 py-12 text-white lg:flex lg:flex-col lg:items-center lg:justify-center">
        <span className="absolute -top-24 -right-24 size-96 rounded-full bg-white/5" aria-hidden="true" />
        <span className="absolute -bottom-32 -left-20 size-80 rounded-full bg-white/5" aria-hidden="true" />
        <div className="relative max-w-sm text-center">
          <Logo compacto sobreColor />
          <h1 className="mt-6 font-display text-4xl font-black">Prolipa</h1>
          <p className="mt-2 text-sm text-white/70">Recursos didácticos</p>
          <hr className="mx-auto my-8 w-12 border-white/25" />
          <h2 className="text-lg font-extrabold">Crea y administra el contenido</h2>
          <p className="mt-2 text-sm leading-relaxed text-white/70">Lecciones, juegos y actividades para tus estudiantes, de 1.º de Básica a 3.º de Bachillerato. Todo lo que publiques llega a la app al instante.</p>
        </div>
      </aside>

      {/* Formulario */}
      <main className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm">
          <div className="text-center">
            <span className="lg:hidden">
              <Logo compacto />
            </span>
            <h1 className="mt-4 font-display text-2xl font-black sm:text-3xl">Bienvenido</h1>
            <p className="mt-1 text-sm text-suave">{modo === 'correo' && conCorreo ? 'Administradores: ingresa con tu correo y contraseña' : 'Docentes: entra con el usuario y la contraseña de tu cuenta Prolipa'}</p>
          </div>

          {conCorreo && (
            <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-fondo p-1 ring-1 ring-borde" role="tablist" aria-label="Forma de entrar">
              {[['prolipa', 'Soy docente'], ['correo', 'Administrador']].map(([id, texto]) => (
                <button key={id} type="button" role="tab" aria-selected={modo === id} onClick={() => setModo(id)} className={`rounded-lg px-3 py-2 text-sm font-extrabold transition ${modo === id ? 'bg-superficie text-tinta shadow-tarjeta' : 'text-suave hover:text-tinta'}`}>
                  {texto}
                </button>
              ))}
            </div>
          )}

          {modo === 'prolipa' || !conCorreo ? (
            <div className="mt-6">
              <FormularioProlipa onListo={onDocente} />
              <Link to="/" className="mt-3 inline-block text-sm font-semibold text-suave hover:text-tinta">
                ← Volver a la app
              </Link>
            </div>
          ) : (
            <form onSubmit={enviar}>
              <div className="mt-6 space-y-3">
                <label className="relative block">
                  <span className="sr-only">Correo</span>
                  <Mail className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
                  <input className={campo} type="email" autoComplete="username" placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </label>
                <CampoClave valor={clave} onCambio={setClave} />
              </div>

              {err && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{err}</p>}
              {aviso && <p role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">{aviso}</p>}

              <button disabled={enviando} className={BOTON_ENTRAR}>
                <ArrowRight className="size-4" aria-hidden="true" />
                {enviando ? 'Entrando…' : 'Iniciar sesión'}
              </button>
              <div className="mt-3 flex justify-between text-sm">
                <Link to="/" className="font-semibold text-suave hover:text-tinta">
                  ← Volver a la app
                </Link>
                <button type="button" onClick={olvide} className="font-semibold text-marca-600 hover:underline">
                  Olvidé mi contraseña
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
