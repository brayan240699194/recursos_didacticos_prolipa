// Sesión de los administradores con Firebase Authentication.
// Un usuario es administrador si existe el documento admins/<uid> o si es un docente con cuenta
// Prolipa (token personalizado del servidor con el reclamo `prolipa`); ver firestore.rules.
import { obtenerFirebase } from './cliente.js';

const ROLES_PROLIPA = ['docente', 'admin'];

/** Rol Prolipa del usuario de Firebase ('docente' | 'admin') o null. `fresco` pide un token nuevo. */
async function rolProlipa(u, fresco = false) {
  const r = (await u.getIdTokenResult(fresco)).claims?.prolipa;
  return ROLES_PROLIPA.includes(r) ? r : null;
}

/** Escucha la sesión: cb(usuario | null, hayFirebase). Devuelve la función para dejar de escuchar. */
export async function observarSesion(cb) {
  const f = await obtenerFirebase();
  if (!f) return cb(null, false);
  return f.authMod.onAuthStateChanged(f.auth, async (u) => {
    if (!u) return cb(null, true);
    try {
      const prolipa = await rolProlipa(u);
      if (prolipa) return cb({ email: u.email, uid: u.uid, admin: true, prolipa }, true);
      const { doc, getDoc } = f.mod;
      const a = await getDoc(doc(f.db, 'admins', u.uid));
      cb({ email: u.email, uid: u.uid, admin: a.exists() }, true);
    } catch {
      cb({ email: u.email, uid: u.uid, admin: false }, true);
    }
  });
}

export async function entrar(email, clave) {
  const f = await obtenerFirebase();
  await f.authMod.signInWithEmailAndPassword(f.auth, email, clave);
}

/** Entra con el token personalizado que firma el servidor para un docente con cuenta Prolipa. */
export async function entrarConToken(token) {
  const f = await obtenerFirebase();
  if (!f) throw new Error('sin Firebase');
  await f.authMod.signInWithCustomToken(f.auth, token);
}

/** Envía al correo un enlace de Firebase para crear una contraseña nueva. */
export async function recuperarClave(email) {
  const f = await obtenerFirebase();
  if (!f) throw new Error('sin Firebase');
  f.auth.languageCode = 'es';
  await f.authMod.sendPasswordResetEmail(f.auth, email);
}

export async function salir() {
  const f = await obtenerFirebase();
  if (f) await f.authMod.signOut(f.auth);
}

/** Comprueba en el servidor (sin caché) que la sesión actual sigue siendo de un administrador. */
export async function esAdminEnServidor() {
  const f = await obtenerFirebase();
  if (!f) return false;
  const u = f.auth.currentUser;
  if (!u) return false;
  try {
    // Token fresco: detecta cuentas deshabilitadas o sesiones revocadas.
    if (await rolProlipa(u, true)) return true;
    const { doc, getDocFromServer } = f.mod;
    return (await getDocFromServer(doc(f.db, 'admins', u.uid))).exists();
  } catch {
    return false;
  }
}
