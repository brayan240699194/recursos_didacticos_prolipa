// Persistencia 100 % local.
//  - localStorage: datos pequeños y de acceso síncrono (perfiles, progreso, ajustes).
//  - IndexedDB:    historial detallado de intentos y respuestas (puede crecer mucho).

const PREFIJO = 'aa:';

export const local = {
  get(clave, porDefecto = null) {
    try {
      const v = localStorage.getItem(PREFIJO + clave);
      return v == null ? porDefecto : JSON.parse(v);
    } catch {
      return porDefecto;
    }
  },
  set(clave, valor) {
    try {
      localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
    } catch (e) {
      console.warn('No se pudo guardar en localStorage', e);
    }
  },
  remove(clave) {
    try {
      localStorage.removeItem(PREFIJO + clave);
    } catch {
      /* ignorar */
    }
  },
};

// ---------- IndexedDB (envoltorio mínimo, sin librerías) ----------
const DB_NOMBRE = 'aula-aventura';
const DB_VERSION = 1;
const STORE = 'intentos';
let dbPromesa = null;

function abrirDB() {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB no disponible'));
  if (!dbPromesa) {
    dbPromesa = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NOMBRE, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
          store.createIndex('perfilId', 'perfilId');
          store.createIndex('leccionId', 'leccionId');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromesa;
}

/** Ejecuta fn(store) dentro de una transacción y resuelve con el resultado del request (si lo hay). */
function transaccion(modo, fn) {
  return abrirDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, modo);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => resolve(req && 'result' in req ? req.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

export const historial = {
  /** Guarda un intento: { perfilId, leccionId, actividadTipo, aciertos, total, detalle } */
  registrar(intento) {
    return transaccion('readwrite', (s) => s.add({ ...intento, fecha: new Date().toISOString() })).catch((e) =>
      console.warn('No se pudo registrar el intento', e),
    );
  },
  dePerfil(perfilId) {
    return transaccion('readonly', (s) => s.index('perfilId').getAll(perfilId)).catch(() => []);
  },
  importar(intentos, perfilId) {
    return transaccion('readwrite', (s) => {
      intentos.forEach(({ id: _id, ...resto }) => s.add({ ...resto, perfilId }));
    });
  },
  async borrarPerfil(perfilId) {
    const lista = await historial.dePerfil(perfilId);
    await transaccion('readwrite', (s) => lista.forEach((i) => s.delete(i.id))).catch(() => {});
  },
};
