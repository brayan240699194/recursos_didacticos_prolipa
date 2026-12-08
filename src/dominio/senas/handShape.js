// Clasificador de configuración de mano a partir de los 21 puntos de MediaPipe Hand Landmarker.
// Función pura (sin cámara ni React) → se prueba con Node en tests/handShape.test.mjs.
//
// Índices de MediaPipe: 0 muñeca · pulgar 1-4 · índice 5-8 · medio 9-12 · anular 13-16 · meñique 17-20
// Cada seña del currículo se describe con los dedos extendidos (1) o doblados (0):
//   "dedos": { "pulgar": 1, "indice": 1, "medio": 0, "anular": 0, "menique": 0 }   → "L"
// Usa null en un dedo para "no importa" (útil cuando el pulgar es ambiguo).

export const DEDOS = ['pulgar', 'indice', 'medio', 'anular', 'menique'];
export const NOMBRES_DEDO = { pulgar: 'Pulgar', indice: 'Índice', medio: 'Medio', anular: 'Anular', menique: 'Meñique' };

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const FALANGES = {
  indice: { pip: 6, punta: 8 },
  medio: { pip: 10, punta: 12 },
  anular: { pip: 14, punta: 16 },
  menique: { pip: 18, punta: 20 },
};

/** Devuelve { pulgar, indice, medio, anular, menique } con 1 = extendido, 0 = doblado. */
export function estadoDedos(lm) {
  if (!lm || lm.length < 21) return null;
  const muneca = lm[0];
  const escala = dist(muneca, lm[9]) || 1; // largo de la palma: hace la medida independiente de la distancia a la cámara
  const estado = {};
  for (const [dedo, { pip, punta }] of Object.entries(FALANGES)) {
    // Un dedo está extendido si su punta está claramente más lejos de la muñeca que su articulación media.
    estado[dedo] = dist(muneca, lm[punta]) > dist(muneca, lm[pip]) * 1.12 ? 1 : 0;
  }
  // Pulgar: extendido si su punta se aleja de la base del dedo medio (no cruza la palma).
  estado.pulgar = dist(lm[4], lm[9]) / escala > 0.72 && dist(lm[4], lm[5]) / escala > 0.42 ? 1 : 0;
  return estado;
}

/** Compara el estado detectado con el patrón de la seña. Devuelve { coincide, diferencias: [dedo] }. */
export function compararSena(estado, patron) {
  if (!estado) return { coincide: false, diferencias: DEDOS };
  const diferencias = DEDOS.filter((d) => patron[d] != null && Number(patron[d]) !== estado[d]);
  return { coincide: diferencias.length === 0, diferencias };
}

/** Mensaje de ayuda en lenguaje infantil a partir de las diferencias. */
export function consejo(diferencias, patron) {
  if (!diferencias.length) return '¡Perfecto! Mantén la seña…';
  const d = diferencias[0];
  return patron[d] ? `Estira el dedo ${NOMBRES_DEDO[d].toLowerCase()}` : `Dobla el dedo ${NOMBRES_DEDO[d].toLowerCase()}`;
}
