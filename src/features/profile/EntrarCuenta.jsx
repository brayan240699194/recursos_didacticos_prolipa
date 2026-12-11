// Inicio de sesión único (usuario + contraseña). Lo usan la pantalla de inicio y el perfil («Vuelve a entrar»).
//   · Correo → administrador con Firebase → panel (#/admin).
//   · Usuario Prolipa de docente o administrador → panel (#/admin).
//   · Usuario Prolipa de estudiante → app. Si la cuenta no trae grado, pide elegirlo antes de continuar.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { entrar as entrarConCorreo, modoFirebase, recuperarClave } from '../../aplicacion/contenido.js';
import { guardarSesionPanel } from '../../aplicacion/cuentas.js';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { etiquetaGrado } from '../home/Home.jsx';

export const BOTON_PRINCIPAL =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#1b1f3b] to-[#0e3a72] px-4 py-3.5 text-sm font-extrabold text-[#ffffff] shadow-elevada transition hover:brightness-110 disabled:opacity-50 disabled:hover:brightness-100';
export const BOTON_SECUNDARIO = 'flex items-center justify-center gap-2 rounded-xl border border-borde bg-superficie px-4 py-3.5 text-sm font-extrabold text-tinta transition hover:bg-slate-50';
const ENTRADA = 'w-full rounded-xl border border-borde bg-superficie px-4 py-3 text-base font-semibold text-tinta transition focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none';

/** Botones de grado agrupados por nivel. */
export function ElegirGrado({ grado, onElegir }) {
  const { grados } = useCurriculum();
  const niveles = [...new Set(grados.map((g) => g.nivel || 'Educación General Básica'))];
  return (
    <div className="space-y-2.5">
      {niveles.map((nivel) => (
        <div key={nivel}>
          {niveles.length > 1 && <p className="mb-1.5 text-xs font-bold text-suave">{nivel}</p>}
          <div className="flex flex-wrap gap-1.5">
            {grados
              .filter((g) => (g.nivel || 'Educación General Básica') === nivel)
              .map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onElegir(g.id)}
                  aria-pressed={grado === g.id}
                  aria-label={g.nombre}
                  title={g.nombre}
                  className={`min-w-12 rounded-lg px-3 py-2 text-sm font-extrabold transition ${
                    grado === g.id ? 'bg-[#16264f] text-[#ffffff] shadow-sm dark:bg-marca-600' : 'bg-superficie text-tinta ring-1 ring-borde hover:ring-marca-400'
                  }`}
                >
                  {etiquetaGrado(g)}
                </button>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * onListo(perfil) se llama al terminar; onCancelar muestra «Volver» (si se da).
 */
export default function EntrarCuenta({ usuarioInicial = '', onListo, onCancelar }) {
  const { entrarConCuenta } = useProgress();
  const navegar = useNavigate();
  const [aviso, setAviso] = useState('');
  const { grados } = useCurriculum();
  const [usuario, setUsuario] = useState(usuarioInicial);
  const [clave, setClave] = useState('');
  const [ver, setVer] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [pendiente, setPendiente] = useState(null); // { nombre, completar } si falta el grado
  const [grado, setGrado] = useState(grados[0]?.id);

  const esCorreo = usuario.includes('@');
  const olvide = async () => {
    setError('');
    setAviso('');
    try {
      await recuperarClave(usuario.trim());
      setAviso(`Si ${usuario.trim()} tiene una cuenta, te llegará un correo para crear una contraseña nueva.`);
    } catch {
      setError('No se pudo enviar el correo. Revisa la dirección e inténtalo otra vez.');
    }
  };

  const enviar = async (e) => {
    e.preventDefault();
    if (cargando) return;
    if (!usuario.trim() || !clave) return setError('Escribe tu usuario y tu contraseña.');
    setCargando(true);
    setError('');
    setAviso('');
    if (esCorreo) {
      try {
        if (!(await modoFirebase())) throw new Error('El ingreso con correo no está disponible en este equipo.');
        await entrarConCorreo(usuario.trim(), clave);
        return navegar('/admin', { replace: true }); // «atrás» no vuelve a la pantalla de inicio de sesión
      } catch (err) {
        setError(err?.code ? 'Correo o contraseña incorrectos.' : err.message || 'No se pudo entrar. Inténtalo de nuevo.');
        return setCargando(false);
      }
    }
    try {
      const r = await entrarConCuenta(usuario, clave, grados.map((g) => g.id));
      if (r.panel) {
        guardarSesionPanel(r.panel);
        return navegar('/admin', { replace: true });
      }
      if (r.faltaGrado) setPendiente(r);
      else onListo?.(r.perfil);
    } catch (err) {
      setError(err.message || 'No se pudo entrar. Inténtalo de nuevo.');
    } finally {
      setCargando(false);
    }
  };

  if (pendiente)
    return (
      <div className="space-y-5">
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">¡Hola, {pendiente.nombre}! Solo falta un paso: elige tu grado.</p>
        <ElegirGrado grado={grado} onElegir={setGrado} />
        <button type="button" className={BOTON_PRINCIPAL} onClick={() => onListo?.(pendiente.completar(grado))}>
          Comenzar <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    );

  return (
    <form className="space-y-4" onSubmit={enviar} noValidate>
      <label className="block">
        <span className="mb-1.5 block text-sm font-extrabold text-tinta">Usuario o correo</span>
        <input
          value={usuario}
          onChange={(e) => setUsuario(e.target.value.slice(0, 120))}
          className={ENTRADA}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Ej.: ana.perez o tu correo"
          autoFocus={!usuarioInicial}
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-extrabold text-tinta">Contraseña</span>
        <span className="relative block">
          <input
            type={ver ? 'text' : 'password'}
            value={clave}
            onChange={(e) => setClave(e.target.value.slice(0, 100))}
            className={`${ENTRADA} pr-24`}
            autoComplete="current-password"
            autoFocus={Boolean(usuarioInicial)}
          />
          <button
            type="button"
            onClick={() => setVer((v) => !v)}
            className="absolute inset-y-1.5 right-1.5 inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-extrabold text-suave hover:bg-slate-100 hover:text-tinta"
            aria-pressed={ver}
          >
            {ver ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            {ver ? 'Ocultar' : 'Mostrar'}
          </button>
        </span>
      </label>

      {aviso && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{aviso}</p>}
      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        {onCancelar && (
          <button type="button" className={BOTON_SECUNDARIO} onClick={onCancelar}>
            Volver
          </button>
        )}
        <button type="submit" className={BOTON_PRINCIPAL} disabled={cargando}>
          {cargando ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          {cargando ? 'Entrando…' : 'Entrar'}
          {!cargando && <ArrowRight className="size-4" aria-hidden="true" />}
        </button>
      </div>
      {esCorreo ? (
        <button type="button" onClick={olvide} className="mx-auto block text-xs font-bold text-marca-600 hover:underline">
          Olvidé mi contraseña
        </button>
      ) : (
        <p className="text-center text-xs font-semibold text-suave">Tu docente o tu colegio te da el usuario y la contraseña.</p>
      )}
    </form>
  );
}
