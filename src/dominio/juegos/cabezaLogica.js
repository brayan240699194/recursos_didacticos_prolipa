// «Apunta con la nariz» — lógica pura (sin DOM): rondas de dos respuestas y lectura del giro de
// la cabeza a partir de la nariz y los ojos que da el detector de rostro (MediaPipe FaceDetector).
//
// Puntos del detector (coordenadas 0..1 de la imagen SIN espejar):
//   0 ojo derecho · 1 ojo izquierdo · 2 punta de la nariz · 3 boca · 4 oreja derecha · 5 oreja izquierda
// Giro = cuánto se aleja la nariz del punto medio entre los ojos, medido en «distancias entre ojos».
// Positivo = la persona gira hacia SU izquierda; en la pantalla espejada eso es el lado izquierdo.

import { mezclar } from '../comun/utilidades.js';
import { normalizarRondas } from './kartLogica.js';

export const VIDAS_CABEZA = 3;
export const SEGUNDOS_CABEZA = 15; // por ronda
export const UMBRAL_GIRO = 0.2; // giro (relativo al frente) para marcar un lado
export const UMBRAL_CENTRO = 0.1; // por debajo de esto se considera «mirando al frente»
export const SOSTENER_MS = 650; // hay que sostener el giro para confirmar (evita respuestas por accidente)
export const CALIBRAR_MS = 1000; // mirando al frente este tiempo seguido se calibra dónde está «el frente» de cada persona
const MUESTRAS_FRENTE = 6; // y con al menos estas detecciones

/**
 * Rondas listas para jugar: pregunta + una respuesta a la izquierda y otra a la derecha.
 * Con 3 o 4 opciones se usa la correcta y una incorrecta al azar. El lado de la correcta es al azar.
 * @returns {{ pregunta: string, izquierda: string, derecha: string, correcta: 'izq'|'der', explicacion: string }[]}
 */
export function rondasCabeza(actividad = {}, aleatorio = Math.random) {
  return normalizarRondas(actividad).map((r) => {
    const buena = r.opciones[r.correcta];
    const malas = r.opciones.filter((_, k) => k !== r.correcta);
    const mala = malas[Math.floor(aleatorio() * malas.length)];
    const [izquierda, derecha] = mezclar([buena, mala], aleatorio);
    return { pregunta: r.pregunta, izquierda, derecha, correcta: izquierda === buena ? 'izq' : 'der', explicacion: r.explicacion };
  });
}

/** Problemas de los datos (lista vacía = bien). */
export function problemasCabeza(actividad = {}) {
  return rondasCabeza(actividad).length ? [] : ['escribe al menos una pregunta con 2 respuestas'];
}

/** Giro de la cabeza a partir de los puntos del detector, o null si faltan. */
export function giroDe(puntos) {
  const [ojoD, ojoI, nariz] = puntos || [];
  if (!ojoD || !ojoI || !nariz) return null;
  const distancia = Math.abs(ojoI.x - ojoD.x);
  if (distancia < 0.01) return null;
  return (nariz.x - (ojoD.x + ojoI.x) / 2) / distancia;
}

/** Estado del lector de giro (uno por partida). */
export const crearLectorGiro = () => ({ frente: null, muestras: [], desdeCalibrar: 0, lado: null, desde: 0, centrado: true });

/** Pide volver a mirar al frente antes de la siguiente respuesta (al cambiar de ronda). */
export function pedirCentro(lector) {
  lector.centrado = false;
  lector.lado = null;
}

/**
 * Procesa una lectura del giro (o null si no hay cara) en el instante `t` (ms). Modifica `lector`.
 * @returns {{ estado: 'sinCara'|'calibrando'|'alCentro'|'listo', lado: 'izq'|'der'|null, progreso: number, posicion: number, elegido: 'izq'|'der'|null }}
 *   En 'calibrando', `progreso` (0..1) es cuánto falta de CALIBRAR_MS mirando al frente.
 *   posicion: -1 (derecha) … 1 (izquierda) para dibujar el indicador; elegido: lado confirmado en esta lectura.
 */
export function leerGiro(lector, giro, t) {
  const nada = { lado: null, progreso: 0, posicion: 0, elegido: null };
  if (giro == null || !Number.isFinite(giro)) {
    lector.lado = null;
    if (lector.frente == null) lector.muestras = []; // calibrar exige mirar al frente de corrido
    return { ...nada, estado: 'sinCara' };
  }
  if (lector.frente == null) {
    if (!lector.muestras.length) lector.desdeCalibrar = t;
    lector.muestras.push(giro);
    const avance = Math.min(1, (t - lector.desdeCalibrar) / CALIBRAR_MS);
    if (lector.muestras.length < MUESTRAS_FRENTE || avance < 1) return { ...nada, progreso: avance, estado: 'calibrando' };
    const orden = [...lector.muestras].sort((a, b) => a - b);
    lector.frente = orden[Math.floor(orden.length / 2)];
  }
  const rel = giro - lector.frente;
  const posicion = Math.max(-1, Math.min(1, rel / (UMBRAL_GIRO * 1.6)));
  const enCentro = Math.abs(rel) < UMBRAL_CENTRO;
  // Mirando al frente: el «frente» se ajusta despacio (la persona se acomoda en la silla).
  if (enCentro) lector.frente += (giro - lector.frente) * 0.05;
  if (!lector.centrado) {
    if (enCentro) lector.centrado = true;
    else return { ...nada, posicion, estado: 'alCentro' };
  }
  // Histéresis: para entrar a un lado hace falta UMBRAL_GIRO; para seguir en él basta UMBRAL_CENTRO.
  const sigue = lector.lado && Math.abs(rel) >= UMBRAL_CENTRO && Math.sign(rel) === (lector.lado === 'izq' ? 1 : -1);
  const lado = sigue ? lector.lado : rel >= UMBRAL_GIRO ? 'izq' : rel <= -UMBRAL_GIRO ? 'der' : null;
  if (lado !== lector.lado) {
    lector.lado = lado;
    lector.desde = t;
  }
  if (!lado) return { ...nada, posicion, estado: 'listo' };
  const progreso = Math.min(1, (t - lector.desde) / SOSTENER_MS);
  if (progreso < 1) return { lado, progreso, posicion, elegido: null, estado: 'listo' };
  pedirCentro(lector);
  return { lado, progreso: 1, posicion, elegido: lado, estado: 'listo' };
}
