import { useEffect, useRef } from 'react';

/** Cierra un menú flotante al tocar fuera o con Escape. Devuelve la `ref` del contenedor. */
export default function useCerrarFuera(abierto, cerrar) {
  const ref = useRef(null);
  // `cerrar` suele ser una función nueva en cada render: se guarda aparte para no volver a suscribirse.
  const alCerrar = useRef(cerrar);
  alCerrar.current = cerrar;
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => !ref.current?.contains(e.target) && alCerrar.current();
    const tecla = (e) => e.key === 'Escape' && alCerrar.current();
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  return ref;
}
