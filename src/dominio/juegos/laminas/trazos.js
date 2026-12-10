// Ayudas para dibujar trazos SVG (puro, sin DOM).
export const circulo = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
export const elipse = (cx, cy, rx, ry) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
/** Pétalos (círculos) repartidos alrededor de un centro. */
export function petalos(cx, cy, n, dist, r) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    d += circulo(Math.round((cx + Math.cos(a) * dist) * 10) / 10, Math.round((cy + Math.sin(a) * dist) * 10) / 10, r);
  }
  return d;
}
/** Imagen espejo (respecto a x = eje) de un trazo escrito solo con M, L, C, Q y Z en mayúsculas. */
export function espejo(d, eje = 150) {
  return d.replace(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g, (_, x, y) => `${2 * eje - Number(x)} ${y}`);
}
