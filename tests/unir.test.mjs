import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RADIO_SOLTAR, fichaMasCercana } from '../src/dominio/juegos/unirLogica.js';

const fichas = [
  { k: 0, izquierda: 200, derecha: 320, arriba: 0, abajo: 60 },
  { k: 1, izquierda: 200, derecha: 320, arriba: 70, abajo: 130 },
  { k: 2, izquierda: 200, derecha: 320, arriba: 140, abajo: 200 },
];

test('fichaMasCercana: un soltado dentro de la ficha elige esa ficha', () => {
  assert.equal(fichaMasCercana(fichas, 260, 100), 1);
  assert.equal(fichaMasCercana(fichas, 201, 5), 0);
});

test('fichaMasCercana: en el hueco o a la izquierda elige la más cercana dentro del radio', () => {
  assert.equal(fichaMasCercana(fichas, 170, 62), 0); // entre columnas, un poco más cerca de la 0
  assert.equal(fichaMasCercana(fichas, 150, 137), 2);
  assert.equal(fichaMasCercana(fichas, 200 - RADIO_SOLTAR, 100), 1); // justo en el borde del radio
});

test('fichaMasCercana: fuera del radio no elige ninguna y sin fichas libres devuelve null', () => {
  assert.equal(fichaMasCercana(fichas, 200 - RADIO_SOLTAR - 5, 100), null);
  assert.equal(fichaMasCercana(fichas, 260, 400), null);
  assert.equal(fichaMasCercana([], 260, 100), null);
});

test('fichaMasCercana: respeta un radio propio', () => {
  assert.equal(fichaMasCercana(fichas, 150, 100, 40), null);
  assert.equal(fichaMasCercana(fichas, 150, 100, 60), 1);
});
