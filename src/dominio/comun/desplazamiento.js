// Barra superior que reacciona al desplazamiento, como las historias de WhatsApp: arriba del todo se ve completa;
// al bajar se va encogiendo hasta quedar como una píldora de íconos en el centro y, si se sigue bajando, desaparece.
// Va atada a la posición (como en WhatsApp): al volver arriba reaparece con la misma animación al revés. Regla pura.

/** Desplazamiento (px) en el que la barra termina de convertirse en íconos. */
export const ICONOS_HASTA_PX = 110;
/** Desplazamiento (px) en el que la barra termina de desaparecer. */
export const OCULTA_HASTA_PX = 190;

const tramo = (y, desde, hasta) => Math.min(1, Math.max(0, (y - desde) / (hasta - desde)));

/**
 * Progreso de la animación para un desplazamiento `y`:
 * `p` (0–1) = cuánto se ha encogido a íconos; `q` (0–1) = cuánto ha desaparecido.
 */
export function progresoBarra(y) {
  return { p: tramo(y, 0, ICONOS_HASTA_PX), q: tramo(y, ICONOS_HASTA_PX, OCULTA_HASTA_PX) };
}
