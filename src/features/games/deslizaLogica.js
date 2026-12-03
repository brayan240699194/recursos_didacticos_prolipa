// Lógica pura del juego «desliza» (verdadero/falso deslizando): puntos, combo, escudo y mensajes.
// Sin React ni DOM, para poder probarla con node:test.

export const VIDAS = 3;
export const TIEMPO_CARTA = 10; // segundos del anillo de cada carta (solo da bonus de rapidez)
export const BONUS_MAX = 50;
export const BASE = 100;
export const RACHA_ESCUDO = 5; // aciertos seguidos para ganar un escudo (máx. 1 a la vez)

/** Multiplicador del combo según la racha (incluido el acierto actual). */
export function multiplicador(racha) {
  if (racha >= 8) return 3;
  if (racha >= 5) return 2;
  if (racha >= 3) return 1.5;
  return 1;
}

/** Bonus de rapidez: 50 al instante, baja lineal hasta 0 al agotarse el anillo (nunca negativo). */
export function bonusRapidez(segundos, limite = TIEMPO_CARTA) {
  const s = Number.isFinite(segundos) ? Math.max(0, segundos) : limite;
  return Math.round(Math.max(0, 1 - s / limite) * BONUS_MAX);
}

/** Puntos de un acierto: (100 + rapidez) × multiplicador del combo. */
export function puntosRespuesta(segundos, racha) {
  const rapidez = bonusRapidez(segundos);
  const mult = multiplicador(racha);
  return { base: BASE, rapidez, mult, total: Math.round((BASE + rapidez) * mult) };
}

/** Letrero grande al alcanzar ciertas rachas. */
export function letreroRacha(racha) {
  if (racha === 3) return '¡EN RACHA!';
  if (racha === 5) return '¡IMPARABLE!';
  if (racha === 8) return '¡LEYENDA!';
  return null;
}

export function estadoInicial() {
  return { aciertos: 0, puntos: 0, racha: 0, mejorRacha: 0, vidas: VIDAS, escudo: false, escudosGanados: 0, escudosUsados: 0, fallos: 0, respondidas: 0 };
}

/**
 * Aplica una respuesta al estado. Devuelve { estado, evento }.
 * - Acierto: suma puntos con rapidez y combo; a cada 5 seguidos gana escudo si no tiene uno.
 * - Error: la racha vuelve a 0; si hay escudo se rompe y no se pierde vida.
 */
export function aplicarRespuesta(estado, ok, segundos) {
  const e = { ...estado, respondidas: estado.respondidas + 1 };
  const evento = { ok, ganado: null, escudoGanado: false, escudoUsado: false, letrero: null, sinVidas: false };
  if (ok) {
    e.racha = estado.racha + 1;
    e.mejorRacha = Math.max(estado.mejorRacha, e.racha);
    e.aciertos = estado.aciertos + 1;
    evento.ganado = puntosRespuesta(segundos, e.racha);
    e.puntos = estado.puntos + evento.ganado.total;
    evento.letrero = letreroRacha(e.racha);
    if (e.racha % RACHA_ESCUDO === 0 && !estado.escudo) {
      e.escudo = true;
      e.escudosGanados = estado.escudosGanados + 1;
      evento.escudoGanado = true;
    }
  } else {
    e.racha = 0;
    e.fallos = estado.fallos + 1;
    if (estado.escudo) {
      e.escudo = false;
      e.escudosUsados = estado.escudosUsados + 1;
      evento.escudoUsado = true;
    } else {
      e.vidas = Math.max(0, estado.vidas - 1);
    }
  }
  evento.sinVidas = e.vidas <= 0;
  return { estado: e, evento };
}

/** Decide la respuesta según el arrastre: true (derecha), false (izquierda) o null (vuelve al centro). */
export function decisionArrastre(dx, swipeX, umbral) {
  if (swipeX) return swipeX > 0;
  if (dx > umbral) return true;
  if (dx < -umbral) return false;
  return null;
}

const ANIMO_OK = ['¡Correcto!', '¡Genial!', '¡Muy bien!', '¡Lo lograste!', '¡Excelente!'];
const ANIMO_ERROR = ['¡Casi!', '¡Buen intento!', '¡Sigue así!', '¡Tú puedes!'];

/** Mensaje siempre positivo. `n` elige la variante (p. ej. el número de carta). */
export function mensajeAnimo(ok, verdadero, n = 0) {
  const lista = ok ? ANIMO_OK : ANIMO_ERROR;
  const frase = lista[Math.abs(n) % lista.length];
  if (ok) return `${frase} Es ${verdadero ? 'verdadero' : 'falso'} 🎉`;
  return `${frase} Era ${verdadero ? 'verdadero' : 'falso'} 💪`;
}
