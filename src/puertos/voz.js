// Puerto: voz natural (audios generados una vez con una voz neuronal y guardados).
// Lo implementa adaptadores/api/vozApi.js (API propia en /api/voz + Cache Storage del navegador).
// Lo usa aplicacion/voz.js; si algo falla, la app habla con la voz del navegador.

/**
 * Huella (SHA-256 en hexadecimal) de una clave de dominio/voz/vozNatural.js, o null si el
 * navegador no puede calcularla (p. ej. HTTP sin cifrar en la red local).
 * @callback HuellaDeClave
 * @param {string} clave
 * @returns {Promise<string|null>}
 */

/**
 * Audio ya generado: primero el guardado en este dispositivo y luego el del servidor. null si no hay.
 * @callback AudioGuardado
 * @param {string} huella
 * @param {{ soloLocal?: boolean }} [opciones]
 * @returns {Promise<Blob|null>}
 */

/**
 * Pide al servidor que genere el audio (una sola vez para todos) y lo guarda en este dispositivo.
 * Lanza un Error con `estado` (401, 503…) si no se pudo.
 * @callback GenerarAudio
 * @param {string} huella
 * @param {{ texto: string, lang: string, tono: string }} pedido
 * @param {string} token sesión Prolipa
 * @returns {Promise<Blob>}
 */

export const FUNCIONES_VOZ = ['huellaDeClave', 'audioGuardado', 'generarAudio'];
