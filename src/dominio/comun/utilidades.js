// Utilidades puras compartidas por todo el dominio.

/** Copia barajada (Fisher-Yates). `aleatorio` permite resultados repetibles en las pruebas. */
export function mezclar(arr, aleatorio = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Ajusta `v` al rango [min, max]. */
export const limitar = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
