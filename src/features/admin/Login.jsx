import { useState } from 'react';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import { entrar } from '../../aplicacion/contenido.js';
import { btn, inp } from './compartido.jsx';

/** Ingreso de administradores (solo con Firebase). */
export default function Login() {
  const [email, setEmail] = useState('');
  const [clave, setClave] = useState('');
  const [err, setErr] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    try {
      await entrar(email, clave);
    } catch {
      setErr('Correo o contraseña incorrectos.');
    }
  };
  return (
    <form onSubmit={enviar} className="mx-auto mt-16 max-w-sm space-y-3 rounded-2xl bg-white p-6 shadow-tarjeta">
      <div className="flex items-center justify-between"><h1 className="text-xl font-black">Administración · Prolipa</h1><BotonTema /></div>
      <input className={inp} type="email" placeholder="Correo" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input className={inp} type="password" placeholder="Contraseña" value={clave} onChange={(e) => setClave(e.target.value)} required />
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <button className={`${btn} w-full justify-center bg-marca-600 text-white`}>Entrar</button>
    </form>
  );
}
