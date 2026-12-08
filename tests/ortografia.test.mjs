import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffLetras, pistaDeError, ponerTilde, quitarTildes } from '../src/dominio/ortografia/ortografia.js';

test('ponerTilde coloca y mueve la tilde', () => {
  assert.equal(ponerTilde('arbol', 0), 'árbol');
  assert.equal(ponerTilde('árbol', 3), 'arból');
  assert.equal(ponerTilde('café', -1), 'cafe');
  assert.equal(ponerTilde('cancion', 5), 'canción');
});

test('quitarTildes conserva la ñ y la ü', () => {
  assert.equal(quitarTildes('Ñandú pingüino'), 'Ñandu pingüino');
});

test('diffLetras: escritura perfecta', () => {
  const r = diffLetras('mamá', 'mamá');
  assert.equal(r.correcto, true);
  assert.equal(r.errores, 0);
});

test('diffLetras: tilde olvidada se marca como letra mal escrita', () => {
  const r = diffLetras('mamá', 'mama');
  assert.equal(r.correcto, false);
  assert.equal(r.letras[3].estado, 'mal');
  assert.equal(r.errores, 1);
});

test('diffLetras: letra que falta y letra que sobra', () => {
  assert.equal(diffLetras('perro', 'pero').letras.filter((l) => l.estado === 'falta').length, 1);
  assert.equal(diffLetras('pera', 'perra').sobran, 1);
});

test('diffLetras ignora espacios extra', () => {
  assert.equal(diffLetras('Ana come pan.', '  Ana  come pan. ').correcto, true);
});

test('pistas de error específicas', () => {
  assert.match(pistaDeError('música', 'musica'), /tildes/);
  assert.match(pistaDeError('Quito', 'quito'), /mayúsculas/);
  assert.match(pistaDeError('¿Dónde está?', 'Dónde está'), /puntuación/);
  assert.equal(pistaDeError('sol', 'sol'), null);
});
