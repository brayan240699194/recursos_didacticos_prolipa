import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aRondaGlobos, rondasGlobos } from '../src/dominio/juegos/globosPreguntasLogica.js';

test('aRondaGlobos: forma original con consigna', () => {
  assert.deepEqual(aRondaGlobos({ consigna: 'Pares', correctos: ['2', ' 4'], incorrectos: ['3'] }), { consigna: 'Pares', correctos: ['2', '4'], incorrectos: ['3'] });
  assert.equal(aRondaGlobos({ consigna: '', correctos: ['2'], incorrectos: ['3'] }), null);
  assert.equal(aRondaGlobos({ consigna: 'x', correctos: [], incorrectos: ['3'] }), null);
});

test('aRondaGlobos: pregunta del Banco → un globo correcto y el resto incorrectos', () => {
  assert.deepEqual(aRondaGlobos({ pregunta: '2+3', opciones: ['4', '5', '6'], correcta: 1 }), { consigna: '2+3', correctos: ['5'], incorrectos: ['4', '6'] });
  assert.equal(aRondaGlobos({ pregunta: '2+3', opciones: ['4', '5'], correcta: 5 }), null);
  assert.equal(aRondaGlobos({ pregunta: '', opciones: ['4', '5'], correcta: 0 }), null);
  assert.equal(aRondaGlobos(null), null);
});

test('rondasGlobos: mezcla ambas formas y descarta lo mal formado', () => {
  const r = rondasGlobos({ rondas: [{ pregunta: 'a', opciones: ['1', '2'], correcta: 0 }, { consigna: 'b', correctos: ['x'], incorrectos: ['y'] }, { basura: true }] });
  assert.equal(r.length, 2);
  assert.equal(rondasGlobos({ preguntas: [{ pregunta: 'a', opciones: ['1', '2'], correcta: 1 }] })[0].correctos[0], '2');
  assert.deepEqual(rondasGlobos({}), []);
});
