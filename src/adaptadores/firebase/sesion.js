// Sesión de los administradores con Firebase Authentication.
// Un usuario es administrador si existe el documento admins/<uid> (ver firestore.rules).
import { obtenerFirebase } from './cliente.js';

/** Escucha la sesión: cb(usuario | null, hayFirebase). Devuelve la función para dejar de escuchar. */
export async function observarSesion(cb) {
  const f = await obtenerFirebase();
  if (!f) return cb(null, false);
  return f.authMod.onAuthStateChanged(f.auth, async (u) => {
    if (!u) return cb(null, true);
    try {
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
    await u.getIdToken(true); // fuerza un token fresco: detecta cuentas deshabilitadas o sesiones revocadas
    const { doc, getDocFromServer } = f.mod;
    return (await getDocFromServer(doc(f.db, 'admins', u.uid))).exists();
  } catch {
    return false;
  }
}
