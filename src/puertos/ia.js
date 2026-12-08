// Puerto: proveedor de inteligencia artificial que genera texto (o JSON con un esquema).
// Lo implementa adaptadores/ia/gemini.js. aplicacion/ia.js arma las consignas y valida
// las respuestas; el proveedor solo envía la solicitud y devuelve el texto.

/**
 * @typedef {Object} SolicitudIA
 * @property {string} apiKey
 * @property {string} modelo       modelo preferido (el adaptador puede probar otros si falla)
 * @property {string} sistema      instrucciones del sistema
 * @property {Array<{text: string}|{inlineData: {mimeType: string, data: string}}>} partes
 * @property {object} [esquema]    si se da, la respuesta es JSON con esa forma
 * @property {number} [temperatura]
 * @property {number} [maxMs]      tiempo máximo por intento
 */

/** @typedef {(solicitud: SolicitudIA) => Promise<string>} ProveedorIA */

/** Nombre de la función que exporta cada adaptador de IA. */
export const FUNCION_IA = 'generarTexto';
