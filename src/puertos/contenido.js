// Puerto: dónde se guarda el contenido publicado (currículo) y sus respaldos.
// Lo implementan adaptadores/firebase/contenidoFirestore.js (todos los equipos) y
// adaptadores/local/contenidoLocal.js (solo este navegador, para probar el panel).
// Para cambiar de proveedor basta con escribir otro adaptador que cumpla este contrato.

/**
 * @typedef {Object} ResumenRespaldo
 * @property {string} id
 * @property {string} fecha  ISO 8601
 * @property {string} autor
 */

/**
 * @typedef {Object} RepositorioContenido
 * @property {boolean} remoto  true = lo publicado llega a todos los equipos (exige administrador en el servidor)
 * @property {() => Promise<object|null>} leerPublicado  currículo publicado o null si aún no hay
 * @property {(curriculo: object) => Promise<void>} publicar  reemplaza lo publicado (todo o nada)
 * @property {(autor?: string) => Promise<void>} respaldar  guarda una copia de lo publicado antes de reemplazarlo
 * @property {() => Promise<ResumenRespaldo[]>} listarRespaldos  más reciente primero
 * @property {(id: string) => Promise<object|null>} leerRespaldo
 */

/** Métodos que todo adaptador de contenido debe tener (lo comprueba tests/arquitectura.test.mjs). */
export const METODOS_CONTENIDO = ['leerPublicado', 'publicar', 'respaldar', 'listarRespaldos', 'leerRespaldo'];
