// Reglas puras de «Unir parejas»: a qué ficha derecha se suelta una línea. Sin React ni navegador.

/** Radio (px) alrededor de una ficha derecha dentro del cual un soltado cuenta como suyo. */
export const RADIO_SOLTAR = 72;

/**
 * Elige la ficha derecha más cercana al punto (x, y).
 * `fichas`: [{ k, izquierda, derecha, arriba, abajo }] (rectángulos en px, solo las que siguen libres).
 * La distancia es al borde del rectángulo (0 si el punto cae dentro). Devuelve `k` o null si ninguna queda dentro del radio.
 */
export function fichaMasCercana(fichas, x, y, radio = RADIO_SOLTAR) {
  let mejor = null;
  let dist = radio;
  for (const f of fichas) {
    const d = Math.hypot(Math.max(f.izquierda - x, 0, x - f.derecha), Math.max(f.arriba - y, 0, y - f.abajo));
    if (d <= dist) {
      dist = d;
      mejor = f.k;
    }
  }
  return mejor;
}
