// Textos cortos para el globo del tutor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frasesCortas } from '../src/dominio/comun/texto.js';

test('frasesCortas deja igual un texto corto', () => {
  assert.equal(frasesCortas('  Lee   otra vez. ', 50), 'Lee otra vez.');
});

test('frasesCortas toma frases enteras mientras quepan', () => {
  const t = 'Piensa en el inicio del cuento. ¿Qué pasó primero? Recuerda a la patita y sus huevos grandes.';
  assert.equal(frasesCortas(t, 55), 'Piensa en el inicio del cuento. ¿Qué pasó primero?');
});

test('frasesCortas corta una frase muy larga en una palabra', () => {
  const r = frasesCortas('Una frase muy larga que no termina nunca y sigue y sigue sin punto', 30);
  assert.ok(r.length <= 30);
  assert.ok(r.endsWith('…'));
  assert.equal(r, 'Una frase muy larga que no…');
});
