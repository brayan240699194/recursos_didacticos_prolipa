import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aciertosNetos, multiplicadorRacha, puntosAcierto, rapidezDe } from '../src/features/camara/puntuacion.js';

test('multiplicador de racha crece y se limita a ×2', () => {
  assert.equal(multiplicadorRacha(1), 1);
  assert.equal(multiplicadorRacha(2), 1.25);
  assert.equal(multiplicadorRacha(5), 2);
  assert.equal(multiplicadorRacha(20), 2);
  assert.equal(multiplicadorRacha(0), 1);
});

test('puntos con bonus de rapidez y racha', () => {
  assert.equal(puntosAcierto({ base: 100, rapidez: 0, racha: 1 }), 100);
  assert.equal(puntosAcierto({ base: 100, rapidez: 1, racha: 1 }), 150);
  assert.equal(puntosAcierto({ base: 100, rapidez: 1, racha: 5 }), 300);
  assert.equal(puntosAcierto({ base: 50, rapidez: 2, racha: 1 }), 75);
});

test('rapidez entre 0 y 1', () => {
  assert.equal(rapidezDe(0, 10), 1);
  assert.equal(rapidezDe(5, 10), 0.5);
  assert.equal(rapidezDe(20, 10), 0);
  assert.equal(rapidezDe(3, 0), 0);
});

test('aciertos netos nunca negativos', () => {
  assert.equal(aciertosNetos(5, 2), 3);
  assert.equal(aciertosNetos(1, 4), 0);
});
