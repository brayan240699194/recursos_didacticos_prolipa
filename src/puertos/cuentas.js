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
 * @property {string[]|null} [materias] asignaturas que el docente asignó a su curso (null = todas)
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
 * @typedef {Object} CursoDocente
 * @property {number} id
 * @property {string} grado          p. ej. 'g4'
 * @property {string} gradoNombre
 * @property {string} paralelo
 * @property {string} periodo        '2026-2027'
 * @property {string} institucion
 * @property {number} estudiantes
 * @property {string[]} materias     asignaturas asignadas ([] = aún no eligió: ve todas)
 */

/**
 * Contrato (todas asíncronas). Los errores llevan `estado` (código HTTP o 0 sin conexión):
 *  salud()                                           → { ok, bd }
 *  iniciarSesion(usuario, clave)                     → { token, usuario: UsuarioCuenta }
 *  leerProgreso(token)                               → { datos: object|null, actualizado: string|null }
 *  guardarProgreso(token, datos, actualizado)        → { guardado: true, actualizado }
 *                                                      | { conflicto: true, datos, actualizado } (el servidor tiene uno más reciente)
 *  miCurso(token)                                    → { grado, materias: string[]|null }
 *  cursosDocente(token)                              → { rol, cursos: CursoDocente[] } (403 si no es docente)
 *  guardarMateriasCurso(token, curso, materias)      → { curso, materias } ([] = el curso ve todas)
 *  tokenPanelFirebase(token)                         → token personalizado de Firebase (panel completo; 403 si no es docente, 503 sin configurar)
 *  enviarResultado(token, intento)                   → { guardado: true } (resultado de un juego terminado; repetir el mismo idCliente no duplica)
 *  reporteDocente(token, filtros)                    → { rol, filas, limite, catalogo: { cursos, estudiantes } } (403 si no es docente; filtros: institucion, grado, curso, estudiante, materia, desde, hasta)
 *  preguntasBanco({ grado, materia, cantidad })      → { preguntas: PreguntaBanco[], total }
 *  materiasBanco(grado)                              → { materias: [{ id, nombre, preguntas }] }
 */

/** Funciones que todo adaptador de cuentas debe exportar (lo comprueba tests/arquitectura.test.mjs). */
export const FUNCIONES_CUENTAS = ['salud', 'iniciarSesion', 'leerProgreso', 'guardarProgreso', 'miCurso', 'cursosDocente', 'guardarMateriasCurso', 'tokenPanelFirebase', 'enviarResultado', 'reporteDocente', 'preguntasBanco', 'materiasBanco'];
