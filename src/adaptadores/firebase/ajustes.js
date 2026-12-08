// Ajustes sueltos compartidos por todos los equipos (p. ej. la configuración de la IA):
// colección «ajustes» de Firestore, cada documento con su valor como texto JSON.
import { obtenerFirebase } from './cliente.js';

export async function leerAjuste(nombre) {
  const f = await obtenerFirebase();
  if (!f) return null;
  const { doc, getDoc } = f.mod;
  const d = await getDoc(doc(f.db, 'ajustes', nombre));
  return d.exists() ? JSON.parse(d.data().json) : null;
}

/** Guarda (o borra con null) un ajuste. Devuelve false si no hay Firebase. */
export async function guardarAjuste(nombre, valor) {
  const f = await obtenerFirebase();
  if (!f) return false;
  const { doc, setDoc, deleteDoc } = f.mod;
  const ref = doc(f.db, 'ajustes', nombre);
  if (valor == null) await deleteDoc(ref);
  else await setDoc(ref, { json: JSON.stringify(valor) });
  return true;
}
