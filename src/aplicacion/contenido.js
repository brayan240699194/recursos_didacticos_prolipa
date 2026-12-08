// Casos de uso del contenido: qué ve el estudiante y cómo publica el docente.
// Origen: JSON base (public/curriculo-data.json) + cambios del panel, guardados en
//  - Firestore si Firebase está configurado (llegan a todos los equipos), o
//  - este navegador ("modo local", solo para probar el panel).
// Las pantallas solo importan este archivo; los detalles de cada proveedor viven en adaptadores/.
import { modoFirebase } from '../adaptadores/firebase/cliente.js';
import { contenidoFirestore } from '../adaptadores/firebase/contenidoFirestore.js';
import { entrar, esAdminEnServidor, observarSesion, recuperarClave, salir } from '../adaptadores/firebase/sesion.js';
import { CLAVE_BORRADOR, contenidoLocal, leerBorrador } from '../adaptadores/local/contenidoLocal.js';
import { cargarBase } from '../adaptadores/web/curriculoBase.js';
import { conDemos, esCurriculoValido } from '../dominio/contenido/curriculo.js';

export { CLAVE_BORRADOR, cargarBase, entrar, esCurriculoValido, modoFirebase, observarSesion, recuperarClave, salir };

/** Repositorio vigente (puertos/contenido.js): Firestore o este navegador. */
const repositorio = async () => ((await modoFirebase()) ? contenidoFirestore : contenidoLocal);

/** ¿Esta pestaña es una vista previa del borrador del admin? (#/practica/…?borrador=1) */
export function esVistaBorrador() {
  return typeof location !== 'undefined' && /[?&]borrador=1(&|$)/.test(location.hash || '');
}

/** Contenido que ve el estudiante: borrador (vista previa) > publicado > base. Nunca falla si hay base. */
export async function cargarCurriculo() {
  const base = await cargarBase();
  // Vista previa desde el admin: muestra los cambios sin publicar de este navegador.
  if (esVistaBorrador()) {
    const b = leerBorrador();
    if (b && esCurriculoValido(b)) return conDemos(b, base);
  }
  const repo = await repositorio();
  if (repo.remoto) {
    try {
      const d = await Promise.race([repo.leerPublicado(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
      if (d) return conDemos(d, base);
    } catch (e) {
      console.warn('Firestore no disponible, se usa el contenido base', e);
    }
    return base;
  }
  const guardado = await repo.leerPublicado();
  return guardado ? conDemos(guardado, base) : base;
}

// ---------------------------------------------------------------------------
//  Seguridad del panel (tríada CIA)
//   · Confidencialidad: solo administradores (doc admins/<uid>) pueden publicar; el rol se
//     vuelve a comprobar contra el servidor justo antes de cada escritura.
//   · Integridad: la escritura es atómica y las reglas de Firestore validan la forma.
//   · Disponibilidad: antes de publicar se guarda un respaldo de la versión vigente.
// ---------------------------------------------------------------------------

/** ¿Se permite el panel sin Firebase? Solo en desarrollo, en localhost o con VITE_ADMIN_LOCAL=true. */
export function adminLocalPermitido() {
  if (import.meta.env.DEV || import.meta.env.VITE_ADMIN_LOCAL === 'true') return true;
  return ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);
}

/** Comprueba en el servidor (sin caché) que la sesión actual sigue siendo de un administrador. */
export async function verificarAdmin() {
  return (await modoFirebase()) ? esAdminEnServidor() : adminLocalPermitido();
}

/** Lista de respaldos disponibles (más reciente primero): [{ id, fecha, autor }]. */
export const listarRespaldos = async () => (await repositorio()).listarRespaldos();
export const leerRespaldo = async (id) => (await repositorio()).leerRespaldo(id);

export async function guardarCurriculo(data, { autor } = {}) {
  if (!esCurriculoValido(data)) throw new Error('el contenido no tiene la estructura esperada');
  if (!(await verificarAdmin())) throw new Error('tu sesión ya no tiene permisos de administrador. Vuelve a iniciar sesión.');
  const limpio = JSON.parse(JSON.stringify({ ...data, actualizado: new Date().toISOString().slice(0, 10) }));
  const repo = await repositorio();
  try {
    await repo.respaldar(autor);
  } catch (e) {
    // Sin respaldo no se publica: protege la disponibilidad de la versión vigente.
    const permisos = e?.code === 'permission-denied' || /insufficient permissions/i.test(e?.message || '');
    throw new Error(
      permisos
        ? 'Firebase no permite crear el respaldo previo: faltan las reglas de «respaldos». Publica el archivo firestore.rules en Firebase (consola → Firestore → Reglas → Publicar). No se publicó nada.'
        : `no se pudo crear el respaldo previo (${e.message}). No se publicó nada.`,
    );
  }
  await repo.publicar(limpio);
}

/** Vuelve al contenido base (lo publicado queda en los respaldos). */
export async function restablecerCurriculo({ autor } = {}) {
  if (await modoFirebase()) return guardarCurriculo(await cargarBase(), { autor });
  await contenidoLocal.respaldar();
  await contenidoLocal.vaciar();
}
