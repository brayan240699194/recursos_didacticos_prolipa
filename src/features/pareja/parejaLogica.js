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
  return sin.charAt(0).toUpperCase() + sin.slice(1);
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
