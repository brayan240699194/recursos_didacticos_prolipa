// Utilidades de texto para evaluar lectura y pronunciación SIN servidores:
// normalización, distancia de Levenshtein y alineación de palabras (programación dinámica).

const NUMEROS = {
  // El reconocedor a veces devuelve cifras ("3") en lugar de palabras ("tres"/"three").
  es: ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'],
};

/** Minúsculas, sin tildes, sin signos de puntuación. "¡Hola, Niño!" -> "hola nino" */
export function normalizar(texto = '') {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Divide en palabras normalizadas y convierte cifras a palabras según el idioma. */
export function tokenizar(texto = '', idioma = 'es') {
  const tabla = idioma.startsWith('en') ? NUMEROS.en : NUMEROS.es;
  return normalizar(texto)
    .split(' ')
    .filter(Boolean)
    .map((p) => (/^\d+$/.test(p) && tabla[Number(p)] ? tabla[Number(p)] : p));
}

/** Palabras "para mostrar": conservan mayúsculas y puntuación. */
export function palabrasVisibles(texto = '') {
  return texto.split(/\s+/).filter(Boolean);
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/** Similitud 0..1 entre dos palabras normalizadas. */
export function similitud(a, b) {
  if (!a || !b) return 0;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

export const UMBRAL_OK = 0.8;
export const UMBRAL_CASI = 0.5;

/**
 * Alinea las palabras esperadas con las escuchadas (tipo Needleman-Wunsch).
 * Tolera palabras de más, palabras omitidas y pequeños errores de pronunciación.
 * @returns {{ palabras: {esperada:string, escuchada:string|null, estado:'ok'|'casi'|'falta', sim:number}[], puntaje:number, ultimaLeida:number }}
 */
export function alinear(esperadas, escuchadas) {
  const n = esperadas.length;
  const m = escuchadas.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const sims = esperadas.map((e) => escuchadas.map((w) => similitud(e, w)));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const s = sims[i - 1][j - 1];
      dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1], s >= UMBRAL_CASI ? dp[i - 1][j - 1] + s : -Infinity);
    }
  }
  const palabras = esperadas.map((esperada) => ({ esperada, escuchada: null, estado: 'falta', sim: 0 }));
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    const s = sims[i - 1][j - 1];
    if (s >= UMBRAL_CASI && dp[i][j] === dp[i - 1][j - 1] + s) {
      palabras[i - 1] = { esperada: esperadas[i - 1], escuchada: escuchadas[j - 1], estado: s >= UMBRAL_OK ? 'ok' : 'casi', sim: s };
      i--;
      j--;
    } else if (dp[i][j] === dp[i - 1][j]) i--;
    else j--;
  }
  const total = palabras.reduce((acc, p) => acc + (p.estado === 'ok' ? 1 : p.estado === 'casi' ? 0.5 : 0), 0);
  let ultimaLeida = -1;
  palabras.forEach((p, k) => {
    if (p.estado !== 'falta') ultimaLeida = k;
  });
  return { palabras, puntaje: n ? total / n : 0, ultimaLeida };
}

/** Evalúa una frase completa: texto objetivo vs. transcripción del reconocedor. */
export function evaluarPronunciacion(objetivo, transcripcion, idioma = 'es') {
  return alinear(tokenizar(objetivo, idioma), tokenizar(transcripcion, idioma));
}

/** Índices de inicio (en caracteres) de cada palabra de un texto separado por espacios. */
export function iniciosDePalabras(palabras) {
  const r = [];
  let pos = 0;
  for (const p of palabras) {
    r.push(pos);
    pos += p.length + 1;
  }
  return r;
}

/** Palabra que contiene el carácter `c` (para resaltar con eventos onboundary). Compatible con navegadores antiguos. */
export function palabraEnCaracter(inicios, c) {
  let k = -1;
  for (let i = 0; i < inicios.length && inicios[i] <= c; i++) k = i;
  return k;
}

// ---------------------------------------------------------------------------
//  Karaoke: división en oraciones y línea de tiempo estimada (sin depender de
//  los eventos "boundary", que muchos navegadores/voces no emiten).
// ---------------------------------------------------------------------------

/** Rangos de palabras [{desde, hasta}] (incluyentes) que terminan en . ! ? … ; o salto. `desde` = palabra inicial. */
export function dividirOraciones(palabras, desde = 0) {
  const r = [];
  let ini = desde;
  for (let k = desde; k < palabras.length; k++) {
    if (/[.!?…;:]["”»')\]]*$/.test(palabras[k]) || k === palabras.length - 1) {
      r.push({ desde: ini, hasta: k });
      ini = k + 1;
    }
  }
  return r;
}

/** Peso (duración relativa) de cada palabra: más larga o con pausa de puntuación = más tiempo. */
export function pesosDePalabras(palabras) {
  return palabras.map((p) => {
    const letras = p.replace(/[^\p{L}\p{N}]/gu, '').length;
    let w = Math.max(2, letras) + 1.5;
    if (/[,]$/.test(p)) w += 3;
    if (/[.!?…;:]["”»')\]]*$/.test(p)) w += 6;
    return w;
  });
}

/**
 * Tiempos de inicio (segundos) de cada palabra para una lectura a `palabrasPorSeg` palabras/seg de media.
 * Devuelve { inicios: number[], total: number }.
 */
export function lineaDeTiempo(palabras, palabrasPorSeg = 2) {
  const pesos = pesosDePalabras(palabras);
  const suma = pesos.reduce((a, b) => a + b, 0) || 1;
  const total = palabras.length / palabrasPorSeg;
  let acc = 0;
  const inicios = pesos.map((w) => {
    const t = (acc / suma) * total;
    acc += w;
    return t;
  });
  return { inicios, total };
}

/** Índice de la palabra que se está diciendo en el segundo `t`. */
export function palabraEnTiempo(inicios, t) {
  let k = 0;
  for (let i = 0; i < inicios.length && inicios[i] <= t; i++) k = i;
  return k;
}

/**
 * Acorta un texto para un globo pequeño: toma frases enteras mientras quepan en `max`
 * caracteres (al menos la primera). Si la primera ya es más larga, la corta en una palabra con «…».
 */
export function frasesCortas(texto = '', max = 140) {
  const limpio = String(texto).replace(/\s+/g, ' ').trim();
  if (limpio.length <= max) return limpio;
  const frases = limpio.match(/[^.!?…]+[.!?…]+["»)]*\s*|[^.!?…]+$/g) || [limpio];
  let r = '';
  for (const f of frases) {
    if (r && (r + f).trim().length > max) break;
    r += f;
  }
  r = r.trim();
  if (r.length <= max) return r;
  const corte = r.slice(0, max - 1);
  return `${corte.slice(0, corte.lastIndexOf(' ') > 0 ? corte.lastIndexOf(' ') : corte.length).replace(/[,;:\s]+$/, '')}…`;
}
