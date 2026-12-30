// Lógica pura del juego «desliza» (verdadero/falso deslizando): vidas, aciertos y mensajes.
// Sin React ni DOM, para poder probarla con node:test. La puntuación es solo aciertos / total.

import { animoPorSeguidas, seguidasTras } from '../comun/animo.js';

export const VIDAS = 3;

export function estadoInicial(vidas = VIDAS) {
  return { aciertos: 0, vidas, fallos: 0, respondidas: 0, seguidas: 0 };
}

/**
 * Aplica una respuesta al estado. Devuelve { estado, evento }.
 * - Acierto: suma un acierto (y una seguida, solo para la frase de ánimo).
 * - Error: suma un fallo, quita una vida y reinicia las seguidas.
 */
export function aplicarRespuesta(estado, ok) {
  const e = { ...estado, respondidas: estado.respondidas + 1, seguidas: seguidasTras(estado.seguidas, ok) };
  if (ok) e.aciertos = estado.aciertos + 1;
  else {
    e.fallos = estado.fallos + 1;
    e.vidas = Math.max(0, estado.vidas - 1);
  }
  return { estado: e, evento: { ok, sinVidas: e.vidas <= 0 } };
}

/** Distancia mínima de arrastre (px) para decidir: en pantallas angostas basta un deslizamiento corto. */
export function umbralArrastre(ancho) {
  if (!Number.isFinite(ancho) || ancho <= 0) return 90;
  return Math.round(Math.max(48, Math.min(90, ancho * 0.16)));
}

/** Decide la respuesta según el arrastre: true (derecha), false (izquierda) o null (vuelve al centro). */
export function decisionArrastre(dx, swipeX, umbral) {
  if (swipeX) return swipeX > 0;
  if (dx > umbral) return true;
  if (dx < -umbral) return false;
  return null;
}

const ANIMO_ERROR = ['¡Casi!', '¡Buen intento!', '¡Tú puedes!'];

/**
 * Mensaje siempre positivo: { frase, resto }. `n` elige la variante del error (p. ej. el número de carta).
 * Al acertar, la frase es «¡Correcto!» y, solo al 3.º, 6.º… acierto seguido (`seguidas`), una frase de ánimo.
 */
export function mensajeAnimo(ok, verdadero, n = 0, seguidas = 0) {
  const frase = ok ? animoPorSeguidas(seguidas) || '¡Correcto!' : ANIMO_ERROR[Math.abs(n) % ANIMO_ERROR.length];
  return { frase, resto: `${ok ? 'Es' : 'Era'} ${verdadero ? 'verdadero' : 'falso'}` };
}
