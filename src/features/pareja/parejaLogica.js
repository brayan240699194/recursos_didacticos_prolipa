// Lógica pura del «Duelo de cohetes» (juego en pareja). Sin React ni Firebase: se prueba con node --test.

// Sin letras ni números que se confundan al dictarlos (O/0, I/1, L).
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const LARGO_CODIGO = 5;
export const PREGUNTAS_POR_DUELO = 8;

export function generarCodigo(rand = Math.random) {
  let c = '';
  for (let i = 0; i < LARGO_CODIGO; i++) c += ALFABETO[Math.floor(rand() * ALFABETO.length)];
  return c;
}

/** Limpia lo que escribe el niño: mayúsculas, sin espacios ni símbolos. */
export function normalizarCodigo(txt) {
  return String(txt || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, LARGO_CODIGO);
}

export const codigoValido = (c) => typeof c === 'string' && c.length === LARGO_CODIGO && [...c].every((x) => ALFABETO.includes(x));

const esPregunta = (p) =>
  p &&
  typeof p.pregunta === 'string' &&
  p.pregunta.trim() &&
  Array.isArray(p.opciones) &&
  p.opciones.length >= 2 &&
  p.opciones.length <= 4 &&
  p.opciones.every((o) => typeof o === 'string' && o.trim()) &&
  Number.isInteger(p.correcta) &&
  p.correcta >= 0 &&
  p.correcta < p.opciones.length;

/**
 * Junta las preguntas de opción múltiple de un grado (lecciones visibles):
 * «preguntas» de actividades y «rondas» de los juegos. Sin repetidas.
 */
export function recolectarPreguntas(data, gradoId) {
  const grado = data?.grados?.find((g) => g.id === gradoId);
  if (!grado) return [];
  const vistas = new Set();
  const out = [];
  for (const u of grado.unidades || [])
    for (const l of u.lecciones || [])
      for (const a of l.actividades || [])
        for (const lista of [a.preguntas, a.rondas]) {
          if (!Array.isArray(lista)) continue;
          for (const p of lista) {
            if (!esPregunta(p)) continue;
            const pregunta = limpiarPregunta(p.pregunta);
            const clave = pregunta.toLowerCase();
            if (vistas.has(clave)) continue;
            vistas.add(clave);
            out.push({ pregunta, opciones: p.opciones.map((o) => o.trim()), correcta: p.correcta });
          }
        }
  return out;
}

// Algunas preguntas vienen de juegos con narrador (p. ej. «Chat, ¿…?» del streamer): fuera de su juego no tienen sentido.
function limpiarPregunta(t) {
  const sin = t.trim().replace(/^(chat|equipo|amigos?|oye),\s*/i, '');
  // Mayúscula en la primera letra (después de «¿» o «¡»).
  return sin.replace(/^([¿¡"«]*)(\p{L})/u, (_, signos, letra) => signos + letra.toUpperCase());
}

function barajar(arr, rand) {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

/** Elige n preguntas al azar y baraja sus opciones (la correcta se reubica). */
export function elegirPreguntas(pool, n = PREGUNTAS_POR_DUELO, rand = Math.random) {
  return barajar(pool, rand)
    .slice(0, n)
    .map((p) => {
      const orden = barajar(p.opciones.map((_, i) => i), rand);
      return { pregunta: p.pregunta, opciones: orden.map((i) => p.opciones[i]), correcta: orden.indexOf(p.correcta) };
    });
}

/**
 * Preguntas para un duelo del grado. Si el grado tiene pocas, completa con las de los
 * grados más cercanos (primero el anterior, luego el siguiente…).
 */
export function preguntasParaDuelo(data, gradoId, n = PREGUNTAS_POR_DUELO, rand = Math.random) {
  const grados = data?.grados || [];
  const i = Math.max(0, grados.findIndex((g) => g.id === gradoId));
  const orden = [i];
  for (let d = 1; d < grados.length; d++) {
    if (i - d >= 0) orden.push(i - d);
    if (i + d < grados.length) orden.push(i + d);
  }
  let elegidas = [];
  const vistas = new Set();
  for (const k of orden) {
    const nuevas = recolectarPreguntas(data, grados[k].id).filter((p) => !vistas.has(p.pregunta.toLowerCase()));
    elegidas = elegidas.concat(elegirPreguntas(nuevas, n - elegidas.length, rand));
    elegidas.forEach((p) => vistas.add(p.pregunta.toLowerCase()));
    if (elegidas.length >= n) break;
  }
  return elegidas;
}

/** Estado inicial de un jugador en la sala. */
export function nuevoJugador({ id, nombre, avatar, emoji }) {
  return { id, nombre: String(nombre || 'Jugador').slice(0, 24), avatar: String(avatar || '#6366f1').slice(0, 24), emoji: String(emoji || '').slice(0, 24), ronda: 0, aciertos: 0, ms: 0 };
}

/** ¿Terminó este jugador todas las preguntas? */
export const termino = (j, total) => Boolean(j) && j.ronda >= total;

/**
 * Resultado del duelo desde el punto de vista de `yo`: 'gano' | 'pierdo' | 'empate'.
 * Gana quien acierta más; si empatan, el más rápido (con 1 s de tolerancia es empate).
 */
export function resultado(yo, rival) {
  if (!rival) return 'gano';
  if (yo.aciertos !== rival.aciertos) return yo.aciertos > rival.aciertos ? 'gano' : 'pierdo';
  if (Math.abs(yo.ms - rival.ms) < 1000) return 'empate';
  return yo.ms < rival.ms ? 'gano' : 'pierdo';
}

/** Texto amable del tiempo total (p. ej. «42 s» o «1 min 05 s»). */
export function textoTiempo(ms) {
  const s = Math.round((ms || 0) / 1000);
  if (s < 60) return `${s} s`;
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

// ===================== Tira y afloja =====================
// La cuerda no es un dato compartido: se deriva de los aciertos de cada uno (sin choques al escribir).
export const META_CUERDA = 5;
export const PREGUNTAS_CUERDA = 30;
/** Posición de la cuerda: positiva = hacia el anfitrión (j1), negativa = hacia el invitado (j2). */
export const posicionCuerda = (j1, j2) => (j1?.aciertos || 0) - (j2?.aciertos || 0);
/** Ganador de la cuerda: 'j1' | 'j2' | 'empate' | null (sigue la partida). */
export function finCuerda(j1, j2, total) {
  const pos = posicionCuerda(j1, j2);
  if (pos >= META_CUERDA) return 'j1';
  if (pos <= -META_CUERDA) return 'j2';
  if (termino(j1, total) && termino(j2, total)) return pos > 0 ? 'j1' : pos < 0 ? 'j2' : 'empate';
  return null;
}

// ===================== Memoria en pareja =====================
export const PARES_MEMORIA = 6;
// Por si un grado no tiene actividades de parejas.
const PARES_BASE = [
  ['1', '🍎'],
  ['2', '🍎🍎'],
  ['3', '🍎🍎🍎'],
  ['Perro', '🐶'],
  ['Gato', '🐱'],
  ['Sol', '☀️'],
  ['Luna', '🌙'],
  ['Árbol', '🌳'],
];

/** Parejas [a, b] de las actividades «memoria» y «unir» de un grado (sin repetir). */
export function recolectarPares(data, gradoId) {
  const grado = data?.grados?.find((g) => g.id === gradoId);
  const out = [];
  const vistos = new Set();
  for (const u of grado?.unidades || [])
    for (const l of u.lecciones || [])
      for (const a of l.actividades || []) {
        if (!['memoria', 'unir'].includes(a.tipo) || !Array.isArray(a.pares)) continue;
        for (const p of a.pares) {
          if (!Array.isArray(p) || p.length !== 2 || !p.every((x) => typeof x === 'string' && x.trim() && x.length <= 40)) continue;
          const [x, y] = p.map((s) => s.trim());
          if (x.toLowerCase() === y.toLowerCase()) continue;
          const claves = [x.toLowerCase(), y.toLowerCase()];
          if (claves.some((c) => vistos.has(c))) continue;
          claves.forEach((c) => vistos.add(c));
          out.push([x, y]);
        }
      }
  return out;
}

/** n parejas para la memoria: del grado, luego de grados cercanos y, si faltan, unas básicas. */
export function paresParaMemoria(data, gradoId, n = PARES_MEMORIA, rand = Math.random) {
  const grados = data?.grados || [];
  const i = Math.max(0, grados.findIndex((g) => g.id === gradoId));
  const orden = [i];
  for (let d = 1; d < grados.length; d++) {
    if (i - d >= 0) orden.push(i - d);
    if (i + d < grados.length) orden.push(i + d);
  }
  const vistos = new Set();
  const elegidos = [];
  const agregar = (lista) => {
    for (const p of barajar(lista, rand)) {
      if (elegidos.length >= n) return;
      const c = p.map((x) => x.toLowerCase());
      if (c.some((x) => vistos.has(x))) continue;
      c.forEach((x) => vistos.add(x));
      elegidos.push(p);
    }
  };
  for (const k of orden) {
    agregar(recolectarPares(data, grados[k].id));
    if (elegidos.length >= n) break;
  }
  if (elegidos.length < n) agregar(PARES_BASE);
  return elegidos;
}

/** Tablero: cartas barajadas { t: texto, p: nº de pareja }, abiertas (máx. 2) y dueño de cada carta hallada. */
export function crearTablero(pares, rand = Math.random) {
  const cartas = barajar(
    pares.flatMap(([a, b], p) => [
      { t: a, p },
      { t: b, p },
    ]),
    rand,
  );
  return { cartas, abiertas: [], hechas: cartas.map(() => null) };
}

/**
 * Voltea la carta i en el turno de `rol`. Devuelve { tab, fase }:
 * 'invalida' (no se puede), 'una' (primera carta), 'pareja' (acierto: sigue el mismo) o 'fallo'.
 */
export function voltear(tab, i, rol) {
  if (i < 0 || i >= tab.cartas.length || tab.hechas[i] || tab.abiertas.includes(i) || tab.abiertas.length >= 2) return { tab, fase: 'invalida' };
  const abiertas = [...tab.abiertas, i];
  if (abiertas.length === 1) return { tab: { ...tab, abiertas }, fase: 'una' };
  const [a, b] = abiertas;
  if (tab.cartas[a].p === tab.cartas[b].p) {
    const hechas = tab.hechas.map((h, k) => (k === a || k === b ? rol : h));
    return { tab: { ...tab, abiertas: [], hechas }, fase: 'pareja' };
  }
  return { tab: { ...tab, abiertas }, fase: 'fallo' };
}
export const cerrarCartas = (tab) => ({ ...tab, abiertas: [] });
export const puntosMemoria = (tab) => ({ j1: tab.hechas.filter((h) => h === 'j1').length / 2, j2: tab.hechas.filter((h) => h === 'j2').length / 2 });
export const memoriaTerminada = (tab) => tab.hechas.every(Boolean);

// ===================== Tres en raya del saber =====================
export const PREGUNTAS_RAYA = 24;
export const LINEAS = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
export const crearRaya = () => ({ celdas: Array(9).fill(null), q: 0, pend: null, ult: null });
/** { rol, linea } si alguien hizo tres en línea; si no, null. */
export function ganadorRaya(celdas) {
  for (const linea of LINEAS) {
    const [a, b, c] = linea;
    if (celdas[a] && celdas[a] === celdas[b] && celdas[a] === celdas[c]) return { rol: celdas[a], linea };
  }
  return null;
}
export const rayaLlena = (celdas) => celdas.every(Boolean);
/** Elige una casilla libre: queda «pendiente» mientras se responde la pregunta. */
export const elegirCelda = (tab, i) => (tab.pend != null || tab.celdas[i] ? null : { ...tab, pend: i });
/** Resultado de la pregunta: si acertó, la casilla es suya. Siempre pasa a la siguiente pregunta. */
export function responderRaya(tab, rol, ok) {
  const celdas = ok ? tab.celdas.map((c, k) => (k === tab.pend ? rol : c)) : tab.celdas;
  return { celdas, q: tab.q + 1, pend: null, ult: { rol, celda: tab.pend, ok } };
}
/** Fin de la raya: 'j1' | 'j2' | 'empate' | null. */
export function finRaya(tab) {
  const g = ganadorRaya(tab.celdas);
  if (g) return g.rol;
  return rayaLlena(tab.celdas) ? 'empate' : null;
}
