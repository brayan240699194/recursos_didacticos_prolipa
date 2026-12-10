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

/**
 * Corta una lista en páginas. Devuelve `{ items, pagina, paginas, desde, hasta, total }`; `pagina` (desde 1)
 * se ajusta al rango válido, así que nunca queda fuera aunque la lista se acorte. `desde`/`hasta`: posiciones
 * (desde 1) del primer y último elemento mostrados; 0 si no hay ninguno.
 */
export function paginar(lista, pagina = 1, porPagina = 12) {
  const total = lista.length;
  const tam = Math.max(1, Math.floor(porPagina) || 1);
  const paginas = Math.max(1, Math.ceil(total / tam));
  const actual = limitar(Math.floor(pagina) || 1, 1, paginas);
  const ini = (actual - 1) * tam;
  const items = lista.slice(ini, ini + tam);
  return { items, pagina: actual, paginas, desde: items.length ? ini + 1 : 0, hasta: ini + items.length, total };
}
