// Adaptador entre `req`/`res` de Node (Vercel o el servidor de Vite) y `manejar` de rutas.js.
import { manejar as manejarPorDefecto } from './rutas.js';

export const LIMITE_CUERPO = 1024 * 1024; // 1 MB

const ERROR_GRANDE = 'La solicitud es demasiado grande.';
const ERROR_JSON = 'La solicitud no es válida.';

class ErrorCuerpo extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

/** Lee el cuerpo como JSON con límite de tamaño. Vacío → null. */
export async function leerCuerpo(req, limite = LIMITE_CUERPO) {
  const declarado = Number(req.headers?.['content-length']);
  if (declarado > limite) throw new ErrorCuerpo(413, ERROR_GRANDE);
  const partes = [];
  let total = 0;
  for await (const parte of req) {
    total += parte.length;
    if (total > limite) throw new ErrorCuerpo(413, ERROR_GRANDE);
    partes.push(parte);
  }
  const texto = Buffer.concat(partes).toString('utf8').trim();
  if (!texto) return null;
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErrorCuerpo(400, ERROR_JSON);
  }
}

function enviar(res, estado, datos, cabeceras = {}) {
  if (res.headersSent) return;
  if (Buffer.isBuffer(datos)) { // audio u otro binario: tal cual, con el Content-Type que trae
    res.statusCode = estado;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    for (const [k, v] of Object.entries(cabeceras)) res.setHeader(k, v);
    res.setHeader('Content-Length', datos.length);
    res.end(datos);
    return;
  }
  const cuerpo = JSON.stringify(datos);
  res.statusCode = estado;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(cabeceras)) res.setHeader(k, v);
  res.setHeader('Content-Length', Buffer.byteLength(cuerpo));
  res.end(cuerpo);
}

/**
 * Atiende una petición. `ruta` es la ruta sin «/api» (p. ej. '/salud'); si no se da, se toma de req.url.
 * No usa `req.body` (en Vercel es un analizador perezoso): lee el flujo directamente.
 */
export async function atenderNode(req, res, ruta, manejar = manejarPorDefecto) {
  const url = new URL(req.url || '/', 'http://localhost');
  const metodo = (req.method || 'GET').toUpperCase();
  let cuerpo = null;
  if (metodo === 'POST' || metodo === 'PUT' || metodo === 'PATCH') {
    try {
      cuerpo = await leerCuerpo(req);
    } catch (e) {
      if (e instanceof ErrorCuerpo) return enviar(res, e.estado, { error: e.message }, { 'Cache-Control': 'no-store' });
      throw e;
    }
  }
  const { estado, datos, cabeceras } = await manejar({
    metodo,
    ruta: ruta ?? url.pathname.replace(/^\/api(?=\/|$)/, ''),
    consulta: Object.fromEntries(url.searchParams),
    cuerpo,
    cabeceras: req.headers || {},
    ip: req.socket?.remoteAddress || null,
  });
  enviar(res, estado, datos, cabeceras);
}

/** Crea el handler `(req, res)` para un archivo de api/ (Vercel). */
export const funcionVercel = (ruta) => (req, res) =>
  atenderNode(req, res, ruta).catch((e) => {
    console.error('[api] fallo inesperado:', e);
    enviar(res, 500, { error: 'Ocurrió un error en el servidor. Intenta de nuevo.' });
  });
