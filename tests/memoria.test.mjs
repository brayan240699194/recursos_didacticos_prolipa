import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mejorRejilla, tamanoLetra } from '../src/dominio/juegos/memoriaLogica.js';

test('mejorRejilla: sin medidas usa la rejilla de siempre', () => {
  assert.deepEqual(mejorRejilla(4, 0, 0), { columnas: 2, filas: 2, w: 0, h: 0 });
  assert.equal(mejorRejilla(6, 0, 0).columnas, 3);
  assert.equal(mejorRejilla(16, 0, 0).columnas, 4);
});

test('mejorRejilla: todas las cartas caben y llenan mejor el lado largo', () => {
  for (const [n, a, h] of [[16, 360, 640], [16, 960, 480], [12, 700, 260], [6, 300, 500], [4, 900, 500], [20, 400, 700]]) {
    const r = mejorRejilla(n, a, h, 8);
    assert.ok(r.columnas * r.filas >= n, `${n} cartas caben`);
    assert.ok(r.columnas * r.w + (r.columnas - 1) * 8 <= a + 0.5);
    assert.ok(r.filas * r.h + (r.filas - 1) * 8 <= h + 0.5);
  }
  // Pantalla ancha y baja: más columnas que filas; celular alto: más filas que columnas.
  const ancho = mejorRejilla(16, 960, 400, 8);
  const alto = mejorRejilla(16, 340, 620, 8);
  assert.ok(ancho.columnas > ancho.filas);
  assert.ok(alto.filas >= alto.columnas);
});

test('tamanoLetra: emojis grandes, frases largas más chicas y siempre dentro de los límites', () => {
  const emoji = tamanoLetra('🐱', 100, 100);
  const frase = tamanoLetra('¿Cuál es la capital de Ecuador?', 100, 100);
  assert.ok(emoji > frase);
  assert.ok(frase >= 11 && emoji <= 72);
  assert.ok(tamanoLetra('Cincuentayseis', 200, 200) <= 200 * 0.86 / (0.62 * 14) + 1);
  assert.equal(typeof tamanoLetra('hola', 0, 0), 'number');
});
