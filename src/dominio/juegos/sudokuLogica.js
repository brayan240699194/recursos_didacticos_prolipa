// Lógica pura de «Sudoku mini» (4×4): cada fila, columna y cuadro de 2×2 lleva los números del 1 al 4, sin repetir.
// Los tableros se generan con solución única.

import { mezclar } from '../comun/utilidades.js';
import { opcionDe, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const N = 4;
export const NIVELES = { facil: 'Fácil (muchas pistas)', medio: 'Medio', dificil: 'Difícil (pocas pistas)' };
export const PISTAS = { facil: 10, medio: 8, dificil: 6 };
export const RONDAS_POR_DEFECTO = 3;

const fila = (i) => Math.floor(i / N);
const col = (i) => i % N;
const cuadro = (i) => Math.floor(fila(i) / 2) * 2 + Math.floor(col(i) / 2);

/** ¿Se puede poner `v` en la casilla `i` sin repetir en su fila, columna o cuadro? */
function cabe(g, i, v) {
  for (let j = 0; j < N * N; j++) if (j !== i && g[j] === v && (fila(j) === fila(i) || col(j) === col(i) || cuadro(j) === cuadro(i))) return false;
  return true;
}

/** Cuenta soluciones (se detiene en `tope`). */
export function contarSoluciones(g, tope = 2) {
  const i = g.indexOf(0);
  if (i === -1) return 1;
  let n = 0;
  for (let v = 1; v <= N && n < tope; v++) {
    if (cabe(g, i, v)) { g[i] = v; n += contarSoluciones(g, tope - n); g[i] = 0; }
  }
  return n;
}

function llenar(g, r) {
  const i = g.indexOf(0);
  if (i === -1) return true;
  for (const v of mezclar([1, 2, 3, 4], r)) {
    if (cabe(g, i, v)) { g[i] = v; if (llenar(g, r)) return true; g[i] = 0; }
  }
  return false;
}

export function generarSolucion(r = Math.random) {
  const g = Array(N * N).fill(0);
  llenar(g, r);
  return g;
}

/** Quita números al azar mientras la solución siga siendo única, hasta dejar `pistas` (o las que se pueda). */
export function generarTablero(nivel, r = Math.random) {
  const solucion = generarSolucion(r);
  const g = [...solucion];
  for (const i of mezclar(Array.from({ length: N * N }, (_, k) => k), r)) {
    if (g.filter(Boolean).length <= PISTAS[nivel]) break;
    const v = g[i];
    g[i] = 0;
    if (contarSoluciones([...g]) !== 1) g[i] = v;
  }
  return { id: g.join(''), tipo: 'sudoku', inicial: g, solucion, pregunta: 'Completa el sudoku: del 1 al 4 sin repetir en filas, columnas ni cuadros' };
}

export function configDe(actividad = {}) {
  return { nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: actividad.rondas == null ? RONDAS_POR_DEFECTO : rondasDe(actividad) };
}
export const problemasSudoku = (actividad = {}) => problemasRondas(actividad);

export function generarPartida(cfg, r = Math.random) {
  const out = [];
  const vistos = new Set();
  for (let k = 0; k < cfg.rondas; k++) {
    let t = generarTablero(cfg.nivel, r);
    for (let i = 0; i < 6 && vistos.has(t.id); i++) t = generarTablero(cfg.nivel, r);
    vistos.add(t.id);
    out.push(t);
  }
  return out;
}

/** Casillas con conflicto (número repetido en su fila, columna o cuadro). */
export function conflictos(g) {
  const malas = [];
  for (let i = 0; i < N * N; i++) if (g[i] && !cabe(g, i, g[i])) malas.push(i);
  return malas;
}

/** Respuesta: lista de 16 números (0 = vacío). Correcta si coincide con la solución (única). */
export const evaluarRespuesta = (ronda, respuesta) => Array.isArray(respuesta) && respuesta.length === N * N && respuesta.every((v, i) => v === ronda.solucion[i]);

export function pistaRonda(ronda, respuesta = []) {
  const g = Array.from({ length: N * N }, (_, i) => respuesta[i] || 0);
  const malas = conflictos(g);
  if (malas.length) { const i = malas[0]; return `El ${g[i]} de la fila ${fila(i) + 1}, columna ${col(i) + 1} se repite. Revísalo.`; }
  const vacias = g.filter((v) => !v).length;
  return vacias ? `Te faltan ${vacias} casilla${vacias > 1 ? 's' : ''}. Empieza por la fila o columna con más números.` : 'Todo parece bien, pero algún número no es el correcto. Revisa cada fila.';
}

export const explicacionRonda = () => 'Cada fila, columna y cuadro de 2×2 lleva los números 1, 2, 3 y 4 una sola vez.';
