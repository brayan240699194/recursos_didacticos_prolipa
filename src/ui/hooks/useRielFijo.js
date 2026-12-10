// Menú lateral abierto o plegado. Si la persona nunca lo cambió, sigue el ancho de la ventana
// (abierto desde 1280 px); en cuanto lo cambia con el botón, se respeta su elección (`aa:riel-fijo`).
import { useEffect, useState } from 'react';
import { local } from '../../aplicacion/almacenamiento.js';

const CONSULTA = '(min-width: 1280px)';
const esAncha = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(CONSULTA).matches;

/** @returns {[boolean, () => void]} `[fijo, alternar]` */
export default function useRielFijo() {
  const [preferencia, setPreferencia] = useState(() => local.get('riel-fijo', null));
  const [ancha, setAncha] = useState(esAncha);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(CONSULTA);
    const alCambiar = () => setAncha(mq.matches);
    alCambiar();
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);

  const fijo = preferencia ?? ancha;
  const alternar = () => {
    const nuevo = !fijo;
    local.set('riel-fijo', nuevo);
    setPreferencia(nuevo);
  };
  return [fijo, alternar];
}
