// Casos de uso de las cuentas Prolipa: iniciar sesión, sincronizar el progreso y practicar con el
// banco de preguntas. La API vive en adaptadores/api/servidorApi.js y cumple puertos/cuentas.js.
// El token de cada perfil se guarda aparte (aa:token:<perfilId>): nunca va en el respaldo exportable.
import * as api from '../adaptadores/api/servidorApi.js';
import { local } from '../adaptadores/local/almacenamiento.js';
import { actividadDesdeBanco } from '../dominio/cuentas/cuentas.js';

const claveToken = (perfilId) => `token:${perfilId}`;

export const leerToken = (perfilId) => (perfilId ? local.get(claveToken(perfilId), null) : null);
export const guardarToken = (perfilId, token) => local.set(claveToken(perfilId), token);
export const borrarToken = (perfilId) => local.remove(claveToken(perfilId));

/** true si el error indica que la sesión terminó (hay que volver a entrar). */
export const esSesionVencida = (e) => e?.estado === 401;
/** true si el error es de conexión (sin internet o sin API). */
export const esSinConexion = (e) => !e?.estado || e.estado >= 500 || e.estado === 404;

/** { token, usuario }. Lanza Error con mensaje para el usuario. */
export function entrar(usuario, clave) {
  const u = String(usuario || '').trim();
  if (!u || !clave) return Promise.reject(new Error('Escribe tu usuario y tu contraseña.'));
  return api.iniciarSesion(u, clave);
}

export const traerProgreso = (token) => api.leerProgreso(token);
export const subirProgreso = (token, datos, actualizado) => api.guardarProgreso(token, datos, actualizado);

// Materias con banco por grado: una consulta por grado y sesión de la app (si falla, se reintenta luego).
const cacheMaterias = new Map();
export function materiasConBanco(grado) {
  if (!grado) return Promise.resolve([]);
  if (!cacheMaterias.has(grado)) {
    const p = api.materiasBanco(grado).then((r) => r.materias);
    p.catch(() => cacheMaterias.delete(grado));
    cacheMaterias.set(grado, p);
  }
  return cacheMaterias.get(grado);
}

/** Actividad «opcion-multiple» con preguntas nuevas del banco. Lanza si no hay preguntas válidas. */
export async function practicaDelBanco({ grado, materia, nombreMateria, cantidad = 10 }) {
  const { preguntas } = await api.preguntasBanco({ grado, materia, cantidad });
  const actividad = actividadDesdeBanco(preguntas, nombreMateria);
  if (!actividad.preguntas.length) throw new Error('Todavía no hay preguntas de tus libros para esta asignatura.');
  return actividad;
}
