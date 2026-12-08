// Conexión con Firebase. Es el único lugar que inicializa el SDK (se carga solo cuando hace
// falta). Configuración: public/firebase-config.json; si no existe, la app funciona en modo local.
let fb = null; // { db, auth, mod, authMod }
let configCache; // undefined = sin comprobar, null = no hay

export async function cargarConfigFirebase() {
  if (configCache !== undefined) return configCache;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}firebase-config.json`, { cache: 'no-store' });
    const c = r.ok ? await r.json() : null;
    configCache = c && c.apiKey && !String(c.apiKey).startsWith('REEMPLAZA') ? c : null;
  } catch {
    configCache = null;
  }
  return configCache;
}

/** Conexión compartida con Firebase (o null si no está configurado). */
export async function obtenerFirebase() {
  if (fb) return fb;
  const cfg = await cargarConfigFirebase();
  if (!cfg) return null;
  const [{ initializeApp }, mod, authMod] = await Promise.all([import('firebase/app'), import('firebase/firestore'), import('firebase/auth')]);
  const app = initializeApp(cfg);
  const db = mod.getFirestore(app);
  // Solo para pruebas locales: "emuladorFirestore": "127.0.0.1:8080" usa el emulador de Firebase.
  if (typeof cfg.emuladorFirestore === 'string') {
    const [host, puerto] = cfg.emuladorFirestore.split(':');
    mod.connectFirestoreEmulator(db, host, Number(puerto) || 8080);
  }
  fb = { db, auth: authMod.getAuth(app), mod, authMod };
  return fb;
}

/** ¿Hay Firebase configurado? */
export const modoFirebase = async () => Boolean(await cargarConfigFirebase());
