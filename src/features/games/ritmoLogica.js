// «Beat del saber» (juego de ritmo) — lógica pura, sin DOM ni audio (fácil de probar).
//
// Diseño de cada ronda (claro y justo):
//  · Se muestra la pregunta y, tras un compás de lectura, cae UNA FILA de notas: una nota por carril
//    (A, B, C, D), todas a la misma altura y con su opción escrita dentro.
//  · La fila cruza la línea de impacto exactamente en el primer tiempo de un compás de la pista.
//  · Hay que tocar SOLO el carril de la respuesta correcta cuando cruza la línea; las demás se dejan pasar.
//  · Ventanas generosas: «¡Perfecto!» a ±110 ms y «¡Bien!» a ±250 ms del golpe.
//  · Tocar un carril incorrecto cerca de la línea o dejar pasar la nota correcta = una vida menos.
//    La ronda queda resuelta en ese instante: nunca se pierden dos vidas por el mismo error.
//  · Toques muy anticipados (la fila aún lejos) no castigan: solo muestran «Espera la línea».

export const BPM_BASE = 96;
export const BPM_MIN = 88;
export const BPM_MAX = 124;
export const TIEMPOS_CAIDA = 8; // la fila tarda 8 tiempos (2 compases, ~5 s a 96 BPM) en bajar: da tiempo a leer las opciones
export const TIEMPOS_LECTURA = 4; // tiempos mínimos para leer la pregunta antes de que aparezca la fila
export const TIEMPOS_TRAS_RONDA = 3; // pausa (en tiempos) entre el golpe y la siguiente pregunta
export const VENTANA_PERFECTO = 0.13; // s
export const VENTANA_BIEN = 0.3; // s
export const VENTANA_ERROR = 0.5; // s antes del golpe a partir de los cuales un toque cuenta como respuesta
export const LINEA_IMPACTO = 0.8; // fracción de la altura de la pista donde está la línea

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

/** BPM válido (acepta un número opcional de los datos). */
export const bpmValido = (bpm) => (Number.isFinite(Number(bpm)) && Number(bpm) > 0 ? limitar(Math.round(Number(bpm)), BPM_MIN, BPM_MAX) : BPM_BASE);

/** Duración de un tiempo en segundos. */
export const duracionTiempo = (bpm) => 60 / bpmValido(bpm);

/** Primer inicio de compás (4 tiempos) que ocurre en `t` o después. El compás 0 empieza en t = 0. */
export function siguienteCompas(t, bpm) {
  const compas = duracionTiempo(bpm) * 4;
  return Math.max(0, Math.ceil(Math.max(0, t) / compas - 1e-9)) * compas;
}

/** Instante (s) en que la fila de la ronda cruza la línea, empezando a preparar en `ahora`. */
export function instanteGolpe(ahora, bpm) {
  const b = duracionTiempo(bpm);
  return siguienteCompas(ahora + (TIEMPOS_LECTURA + TIEMPOS_CAIDA) * b, bpm);
}

/**
 * Posición vertical de la fila (0 = arriba, LINEA_IMPACTO = en la línea, >LINEA_IMPACTO = ya pasó).
 * Devuelve null si todavía no aparece.
 */
export function posicionFila(t, golpe, bpm) {
  const caida = TIEMPOS_CAIDA * duracionTiempo(bpm);
  const p = 1 - (golpe - t) / caida; // 0 al aparecer, 1 en la línea
  if (p < 0) return null;
  return p * LINEA_IMPACTO;
}

/**
 * Evalúa un toque. dt = instante del toque − instante del golpe (s).
 * Devuelve: 'perfecto' | 'bien' | 'pronto' (correcto pero demasiado anticipado, sin castigo) |
 *           'error' (carril incorrecto cerca de la línea) | 'ignorar' (fila aún lejos o ya pasada).
 */
export function evaluarToque({ carril, correcto, dt }) {
  if (dt > VENTANA_BIEN) return 'ignorar';
  if (carril !== correcto) return dt >= -VENTANA_ERROR ? 'error' : 'ignorar';
  const a = Math.abs(dt);
  if (a <= VENTANA_PERFECTO) return 'perfecto';
  if (a <= VENTANA_BIEN) return 'bien';
  return dt >= -VENTANA_ERROR ? 'pronto' : 'ignorar';
}

/** ¿La nota correcta ya pasó sin tocarse? */
export const notaPerdida = (t, golpe) => t - golpe > VENTANA_BIEN;

/** Puntos por golpe: precisión × multiplicador de combo (hasta ×2). */
export function puntosGolpe(calidad, combo) {
  const base = calidad === 'perfecto' ? 100 : calidad === 'bien' ? 60 : 0;
  const mult = 1 + Math.min(Math.max(0, combo - 1), 10) * 0.1;
  return Math.round(base * mult);
}

/** Orden de las opciones en los carriles: carriles[k] = índice de la opción en el carril k. */
export function asignarCarriles(nOpciones, aleatorio = Math.random) {
  const n = limitar(nOpciones, 1, 4);
  const a = Array.from({ length: n }, (_, k) => k);
  for (let k = a.length - 1; k > 0; k--) {
    const j = Math.floor(aleatorio() * (k + 1));
    [a[k], a[j]] = [a[j], a[k]];
  }
  return a;
}

export const LETRAS = ['A', 'B', 'C', 'D'];

// Dos esquemas de teclado (D y F aparecen en ambos, por eso hay que elegir uno):
//  · 'asdf': A S D F  ·  'dfjk': D F J K. Las teclas 1-4 (fila superior o teclado numérico) valen siempre.
export const ESQUEMAS = {
  asdf: ['KeyA', 'KeyS', 'KeyD', 'KeyF'],
  dfjk: ['KeyD', 'KeyF', 'KeyJ', 'KeyK'],
};
export const NOMBRE_TECLA = { asdf: ['A', 'S', 'D', 'F'], dfjk: ['D', 'F', 'J', 'K'] };

/** Esquema que corresponde a una tecla: pulsar J/K activa 'dfjk', pulsar A/S activa 'asdf'. */
export function esquemaPorTecla(code, actual) {
  if (code === 'KeyJ' || code === 'KeyK') return 'dfjk';
  if (code === 'KeyA' || code === 'KeyS') return 'asdf';
  return actual;
}

/** Carril (0..n-1) para una tecla según el esquema, o -1. */
export function carrilDeTecla(code, esquema, n) {
  const num = /^(?:Digit|Numpad)([1-4])$/.exec(code);
  const k = num ? Number(num[1]) - 1 : ESQUEMAS[esquema]?.indexOf(code) ?? -1;
  return k >= 0 && k < n ? k : -1;
}

// ---------- Pista electrónica (patrón de 16 semicorcheas por compás) ----------
// Progresión de 4 compases (La menor · Fa · Do · Sol): frecuencias de la fundamental del bajo.
export const BAJO_COMPASES = [55, 43.65, 65.41, 49];
const PASOS_BAJO = { 0: 1, 3: 1, 6: 2, 8: 1, 10: 1, 11: 2, 14: 1 }; // 1 = fundamental, 2 = octava

/** Qué suena en la semicorchea `paso` (contada desde el inicio de la pista). */
export function patronPista(paso) {
  const p = ((paso % 16) + 16) % 16;
  const compas = Math.floor(paso / 16);
  const raiz = BAJO_COMPASES[((compas % 4) + 4) % 4];
  return {
    bombo: p % 4 === 0,
    palmada: p === 4 || p === 12,
    hihat: p % 2 === 0 ? (p % 4 === 2 ? 'abierto' : null) : 'cerrado',
    bajo: PASOS_BAJO[p] ? raiz * PASOS_BAJO[p] : null,
  };
}
