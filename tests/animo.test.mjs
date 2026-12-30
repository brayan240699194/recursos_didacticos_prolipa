import test from 'node:test';
import assert from 'node:assert/strict';
import { animoPorSeguidas, seguidasTras, ACIERTOS_PARA_ANIMO } from '../src/dominio/comun/animo.js';

test('no hay mensaje antes del tercer acierto seguido', () => {
  for (const n of [0, 1, 2]) assert.equal(animoPorSeguidas(n), '');
});

test('el mensaje aparece al tercero, sexto y noveno, y rota las frases', () => {
  assert.equal(animoPorSeguidas(3), '¡Bien!');
  assert.equal(animoPorSeguidas(6), '¡Muy bien!');
  assert.equal(animoPorSeguidas(9), '¡Excelente!');
  assert.equal(animoPorSeguidas(12), '¡Sigue así!');
  assert.equal(animoPorSeguidas(15), '¡Bien!');
});

test('entre múltiplos de tres no se dice nada', () => {
  for (const n of [4, 5, 7, 8, 10]) assert.equal(animoPorSeguidas(n), '');
});

test('valores no válidos no producen mensaje', () => {
  for (const n of [undefined, null, NaN, -3, 3.5, '3']) assert.equal(animoPorSeguidas(n), '');
});

test('seguidasTras suma al acertar y reinicia al fallar', () => {
  assert.equal(seguidasTras(0, true), 1);
  assert.equal(seguidasTras(2, true), 3);
  assert.equal(seguidasTras(5, false), 0);
  assert.equal(seguidasTras(undefined, true), 1);
  assert.equal(ACIERTOS_PARA_ANIMO, 3);
});
