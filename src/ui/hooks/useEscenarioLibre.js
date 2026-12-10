// Ajusta el escenario de los juegos al espacio que de verdad queda libre en la pantalla.
// Mide lo que ocupa la interfaz arriba (encabezado, pregunta, marcadores) y abajo (botones, pistas)
// del primer `.escenario` dentro de `ref` y escribe ese alto libre en la variable CSS --alto-libre.
// index.css usa --alto-libre × --ratio como ancho máximo: el juego crece hasta llenar la pantalla
// sin hacer scroll, en celulares, tabletas y computadoras, y se recalcula al girar o cambiar el tamaño.
import { useEffect } from 'react';

const MARGEN_INFERIOR = 24; // respiro bajo el juego (px)
const MINIMO = 220; // en pantallas muy bajas, el escenario no se encoge más (se permite scroll)
const RESERVA_MOVIL = 56; // px de controles inferiores que se dejan ver en celulares verticales

/** Contenedor de la «fila» del escenario: si hay controles AL LADO (dos columnas), lo de abajo se mide desde
 *  el final de esa fila; los controles de al lado no quitan alto al juego. */
function filaDe(esc, raiz) {
  const r = esc.getBoundingClientRect();
  let nodo = esc;
  for (let k = 0; k < 3 && nodo.parentElement && nodo.parentElement !== raiz; k++) {
    const padre = nodo.parentElement;
    for (const hijo of padre.children) {
      if (hijo === nodo) continue;
      const h = hijo.getBoundingClientRect();
      const alLado = (h.left >= r.right - 1 || h.right <= r.left + 1) && h.top < r.bottom && h.bottom > r.top && h.width > 0;
      if (alLado) {
        let fila = padre;
        while (fila.parentElement && getComputedStyle(fila).display === 'contents') fila = fila.parentElement; // sin caja propia
        return fila;
      }
    }
    nodo = padre;
  }
  return esc;
}

/** Borde inferior del contenido de un elemento (sus hijos, sin contar su relleno ni los absolutos). */
function finContenido(el) {
  let fin = -Infinity;
  for (const hijo of el.children) {
    const cs = getComputedStyle(hijo);
    if (cs.display === 'contents') fin = Math.max(fin, finContenido(hijo));
    else if (cs.position !== 'absolute' && cs.position !== 'fixed' && cs.display !== 'none') fin = Math.max(fin, hijo.getBoundingClientRect().bottom);
  }
  return fin === -Infinity ? el.getBoundingClientRect().bottom : fin;
}

export function useEscenarioLibre(ref) {
  useEffect(() => {
    const raiz = ref.current;
    if (!raiz || typeof ResizeObserver === 'undefined') return undefined;
    let cuadro = 0;
    const ajustar = () => {
      cuadro = 0;
      const esc = raiz.querySelector('.escenario');
      if (!esc) return;
      const r = esc.getBoundingClientRect();
      const arriba = r.top + window.scrollY; // todo lo que está antes del escenario en la página
      const fin = Math.max(r.bottom, finContenido(filaDe(esc, raiz)));
      let abajo = Math.max(0, raiz.getBoundingClientRect().bottom - fin); // controles bajo el escenario (o bajo su fila)
      // Celular vertical: el juego manda. Los botones de abajo (cruceta, carriles, pistas) son una
      // alternativa al toque sobre el escenario, así que solo se reserva un poco para que se asomen.
      if (window.innerWidth < 640 && window.innerHeight > window.innerWidth) abajo = Math.min(abajo, RESERVA_MOVIL);
      const libre = Math.max(MINIMO, Math.floor(window.innerHeight - arriba - abajo - MARGEN_INFERIOR));
      const actual = parseFloat(esc.style.getPropertyValue('--alto-libre')) || 0;
      if (Math.abs(actual - libre) > 2) esc.style.setProperty('--alto-libre', `${libre}px`);
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(ajustar);
    };
    const ro = new ResizeObserver(pedir);
    ro.observe(raiz);
    // El escenario puede aparecer después (pantalla de inicio del juego → partida).
    const mo = new MutationObserver(pedir);
    mo.observe(raiz, { childList: true, subtree: true });
    window.addEventListener('resize', pedir);
    pedir();
    return () => {
      cancelAnimationFrame(cuadro);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', pedir);
    };
  }, [ref]);
}
