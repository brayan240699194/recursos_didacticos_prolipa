// Puerto: cuentas Prolipa (usuario + contraseña), progreso en la nube y banco de preguntas.
// Lo implementa adaptadores/api/servidorApi.js (API propia en /api/...). Las pantallas lo usan a
// través de aplicacion/cuentas.js. Sin conexión, cada función lanza un Error con un mensaje para
// el usuario; la app sigue funcionando con los perfiles locales.

/**
 * @typedef {Object} UsuarioCuenta
 * @property {string|number} id
 * @property {string} usuario
 * @property {string} nombres
 * @property {string} apellidos
 * @property {'estudiante'|'docente'|'admin'} rol
 * @property {string|null} grado     p. ej. 'g4'
 * @property {string} [avatar]
 * @property {string} [emoji]
 */

/**
 * @typedef {Object} PreguntaBanco
 * @property {string} pregunta
 * @property {string[]} opciones
 * @property {number} correcta       índice de la opción correcta
 * @property {string} [explicacion]
 * @property {string} [tema]
 * @property {string} [libro]
 */

/**
 * Contrato (todas asíncronas). Los errores llevan `estado` (código HTTP o 0 sin conexión):
 *  salud()                                           → { ok, bd }
 *  iniciarSesion(usuario, clave)                     → { token, usuario: UsuarioCuenta }
 *  leerProgreso(token)                               → { datos: object|null, actualizado: string|null }
 *  guardarProgreso(token, datos, actualizado)        → { guardado: true, actualizado }
 *                                                      | { conflicto: true, datos, actualizado } (el servidor tiene uno más reciente)
 *  preguntasBanco({ grado, materia, cantidad })      → { preguntas: PreguntaBanco[], total }
 *  materiasBanco(grado)                              → { materias: [{ id, nombre, preguntas }] }
 */

/** Funciones que todo adaptador de cuentas debe exportar (lo comprueba tests/arquitectura.test.mjs). */
export const FUNCIONES_CUENTAS = ['salud', 'iniciarSesion', 'leerProgreso', 'guardarProgreso', 'preguntasBanco', 'materiasBanco'];
