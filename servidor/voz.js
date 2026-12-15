// Voz natural en el servidor: huella del texto, configuración y llamada a Azure Speech (REST, sin SDK).
// La clave de Azure vive solo aquí (variables AZURE_VOZ_CLAVE y AZURE_VOZ_REGION): nunca llega al navegador.
import { createHash } from 'node:crypto';
import { ssmlDeClave } from '../src/dominio/voz/vozNatural.js';

/** Caracteres por mes que se permiten generar (el plan gratuito F0 de Azure da 500 000). */
export const LIMITE_MES_POR_DEFECTO = 450000;
const ESPERA_MS = 12000;

export const huellaDe = (clave) => createHash('sha256').update(clave, 'utf8').digest('hex');

/** `{ clave, region, limiteMes }` o null si la voz natural no está configurada. */
export function configVoz(env = process.env) {
  const clave = String(env.AZURE_VOZ_CLAVE || '').trim();
  const region = String(env.AZURE_VOZ_REGION || '').trim();
  if (!clave || !/^[a-z0-9]+$/.test(region)) return null;
  const limite = Number(env.VOZ_LIMITE_MES);
  return { clave, region, limiteMes: Number.isFinite(limite) && limite > 0 ? limite : LIMITE_MES_POR_DEFECTO };
}

/** Pide el audio MP3 de una clave (ver dominio/voz/vozNatural.js) a Azure. Devuelve un Buffer. */
export async function sintetizarAzure({ clave, region }, claveTexto, f = fetch) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), ESPERA_MS);
  try {
    const r = await f(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': clave,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'recursos-didacticos',
      },
      body: ssmlDeClave(claveTexto),
      signal: control.signal,
    });
    if (!r.ok) {
      const e = new Error(`Azure respondió ${r.status}`);
      e.estado = r.status;
      throw e;
    }
    const audio = Buffer.from(await r.arrayBuffer());
    if (!audio.length) throw new Error('Azure devolvió un audio vacío');
    return audio;
  } finally {
    clearTimeout(reloj);
  }
}
