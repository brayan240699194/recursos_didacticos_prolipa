import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ABIERTA_MIN_MS, GRACIA_MS, PUNO_INICIAL, PUNO_MIN_MS, agarreDe, avanzarPuno, baldosaConHisteresis, gestoMano, posicionMano, suavizar,
} from '../src/dominio/camara/eleccionMano.js';

/**
 * Mano sintética (21 puntos) con la palma en x = cx, y = 0,6. `dedos` = [índice, medio, anular, meñique]: true = extendido.
 * Muñeca en (cx, 0.8); un dedo extendido tiene la punta lejos de la muñeca; doblado, cerca (como estadoDedos espera).
 */
function mano(cx, dedos = [true, true, true, true], cy = 0.6) {
  const lm = Array.from({ length: 21 }, () => ({ x: cx, y: cy }));
  lm[0] = { x: cx, y: cy + 0.2 };
  [[6, 8], [10, 12], [14, 16], [18, 20]].forEach(([pip, punta], i) => {
    lm[pip] = { x: cx, y: cy + 0.2 - 0.12 };
    lm[punta] = { x: cx, y: cy + 0.2 - (dedos[i] ? 0.3 : 0.06) };
  });
  return lm;
}

test('gestoMano: abierta, puño y otros', () => {
  assert.equal(gestoMano(mano(0.5, [true, true, true, true])), 'abierta');
  assert.equal(gestoMano(mano(0.5, [false, false, false, false])), 'puno');
  assert.equal(gestoMano(mano(0.5, [true, false, false, false])), 'otro'); // señalar
  assert.equal(gestoMano(mano(0.5, [true, true, false, false])), 'otro');
  assert.equal(gestoMano(null), 'otro');
});

test('posicionMano: sin mano no hay posición; el centro es el centro', () => {
  assert.equal(posicionMano(null), null);
  assert.equal(posicionMano([]), null);
  const c = posicionMano(mano(0.5));
  assert.ok(Math.abs(c.x - 0.5) < 1e-9);
});

test('posicionMano: va en espejo y el 70 % central cubre todo el ancho (nunca sale de 0-1)', () => {
  assert.ok(posicionMano(mano(0.3)).x > 0.5); // a la izquierda de la imagen = a la derecha en pantalla
  assert.ok(posicionMano(mano(0.7)).x < 0.5);
  assert.equal(posicionMano(mano(0.85)).x, 0);
  assert.equal(posicionMano(mano(0.1)).x, 1);
  assert.equal(posicionMano(mano(-3)).x, 1);
});

test('agarreDe reparte el ancho en partes iguales', () => {
  assert.deepEqual([0, 0.32, 0.34, 0.66, 0.67, 1].map((x) => agarreDe(x, 3)), [0, 0, 1, 1, 2, 2]);
});

test('baldosaConHisteresis: no parpadea en la línea entre dos baldosas', () => {
  assert.equal(baldosaConHisteresis(0.51, 2, null), 1);
  assert.equal(baldosaConHisteresis(0.51, 2, 0), 0);
  assert.equal(baldosaConHisteresis(0.6, 2, 0), 1);
  assert.equal(baldosaConHisteresis(0.2, 2, 1), 0);
});

test('suavizar: arranca en el primer valor y se acerca al nuevo', () => {
  assert.equal(suavizar(null, 0.7), 0.7);
  assert.ok(Math.abs(suavizar(0.5, 0.9, 0.5) - 0.7) < 1e-9);
});

/** Aplica una lista de [gesto, indice, dt] y devuelve el estado final y si en algún momento se eligió. */
function correr(pasos, ini = PUNO_INICIAL) {
  let est = ini;
  let elegida = null;
  for (const [gesto, indice, dt] of pasos) {
    est = avanzarPuno(est, { gesto, indice }, dt);
    if (est.listo) elegida = est.elegida;
  }
  return { est, elegida };
}

test('avanzarPuno: abrir un momento sobre una baldosa y cerrar la elige', () => {
  const r = correr([['abierta', 2, ABIERTA_MIN_MS], ['puno', 2, PUNO_MIN_MS]]);
  assert.equal(r.elegida, 2);
  assert.equal(r.est.armado, false); // tras elegir se vuelve a empezar: hay que abrir de nuevo
});

test('avanzarPuno: la mano abierta sola nunca elige; solo «arma» tras el tiempo mínimo', () => {
  const poco = correr([['abierta', 1, ABIERTA_MIN_MS - 10]]);
  assert.equal(poco.est.armado, false);
  const mucho = correr([['abierta', 1, ABIERTA_MIN_MS]]);
  assert.equal(mucho.est.armado, true);
  assert.equal(mucho.elegida, null);
});

test('avanzarPuno: un puño sin haber abierto antes no elige (p. ej. al subir la mano cerrada)', () => {
  assert.equal(correr([['puno', 0, 500], ['puno', 0, 500]]).elegida, null);
});

test('avanzarPuno: cambiar de baldosa con la mano abierta reinicia (no se elige la baldosa de paso)', () => {
  const r = correr([['abierta', 0, 400], ['abierta', 1, 100], ['puno', 1, 200]]);
  assert.equal(r.elegida, null); // en la baldosa 1 solo estuvo 100 ms abierta
  const ok = correr([['abierta', 0, 400], ['abierta', 1, 300], ['puno', 1, 200]]);
  assert.equal(ok.elegida, 1);
});

test('avanzarPuno: cerrar la mano pasa por gestos intermedios y aun así elige la baldosa donde estaba', () => {
  const r = correr([['abierta', 3, 400], ['otro', null, 60], ['otro', null, 60], ['puno', null, 60], ['puno', null, 60]]);
  assert.equal(r.elegida, 3);
});

test('avanzarPuno: un puño muy breve (un cuadro dudoso) no elige', () => {
  const r = correr([['abierta', 1, 400], ['puno', 1, PUNO_MIN_MS - 30], ['abierta', 1, 33]]);
  assert.equal(r.elegida, null);
  assert.equal(r.est.armado, true);
});

test('avanzarPuno: perder la mano o un gesto raro mucho tiempo desarma', () => {
  const largo = correr([['abierta', 1, 400], ['otro', null, GRACIA_MS + 50], ['puno', null, 300]]);
  assert.equal(largo.elegida, null);
  const sinMano = correr([['abierta', 1, 400], [null, null, GRACIA_MS + 10]]);
  assert.equal(sinMano.est.armado, false);
  const breve = correr([['abierta', 1, 400], [null, null, 100], ['abierta', 1, 33]]);
  assert.equal(breve.est.armado, true); // un parpadeo de la cámara no desarma
});

test('avanzarPuno: tras elegir, hay que volver a abrir (no elige dos veces con el mismo puño)', () => {
  const r = correr([['abierta', 0, 400], ['puno', 0, 200], ['puno', 0, 500], ['puno', 0, 500]]);
  assert.equal(r.est.listo, false);
  assert.equal(r.elegida, 0); // solo la primera vez
});
