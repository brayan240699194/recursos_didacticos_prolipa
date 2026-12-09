// Límite de intentos de inicio de sesión (lógica pura, sin base de datos).
// Se cuentan los fallos por usuario y por IP en la tabla `intentos_acceso`; al pasar el máximo dentro
// de la ventana, esa clave queda bloqueada un rato. Vive en la base (no en memoria) porque en Vercel
// cada petición puede caer en una instancia distinta.

const MINUTO = 60 * 1000;

export const REGLAS = {
  // 5 fallos en 15 minutos bloquean ese usuario 15 minutos (aunque luego acierte la contraseña).
  usuario: { maxFallos: 5, ventanaMs: 15 * MINUTO, bloqueoMs: 15 * MINUTO },
  // 20 fallos desde la misma IP (contra cualquier usuario) la bloquean 15 minutos.
  ip: { maxFallos: 20, ventanaMs: 15 * MINUTO, bloqueoMs: 15 * MINUTO },
};

const ms = (v) => (v ? new Date(v).getTime() : 0);

/** Claves de la tabla para un intento. La IP es opcional (en local puede no conocerse). */
export function clavesDeIntento(usuario, ip) {
  const claves = { usuario: `u:${String(usuario).toLowerCase()}`.slice(0, 80) };
  if (ip) claves.ip = `ip:${String(ip)}`.slice(0, 80);
  return claves;
}

/** Primera IP de `x-forwarded-for` (la pone Vercel), o la del socket. */
export function ipDe(cabeceras = {}, ipSocket = null) {
  const reenviada = String(cabeceras['x-forwarded-for'] || '').split(',')[0].trim();
  return reenviada || String(cabeceras['x-real-ip'] || '').trim() || ipSocket || null;
}

/** Milisegundos que le quedan de bloqueo a una fila (0 si no está bloqueada). */
export function bloqueoRestante(fila, ahora) {
  return Math.max(0, ms(fila?.bloqueado_hasta) - ahora);
}

/** Estado nuevo de una fila tras un fallo: `{ fallos, primer_fallo, bloqueado_hasta }` (fechas Date). */
// Si la fila tuvo un bloqueo que ya venció, o la ventana pasó, la cuenta empieza de nuevo.
export function trasFallo(fila, ahora, regla) {
  const vigente = Boolean(fila) && !fila.bloqueado_hasta && ahora - ms(fila.primer_fallo) < regla.ventanaMs;
  const fallos = vigente ? Number(fila.fallos) + 1 : 1;
  const primer = vigente ? new Date(ms(fila.primer_fallo)) : new Date(ahora);
  return {
    fallos,
    primer_fallo: primer,
    bloqueado_hasta: fallos >= regla.maxFallos ? new Date(ahora + regla.bloqueoMs) : null,
  };
}

/** Mensaje para el usuario, con los minutos redondeados hacia arriba. */
export function mensajeBloqueo(restanteMs) {
  const minutos = Math.max(1, Math.ceil(restanteMs / MINUTO));
  return `Demasiados intentos. Espera ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e intenta de nuevo.`;
}
