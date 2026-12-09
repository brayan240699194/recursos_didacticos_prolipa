import { useEffect, useRef } from 'react';

/** Cierra un menú flotante al tocar fuera o con Escape. Devuelve la `ref` del contenedor. */
export default function useCerrarFuera(abierto, cerrar) {
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => !ref.current?.contains(e.target) && cerrar();
    const tecla = (e) => e.key === 'Escape' && cerrar();
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto, cerrar]);
  return ref;
}
