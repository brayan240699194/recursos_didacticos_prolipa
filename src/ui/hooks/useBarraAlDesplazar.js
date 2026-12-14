import { useEffect } from 'react';
import { progresoBarra } from '../../dominio/comun/desplazamiento.js';

/**
 * Escribe en el elemento las variables CSS `--p` (encogerse a íconos) y `--q` (desaparecer) según el desplazamiento.
 * Va directo al DOM en cada cuadro (sin estado de React): la animación sigue al dedo sin trabarse.
 * `index.css` (`.barra-movil`) las usa solo en celulares y tablets.
 */
export default function useBarraAlDesplazar(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let pendiente = 0;
    const aplicar = () => {
      pendiente = 0;
      const { p, q } = progresoBarra(window.scrollY);
      el.style.setProperty('--p', p.toFixed(3));
      el.style.setProperty('--q', q.toFixed(3));
      el.dataset.oculta = q >= 1 ? '1' : '0';
    };
    const alDesplazar = () => {
      if (!pendiente) pendiente = requestAnimationFrame(aplicar);
    };
    aplicar();
    window.addEventListener('scroll', alDesplazar, { passive: true });
    return () => {
      window.removeEventListener('scroll', alDesplazar);
      if (pendiente) cancelAnimationFrame(pendiente);
    };
  }, [ref]);
}
