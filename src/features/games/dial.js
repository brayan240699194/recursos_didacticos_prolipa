// Lógica pura de «Sintoniza la radio»: ángulo acumulado de la perilla y claridad de la señal.
// Sin DOM ni Web Audio: se puede probar con node:test.

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

export const DIAL = {
  min: 0,
  max: 100,
  gradosPorUnidad: 7.2, // 100 unidades = 2 vueltas completas de la perilla
  anchoSenal: 7, // a partir de esta distancia ya solo hay ruido
  umbralSintonia: 0.72, // claridad mínima para considerar la emisora sintonizada
  margenBorde: 14, // ninguna emisora junto a los extremos (el dial empieza en 0)
};

/** Ángulo (grados) del punto (x, y) respecto al centro: 0 = arriba, sentido horario, en (-180, 180]. */
export function anguloDesde(cx, cy, x, y) {
  return (Math.atan2(x - cx, -(y - cy)) * 180) / Math.PI;
}

/** Diferencia más corta entre dos ángulos, en (-180, 180]: no salta al cruzar ±180°. */
export function deltaAngulo(anterior, actual) {
  let d = (actual - anterior) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

/** Suma un giro (grados) al valor del dial y lo limita al rango. */
export function girarDial(valor, grados, { min = DIAL.min, max = DIAL.max, gradosPorUnidad = DIAL.gradosPorUnidad } = {}) {
  return limitar(valor + grados / gradosPorUnidad, min, max);
}

/** Frecuencia FM mostrada para un valor del dial (88.0 – 108.0 MHz). */
export function frecuenciaDe(valor) {
  return Math.round((88 + (limitar(valor, DIAL.min, DIAL.max) / DIAL.max) * 20) * 10) / 10;
}

/**
 * Posiciones de `n` emisoras: una por tramo del dial (bien espaciadas), con un poco de azar dentro del tramo.
 * La separación mínima entre dos emisoras es mayor que dos anchos de señal (no se pisan).
 */
export function posicionesEmisoras(n, aleatorio = Math.random, { min = DIAL.min + DIAL.margenBorde, max = DIAL.max - 4 } = {}) {
  const k = Math.max(1, n);
  const tramo = (max - min) / k;
  return Array.from({ length: k }, (_, i) => {
    const centro = min + tramo * (i + 0.5);
    return Math.round((centro + (aleatorio() - 0.5) * tramo * 0.25) * 10) / 10;
  });
}

/** Emisora más cercana a `valor`: { indice, distancia }. */
export function emisoraCercana(valor, posiciones) {
  let indice = -1;
  let distancia = Infinity;
  posiciones.forEach((p, i) => {
    const d = Math.abs(valor - p);
    if (d < distancia) {
      distancia = d;
      indice = i;
    }
  });
  return { indice, distancia };
}

/** Claridad de la señal (1 = limpia, 0 = solo ruido) según la distancia a la emisora. Curva suave (smoothstep). */
export function claridad(distancia, ancho = DIAL.anchoSenal) {
  const t = limitar(1 - Math.abs(distancia) / ancho, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Estado de la señal en `valor`: { indice, claridad, sintonizada } (indice = emisora sintonizada o -1). */
export function senal(valor, posiciones, { ancho = DIAL.anchoSenal, umbral = DIAL.umbralSintonia } = {}) {
  const { indice, distancia } = emisoraCercana(valor, posiciones);
  const c = indice < 0 ? 0 : claridad(distancia, ancho);
  return { indice: c >= umbral ? indice : -1, cercana: indice, claridad: c, sintonizada: c >= umbral };
}

/** Volumen del ruido estático (bajo y agradable) para una claridad dada. */
export function volumenRuido(c, maximo = 0.05) {
  return maximo * (1 - limitar(c, 0, 1)) + maximo * 0.06;
}
