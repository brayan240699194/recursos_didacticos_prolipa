// Origen del contenido: JSON base (public/curriculo-data.json) + cambios del admin.
//  - Con Firebase configurado (public/firebase-config.json): los cambios viven en Firestore
//    (docs: contenido/meta y contenido/grado_<id>) y se publican a todos los equipos.
//  - Sin Firebase: "modo local" -> cambios en localStorage de este navegador (para probar el admin).
import { local } from '../adaptadores/local/almacenamiento.js';
import { migrarCatalogo } from '../dominio/contenido/catalogo.js';

const BASE = import.meta.env.BASE_URL;
const CLAVE_LOCAL = 'admin:curriculo';
let fb = null; // { db, auth, mod, authMod }
let configCache; // undefined = sin comprobar, null = no hay

export async function cargarConfigFirebase() {
  if (configCache !== undefined) return configCache;
  try {
    const r = await fetch(`${BASE}firebase-config.json`, { cache: 'no-store' });
    const c = r.ok ? await r.json() : null;
    configCache = c && c.apiKey && !String(c.apiKey).startsWith('REEMPLAZA') ? c : null;
  } catch {
    configCache = null;
  }
  return configCache;
}

async function firebase() {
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

export const modoFirebase = async () => Boolean(await cargarConfigFirebase());

export async function cargarBase() {
  const r = await fetch(`${BASE}curriculo-data.json`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/** Conexión compartida con Firebase (o null si no está configurado). La usan otros módulos, p. ej. el juego en pareja. */
export const obtenerFirebase = () => firebase();

/** Contenido publicado en Firestore (o null si aún no hay / sin conexión). */
async function desdeFirestore() {
  const f = await firebase();
  if (!f) return null;
  const { collection, getDocs } = f.mod;
  const snap = await getDocs(collection(f.db, 'contenido'));
  if (snap.empty) return null;
  let meta = null;
  const grados = [];
  // Firestore no admite arrays anidados: cada documento guarda el contenido como texto JSON.
  const leer = (d) => { const x = d.data(); return x.json ? { ...JSON.parse(x.json), orden: x.orden } : x; };
  snap.forEach((d) => (d.id === 'meta' ? (meta = leer(d)) : grados.push(leer(d))));
  if (!meta || !grados.length) return null;
  grados.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  return { ...meta, grados: grados.map(({ orden, ...g }) => g) };
}

/**
 * Las lecciones de demostración (id con "-demo-") viven en el JSON base. Si el contenido
 * publicado en Firestore es anterior y no las tiene, se agregan para que siempre se vean.
 */
// Tipos de actividad retirados de la app: si el contenido publicado aún los tiene, se ocultan
// (y la lección desaparece si se queda sin actividades).
const TIPOS_RETIRADOS = new Set(['tildes', 'construir-palabra', 'entrenar-ia']);
const sinRetirados = (lecciones) =>
  lecciones.flatMap((l) => {
    if (!l.actividades?.some((a) => TIPOS_RETIRADOS.has(a.tipo))) return [l];
    const actividades = l.actividades.filter((a) => !TIPOS_RETIRADOS.has(a.tipo));
    return actividades.length ? [{ ...l, actividades }] : [];
  });

function conDemos(publicado, base) {
  // Contenido publicado antes de reorganizar las áreas: se actualiza al cargarlo.
  const d = migrarCatalogo(publicado);
  const out = { ...d, grados: d.grados.map((g) => ({ ...g, unidades: g.unidades.map((u) => ({ ...u, lecciones: sinRetirados(u.lecciones) })) })) };
  const existentes = new Set(out.grados.flatMap((g) => g.unidades.flatMap((u) => u.lecciones.map((l) => l.id))));
  for (const gb of base.grados) {
    const g = out.grados.find((x) => x.id === gb.id);
    if (!g) continue;
    for (const ub of gb.unidades) {
      for (const lb of ub.lecciones) {
        if (!lb.id.includes('-demo-') || existentes.has(lb.id)) continue;
        const u = g.unidades.find((x) => x.id === ub.id) || g.unidades[0];
        if (u) u.lecciones.push(lb);
      }
    }
  }
  const materias = out.materias || [];
  for (const m of base.materias || []) if (!materias.some((x) => x.id === m.id)) materias.push(m);
  out.materias = materias;
  return out;
}

/** Clave del borrador del panel de administración (cambios sin publicar). */
export const CLAVE_BORRADOR = 'aa:admin:borrador';

/** ¿Esta pestaña es una vista previa del borrador del admin? (#/practica/…?borrador=1) */
export function esVistaBorrador() {
  return typeof location !== 'undefined' && /[?&]borrador=1(&|$)/.test(location.hash || '');
}

/** Contenido que ve el estudiante: Firestore > local > base. Nunca falla si hay base. */
export async function cargarCurriculo() {
  const base = await cargarBase();
  // Vista previa desde el admin: muestra los cambios sin publicar de este navegador.
  if (esVistaBorrador()) {
    try {
      const b = JSON.parse(localStorage.getItem(CLAVE_BORRADOR) || 'null');
      if (b && esCurriculoValido(b)) return conDemos(b, base);
    } catch {
      /* sin borrador: se usa lo publicado */
    }
  }
  if (await modoFirebase()) {
    try {
      const d = await Promise.race([desdeFirestore(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
      if (d) return conDemos(d, base);
    } catch (e) {
      console.warn('Firestore no disponible, se usa el contenido base', e);
    }
    return base;
  }
  const guardado = local.get(CLAVE_LOCAL);
  return guardado ? conDemos(guardado, base) : base;
}

// ---------------------------------------------------------------------------
//  Seguridad del panel (tríada CIA)
//   · Confidencialidad: solo administradores (doc admins/<uid>) pueden publicar; el rol se
//     vuelve a comprobar contra el servidor justo antes de cada escritura.
//   · Integridad: la escritura es atómica (writeBatch) y las reglas de Firestore validan la forma.
//   · Disponibilidad: antes de publicar se guarda un respaldo de la versión vigente.
// ---------------------------------------------------------------------------
const MAX_RESPALDOS = 5;
const CLAVE_RESPALDOS = 'admin:respaldos';

/** ¿Se permite el panel sin Firebase? Solo en desarrollo, en localhost o con VITE_ADMIN_LOCAL=true. */
export function adminLocalPermitido() {
  if (import.meta.env.DEV || import.meta.env.VITE_ADMIN_LOCAL === 'true') return true;
  return ['localhost', '127.0.0.1', '[::1]'].includes(globalThis.location?.hostname);
}

/** Comprueba en el servidor (sin caché) que la sesión actual sigue siendo de un administrador. */
export async function verificarAdmin() {
  const f = await firebase();
  if (!f) return adminLocalPermitido();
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

/** Guarda una copia de la versión publicada actual antes de reemplazarla. */
async function respaldarPublicado(autor) {
  const f = await firebase();
  if (!f) {
    const actual = local.get(CLAVE_LOCAL);
    if (!actual) return;
    const lista = [{ id: new Date().toISOString(), fecha: new Date().toISOString(), autor: 'modo local', data: actual }, ...local.get(CLAVE_RESPALDOS, [])];
    local.set(CLAVE_RESPALDOS, lista.slice(0, 2)); // localStorage es pequeño: solo las 2 últimas
    return;
  }
  const actual = await desdeFirestore();
  if (!actual) return;
  const { doc, setDoc, collection, getDocs, deleteDoc } = f.mod;
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  await setDoc(doc(f.db, 'respaldos', id), { fecha: new Date().toISOString(), autor: autor || '', json: JSON.stringify(actual) });
  const todos = [];
  (await getDocs(collection(f.db, 'respaldos'))).forEach((d) => todos.push(d));
  todos.sort((a, b) => (a.id < b.id ? 1 : -1));
  await Promise.all(todos.slice(MAX_RESPALDOS).map((d) => deleteDoc(d.ref)));
}

/** Lista de respaldos disponibles (más reciente primero): [{ id, fecha, autor }]. */
export async function listarRespaldos() {
  const f = await firebase();
  if (!f) return local.get(CLAVE_RESPALDOS, []).map(({ id, fecha, autor }) => ({ id, fecha, autor }));
  const { collection, getDocs } = f.mod;
  const out = [];
  (await getDocs(collection(f.db, 'respaldos'))).forEach((d) => out.push({ id: d.id, fecha: d.data().fecha, autor: d.data().autor }));
  return out.sort((a, b) => (a.id < b.id ? 1 : -1));
}

export async function leerRespaldo(id) {
  const f = await firebase();
  if (!f) return local.get(CLAVE_RESPALDOS, []).find((r) => r.id === id)?.data || null;
  const { doc, getDoc } = f.mod;
  const d = await getDoc(doc(f.db, 'respaldos', id));
  return d.exists() ? JSON.parse(d.data().json) : null;
}

/** Estructura mínima de un currículo válido (para importar archivos o respaldos). */
export function esCurriculoValido(d) {
  return Boolean(
    d && Array.isArray(d.grados) && d.grados.length && Array.isArray(d.materias) &&
      d.grados.every((g) => g && typeof g.id === 'string' && Array.isArray(g.unidades) && g.unidades.every((u) => u && typeof u.id === 'string' && Array.isArray(u.lecciones))),
  );
}

export async function guardarCurriculo(data, { autor } = {}) {
  if (!esCurriculoValido(data)) throw new Error('el contenido no tiene la estructura esperada');
  if (!(await verificarAdmin())) throw new Error('tu sesión ya no tiene permisos de administrador. Vuelve a iniciar sesión.');
  const limpio = JSON.parse(JSON.stringify({ ...data, actualizado: new Date().toISOString().slice(0, 10) }));
  try {
    await respaldarPublicado(autor);
  } catch (e) {
    // Sin respaldo no se publica: protege la disponibilidad de la versión vigente.
    const permisos = e?.code === 'permission-denied' || /insufficient permissions/i.test(e?.message || '');
    throw new Error(
      permisos
        ? 'Firebase no permite crear el respaldo previo: faltan las reglas de «respaldos». Publica el archivo firestore.rules en Firebase (consola → Firestore → Reglas → Publicar). No se publicó nada.'
        : `no se pudo crear el respaldo previo (${e.message}). No se publicó nada.`,
    );
  }
  const f = await firebase();
  if (!f) {
    local.set(CLAVE_LOCAL, limpio);
    return;
  }
  const { doc, writeBatch, collection, getDocs } = f.mod;
  const { grados, ...meta } = limpio;
  const existentes = await getDocs(collection(f.db, 'contenido'));
  const batch = writeBatch(f.db);
  const vivos = new Set(['meta']);
  batch.set(doc(f.db, 'contenido', 'meta'), { json: JSON.stringify(meta) });
  grados.forEach((g, i) => {
    vivos.add(`grado_${g.id}`);
    batch.set(doc(f.db, 'contenido', `grado_${g.id}`), { id: g.id, orden: i, json: JSON.stringify(g) });
  });
  existentes.forEach((d) => !vivos.has(d.id) && batch.delete(d.ref));
  await batch.commit(); // atómico: o se publica todo o nada
}

export async function restablecerCurriculo({ autor } = {}) {
  if (await modoFirebase()) return guardarCurriculo(await cargarBase(), { autor });
  await respaldarPublicado('modo local');
  local.remove(CLAVE_LOCAL);
}

// ---- Autenticación (solo Firebase) ----
export async function observarSesion(cb) {
  const f = await firebase();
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
  const f = await firebase();
  await f.authMod.signInWithEmailAndPassword(f.auth, email, clave);
}
export async function salir() {
  const f = await firebase();
  if (f) await f.authMod.signOut(f.auth);
}

// ---- Ajustes sueltos (p. ej. configuración de la IA) en Firestore: colección "ajustes" ----
export async function leerAjuste(nombre) {
  const f = await firebase();
  if (!f) return null;
  const { doc, getDoc } = f.mod;
  const d = await getDoc(doc(f.db, 'ajustes', nombre));
  return d.exists() ? JSON.parse(d.data().json) : null;
}
export async function guardarAjuste(nombre, valor) {
  const f = await firebase();
  if (!f) return false;
  const { doc, setDoc, deleteDoc } = f.mod;
  const ref = doc(f.db, 'ajustes', nombre);
  if (valor == null) await deleteDoc(ref);
  else await setDoc(ref, { json: JSON.stringify(valor) });
  return true;
}
