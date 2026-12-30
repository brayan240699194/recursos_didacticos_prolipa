// Reglas puras de la «Carrera de preguntas»: tiempos de lectura (el rival espera) y avance en la pista.
// Sin React ni navegador, para poder probarlas con node:test.

export const MS_LECTURA_BASE = 1500;
export const MS_LECTURA_POR_LETRA = 45;
export const MS_LECTURA_MAX = 6500;

/** Milisegundos que el rival espera mientras se lee (o se escucha) una pregunta: el niño lento no pierde sin fallar. */
export function msLectura(texto) {
  const letras = String(texto ?? '').trim().length;
  return Math.min(MS_LECTURA_MAX, MS_LECTURA_BASE + letras * MS_LECTURA_POR_LETRA);
}

/** Fracción (0–1) de la pista recorrida con `pasos` de `total`. */
export function fraccionPista(pasos, total) {
  if (!(total > 0) || !(pasos > 0)) return 0;
  return Math.min(1, pasos / total);
}
