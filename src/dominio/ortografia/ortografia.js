// Lógica pura de ortografía (sin React) → probada en tests/ortografia.test.mjs.

const CON_TILDE = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú' };
const SIN_TILDE = Object.fromEntries(Object.entries(CON_TILDE).map(([k, v]) => [v, k]));

export const esVocal = (c) => /[aeiouáéíóúAEIOUÁÉÍÓÚ]/.test(c);
export const quitarTildes = (s) => [...s].map((c) => SIN_TILDE[c] || c).join('');

/** Coloca la tilde en la posición `i` (y la quita de cualquier otra vocal). i = -1 → sin tilde. */
export function ponerTilde(palabra, i) {
  const base = [...quitarTildes(palabra)];
  if (i >= 0 && CON_TILDE[base[i]]) base[i] = CON_TILDE[base[i]];
  return base.join('');
}

/** Normaliza espacios para comparar un dictado (conserva tildes, mayúsculas y signos: ¡son ortografía!). */
export const limpiar = (s = '') => s.replace(/\s+/g, ' ').trim();

/**
 * Compara letra por letra lo escrito con lo esperado (Levenshtein con reconstrucción).
 * Devuelve la palabra/frase CORRECTA marcando cada letra:
 *   ok · mal (se escribió otra letra) · falta (no se escribió)  + cuántas letras sobraron.
 */
export function diffLetras(esperado, escrito) {
  const a = [...limpiar(esperado)];
  const b = [...limpiar(escrito)];
  const n = a.length;
  const m = b.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));

  const letras = [];
  let sobran = 0;
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      letras.unshift({ letra: a[i - 1], estado: a[i - 1] === b[j - 1] ? 'ok' : 'mal', escrita: b[j - 1] });
      i--;
      j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      letras.unshift({ letra: a[i - 1], estado: 'falta' });
      i--;
    } else {
      sobran++;
      j--;
    }
  }
  const errores = letras.filter((l) => l.estado !== 'ok').length + sobran;
  return { letras, sobran, errores, correcto: errores === 0 };
}

/** Describe el tipo de error más útil para el niño. */
export function pistaDeError(esperado, escrito) {
  const e = limpiar(esperado);
  const w = limpiar(escrito);
  if (e === w) return null;
  if (quitarTildes(e) === quitarTildes(w)) return 'Casi perfecto: revisa las tildes.';
  if (e.toLowerCase() === w.toLowerCase()) return 'Revisa las mayúsculas.';
  if (quitarTildes(e).toLowerCase() === quitarTildes(w).toLowerCase()) return 'Revisa las tildes y las mayúsculas.';
  if (e.replace(/[¿?¡!.,;:]/g, '') === w.replace(/[¿?¡!.,;:]/g, '')) return 'Revisa los signos de puntuación.';
  return 'Observa las letras marcadas en rojo.';
}
