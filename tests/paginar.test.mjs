import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginar } from '../src/dominio/comun/utilidades.js';

const lista = Array.from({ length: 30 }, (_, i) => i + 1);

test('paginar: primera página y totales', () => {
  const p = paginar(lista, 1, 12);
  assert.deepEqual(p.items, lista.slice(0, 12));
  assert.deepEqual([p.pagina, p.paginas, p.desde, p.hasta, p.total], [1, 3, 1, 12, 30]);
});

test('paginar: la última página trae lo que sobra', () => {
  const p = paginar(lista, 3, 12);
  assert.deepEqual(p.items, [25, 26, 27, 28, 29, 30]);
  assert.deepEqual([p.desde, p.hasta], [25, 30]);
});

test('paginar: una página fuera de rango se ajusta', () => {
  assert.equal(paginar(lista, 99, 12).pagina, 3);
  assert.equal(paginar(lista, 0, 12).pagina, 1);
  assert.equal(paginar(lista, -4, 12).pagina, 1);
  assert.equal(paginar(lista, NaN, 12).pagina, 1);
});

test('paginar: lista vacía o corta', () => {
  const v = paginar([], 3, 12);
  assert.deepEqual([v.items.length, v.pagina, v.paginas, v.desde, v.hasta], [0, 1, 1, 0, 0]);
  assert.equal(paginar([1, 2], 1, 12).paginas, 1);
});

test('paginar: tamaño de página inválido no rompe', () => {
  assert.equal(paginar(lista, 1, 0).items.length, 1);
});
