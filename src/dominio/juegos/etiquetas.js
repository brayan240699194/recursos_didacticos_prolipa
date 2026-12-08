// Ajuste de textos dentro de una caja SVG (SVG no hace salto de línea solo).
// Funciones puras: estiman el ancho del texto sin DOM, así se pueden probar.

const segmentador = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;
const grafemas = (t) => (segmentador ? [...segmentador.segment(t)].map((s) => s.segment) : [...t]);

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

/** Ancho aproximado de un texto en «em» (fuente redondeada en negrita). */
export function anchoEm(texto) {
  let w = 0;
  for (const g of grafemas(texto)) {
    if (g === ' ') w += 0.26;
    else if (EMOJI.test(g)) w += 1.15;
    else if (/[MWmw@%]/.test(g)) w += 0.8;
    else if (/[A-ZÁÉÍÓÚÑÜ0-9]/.test(g)) w += 0.64;
    else if (/[iíljtfrI.,;:'!¡|]/.test(g)) w += 0.3;
    else w += 0.53;
  }
  return w;
}

/** Mejor reparto de palabras en `n` líneas (minimiza la línea más ancha). */
function repartir(palabras, n) {
  if (n === 1 || palabras.length <= 1) return [palabras.join(' ')];
  let mejor = null;
  for (let i = 1; i < palabras.length; i++) {
    const resto = repartir(palabras.slice(i), n - 1);
    const lineas = [palabras.slice(0, i).join(' '), ...resto];
    const max = Math.max(...lineas.map(anchoEm));
    if (!mejor || max < mejor.max) mejor = { lineas, max };
  }
  return mejor.lineas;
}

/** Corta una palabra demasiado larga en trozos parejos con guion que quepan en `ancho` px. */
function cortarPalabra(palabra, ancho, tam) {
  const letras = grafemas(palabra);
  for (let k = 2; k <= letras.length; k++) {
    const largo = Math.ceil(letras.length / k);
    const trozos = Array.from({ length: k }, (_, n) => letras.slice(n * largo, (n + 1) * largo).join('')).filter(Boolean);
    const conGuion = trozos.map((t, n) => (n < trozos.length - 1 ? `${t}-` : t));
    if (conGuion.every((t) => anchoEm(t) * tam <= ancho)) return conGuion;
  }
  return letras;
}

/**
 * Elige el tamaño de letra y las líneas para que `texto` quepa en `ancho` × `altoMax` px.
 * Prefiere letra grande en una línea; si no cabe, parte por palabras (hasta `maxLineas`).
 * Devuelve { lineas: string[], tam: number, alto: number } (alto = alto del bloque de texto).
 */
export function ajustarEtiqueta(texto, ancho, { max = 22, min = 10, comodo = 15, maxLineas = 3, altoMax = 48, interlineado = 1.12 } = {}) {
  const limpio = String(texto ?? '').trim().replace(/\s+/g, ' ');
  const palabras = limpio.split(' ');
  // Para cada número de líneas, la letra más grande que cabe.
  const opciones = [];
  for (let n = 1; n <= Math.min(maxLineas, palabras.length); n++) {
    const lineas = repartir(palabras, n);
    const ajuste = Math.floor(Math.min(max, ancho / Math.max(...lineas.map(anchoEm)), altoMax / (n * interlineado)));
    if (ajuste >= min) opciones.push({ lineas, tam: ajuste, alto: n * ajuste * interlineado });
  }
  // Menos líneas mientras la letra se lea cómoda; si ninguna lo logra, la de letra más grande.
  const elegida = opciones.find((o) => o.tam >= comodo) || opciones.sort((a, b) => b.tam - a.tam)[0];
  if (elegida) return elegida;
  // Ni con la letra mínima: se cortan las palabras largas con guion.
  const lineas = palabras.flatMap((p) => (anchoEm(p) * min > ancho ? cortarPalabra(p, ancho, min) : [p]));
  const juntas = [];
  for (const p of lineas) {
    const ultima = juntas[juntas.length - 1];
    if (ultima != null && !ultima.endsWith('-') && anchoEm(`${ultima} ${p}`) * min <= ancho) juntas[juntas.length - 1] = `${ultima} ${p}`;
    else juntas.push(p);
  }
  const caben = Math.max(1, Math.floor(altoMax / (min * interlineado)));
  const final = juntas.length > caben ? [...juntas.slice(0, caben - 1), `${juntas.slice(caben - 1).join(' ').slice(0, 12)}…`] : juntas;
  return { lineas: final, tam: min, alto: final.length * min * interlineado };
}
