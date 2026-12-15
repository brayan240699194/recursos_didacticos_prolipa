import test from 'node:test';
import assert from 'node:assert/strict';
import { hexAHsl, degradadoDeColor } from '../src/dominio/comun/colores.js';

test('hexAHsl convierte hex de 6 y 3 dígitos y rechaza texto inválido', () => {
  assert.deepEqual(hexAHsl('#ff0000'), { h: 0, s: 100, l: 50 });
  assert.deepEqual(hexAHsl('#fff'), { h: 0, s: 0, l: 100 });
  assert.equal(hexAHsl('rojo'), null);
});

test('degradadoDeColor gira los cálidos hacia el rojo y los fríos hacia el violeta', () => {
  const tonos = (g) => [...g.matchAll(/hsl\((\d+) /g)].map((m) => Number(m[1]));
  const ambar = tonos(degradadoDeColor('#f59e0b'));
  assert.ok(ambar[2] < ambar[0], 'el ámbar termina más rojo');
  const azul = tonos(degradadoDeColor('#2563eb'));
  assert.ok(azul[2] > azul[0], 'el azul termina más violeta');
  assert.match(degradadoDeColor('no-es-color'), /^linear-gradient\(135deg, hsl/);
});
