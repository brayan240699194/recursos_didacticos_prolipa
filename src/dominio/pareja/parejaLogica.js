import { parValido, preguntaValida } from './configPareja.js';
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

const corto = (x, max = 60) => typeof x === 'string' && x.trim() && x.trim().length <= max;

/**
 * Preguntas que se pueden armar con una actividad: las de opción múltiple tal cual y,
 * para que cada grado tenga su propio banco, también las afirmaciones de verdadero/falso,
 * las parejas de «unir»/«memoria» y los retos de «atrapar».
 */
function preguntasDeActividad(a) {
  const out = [];
  for (const lista of [a.preguntas, a.rondas]) if (Array.isArray(lista)) out.push(...lista.filter(esPregunta));
  if (Array.isArray(a.afirmaciones))
    for (const f of a.afirmaciones)
      if (corto(f?.texto, 150) && typeof f.verdadero === 'boolean') out.push({ pregunta: `¿Verdadero o falso? ${f.texto.trim()}`, opciones: ['Verdadero', 'Falso'], correcta: f.verdadero ? 0 : 1, fijo: true });
  if (['unir', 'memoria'].includes(a.tipo) && Array.isArray(a.pares)) {
    const pares = a.pares.filter((p) => Array.isArray(p) && corto(p[0], 40) && corto(p[1], 40));
    const segundos = [...new Set(pares.map((p) => p[1].trim()))];
    if (segundos.length >= 3)
      pares.forEach(([x, y], i) => {
        const otras = segundos.filter((t) => t !== y.trim());
        const distractores = [0, 1, 2].map((k) => otras[(i + k) % otras.length]).filter((t, k, arr) => arr.indexOf(t) === k);
        out.push({ pregunta: `¿Qué corresponde a «${x.trim()}»?`, opciones: [y.trim(), ...distractores], correcta: 0 });
      });
  }
  if (a.tipo === 'atrapar' && corto(a.objetivo, 80) && Array.isArray(a.correctos) && Array.isArray(a.incorrectos)) {
    const bien = a.correctos.filter((x) => corto(x));
    const mal = a.incorrectos.filter((x) => corto(x));
    for (let k = 0; k < Math.min(3, bien.length) && mal.length >= 3; k++)
      out.push({ pregunta: `${a.objetivo.trim().replace(/[.:]$/, '')}: ¿cuál atraparías?`, opciones: [bien[k], mal[(k * 3) % mal.length], mal[(k * 3 + 1) % mal.length], mal[(k * 3 + 2) % mal.length]].filter((t, i, arr) => arr.indexOf(t) === i), correcta: 0 });
  }
  return out;
}

/**
 * Junta las preguntas de un grado (lecciones visibles; opcionalmente solo de algunas
 * asignaturas). Sin repetidas.
 */
export function recolectarPreguntas(data, gradoId, materias = []) {
  const grado = data?.grados?.find((g) => g.id === gradoId);
  if (!grado) return [];
  const vistas = new Set();
  const out = [];
  for (const u of grado.unidades || [])
    for (const l of u.lecciones || []) {
      if (materias.length && !materias.includes(l.modulo)) continue;
      for (const a of l.actividades || [])
        for (const p of preguntasDeActividad(a)) {
          if (!esPregunta(p)) continue;
          const pregunta = limpiarPregunta(p.pregunta);
          const clave = pregunta.toLowerCase();
          if (vistas.has(clave)) continue;
          vistas.add(clave);
          out.push({ pregunta, opciones: p.opciones.map((o) => o.trim()), correcta: p.correcta, ...(p.fijo ? { fijo: true } : {}) });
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
      // Verdadero/Falso conserva su orden; las demás opciones se barajan.
      const orden = p.fijo ? p.opciones.map((_, i) => i) : barajar(p.opciones.map((_, i) => i), rand);
      return { pregunta: p.pregunta, opciones: orden.map((i) => p.opciones[i]), correcta: orden.indexOf(p.correcta) };
    });
}

/** Etapa escolar: 0 = 1.º–4.º, 1 = 5.º–7.º, 2 = 8.º–10.º, 3 = Bachillerato. */
export function etapaDe(grado, i = 0) {
  const n = Number(grado?.numero) || i + 1;
  return n <= 4 ? 0 : n <= 7 ? 1 : n <= 10 ? 2 : 3;
}

/**
 * Grados de donde se pueden tomar preguntas, por cercanía: el propio y luego solo los de
 * la misma etapa o a 2 grados como máximo. Así 10.º nunca recibe preguntas de 1.º.
 */
export function gradosCercanos(data, gradoId) {
  const grados = data?.grados || [];
  if (!grados.length) return [];
  const i = Math.max(0, grados.findIndex((g) => g.id === gradoId));
  const etapa = etapaDe(grados[i], i);
  const orden = [i];
  for (let d = 1; d < grados.length; d++)
    for (const k of [i - d, i + d]) if (k >= 0 && k < grados.length && (d <= 2 || etapaDe(grados[k], k) === etapa)) orden.push(k);
  return orden.map((k) => grados[k].id);
}

/**
 * Preguntas para una partida del grado. Primero las propias del admin (si hay); luego las de
 * las lecciones de las asignaturas elegidas, completando con los grados más cercanos.
 * opciones: { materias: [] = todas, propias: [], soloPropias: false }
 */
export function preguntasParaDuelo(data, gradoId, n = PREGUNTAS_POR_DUELO, rand = Math.random, opciones = {}) {
  const { materias = [], propias = [], soloPropias = false } = opciones;
  const mias = propias.filter(preguntaValida).map((p) => ({ ...p, pregunta: p.pregunta.trim(), opciones: p.opciones.map((o) => o.trim()) }));
  const elegidas = elegirPreguntas(mias, n, rand);
  if (soloPropias && elegidas.length) return elegidas;
  const vistas = new Set(elegidas.map((p) => p.pregunta.toLowerCase()));
  for (const id of gradosCercanos(data, gradoId)) {
    if (elegidas.length >= n) break;
    const nuevas = recolectarPreguntas(data, id, materias).filter((p) => !vistas.has(p.pregunta.toLowerCase()));
    for (const p of elegirPreguntas(nuevas, n - elegidas.length, rand)) {
      elegidas.push(p);
      vistas.add(p.pregunta.toLowerCase());
    }
  }
  // Si las asignaturas elegidas no alcanzan, se completa con todas.
  if (elegidas.length < n && materias.length && !opciones.estricto) {
    for (const p of preguntasParaDuelo(data, gradoId, n, rand, { estricto: true })) {
      if (elegidas.length >= n) break;
      if (!vistas.has(p.pregunta.toLowerCase())) {
        elegidas.push(p);
        vistas.add(p.pregunta.toLowerCase());
      }
    }
  }
  return barajar(elegidas, rand).map(({ fijo: _, ...p }) => p);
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
export function recolectarPares(data, gradoId, materias = []) {
  const grado = data?.grados?.find((g) => g.id === gradoId);
  const out = [];
  const vistos = new Set();
  for (const u of grado?.unidades || [])
    for (const l of u.lecciones || [])
      if (!materias.length || materias.includes(l.modulo))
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

/**
 * n parejas para la memoria: primero las propias del admin; luego las del grado (de las
 * asignaturas elegidas), de grados cercanos, de cualquier asignatura y, si faltan, unas básicas.
 * opciones: { materias: [] = todas, propias: [], soloPropias: false }
 */
export function paresParaMemoria(data, gradoId, n = PARES_MEMORIA, rand = Math.random, opciones = {}) {
  const { materias = [], propias = [], soloPropias = false } = opciones;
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
  agregar(propias.filter(parValido).map((p) => p.map((x) => x.trim())));
  if (soloPropias && elegidos.length) return elegidos;
  const cercanos = gradosCercanos(data, gradoId);
  for (const filtro of materias.length ? [materias, []] : [[]])
    for (const id of cercanos) {
      if (elegidos.length >= n) break;
      agregar(recolectarPares(data, id, filtro));
    }
  // Las parejas básicas (manzanas, animales…) solo para los más pequeños.
  const grados = data?.grados || [];
  const gi = grados.findIndex((g) => g.id === gradoId);
  if (elegidos.length < n && etapaDe(grados[gi], gi) === 0) agregar(PARES_BASE);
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

// ===================== Pulsador (jóvenes) =====================
// La misma pregunta para los dos a la vez: el primero que acierta gana el punto; quien falla
// queda fuera de esa pregunta. Gana quien llega antes a META_PULSADOR (o más puntos al final).
export const META_PULSADOR = 5;
export const crearPulsador = () => ({ q: 0, pts: { j1: 0, j2: 0 }, fuera: [], gano: null });
/** ¿La pregunta actual ya se resolvió? (alguien acertó o los dos fallaron). */
export const pulsadorResuelto = (tab) => Boolean(tab.gano) || tab.fuera.length >= 2;
/** Respuesta de un jugador a la pregunta q. null = no cambia nada (llegó tarde o ya respondió). */
export function pulsar(tab, rol, q, ok) {
  if (tab.q !== q || pulsadorResuelto(tab) || tab.fuera.includes(rol)) return null;
  if (ok) return { ...tab, gano: rol, pts: { ...tab.pts, [rol]: tab.pts[rol] + 1 } };
  return { ...tab, fuera: [...tab.fuera, rol] };
}
/** Pasa a la siguiente pregunta (idempotente: solo si seguimos en la q indicada y está resuelta). */
export const siguientePulsador = (tab, q) => (tab.q === q && pulsadorResuelto(tab) ? { ...tab, q: q + 1, fuera: [], gano: null } : null);
/** 'j1' | 'j2' | 'empate' | null. */
export function finPulsador(tab, total) {
  if (tab.pts.j1 >= META_PULSADOR) return 'j1';
  if (tab.pts.j2 >= META_PULSADOR) return 'j2';
  if (tab.q < total) return null;
  return tab.pts.j1 === tab.pts.j2 ? 'empate' : tab.pts.j1 > tab.pts.j2 ? 'j1' : 'j2';
}

// ===================== Apuesta segura (jóvenes) =====================
// Antes de ver las opciones, cada uno apuesta 1, 2 o 3 puntos según su seguridad.
export const APUESTAS = [1, 2, 3];
export const puntosApuesta = (pts, apuesta, ok) => pts + (ok ? apuesta : -apuesta);
/** Gana quien tiene más puntos; empate → más aciertos; luego el más rápido. */
export function resultadoApuesta(yo, rival) {
  if (!rival) return 'gano';
  const a = [yo.pts || 0, yo.aciertos, -yo.ms];
  const b = [rival.pts || 0, rival.aciertos, -rival.ms];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 'gano' : 'pierdo';
  return 'empate';
}

// ===================== Territorios (jóvenes) =====================
// Mapa 4×4 por turnos: cada casilla vale 1, 2 o 3. Elige una libre o una del rival (robo),
// responde y, si aciertas, es tuya. Tras TURNOS_TERRITORIOS turnos gana quien sume más.
export const TURNOS_TERRITORIOS = 16;
export function crearTerritorios(rand = Math.random) {
  const valores = barajar([3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1], rand);
  return { celdas: valores.map((v) => ({ v, d: null })), q: 0, pend: null, turnos: 0, ult: null };
}
export const elegirTerritorio = (tab, i, rol) => (tab.pend != null || !tab.celdas[i] || tab.celdas[i].d === rol || tab.turnos >= TURNOS_TERRITORIOS ? null : { ...tab, pend: i });
export function responderTerritorio(tab, rol, ok) {
  const i = tab.pend;
  const antes = tab.celdas[i]?.d || null;
  const celdas = ok ? tab.celdas.map((c, k) => (k === i ? { ...c, d: rol } : c)) : tab.celdas;
  return { ...tab, celdas, q: tab.q + 1, pend: null, turnos: tab.turnos + 1, ult: { rol, celda: i, ok, robo: Boolean(ok && antes && antes !== rol) } };
}
export const puntosTerritorios = (tab) => tab.celdas.reduce((t, c) => (c.d ? { ...t, [c.d]: t[c.d] + c.v } : t), { j1: 0, j2: 0 });
export function finTerritorios(tab) {
  if (tab.turnos < TURNOS_TERRITORIOS) return null;
  const p = puntosTerritorios(tab);
  return p.j1 === p.j2 ? 'empate' : p.j1 > p.j2 ? 'j1' : 'j2';
}
