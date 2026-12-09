// Bloque «Cuenta Prolipa» del perfil: usuario, estado de la nube, «Vuelve a entrar» y cerrar sesión.
import { useState } from 'react';
import { Cloud, CloudOff, KeyRound, LoaderCircle, LogOut, RefreshCw, TriangleAlert } from 'lucide-react';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import EntrarCuenta from './EntrarCuenta.jsx';

const ESTADOS = {
  nube: { Icono: Cloud, texto: 'Guardado en la nube', clase: 'bg-emerald-50 text-emerald-800' },
  subiendo: { Icono: LoaderCircle, texto: 'Guardando en la nube…', clase: 'bg-sky-50 text-sky-800', girar: true },
  pendiente: { Icono: RefreshCw, texto: 'Pendiente de guardar', clase: 'bg-amber-50 text-amber-800' },
  sinConexion: { Icono: CloudOff, texto: 'Sin conexión: se guardará al volver internet', clase: 'bg-slate-100 text-slate-700' },
  vencida: { Icono: TriangleAlert, texto: 'Tu sesión terminó. Vuelve a entrar.', clase: 'bg-rose-50 text-rose-700' },
  sinSesion: { Icono: KeyRound, texto: 'Sesión cerrada. Vuelve a entrar para guardar en la nube.', clase: 'bg-slate-100 text-slate-700' },
};

/** true si hay que volver a entrar con la cuenta. */
export const necesitaEntrar = (sync) => sync === 'vencida' || sync === 'sinSesion';

export default function CuentaNube() {
  const { perfil, sync, sincronizar, cerrarSesionCuenta } = useProgress();
  const [entrando, setEntrando] = useState(false);
  if (!perfil?.cuenta) return null;
  const estado = ESTADOS[sync] || ESTADOS.pendiente;
  const { Icono } = estado;

  return (
    <div className="rounded-2xl border border-borde p-3">
      <p className="text-sm font-semibold text-suave">
        Cuenta Prolipa: <strong className="font-black text-tinta">{perfil.cuenta.usuario}</strong>
      </p>
      <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${estado.clase}`} role="status">
        <Icono className={`size-4 shrink-0 ${estado.girar ? 'animate-spin' : ''}`} aria-hidden="true" /> {estado.texto}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {necesitaEntrar(sync) ? (
          <Boton tamano="sm" onClick={() => setEntrando(true)}>
            <KeyRound className="size-4" aria-hidden="true" /> Vuelve a entrar
          </Boton>
        ) : (
          <>
            {(sync === 'pendiente' || sync === 'sinConexion') && (
              <Boton variante="secundario" tamano="sm" onClick={() => sincronizar(true)}>
                <RefreshCw className="size-4" aria-hidden="true" /> Guardar ahora
              </Boton>
            )}
            <Boton variante="fantasma" tamano="sm" onClick={cerrarSesionCuenta}>
              <LogOut className="size-4" aria-hidden="true" /> Cerrar sesión de la cuenta
            </Boton>
          </>
        )}
      </div>

      <Modal abierto={entrando} onCerrar={() => setEntrando(false)} titulo="Entrar con mi cuenta Prolipa">
        {entrando && <EntrarCuenta usuarioInicial={perfil.cuenta.usuario} onListo={() => setEntrando(false)} onCancelar={() => setEntrando(false)} />}
      </Modal>
    </div>
  );
}
