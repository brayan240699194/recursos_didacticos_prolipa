// Adaptador del puerto de contenido (puertos/contenido.js) sobre Firestore.
//  · contenido/meta y contenido/grado_<id>: lo publicado. Firestore no admite arrays anidados,
//    así que cada documento guarda su parte como texto JSON.
//  · respaldos/<fecha>: las últimas versiones publicadas (máximo MAX_RESPALDOS).
// Integridad: la publicación es atómica (writeBatch) y las reglas de Firestore validan la forma.
import { obtenerFirebase } from './cliente.js';

const MAX_RESPALDOS = 5;

async function conexion() {
  const f = await obtenerFirebase();
  if (!f) throw new Error('sin-firebase');
  return f;
}

/** Contenido publicado (o null si aún no hay). */
async function leerPublicado() {
  const f = await obtenerFirebase();
  if (!f) return null;
  const { collection, getDocs } = f.mod;
  const snap = await getDocs(collection(f.db, 'contenido'));
  if (snap.empty) return null;
  let meta = null;
  const grados = [];
  const leer = (d) => {
    const x = d.data();
    return x.json ? { ...JSON.parse(x.json), orden: x.orden } : x;
  };
  snap.forEach((d) => (d.id === 'meta' ? (meta = leer(d)) : grados.push(leer(d))));
  if (!meta || !grados.length) return null;
  grados.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  return { ...meta, grados: grados.map(({ orden, ...g }) => g) };
}

async function publicar(limpio) {
  const f = await conexion();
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

async function respaldar(autor) {
  const f = await conexion();
  const actual = await leerPublicado();
  if (!actual) return;
  const { doc, setDoc, collection, getDocs, deleteDoc } = f.mod;
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  await setDoc(doc(f.db, 'respaldos', id), { fecha: new Date().toISOString(), autor: autor || '', json: JSON.stringify(actual) });
  const todos = [];
  (await getDocs(collection(f.db, 'respaldos'))).forEach((d) => todos.push(d));
  todos.sort((a, b) => (a.id < b.id ? 1 : -1));
  await Promise.all(todos.slice(MAX_RESPALDOS).map((d) => deleteDoc(d.ref)));
}

async function listarRespaldos() {
  const f = await conexion();
  const { collection, getDocs } = f.mod;
  const out = [];
  (await getDocs(collection(f.db, 'respaldos'))).forEach((d) => out.push({ id: d.id, fecha: d.data().fecha, autor: d.data().autor }));
  return out.sort((a, b) => (a.id < b.id ? 1 : -1));
}

async function leerRespaldo(id) {
  const f = await conexion();
  const { doc, getDoc } = f.mod;
  const d = await getDoc(doc(f.db, 'respaldos', id));
  return d.exists() ? JSON.parse(d.data().json) : null;
}

/** @type {import('../../puertos/contenido.js').RepositorioContenido} */
export const contenidoFirestore = { remoto: true, leerPublicado, publicar, respaldar, listarRespaldos, leerRespaldo };
