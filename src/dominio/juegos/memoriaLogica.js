// Reglas puras de «Memoria» (parejas): cómo repartir las cartas en el espacio libre y de qué tamaño va la letra de cada una.
// Sin React ni navegador: el componente solo mide su tablero y pregunta aquí.

/**
 * Elige columnas y filas para `total` cartas en un tablero de `ancho` × `alto` px, de modo que cada carta quede lo más
 * grande posible sin deformarse demasiado (se prefieren cartas casi cuadradas o un poco anchas).
 * @returns {{ columnas: number, filas: number, w: number, h: number }} w y h = tamaño de cada carta en px
 */
export function mejorRejilla(total, ancho, alto, hueco = 8) {
  const n = Math.max(1, Math.floor(total) || 1);
  if (!(ancho > 0) || !(alto > 0)) {
    const columnas = n <= 4 ? 2 : n <= 6 ? 3 : 4;
    return { columnas, filas: Math.ceil(n / columnas), w: 0, h: 0 };
  }
  let mejor = null;
  for (let columnas = 1; columnas <= n; columnas++) {
    const filas = Math.ceil(n / columnas);
    const w = (ancho - hueco * (columnas - 1)) / columnas;
    const h = (alto - hueco * (filas - 1)) / filas;
    if (w < 24 || h < 24) continue;
    // Cartas muy alargadas se castigan: lo ideal es 1,15 de ancho por alto, y se aceptan entre 0,7 y 1,7.
    const forma = Math.log(w / h / 1.15);
    const lado = Math.min(w, h * 1.15);
    // Una última fila a medias deja un hueco feo: se prefiere la rejilla que se llena justo.
    const llena = (n / (columnas * filas)) ** 2;
    const puntaje = lado * Math.exp(-Math.abs(forma) * 0.9) * llena;
    if (!mejor || puntaje > mejor.puntaje) mejor = { columnas, filas, w, h, puntaje };
  }
  if (!mejor) {
    const columnas = Math.max(1, Math.round(Math.sqrt(n)));
    const filas = Math.ceil(n / columnas);
    return { columnas, filas, w: Math.max(1, (ancho - hueco * (columnas - 1)) / columnas), h: Math.max(1, (alto - hueco * (filas - 1)) / filas) };
  }
  const { columnas, filas, w, h } = mejor;
  return { columnas, filas, w, h };
}

/**
 * Tamaño de letra (px) para que `texto` quepa en una carta de `w` × `h` px (emojis y textos cortos grandes; frases, en varias líneas).
 */
export function tamanoLetra(texto, w, h, { min = 11, max = 72 } = {}) {
  const t = String(texto ?? '');
  const largo = [...t].length || 1;
  if (!(w > 0) || !(h > 0)) return largo <= 3 ? 40 : 16;
  let px;
  if (largo <= 3) px = Math.min(h * 0.52, (w * 0.8) / (largo * 0.95));
  else {
    const palabra = Math.max(...t.split(/\s+/).map((p) => [...p].length), 1);
    const porArea = Math.sqrt((w * 0.84 * h * 0.78) / (0.6 * 1.22 * largo));
    const porPalabra = (w * 0.86) / (0.62 * palabra);
    px = Math.min(porArea, porPalabra, h * 0.42);
  }
  return Math.round(Math.max(min, Math.min(max, px)));
}
