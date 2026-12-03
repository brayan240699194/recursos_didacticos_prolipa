// Puntuación compartida por los juegos con cámara (funciones puras: se prueban en tests/camara.test.mjs).

const limitar = (v, a, b) => Math.min(b, Math.max(a, v));

/** Multiplicador por racha: ×1 con 1 acierto, +0,25 por cada acierto seguido, hasta ×2. */
export function multiplicadorRacha(racha = 1) {
  return 1 + limitar(racha - 1, 0, 4) * 0.25;
}

/**
 * Puntos de un acierto: base + bonus por rapidez (hasta la mitad de la base) × multiplicador de racha.
 * `rapidez` es la fracción 0-1 (1 = instantáneo, 0 = lento).
 */
export function puntosAcierto({ base = 100, rapidez = 0, racha = 1 } = {}) {
  return Math.round((base + (base / 2) * limitar(rapidez, 0, 1)) * multiplicadorRacha(racha));
}

/** Fracción de rapidez a partir del tiempo empleado (s) y un tiempo de referencia (s). */
export function rapidezDe(segundos, referencia) {
  if (!referencia) return 0;
  return limitar(1 - segundos / referencia, 0, 1);
}

/** Aciertos netos: objetivos logrados menos errores, nunca negativo. */
export function aciertosNetos(logrados, errores) {
  return Math.max(0, logrados - errores);
}

/** Vibración corta (si el dispositivo la tiene). */
export function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}
