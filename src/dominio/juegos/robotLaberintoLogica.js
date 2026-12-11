// Lógica pura del laberinto (antes «Dirige al robot», juego retirado; hoy la usa «Laberinto de voz»): un laberinto con puertas que se abren al responder una pregunta u operación.
// El robot sigue la punta del índice (o el dedo / mouse) por los pasillos, sin atravesar paredes.

import { limitar, mezclar } from '../comun/utilidades.js';
import { generarEjercicio } from './calculo.js';
import { conDistractores, elegir, opcionDe } from './rondasComun.js';

export const VIDAS_ROBOT = 3;
export const NIVELES = { facil: 'Fácil (laberinto pequeño)', medio: 'Medio', dificil: 'Difícil (laberinto grande)' };
export const TAMANOS = { facil: { cols: 5, filas: 4, puertas: 3 }, medio: { cols: 6, filas: 5, puertas: 4 }, dificil: { cols: 8, filas: 6, puertas: 5 } };
export const OPERACIONES = { ninguna: 'Solo mis preguntas', suma: 'Sumas', resta: 'Restas', multiplicacion: 'Multiplicaciones', mixto: 'Operaciones mixtas' };
export const PUERTAS_MIN = 2;
export const PUERTAS_MAX = 6;

const DESPLAZAMIENTOS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Laberinto perfecto (un solo camino entre dos casillas) con la «excavación» por profundidad. pasos[i] = vecinos abiertos. */
export function generarLaberinto(cols, filas, r = Math.random) {
  const pasos = Array.from({ length: cols * filas }, () => []);
  const visto = new Set([0]);
  const pila = [0];
  while (pila.length) {
    const i = pila[pila.length - 1];
    const x = i % cols;
    const y = Math.floor(i / cols);
    const libres = DESPLAZAMIENTOS.map(([dx, dy]) => [x + dx, y + dy]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cols && ny < filas && !visto.has(ny * cols + nx));
    if (!libres.length) { pila.pop(); continue; }
    const [nx, ny] = elegir(libres, r);
    const j = ny * cols + nx;
    pasos[i].push(j);
    pasos[j].push(i);
    visto.add(j);
    pila.push(j);
  }
  return { cols, filas, pasos, inicio: 0, meta: cols * filas - 1 };
}

/** Camino más corto entre dos casillas (lista de índices, ambos incluidos). */
export function camino(lab, desde, hasta) {
  const padre = new Map([[desde, -1]]);
  const cola = [desde];
  for (let k = 0; k < cola.length; k++) {
    const i = cola[k];
    if (i === hasta) break;
    for (const j of lab.pasos[i]) if (!padre.has(j)) { padre.set(j, i); cola.push(j); }
  }
  if (!padre.has(hasta)) return [];
  const out = [];
  for (let i = hasta; i !== -1; i = padre.get(i)) out.unshift(i);
  return out;
}

/** Casillas de puertas: repartidas a lo largo del camino de la salida a la meta (sin incluirlas). */
export function puertasEn(lab, cantidad) {
  const ruta = camino(lab, lab.inicio, lab.meta);
  const n = Math.max(0, Math.min(cantidad, ruta.length - 2));
  const out = [];
  for (let k = 1; k <= n; k++) out.push(ruta[Math.round((k * (ruta.length - 1)) / (n + 1))]);
  return [...new Set(out)];
}

// Ritmo del robot. Al tacto sigue al dedo; con cámara la mano siempre está «presente» (se mueve sin querer),
// así que solo avanza si el dedo se queda un momento sobre la casilla destino, y más despacio.
export const PASO_TOQUE_MS = 220;
export const PASO_CAMARA_MS = 600;
export const ESPERA_DESTINO_MS = 450;

/** ¿Da el robot un paso ahora? `tPaso`: instante del último paso; `tDestino`: desde cuándo el dedo está sobre la casilla destino. */
export function debeAvanzar({ camara, t, tPaso, tDestino }) {
  if (!camara) return t - tPaso >= PASO_TOQUE_MS;
  return t - tDestino >= ESPERA_DESTINO_MS && t - tPaso >= PASO_CAMARA_MS;
}

/** Cuánto lleva el dedo firme sobre el destino (0 a 1), para dibujar el anillo de espera. */
export const progresoEspera = (t, tDestino) => limitar((t - tDestino) / ESPERA_DESTINO_MS, 0, 1);

/** Proporción de la escena en «unidades»: horizontal 4×3 (por defecto) o vertical 4×5 (celular en vertical). */
export const ESCENA = { horizontal: { ancho: 4, alto: 3 }, vertical: { ancho: 4, alto: 5 } };

/** Casilla que está bajo un punto de la escena (x, y de 0 a 1). `escena`: proporción de la escena (por defecto 4×3). */
export function casillaEn(lab, x, y, escena = ESCENA.horizontal) {
  const ancho = lab.cols;
  const alto = lab.filas;
  const cs = Math.min(escena.ancho / ancho, escena.alto / alto); // lado de casilla en «unidades de escena»
  const ox = (escena.ancho - cs * ancho) / 2;
  const oy = (escena.alto - cs * alto) / 2;
  const cx = limitar(Math.floor((x * escena.ancho - ox) / cs), 0, ancho - 1);
  const cy = limitar(Math.floor((y * escena.alto - oy) / cs), 0, alto - 1);
  return cy * ancho + cx;
}

/**
 * Un paso del robot hacia `objetivo`. Las casillas `bloqueadas` (puertas cerradas) se pueden pisar pero no cruzar.
 * Si el objetivo no se alcanza (está detrás de una puerta), va a la casilla alcanzable más cercana a él por el camino (la puerta que le cierra el paso).
 */
export function siguientePaso(lab, desde, objetivo, bloqueadas = new Set()) {
  if (desde === objetivo) return desde;
  const padre = new Map([[desde, -1]]);
  const cola = [desde];
  for (let k = 0; k < cola.length; k++) {
    const i = cola[k];
    if (i !== desde && bloqueadas.has(i)) continue;
    for (const j of lab.pasos[i]) if (!padre.has(j)) { padre.set(j, i); cola.push(j); }
  }
  // distancia real por el laberinto (sin puertas) desde el objetivo: así, si hay una puerta de por medio, va hacia ella
  const dist = new Map([[objetivo, 0]]);
  const frente = [objetivo];
  for (let k = 0; k < frente.length; k++) for (const j of lab.pasos[frente[k]]) if (!dist.has(j)) { dist.set(j, dist.get(frente[k]) + 1); frente.push(j); }
  let mejor = desde;
  for (const i of cola) if (dist.get(i) < dist.get(mejor)) mejor = i;
  if (mejor === desde) return desde;
  let i = mejor;
  while (padre.get(i) !== desde) i = padre.get(i);
  return i;
}

/** Casilla vecina en una dirección (para el teclado), o la misma si hay pared. */
export function pasoDireccion(lab, desde, dx, dy, bloqueadas = new Set()) {
  if (bloqueadas.has(desde)) return desde;
  const nx = (desde % lab.cols) + dx;
  const ny = Math.floor(desde / lab.cols) + dy;
  if (nx < 0 || ny < 0 || nx >= lab.cols || ny >= lab.filas) return desde;
  const j = ny * lab.cols + nx;
  return lab.pasos[desde].includes(j) ? j : desde;
}

/** Preguntas del docente (formato `preguntas` o `rondas`): solo las bien formadas. */
export function preguntasPropias(actividad = {}) {
  const fuente = Array.isArray(actividad.preguntas) ? actividad.preguntas : Array.isArray(actividad.rondas) ? actividad.rondas : [];
  const out = [];
  for (const p of fuente) {
    const opciones = (Array.isArray(p?.opciones) ? p.opciones : []).map((o) => String(o ?? '').trim());
    const llena = opciones.filter(Boolean);
    const correcta = Number(p?.correcta);
    if (String(p?.pregunta ?? '').trim() && llena.length === opciones.length && opciones.length >= 2 && opciones.length <= 4 && new Set(opciones.map((o) => o.toLowerCase())).size === opciones.length && Number.isInteger(correcta) && correcta >= 0 && correcta < opciones.length) {
      out.push({ pregunta: String(p.pregunta).trim(), opciones, correcta, explicacion: String(p.explicacion ?? '').trim() });
    }
  }
  return out;
}

export function configDe(actividad = {}) {
  const nivel = opcionDe(actividad.nivel, NIVELES, 'facil');
  const pedidas = Number(actividad.puertas);
  const puertas = Number.isFinite(pedidas) && actividad.puertas !== '' && actividad.puertas != null ? limitar(Math.round(pedidas), PUERTAS_MIN, PUERTAS_MAX) : TAMANOS[nivel].puertas;
  return { nivel, puertas, operaciones: opcionDe(actividad.operaciones, OPERACIONES, 'ninguna'), propias: preguntasPropias(actividad) };
}

export function problemasRobot(actividad = {}) {
  const out = [];
  const cfg = configDe(actividad);
  const escritas = (Array.isArray(actividad.preguntas) ? actividad.preguntas : Array.isArray(actividad.rondas) ? actividad.rondas : []).filter((p) => String(p?.pregunta ?? '').trim());
  if (escritas.length > cfg.propias.length) out.push('revisa tus preguntas: cada una necesita de 2 a 4 respuestas distintas y una marcada como correcta');
  if (!cfg.propias.length && cfg.operaciones === 'ninguna') out.push('escribe al menos una pregunta o elige un tipo de operaciones');
  const p = actividad.puertas;
  if (p !== '' && p != null && Number.isFinite(Number(p)) && (Number(p) < PUERTAS_MIN || Number(p) > PUERTAS_MAX)) out.push(`las puertas deben estar entre ${PUERTAS_MIN} y ${PUERTAS_MAX}`);
  return out;
}

/** Operación como pregunta de 4 opciones (o menos si no hay distractores). */
export function preguntaDeOperacion(modo, r = Math.random) {
  const { texto, respuesta } = generarEjercicio(modo, { min: 2, max: 12 }, r);
  const cerca = [1, 2, 3, 10, -1, -2, -3, -10].map((d) => respuesta + d).filter((v) => v >= 0);
  const { opciones, correcta } = conDistractores(respuesta, cerca, 3, String, r);
  return { pregunta: `${texto} = ?`, opciones: opciones.map(String), correcta, explicacion: `${texto} = ${respuesta}` };
}

/** Las preguntas de las puertas: primero las del docente (mezcladas y con sus respuestas mezcladas), luego operaciones. */
export function preguntasDePuertas(cfg, cantidad, r = Math.random) {
  const out = mezclar(cfg.propias, r).slice(0, cantidad).map((p) => {
    const orden = mezclar(p.opciones.map((o, i) => i), r);
    return { ...p, opciones: orden.map((i) => p.opciones[i]), correcta: orden.indexOf(p.correcta) };
  });
  while (out.length < cantidad) {
    if (cfg.operaciones !== 'ninguna') out.push(preguntaDeOperacion(cfg.operaciones, r));
    else if (cfg.propias.length) out.push(out[out.length % cfg.propias.length]); // pocas preguntas: se repiten
    else break;
  }
  return out;
}

/** `vertical`: el laberinto se gira (más filas que columnas) para llenar una escena vertical. */
export function generarPartida(cfg, r = Math.random, vertical = false) {
  const { cols, filas } = TAMANOS[cfg.nivel];
  const lab = vertical ? generarLaberinto(filas, cols, r) : generarLaberinto(cols, filas, r);
  const puertas = puertasEn(lab, cfg.puertas);
  return { lab, puertas, preguntas: preguntasDePuertas(cfg, puertas.length, r) };
}
