// Tema claro / nocturno. Preferencia del equipo (no del perfil): se aplica también en la
// pantalla de inicio de sesión. "sistema" sigue la configuración del dispositivo.
import { useEffect, useState } from 'react';

const CLAVE = 'aa:tema';
export const TEMAS = ['claro', 'oscuro', 'sistema'];

export function leerTema() {
  try {
    const t = localStorage.getItem(CLAVE);
    return TEMAS.includes(t) ? t : 'sistema';
  } catch {
    return 'sistema';
  }
}

const sistemaOscuro = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

export function aplicarTema(tema = leerTema()) {
  const oscuro = tema === 'oscuro' || (tema === 'sistema' && sistemaOscuro());
  document.documentElement.classList.toggle('oscuro', oscuro);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#0b1220' : '#0b5ed7');
  return oscuro;
}

/** Hook: { tema, oscuro, cambiarTema(t), alternar() } sincronizado entre componentes. */
export function useTema() {
  const [tema, setTema] = useState(leerTema);
  const [oscuro, setOscuro] = useState(() => document.documentElement.classList.contains('oscuro'));

  useEffect(() => {
    const sync = () => {
      const t = leerTema();
      setTema(t);
      setOscuro(aplicarTema(t));
    };
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    media?.addEventListener?.('change', sync);
    window.addEventListener('aa:tema', sync);
    return () => {
      media?.removeEventListener?.('change', sync);
      window.removeEventListener('aa:tema', sync);
    };
  }, []);

  const cambiarTema = (t) => {
    try {
      localStorage.setItem(CLAVE, t);
    } catch {
      /* sin almacenamiento: se aplica solo en esta sesión */
    }
    aplicarTema(t);
    window.dispatchEvent(new Event('aa:tema'));
  };

  return { tema, oscuro, cambiarTema, alternar: () => cambiarTema(oscuro ? 'claro' : 'oscuro') };
}
