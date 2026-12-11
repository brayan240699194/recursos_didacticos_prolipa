// Casos de uso de las cuentas Prolipa: iniciar sesión y sincronizar el progreso. La API vive en adaptadores/api/servidorApi.js y cumple puertos/cuentas.js.
// El token de cada perfil se guarda aparte (aa:token:<perfilId>): nunca va en el respaldo exportable.
import * as api from '../adaptadores/api/servidorApi.js';
import { local } from '../adaptadores/local/almacenamiento.js';
import { entrarConToken } from '../adaptadores/firebase/sesion.js';
import { modoFirebase } from '../adaptadores/firebase/cliente.js';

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

/** Asignaturas que el docente asignó al curso del estudiante: { grado, materias: string[]|null }. */
export const traerMiCurso = (token) => api.miCurso(token);

// ---------- Panel del docente con la cuenta Prolipa («Mis cursos») ----------
// La sesión del panel es aparte de los perfiles de estudiante: { token, usuario }.
const CLAVE_SESION_PANEL = 'sesion-panel';
const ROLES_PANEL = ['docente', 'admin'];

export const leerSesionPanel = () => {
  const s = local.get(CLAVE_SESION_PANEL, null);
  return s?.token && s?.usuario ? s : null;
};
export const borrarSesionPanel = () => local.remove(CLAVE_SESION_PANEL);
/** Guarda `{ token, usuario }` de un docente para abrir el panel (inicio de sesión único). */
export const guardarSesionPanel = (datos) => local.set(CLAVE_SESION_PANEL, datos);
/** true si la cuenta Prolipa entra al panel (docente o administrador de institución) y no a la app. */
export const esCuentaDePanel = (usuario) => ROLES_PANEL.includes(usuario?.rol);

/** Entra al panel con la cuenta Prolipa. Solo docentes y administradores. Devuelve { token, usuario }. */
export async function entrarPanel(usuario, clave) {
  const sesion = await entrar(usuario, clave);
  if (!ROLES_PANEL.includes(sesion.usuario?.rol)) {
    throw new Error('Esta cuenta es de estudiante. El panel es solo para docentes.');
  }
  const datos = { token: sesion.token, usuario: sesion.usuario };
  local.set(CLAVE_SESION_PANEL, datos);
  return datos;
}

/**
 * Abre el panel completo para el docente: pide al servidor un token de Firebase y entra con él.
 * Devuelve true si entró; false si no hay Firebase o el servidor no tiene la cuenta de servicio
 * (entonces el docente solo ve «Mis cursos»). Lanza el error si la sesión Prolipa venció (401).
 */
export async function abrirPanelCompleto(sesion) {
  if (!sesion?.token || !(await modoFirebase())) return false;
  try {
    await entrarConToken(await api.tokenPanelFirebase(sesion.token));
    return true;
  } catch (e) {
    if (esSesionVencida(e)) throw e;
    console.warn('[panel] sin acceso completo:', e?.message || e);
    return false;
  }
}

export const cursosDocente = (token) => api.cursosDocente(token);
/** Resultados de los juegos de los cursos del docente: { filas, limite }. Filtros: curso, materia, desde, hasta. */
export const reporteDocente = (token, filtros) => api.reporteDocente(token, filtros);
export const guardarMateriasCurso = (token, curso, materias) => api.guardarMateriasCurso(token, curso, materias);
