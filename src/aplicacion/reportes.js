// Envío de los resultados de los juegos al servidor (para el reporte del docente).
// Solo los estudiantes con cuenta Prolipa envían resultados. Si no hay conexión, el resultado queda en
// una cola de este dispositivo y se reintenta al volver la conexión o al abrir la app; nunca se pierde
// ni frena el juego. El servidor ignora repeticiones (mismo `idCliente`).
import * as api from '../adaptadores/api/servidorApi.js';
import { local } from '../adaptadores/local/almacenamiento.js';
import { leerToken, esSesionVencida } from './cuentas.js';

const CLAVE_COLA = 'cola-reportes';
const MAX_COLA = 200;

const leerCola = () => {
  const c = local.get(CLAVE_COLA, []);
  return Array.isArray(c) ? c : [];
};
const guardarCola = (c) => (c.length ? local.set(CLAVE_COLA, c.slice(-MAX_COLA)) : local.remove(CLAVE_COLA));

/** Identificador único del intento (sirve para no duplicarlo si se reintenta). */
export const nuevoIdIntento = () => `i${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

let vaciando = false;

/** Intenta enviar todo lo pendiente. Se detiene en el primer error de conexión. */
export async function vaciarCola() {
  if (vaciando) return;
  vaciando = true;
  try {
    let cola = leerCola();
    while (cola.length) {
      const { perfilId, intento } = cola[0];
      const token = leerToken(perfilId);
      if (!token) {
        cola = cola.slice(1); // el perfil cerró sesión o se borró: ya no se puede enviar
        guardarCola(cola);
        continue;
      }
      try {
        await api.enviarResultado(token, intento);
      } catch (e) {
        // Sesión vencida o dato rechazado: se descarta. Sin conexión: se deja para después.
        if (!esSesionVencida(e) && !(e?.estado >= 400 && e?.estado < 500 && e.estado !== 404)) break;
      }
      cola = leerCola().slice(1);
      guardarCola(cola);
    }
  } finally {
    vaciando = false;
  }
}

/** Manda el resultado; si falla lo deja en la cola. Nunca lanza. */
export async function enviarResultado(perfilId, intento) {
  if (!perfilId || !intento || !leerToken(perfilId)) return;
  guardarCola([...leerCola(), { perfilId, intento }]);
  await vaciarCola();
}
