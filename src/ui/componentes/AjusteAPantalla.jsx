import { useLayoutEffect, useRef } from 'react';

// Hace que un juego quepa entero en el espacio disponible, sin scroll. El juego se dibuja en una caja del tamaño
// del espacio dividido por la escala `z` y esa caja se reduce con `transform: scale(z)`; la escala es la menor
// necesaria para que el contenido no se salga (1 si ya cabe). Por debajo de `minimo` ya no se reduce más
// (para no volver diminutos los botones): ahí sí aparece el scroll.
// El contenedor padre debe tener un alto definido; este componente lo llena.
const ESCALA_MINIMA = 0.7;

export default function AjusteAPantalla({ children, minimo = ESCALA_MINIMA }) {
  const fuera = useRef(null);
  const caja = useRef(null);

  useLayoutEffect(() => {
    const f = fuera.current;
    const c = caja.current;
    if (!f || !c) return undefined;
    let pendiente = 0;
    const ajustar = () => {
      pendiente = 0;
      const cw = f.clientWidth;
      const ch = f.clientHeight;
      if (!cw || !ch) return;
      let z = 1;
      for (let i = 0; i < 8; i++) {
        c.style.width = `${cw / z}px`;
        c.style.height = `${ch / z}px`;
        const sh = c.scrollHeight;
        if (sh <= ch / z + 1 || z <= minimo) break; // ya cabe (o ya no se puede reducir más)
        z = Math.max(minimo, ch / sh); // el contenido ocupa `sh`: la escala justa es alto / sh
      }
      c.style.width = `${cw / z}px`;
      c.style.height = `${ch / z}px`;
      c.style.transform = z < 0.995 ? `scale(${z})` : 'none'; // sin transform cuando no hace falta (si no, `fixed` se mide contra la caja)
      f.style.overflowY = z <= minimo + 0.001 && c.scrollHeight > c.clientHeight + 1 ? 'auto' : 'hidden';
    };
    const pedir = () => {
      if (!pendiente) pendiente = requestAnimationFrame(ajustar);
    };
    ajustar();
    const ro = new ResizeObserver(pedir);
    ro.observe(f);
    const mo = new MutationObserver(pedir);
    mo.observe(c, { childList: true, subtree: true });
    const reloj = setInterval(pedir, 800); // contenido que crece sin cambiar el árbol (textos, imágenes que cargan)
    return () => {
      cancelAnimationFrame(pendiente);
      clearInterval(reloj);
      ro.disconnect();
      mo.disconnect();
    };
  }, [minimo]);

  return (
    <div ref={fuera} className="ajuste-pantalla relative h-full w-full overflow-hidden">
      <div ref={caja} className="ajuste-caja origin-top-left">
        {children}
      </div>
    </div>
  );
}
