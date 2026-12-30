// Lógica pura de «Agarra la respuesta» (sin React ni DOM): se prueba con node:test.
//
// Se lee la pregunta, se agarra con la pinza (pulgar e índice juntos) la tarjeta con la respuesta correcta y se suelta
// en la caja de arriba. Sin cámara se arrastra con el mouse o el dedo. Usa el formato `rondas`
// (pregunta, opciones, correcta), así que sirve para cualquier materia y grado.

import { armarPartida, problemasEscalada, rondasDe } from './escaladaLogica.js';

export { armarPartida, rondasDe };
export const VIDAS_AGARRA = 3;
export const AGARRE = 0.18; // distancia máxima (fracción del ancho) para agarrar una tarjeta
// Centro y tamaño de la caja (fracciones de la escena) según la forma: ancha (pantalla grande), vertical (celular de pie)
// y fila (celular acostado, escena baja: las tarjetas van en una sola fila).
export const CAJAS = {
  ancho: { x: 0.5, y: 0.42, ancho: 0.5, alto: 0.2 },
  vertical: { x: 0.5, y: 0.36, ancho: 0.84, alto: 0.17 },
  fila: { x: 0.5, y: 0.4, ancho: 0.46, alto: 0.22 },
};
export const CAJA = CAJAS.ancho;
export const HOLGURA_CAJA = 1.25; // la zona que resalta y acepta la tarjeta es un 25 % mayor que el dibujo (tolerancia al soltar)

/** Caja más grande (misma posición) para resaltar y aceptar tarjetas cercanas. */
export const cajaAmpliada = (caja, factor = HOLGURA_CAJA) => ({ ...caja, ancho: caja.ancho * factor, alto: caja.alto * factor });

export const problemasAgarra = (actividad = {}) => problemasEscalada(actividad);

/** Posición de reposo de cada tarjeta (centro, fracciones de la escena) según cuántas respuestas hay y la forma de la escena. */
export function posicionesTarjetas(n, modo = 'ancho') {
  if (modo === 'vertical') {
    const ys = { 1: [0.78], 2: [0.7, 0.84], 3: [0.62, 0.75, 0.88] }[n] || [0.58, 0.69, 0.8, 0.91];
    return ys.map((y) => ({ x: 0.5, y }));
  }
  if (n <= 1) return [{ x: 0.5, y: 0.8 }];
  if (n === 2) return [{ x: 0.28, y: 0.8 }, { x: 0.72, y: 0.8 }];
  if (n === 3) return [{ x: 0.2, y: 0.8 }, { x: 0.5, y: 0.8 }, { x: 0.8, y: 0.8 }];
  if (modo === 'fila') return [0.125, 0.375, 0.625, 0.875].map((x) => ({ x, y: 0.8 }));
  return [{ x: 0.28, y: 0.68 }, { x: 0.72, y: 0.68 }, { x: 0.28, y: 0.86 }, { x: 0.72, y: 0.86 }];
}

/**
 * Índice de la tarjeta más cercana al cursor dentro de `radio`, o -1. `pos` = centros de las tarjetas.
 * `relacion` = ancho / alto de la escena (la distancia vertical se mide en la misma unidad que la horizontal).
 */
export function tarjetaMasCercana(pos, cx, cy, radio = AGARRE, relacion = 4 / 3) {
  let mejor = -1;
  let md = radio;
  pos.forEach((p, i) => {
    if (!p) return;
    const d = Math.hypot(p.x - cx, (p.y - cy) / relacion);
    if (d < md) {
      md = d;
      mejor = i;
    }
  });
  return mejor;
}

/** ¿El punto (cx, cy) está sobre la caja de respuesta? */
export const enCaja = (cx, cy, caja = CAJA) => Math.abs(cx - caja.x) <= caja.ancho / 2 && Math.abs(cy - caja.y) <= caja.alto / 2 + 0.04;
