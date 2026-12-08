// Adaptador del puerto de contenido (puertos/contenido.js) en este navegador (localStorage).
// Es el «modo local» del panel: sirve para probar sin Firebase; los cambios no salen del equipo.
// También lee el borrador del panel (cambios sin publicar) para la vista previa del estudiante.
import { local } from './almacenamiento.js';

const CLAVE_LOCAL = 'admin:curriculo';
const CLAVE_RESPALDOS = 'admin:respaldos';
const CLAVE_BORRADOR_LOCAL = 'admin:borrador';

/** Clave completa (con prefijo) del borrador del panel en localStorage. */
export const CLAVE_BORRADOR = `aa:${CLAVE_BORRADOR_LOCAL}`;

/** Borrador del panel guardado en este navegador (o null). */
export const leerBorrador = () => local.get(CLAVE_BORRADOR_LOCAL);

async function respaldar() {
  const actual = local.get(CLAVE_LOCAL);
  if (!actual) return;
  const lista = [{ id: new Date().toISOString(), fecha: new Date().toISOString(), autor: 'modo local', data: actual }, ...local.get(CLAVE_RESPALDOS, [])];
  local.set(CLAVE_RESPALDOS, lista.slice(0, 2)); // localStorage es pequeño: solo las 2 últimas
}

/** @type {import('../../puertos/contenido.js').RepositorioContenido & { vaciar: () => Promise<void> }} */
export const contenidoLocal = {
  remoto: false,
  leerPublicado: async () => local.get(CLAVE_LOCAL),
  publicar: async (limpio) => local.set(CLAVE_LOCAL, limpio),
  respaldar,
  listarRespaldos: async () => local.get(CLAVE_RESPALDOS, []).map(({ id, fecha, autor }) => ({ id, fecha, autor })),
  leerRespaldo: async (id) => local.get(CLAVE_RESPALDOS, []).find((r) => r.id === id)?.data || null,
  /** Borra lo publicado en este navegador (vuelve al contenido base). */
  vaciar: async () => local.remove(CLAVE_LOCAL),
};
