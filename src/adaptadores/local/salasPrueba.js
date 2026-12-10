// Salas de práctica en memoria: permiten jugar un juego en pareja sin conexión ni segundo dispositivo
// (vista previa del panel del docente). Tienen la misma forma que las salas de Firestore, pero nada se
// guarda ni sale del navegador. Sus códigos empiezan por «PRUEBA-» para que aplicacion/salas.js las distinga.
import { nuevoJugador } from '../../dominio/pareja/parejaLogica.js';

export const PREFIJO_PRUEBA = 'PRUEBA-';
export const esSalaPrueba = (codigo) => typeof codigo === 'string' && codigo.startsWith(PREFIJO_PRUEBA);

const salas = new Map(); // código → { sala, oyentes: Set<fn> }
let contador = 0;

const copia = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

function vista(codigo, s) {
  return { ...copia(s), codigo, tabla: copia(s.tab) };
}

function avisar(codigo) {
  const e = salas.get(codigo);
  if (!e) return;
  const v = vista(codigo, e.sala);
  e.oyentes.forEach((cb) => cb(v));
}

const jugadorInicial = (j, id) => nuevoJugador({ id, ...j });

/**
 * Crea una sala de práctica ya empezada. `contenido` = { preguntas?, tab?, turno? };
 * `jugadores` = [{ nombre, avatar, emoji }, { … }]. Devuelve el código.
 */
export function crearSalaPrueba(juego, contenido = {}, jugadores = []) {
  const codigo = `${PREFIJO_PRUEBA}${++contador}`;
  salas.set(codigo, {
    oyentes: new Set(),
    sala: {
      estado: 'jugando',
      juego,
      preguntas: copia(contenido.preguntas || []),
      tab: copia(contenido.tab || null),
      turno: contenido.turno || 'j1',
      j1: jugadorInicial(jugadores[0] || {}, 'prueba-1'),
      j2: jugadorInicial(jugadores[1] || {}, 'prueba-2'),
      rev: 0,
    },
  });
  return codigo;
}

/** Escucha la sala; `cb` recibe la sala al instante y en cada cambio. Devuelve cómo dejar de escuchar. */
export function observarSalaPrueba(codigo, cb) {
  const e = salas.get(codigo);
  if (!e) {
    cb(null);
    return () => {};
  }
  e.oyentes.add(cb);
  cb(vista(codigo, e.sala));
  return () => e.oyentes.delete(cb);
}

/** Jugada nueva: contenido nuevo, marcadores a cero y turno alternado (como la revancha real). */
export function reiniciarSalaPrueba(codigo, contenido = {}) {
  const e = salas.get(codigo);
  if (!e) return;
  const s = e.sala;
  const rev = s.rev + 1;
  const cero = (j) => {
    const { pts: _pts, ...resto } = j;
    return { ...resto, ronda: 0, aciertos: 0, ms: 0 };
  };
  e.sala = { ...s, preguntas: copia(contenido.preguntas || []), tab: copia(contenido.tab || null), turno: rev % 2 ? 'j2' : 'j1', j1: cero(s.j1), j2: cero(s.j2), rev };
  avisar(codigo);
}

export function cerrarSalaPrueba(codigo) {
  salas.delete(codigo);
}

// ---- Mismas operaciones que el adaptador de Firestore (puertos/salas.js) ----

export async function actualizarJugador(codigo, rol, cambios) {
  const e = salas.get(codigo);
  if (!e || !e.sala[rol]) return;
  e.sala = { ...e.sala, [rol]: { ...e.sala[rol], ...copia(cambios) } };
  avisar(codigo);
}

export async function actualizarTablero(codigo, tabla, turno) {
  const e = salas.get(codigo);
  if (!e) return;
  e.sala = { ...e.sala, tab: copia(tabla), ...(turno ? { turno } : {}) };
  avisar(codigo);
}

export async function jugarTablero(codigo, cambio) {
  const e = salas.get(codigo);
  if (!e || !e.sala.tab) return false;
  const nueva = cambio(copia(e.sala.tab));
  if (!nueva) return false;
  e.sala = { ...e.sala, tab: copia(nueva) };
  avisar(codigo);
  return true;
}
