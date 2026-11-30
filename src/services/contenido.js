// Origen del contenido: JSON base (public/curriculo-data.json) + cambios del admin.
//  - Con Firebase configurado (public/firebase-config.json): los cambios viven en Firestore
//    (docs: contenido/meta y contenido/grado_<id>) y se publican a todos los equipos.
//  - Sin Firebase: "modo local" -> cambios en localStorage de este navegador (para probar el admin).
import { local } from './storage.js';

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
  fb = { db: mod.getFirestore(app), auth: authMod.getAuth(app), mod, authMod };
  return fb;
}

export const modoFirebase = async () => Boolean(await cargarConfigFirebase());

export async function cargarBase() {
  const r = await fetch(`${BASE}curriculo-data.json`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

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
function conDemos(d, base) {
  const out = { ...d, grados: d.grados.map((g) => ({ ...g, unidades: g.unidades.map((u) => ({ ...u, lecciones: [...u.lecciones] })) })) };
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

/** Contenido que ve el estudiante: Firestore > local > base. Nunca falla si hay base. */
export async function cargarCurriculo() {
  const base = await cargarBase();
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

export async function guardarCurriculo(data) {
  const limpio = JSON.parse(JSON.stringify({ ...data, actualizado: new Date().toISOString().slice(0, 10) }));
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
  await batch.commit();
}

export async function restablecerCurriculo() {
  if (await modoFirebase()) return guardarCurriculo(await cargarBase());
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
