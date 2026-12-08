// Adaptador del puerto de salas (puertos/salas.js) sobre Firestore: colección `salas`, id = código de 5 letras.
// Los estudiantes no tienen cuenta: cada dispositivo usa un id de jugador aleatorio y
// las reglas de Firestore validan la forma de cada escritura (ver firestore.rules).
import { obtenerFirebase } from './cliente.js';
import { generarCodigo, nuevoJugador } from '../../dominio/pareja/parejaLogica.js';

const CLAVE_JUGADOR = 'aa:jugador-id';

/** Id anónimo y estable de este dispositivo para las salas. */
export function idJugador() {
  try {
    let id = localStorage.getItem(CLAVE_JUGADOR);
    if (!id) {
      id = `j${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(CLAVE_JUGADOR, id);
    }
    return id;
  } catch {
    return `j${Math.random().toString(36).slice(2, 12)}`;
  }
}

async function fs() {
  const f = await obtenerFirebase();
  if (!f) throw new Error('sin-firebase');
  return f;
}

/**
 * Crea una sala nueva con un código libre. Devuelve el código.
 * contenido = { preguntas, tab?, turno? } (tab: estado compartido de los juegos por turnos).
 */
export async function crearSala(perfil, juego, { preguntas = [], tab = null, turno = 'j1' } = {}) {
  const f = await fs();
  const { doc, runTransaction, serverTimestamp } = f.mod;
  for (let intento = 0; intento < 6; intento++) {
    const codigo = generarCodigo();
    const ref = doc(f.db, 'salas', codigo);
    const ok = await runTransaction(f.db, async (tx) => {
      if ((await tx.get(ref)).exists()) return false;
      tx.set(ref, {
        estado: 'espera',
        juego,
        json: JSON.stringify(preguntas),
        tab: tab ? JSON.stringify(tab) : '',
        turno,
        j1: nuevoJugador({ id: idJugador(), ...perfil }),
        j2: null,
        rev: 0,
        creada: serverTimestamp(),
      });
      return true;
    });
    if (ok) return codigo;
  }
  throw new Error('no se pudo crear la sala, inténtalo otra vez');
}

/**
 * Entra a una sala como invitado. Devuelve el rol ('j1' si es tu propia sala, 'j2' si entras).
 * Errores: 'no-existe', 'llena', 'cerrada'.
 */
export async function unirseSala(codigo, perfil) {
  const f = await fs();
  const { doc, runTransaction } = f.mod;
  const ref = doc(f.db, 'salas', codigo);
  const yo = idJugador();
  return runTransaction(f.db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('no-existe');
    const s = snap.data();
    if (s.j1?.id === yo) return 'j1';
    if (s.j2?.id === yo) return 'j2';
    if (s.estado === 'cerrada') throw new Error('cerrada');
    if (s.j2) throw new Error('llena');
    tx.update(ref, { j2: nuevoJugador({ id: yo, ...perfil }) });
    return 'j2';
  });
}

/** Escucha la sala en tiempo real. cb(sala | null). Devuelve la función para dejar de escuchar. */
export async function observarSala(codigo, cb, onError) {
  const f = await fs();
  const { doc, onSnapshot } = f.mod;
  return onSnapshot(
    doc(f.db, 'salas', codigo),
    (snap) => {
      if (!snap.exists()) return cb(null);
      const s = snap.data();
      let preguntas = [];
      let tabla = null;
      try {
        preguntas = JSON.parse(s.json || '[]');
        tabla = s.tab ? JSON.parse(s.tab) : null;
      } catch {
        /* sala dañada */
      }
      cb({ ...s, juego: s.juego || 'cohetes', codigo, preguntas, tabla });
    },
    onError,
  );
}

/** Actualiza el progreso de un jugador (ronda, aciertos, ms). */
export async function actualizarJugador(codigo, rol, cambios) {
  const f = await fs();
  const { doc, updateDoc } = f.mod;
  const datos = Object.fromEntries(Object.entries(cambios).map(([k, v]) => [`${rol}.${k}`, v]));
  await updateDoc(doc(f.db, 'salas', codigo), datos);
}

/** Cambia el estado compartido (tablero y turno) de los juegos por turnos. */
export async function actualizarTablero(codigo, tabla, turno) {
  const f = await fs();
  const { doc, updateDoc } = f.mod;
  await updateDoc(doc(f.db, 'salas', codigo), { tab: JSON.stringify(tabla), ...(turno ? { turno } : {}) });
}

/**
 * Cambia el tablero con una transacción: `cambio(tablaActual)` devuelve la tabla nueva o null
 * (sin cambios). Para jugadas simultáneas (pulsador): si los dos responden a la vez, solo
 * cuenta la primera. Devuelve true si se aplicó.
 */
export async function jugarTablero(codigo, cambio) {
  const f = await fs();
  const { doc, runTransaction } = f.mod;
  const ref = doc(f.db, 'salas', codigo);
  return runTransaction(f.db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return false;
    let tabla = null;
    try {
      tabla = JSON.parse(snap.data().tab || 'null');
    } catch {
      return false;
    }
    const nueva = tabla && cambio(tabla);
    if (!nueva) return false;
    tx.update(ref, { tab: JSON.stringify(nueva) });
    return true;
  });
}

/** El anfitrión inicia el duelo. */
export async function empezarDuelo(codigo) {
  const f = await fs();
  const { doc, updateDoc } = f.mod;
  await updateDoc(doc(f.db, 'salas', codigo), { estado: 'jugando' });
}

/** Revancha: contenido nuevo y marcadores a cero; empieza de inmediato (alterna quién empieza). */
export async function revancha(codigo, sala, { preguntas = [], tab = null } = {}) {
  const f = await fs();
  const { doc, updateDoc } = f.mod;
  const reiniciar = (j) => {
    if (!j) return null;
    const { pts: _, ...resto } = j; // los puntos de «Apuesta segura» vuelven a cero
    return { ...resto, ronda: 0, aciertos: 0, ms: 0 };
  };
  const rev = (sala.rev || 0) + 1;
  await updateDoc(doc(f.db, 'salas', codigo), {
    json: JSON.stringify(preguntas),
    tab: tab ? JSON.stringify(tab) : '',
    turno: rev % 2 ? 'j2' : 'j1',
    j1: reiniciar(sala.j1),
    j2: reiniciar(sala.j2),
    estado: 'jugando',
    rev,
  });
}

/** Salir: el invitado libera su lugar; el anfitrión cierra la sala. */
export async function salirSala(codigo, rol) {
  try {
    const f = await fs();
    const { doc, updateDoc } = f.mod;
    await updateDoc(doc(f.db, 'salas', codigo), rol === 'j1' ? { estado: 'cerrada' } : { j2: null });
  } catch {
    /* sin conexión: la sala queda abandonada */
  }
}
