import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MS_LECTURA_BASE, MS_LECTURA_MAX, fraccionPista, msLectura } from '../src/dominio/juegos/carreraLogica.js';

test('carrera: el tiempo de lectura crece con la pregunta y tiene tope', () => {
  assert.equal(msLectura(''), MS_LECTURA_BASE);
  assert.ok(msLectura('¿Capital de Ecuador?') > msLectura('¿Y?'));
  assert.equal(msLectura('x'.repeat(500)), MS_LECTURA_MAX);
  assert.equal(msLectura(undefined), MS_LECTURA_BASE);
});

test('carrera: la fracción de la pista queda entre 0 y 1', () => {
  assert.equal(fraccionPista(0, 8), 0);
  assert.equal(fraccionPista(4, 8), 0.5);
  assert.equal(fraccionPista(12, 8), 1);
  assert.equal(fraccionPista(-1, 8), 0);
  assert.equal(fraccionPista(3, 0), 0);
});
