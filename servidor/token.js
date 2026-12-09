// Tokens de sesión firmados con HMAC-SHA256 (sin dependencias).
// Formato: base64url(JSON { uid, rol, exp }) + '.' + base64url(firma). `exp` en segundos Unix.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const VIGENCIA_SEGUNDOS = 30 * 24 * 60 * 60; // 30 días

function secreto(valor = process.env.SESION_SECRETO) {
  if (!valor || valor.length < 16) {
    const error = new Error('Falta SESION_SECRETO (mínimo 16 caracteres).');
    error.code = 'SIN_CONFIGURACION';
    throw error;
  }
  return valor;
}

const firmar = (texto, clave) => createHmac('sha256', clave).update(texto).digest('base64url');

/** Crea un token para `{ uid, rol }`. `ahora` en milisegundos (inyectable para pruebas). */
export function crearToken({ uid, rol }, { ahora = Date.now(), clave } = {}) {
  const exp = Math.floor(ahora / 1000) + VIGENCIA_SEGUNDOS;
  const cuerpo = Buffer.from(JSON.stringify({ uid, rol, exp })).toString('base64url');
  return `${cuerpo}.${firmar(cuerpo, secreto(clave))}`;
}

/** Devuelve `{ uid, rol, exp }` si el token es válido y vigente; si no, null. */
export function verificarToken(token, { ahora = Date.now(), clave } = {}) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const partes = token.split('.');
  if (partes.length !== 2 || !partes[0] || !partes[1]) return null;
  const [cuerpo, firma] = partes;
  const esperada = Buffer.from(firmar(cuerpo, secreto(clave)));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return null;
  let datos;
  try {
    datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!datos || !Number.isInteger(datos.uid) || typeof datos.exp !== 'number') return null;
  if (datos.exp * 1000 <= ahora) return null;
  return datos;
}

/** Extrae el token de la cabecera `Authorization: Bearer …`. */
export function tokenDeCabecera(valor) {
  const m = /^Bearer\s+(\S+)$/i.exec(String(valor || '').trim());
  return m ? m[1] : null;
}
