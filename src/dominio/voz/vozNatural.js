// Voz natural (audio generado una vez con una voz neuronal y guardado): reglas puras compartidas por
// la app (ui/hooks/useSpeechSynthesis.js → aplicacion/voz.js) y el servidor (servidor/voz.js).
//
// Cada texto se identifica por su «clave» (voz | tono | texto limpio). La huella SHA-256 de la clave
// es el nombre del audio: si dos pantallas dicen lo mismo, se reutiliza el mismo archivo.

/** Voz neuronal por idioma (Azure). Idiomas sin voz → se usa la voz del navegador. */
export const VOCES_NATURALES = {
  es: 'es-EC-AndreaNeural',
  en: 'en-US-JennyNeural',
};

/** Textos más largos no se generan (lecturas largas se piden por oraciones o trozos). */
export const MAX_CARACTERES_VOZ = 1000;

/** Tonos de personaje (`voz` en `hablar`) → ajuste de tono en SSML. */
export const TONOS_VOZ = { normal: '+0%', aguda: '+25%', grave: '-18%' };

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;

/** Texto que se envía a sintetizar: sin emojis ni espacios repetidos. */
export function limpiarTextoVoz(texto) {
  return String(texto ?? '').replace(EMOJI, ' ').replace(/\s+/g, ' ').trim();
}

/** Nombre de la voz neuronal para un idioma (`es-EC`, `en-US`…), o null si no hay. */
export function vozNaturalPara(lang = 'es-EC') {
  return VOCES_NATURALES[String(lang).slice(0, 2).toLowerCase()] || null;
}

export const tonoValido = (tono) => (Object.hasOwn(TONOS_VOZ, tono) ? tono : 'normal');

/**
 * Clave única del audio, o null si el texto no se puede generar (vacío, muy largo, sin letras o
 * idioma sin voz natural).
 */
export function claveVoz(texto, lang = 'es-EC', tono = 'normal') {
  const voz = vozNaturalPara(lang);
  const limpio = limpiarTextoVoz(texto);
  if (!voz || !limpio || limpio.length > MAX_CARACTERES_VOZ || !/[\p{L}\p{N}]/u.test(limpio)) return null;
  return `${voz}|${tonoValido(tono)}|${limpio}`;
}

/** Separa una clave en sus partes. */
export function partesDeClave(clave) {
  const [voz, tono, ...resto] = String(clave).split('|');
  return { voz, tono, texto: resto.join('|') };
}

export const esHuellaVoz = (h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);

const escaparXml = (t) => t.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

/** Documento SSML para la clave (lo que se envía al servicio de voz). */
export function ssmlDeClave(clave) {
  const { voz, tono, texto } = partesDeClave(clave);
  const idioma = voz.split('-').slice(0, 2).join('-');
  const t = escaparXml(texto);
  const cuerpo = tono === 'normal' ? t : `<prosody pitch="${TONOS_VOZ[tono]}">${t}</prosody>`;
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${idioma}"><voice name="${voz}">${cuerpo}</voice></speak>`;
}

/**
 * Marcas para resaltar palabras mientras suena un audio (no hay eventos de palabra): inicio de cada
 * palabra en el texto original y el momento (0–1) en que empieza, según su largo y las pausas.
 */
export function marcasDePalabras(texto) {
  const marcas = [];
  const re = /\S+/g;
  let m;
  let total = 0;
  while ((m = re.exec(String(texto ?? '')))) {
    const p = m[0];
    const peso = Math.max(2, p.replace(/[^\p{L}\p{N}]/gu, '').length) + (/[.!?…;:]["”»')\]]*$/.test(p) ? 4 : /,$/.test(p) ? 2 : 0) + 1;
    marcas.push({ inicio: m.index, desde: total });
    total += peso;
  }
  return total ? marcas.map((x) => ({ inicio: x.inicio, desde: x.desde / total })) : [];
}

/** Carácter de inicio de la palabra que suena en la fracción `f` (0–1) del audio, o -1. */
export function palabraEnFraccion(marcas, f) {
  let k = -1;
  for (let i = 0; i < marcas.length && marcas[i].desde <= f; i++) k = i;
  return k < 0 ? -1 : marcas[k].inicio;
}

/** Primer día del mes (UTC) de `ahora`, para contar los caracteres generados en el mes. */
export function inicioDeMes(ahora = Date.now()) {
  const d = new Date(ahora);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}
