// Adaptador de voz natural (puertos/voz.js) sobre /api/voz. Cada audio se guarda en Cache Storage
// con su URL de lectura (GET ?h=huella), así se vuelve a escuchar al instante y sin internet.

const CACHE = 'aa-voz-v1';
const ESPERA_LEER_MS = 4000;
const ESPERA_GENERAR_MS = 15000;

const urlApi = (ruta) => new URL(`api/${ruta}`, typeof document !== 'undefined' ? document.baseURI : 'http://localhost/').toString();
const urlAudio = (huella) => urlApi(`voz?h=${huella}`);

async function abrirCache() {
  try {
    return typeof caches !== 'undefined' ? await caches.open(CACHE) : null;
  } catch {
    return null;
  }
}

async function pedir(url, opciones, espera) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), espera);
  try {
    return await fetch(url, { ...opciones, signal: control.signal });
  } catch {
    return null; // sin conexión o tardó demasiado
  } finally {
    clearTimeout(reloj);
  }
}

const esAudio = (r) => Boolean(r?.ok && /^audio\//.test(r.headers.get('Content-Type') || ''));

async function guardar(huella, blob) {
  const c = await abrirCache();
  try {
    await c?.put(urlAudio(huella), new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/mpeg' } }));
  } catch {
    /* sin espacio: se vuelve a pedir la próxima vez */
  }
}

export async function huellaDeClave(clave) {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
    return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

export async function audioGuardado(huella, { soloLocal = false } = {}) {
  const c = await abrirCache();
  const local = await c?.match(urlAudio(huella)).catch(() => null);
  if (local) return local.blob();
  if (soloLocal) return null;
  const r = await pedir(urlAudio(huella), {}, ESPERA_LEER_MS);
  if (!esAudio(r)) return null;
  const blob = await r.blob();
  await guardar(huella, blob);
  return blob;
}

export async function generarAudio(huella, { texto, lang, tono }, token) {
  const r = await pedir(urlApi('voz'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ texto, lang, tono }),
    cache: 'no-store',
  }, ESPERA_GENERAR_MS);
  if (!esAudio(r)) {
    const e = new Error('No se pudo generar la voz natural.');
    e.estado = r?.status || 0;
    throw e;
  }
  const blob = await r.blob();
  await guardar(huella, blob);
  return blob;
}
