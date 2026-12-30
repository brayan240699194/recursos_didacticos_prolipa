import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERADORES, idiomaDe, limpiarPreguntas } from '../src/dominio/ia/actividades.js';

const ctx = { titulo: 'Tema', cantidad: 5, dificultad: 'media', idioma: 'es-EC' };

test('todos los generadores tienen consigna, esquema y armar', () => {
  for (const [id, g] of Object.entries(GENERADORES)) {
    assert.ok(g.nombre && g.grupo && g.unidad, id);
    assert.equal(typeof g.consigna(5, ctx), 'string', id);
    assert.equal(g.esquema.type, 'OBJECT', id);
    assert.equal(typeof g.armar, 'function', id);
  }
  assert.ok(Object.keys(GENERADORES).length >= 20);
});

test('limpiarPreguntas descarta inválidas, quita repetidas y respeta el largo', () => {
  const ps = limpiarPreguntas([
    { pregunta: '2+2', opciones: ['4', '5', '4', '6'], correcta: 0 },
    { pregunta: 'mal', opciones: ['a'], correcta: 3 },
    { pregunta: 'larga', opciones: ['muy muy larga opción', 'b'], correcta: 0 },
  ], { maxLargo: 14 });
  assert.equal(ps.length, 1);
  assert.deepEqual([...ps[0].opciones].sort(), ['4', '5', '6']);
  assert.equal(ps[0].opciones[ps[0].correcta], '4');
});

test('sopa de letras cumple las reglas del validador', () => {
  const s = GENERADORES['sopa-letras'].armar({ palabras: ['Ratón', 'niño', 'dos palabras', 'ab', 'ratón'] }, ctx);
  assert.deepEqual(s.palabras, ['RATON', 'NIÑO']);
});

test('idioma según la asignatura', () => {
  assert.equal(idiomaDe('Inglés'), 'en-US');
  assert.equal(idiomaDe('Matemática'), 'es-EC');
});
