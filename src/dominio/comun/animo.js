// Mensaje corto de ánimo cuando el estudiante acierta varias seguidas. Reglas puras: sin React ni navegador.
// Es solo una frase; no hay contadores, combos ni adornos que distraigan en la evaluación.

export const ACIERTOS_PARA_ANIMO = 3;

const FRASES = ['¡Bien!', '¡Muy bien!', '¡Excelente!', '¡Sigue así!'];

/**
 * Frase de ánimo para un número de aciertos seguidos: aparece al tercero, al sexto, al noveno…
 * y rota entre las frases. Con cualquier otro número devuelve '' (no se muestra nada).
 */
export function animoPorSeguidas(seguidas) {
  if (!Number.isInteger(seguidas) || seguidas < ACIERTOS_PARA_ANIMO || seguidas % ACIERTOS_PARA_ANIMO !== 0) return '';
  return FRASES[(seguidas / ACIERTOS_PARA_ANIMO - 1) % FRASES.length];
}

/** Cuenta los aciertos seguidos: suma uno si acertó y vuelve a cero si falló. */
export function seguidasTras(seguidas, acerto) {
  return acerto ? (Number.isInteger(seguidas) && seguidas > 0 ? seguidas + 1 : 1) : 0;
}
