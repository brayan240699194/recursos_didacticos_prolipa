import { useLayoutEffect, useRef, useState } from 'react';

// Mide el área libre donde va la escena de un juego a pantalla completa (la caja `.esc-area`).
// - `tam`: medida actual en px { w, h } (se actualiza al cambiar el tamaño: p. ej. cuando la franja de ayuda se cierra).
// - `inicial`: la primera medida válida; sirve para elegir el «mundo» del juego (su proporción) una sola vez y que la
//   física no cambie a mitad de una partida. El sobrante se rellena con el fondo, que se dibuja más allá del mundo.
// - `ref`: se pone en la caja medida.
export default function useAreaJuego(activo = true) {
  const ref = useRef(null);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const [inicial, setInicial] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!activo || !el) return undefined;
    const medir = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      if (!w || !h) return;
      setTam((t) => (t.w === w && t.h === h ? t : { w, h }));
      setInicial((i) => i || { w, h });
    };
    medir();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activo]);
  return { ref, tam, inicial };
}

/**
 * Dónde cae un punto del mundo (x, y) dentro de la caja medida, en porcentaje, cuando el mundo `ancho × alto`
 * se dibuja con `preserveAspectRatio="xMidYMax meet"` (centrado y pegado abajo). Sirve para poner chispas y textos
 * HTML sobre un punto de la escena.
 */
export function puntoEnCaja(x, y, ancho, alto, tam, anclaY = 'max') {
  if (!tam.w || !tam.h) return { x: `${(x / ancho) * 100}%`, y: `${(y / alto) * 100}%` };
  const s = Math.min(tam.w / ancho, tam.h / alto);
  const ox = (tam.w - ancho * s) / 2;
  const oy = anclaY === 'max' ? tam.h - alto * s : anclaY === 'mid' ? (tam.h - alto * s) / 2 : 0;
  return { x: `${((ox + x * s) / tam.w) * 100}%`, y: `${((oy + y * s) / tam.h) * 100}%` };
}

/**
 * Bucle de animación que se pausa solo cuando la pestaña no se ve (`document.hidden`) y sigue al volver.
 * `cuadro(ahora)` se llama una vez por cuadro; si devuelve `false` el bucle termina. `alReanudar(msOculto)` avisa cuánto
 * estuvo en pausa (para correr hacia adelante un reloj propio). Devuelve la función que lo detiene.
 */
export function iniciarBucle(cuadro, alReanudar) {
  let raf = 0;
  let vivo = true;
  let desde = null;
  const paso = (t) => {
    if (!vivo) return;
    if (cuadro(t) === false) {
      vivo = false;
      return;
    }
    raf = requestAnimationFrame(paso);
  };
  const visibilidad = () => {
    if (!vivo) return;
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      desde = performance.now();
    } else if (!raf) {
      if (desde != null) alReanudar?.(performance.now() - desde);
      desde = null;
      raf = requestAnimationFrame(paso);
    }
  };
  document.addEventListener('visibilitychange', visibilidad);
  raf = requestAnimationFrame(paso);
  return () => {
    vivo = false;
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', visibilidad);
  };
}

/** Píxeles de pantalla por unidad del mundo cuando el mundo `ancho × alto` se dibuja con `meet` en la caja medida `tam`. */
export function pxPorUnidad(tam, ancho, alto) {
  if (!tam?.w || !tam?.h) return 1;
  return Math.min(tam.w / ancho, tam.h / alto);
}
