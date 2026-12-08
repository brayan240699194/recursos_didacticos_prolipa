// Generador de sopa de letras (puro, probado en tests/juegos.test.mjs).

const ABC = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
const SIN_TILDE = { Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U', Ü: 'U' };

/** Mayúsculas y sin tildes (como en las sopas de letras impresas); conserva la Ñ. */
export const normalizarPalabra = (p) => [...p.toUpperCase().replace(/\s+/g, '')].map((c) => SIN_TILDE[c] || c).join('');

export const DIRECCIONES = {
  facil: [[1, 0], [0, 1]], // → ↓
  medio: [[1, 0], [0, 1], [1, 1]], // + diagonal ↘
  dificil: [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1], [1, -1]], // + al revés y ↗
};

/**
 * @returns {{ tamano, grilla: string[][], ubicaciones: { palabra, celdas: [x,y][] }[] }}
 */
export function generarSopa(palabras, { tamano, nivel = 'medio', aleatorio = Math.random } = {}) {
  const lista = [...new Set(palabras.map(normalizarPalabra))].sort((a, b) => b.length - a.length);
  const dirs = DIRECCIONES[nivel] || DIRECCIONES.medio;
  let n = Math.max(tamano || 0, lista[0]?.length || 6, 7);

  for (let intentoTam = 0; intentoTam < 6; intentoTam++, n++) {
    const g = Array.from({ length: n }, () => Array(n).fill(null));
    const ubicaciones = [];
    let ok = true;
    for (const palabra of lista) {
      let puesta = false;
      for (let t = 0; t < 300 && !puesta; t++) {
        const [dx, dy] = dirs[Math.floor(aleatorio() * dirs.length)];
        const x0 = Math.floor(aleatorio() * n);
        const y0 = Math.floor(aleatorio() * n);
        const celdas = [...palabra].map((_, k) => [x0 + dx * k, y0 + dy * k]);
        if (celdas.some(([x, y]) => x < 0 || y < 0 || x >= n || y >= n)) continue;
        if (celdas.some(([x, y], k) => g[y][x] !== null && g[y][x] !== palabra[k])) continue;
        celdas.forEach(([x, y], k) => (g[y][x] = palabra[k]));
        ubicaciones.push({ palabra, celdas });
        puesta = true;
      }
      if (!puesta) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    const grilla = g.map((fila) => fila.map((c) => c ?? ABC[Math.floor(aleatorio() * ABC.length)]));
    return { tamano: n, grilla, ubicaciones };
  }
  throw new Error('No se pudo generar la sopa de letras');
}

/** Celdas en línea recta entre dos puntos (horizontal, vertical o diagonal exacta); null si no es recta. */
export function lineaEntre([x1, y1], [x2, y2]) {
  const dx = Math.sign(x2 - x1);
  const dy = Math.sign(y2 - y1);
  const largo = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
  if (x1 !== x2 && y1 !== y2 && Math.abs(x2 - x1) !== Math.abs(y2 - y1)) return null;
  return Array.from({ length: largo + 1 }, (_, k) => [x1 + dx * k, y1 + dy * k]);
}

/** ¿La selección corresponde a alguna palabra (en cualquier sentido)? Devuelve la palabra o null. */
export function palabraSeleccionada(ubicaciones, celdas) {
  const clave = (c) => c.map(([x, y]) => `${x},${y}`).join('|');
  const k = clave(celdas);
  const kr = clave([...celdas].reverse());
  return ubicaciones.find((u) => clave(u.celdas) === k || clave(u.celdas) === kr)?.palabra || null;
}
