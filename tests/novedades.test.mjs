import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idsVistos, leccionesDelGrado, novedadesDe } from '../src/dominio/progreso/novedades.js';

const grado = {
  unidades: [
    { lecciones: [{ id: 'a', titulo: 'Sumas', modulo: 'mate' }, { id: 'b', titulo: 'Vocales', modulo: 'lengua' }] },
    { lecciones: [{ id: 'c', titulo: 'Restas', modulo: 'mate' }, { titulo: 'sin id', modulo: 'mate' }] },
  ],
};

test('lecciones del grado: en orden, sin las de asignaturas ocultas ni las mal formadas', () => {
  assert.deepEqual(leccionesDelGrado(grado).map((l) => l.id), ['a', 'b', 'c']);
  assert.deepEqual(leccionesDelGrado(grado, ['mate']).map((l) => l.id), ['a', 'c']);
  assert.deepEqual(leccionesDelGrado(null), []);
});

test('novedades: nada la primera vez; luego, las nuevas con la más reciente primero', () => {
  const lecciones = leccionesDelGrado(grado);
  assert.deepEqual(novedadesDe(lecciones, undefined), []);
  assert.deepEqual(novedadesDe(lecciones, ['a']).map((l) => l.id), ['c', 'b']);
  assert.deepEqual(novedadesDe(lecciones, idsVistos(lecciones)), []);
});
