// Colores derivados del color de una asignatura (funciones puras, sin DOM).

/** '#f59e0b' → { h, s, l } (grados y porcentajes). Devuelve null si el texto no es un hex válido. */
export function hexAHsl(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  let t = m[1];
  if (t.length === 3) t = [...t].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(t.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

const acotar = (v, min, max) => Math.min(max, Math.max(min, v));
const hsl = (h, s, l) => `hsl(${Math.round(((h % 360) + 360) % 360)} ${acotar(Math.round(s), 0, 100)}% ${acotar(Math.round(l), 0, 100)}%)`;

/**
 * Degradado moderno de una asignatura: en vez de oscurecer el color (el ámbar oscurecido queda
 * mostaza o café), gira el tono hacia un vecino vivo. Los cálidos van hacia el rojo/coral
 * (ámbar → naranja coral) y los fríos hacia el violeta (azul → índigo, verde → turquesa).
 * El extremo final queda algo más oscuro para que el texto blanco se lea.
 */
export function degradadoDeColor(color, angulo = 135) {
  const c = hexAHsl(color) || hexAHsl('#2563eb');
  const calido = c.h < 75 || c.h >= 330;
  const giro = calido ? -26 : 26;
  const s = Math.max(c.s, 72);
  const inicio = hsl(c.h - giro * 0.35, s, Math.min(c.l + 4, 60));
  const medio = hsl(c.h + giro * 0.3, s, Math.min(c.l, 54));
  const fin = hsl(c.h + giro, Math.max(s - 4, 70), acotar(c.l - 6, 36, 46));
  return `linear-gradient(${angulo}deg, ${inicio} 0%, ${medio} 50%, ${fin} 100%)`;
}
