import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoDedos, compararSena, consejo } from '../src/features/signs/handShape.js';

// Genera 21 puntos sintéticos (coordenadas normalizadas como MediaPipe) para una mano vertical.
function mano({ pulgar, indice, medio, anular, menique }) {
  const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
  p[0] = { x: 0.5, y: 0.9 };
  p[1] = { x: 0.4, y: 0.85 };
  p[2] = { x: 0.33, y: 0.78 };
  p[3] = pulgar ? { x: 0.27, y: 0.72 } : { x: 0.4, y: 0.74 };
  p[4] = pulgar ? { x: 0.22, y: 0.67 } : { x: 0.47, y: 0.72 };
  const dedos = [
    [5, 0.42, indice],
    [9, 0.5, medio],
    [13, 0.57, anular],
    [17, 0.63, menique],
  ];
  for (const [base, x, ext] of dedos) {
    p[base] = { x, y: 0.7 };
    p[base + 1] = { x, y: ext ? 0.6 : 0.62 };
    p[base + 2] = { x, y: ext ? 0.53 : 0.68 };
    p[base + 3] = { x, y: ext ? 0.47 : 0.72 };
  }
  return p;
}

const L = { pulgar: 1, indice: 1, medio: 0, anular: 0, menique: 0 };
const V = { pulgar: 0, indice: 1, medio: 1, anular: 0, menique: 0 };

test('detecta mano abierta y puño', () => {
  assert.deepEqual(estadoDedos(mano({ pulgar: 1, indice: 1, medio: 1, anular: 1, menique: 1 })), { indice: 1, medio: 1, anular: 1, menique: 1, pulgar: 1 });
  assert.deepEqual(estadoDedos(mano({ pulgar: 0, indice: 0, medio: 0, anular: 0, menique: 0 })), { indice: 0, medio: 0, anular: 0, menique: 0, pulgar: 0 });
});

test('reconoce L y V y las distingue', () => {
  assert.equal(compararSena(estadoDedos(mano(L)), L).coincide, true);
  assert.equal(compararSena(estadoDedos(mano(V)), V).coincide, true);
  assert.equal(compararSena(estadoDedos(mano(V)), L).coincide, false);
});

test('null en el patrón significa "no importa"', () => {
  const A = { pulgar: null, indice: 0, medio: 0, anular: 0, menique: 0 };
  assert.equal(compararSena(estadoDedos(mano({ pulgar: 1, indice: 0, medio: 0, anular: 0, menique: 0 })), A).coincide, true);
  assert.equal(compararSena(estadoDedos(mano({ pulgar: 0, indice: 0, medio: 0, anular: 0, menique: 0 })), A).coincide, true);
});

test('invariante a la distancia de la cámara (escala)', () => {
  const lejos = mano(L).map((pt) => ({ x: 0.5 + (pt.x - 0.5) * 0.4, y: 0.5 + (pt.y - 0.5) * 0.4 }));
  assert.equal(compararSena(estadoDedos(lejos), L).coincide, true);
});

test('consejo indica el dedo a corregir', () => {
  const { diferencias } = compararSena(estadoDedos(mano(V)), L);
  assert.match(consejo(diferencias, L), /pulgar|medio/);
  assert.equal(estadoDedos(null), null);
});
