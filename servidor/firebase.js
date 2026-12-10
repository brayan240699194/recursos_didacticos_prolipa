// Tokens personalizados de Firebase Authentication firmados en el servidor (sin dependencias).
// Permiten que un docente con cuenta Prolipa entre al panel completo: el cliente llama a
// signInWithCustomToken y firestore.rules le da permiso de escritura por el reclamo `prolipa`.
// La cuenta de servicio va en FIREBASE_CUENTA_SERVICIO: el JSON que descarga la consola de Firebase
// («Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada»), tal cual o en base64.
import { createSign } from 'node:crypto';

const AUDIENCIA = 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';
export const VIGENCIA_TOKEN_FIREBASE = 60 * 60; // máximo permitido por Firebase: 1 hora

function errorConfiguracion(mensaje) {
  const e = new Error(mensaje);
  e.code = 'SIN_CONFIGURACION';
  return e;
}

/** Lee `{ client_email, private_key }` del texto de la variable (JSON o base64 de JSON). */
export function leerCuentaServicio(valor = process.env.FIREBASE_CUENTA_SERVICIO) {
  if (!valor || !valor.trim()) throw errorConfiguracion('Falta FIREBASE_CUENTA_SERVICIO.');
  let texto = valor.trim();
  if (!texto.startsWith('{')) texto = Buffer.from(texto, 'base64').toString('utf8');
  let datos;
  try {
    datos = JSON.parse(texto);
  } catch {
    throw errorConfiguracion('FIREBASE_CUENTA_SERVICIO no es un JSON válido.');
  }
  const clave = typeof datos?.private_key === 'string' ? datos.private_key.replace(/\\n/g, '\n') : '';
  if (typeof datos?.client_email !== 'string' || !clave.includes('PRIVATE KEY'))
    throw errorConfiguracion('FIREBASE_CUENTA_SERVICIO no tiene client_email y private_key.');
  return { email: datos.client_email, clave };
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

/**
 * Token personalizado (JWT RS256) para `uid` con reclamos propios (`claims`).
 * `ahora` en milisegundos; `cuenta` = resultado de leerCuentaServicio (inyectable en pruebas).
 */
export function crearTokenFirebase(uid, claims = {}, { ahora = Date.now(), cuenta = leerCuentaServicio() } = {}) {
  const iat = Math.floor(ahora / 1000);
  const cuerpo = { iss: cuenta.email, sub: cuenta.email, aud: AUDIENCIA, iat, exp: iat + VIGENCIA_TOKEN_FIREBASE, uid, claims };
  const sinFirma = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64(cuerpo)}`;
  const firma = createSign('RSA-SHA256').update(sinFirma).sign(cuenta.clave, 'base64url');
  return `${sinFirma}.${firma}`;
}
