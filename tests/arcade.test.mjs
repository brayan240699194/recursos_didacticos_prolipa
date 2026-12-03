import test from 'node:test';
import assert from 'node:assert/strict';
import { fraccionRapidez, indiceInsercion, insertarEn, medallaDe, mediaSegundos, moverEn, palabrasEnSuLugar, puntosAcierto, teclaAOpcion, vidasDe } from '../src/features/lesson/activities/arcadeLogica.js';

test('fraccionRapidez va de 1 a 0 y nunca es negativa', () => {
  assert.equal(fraccionRapidez(0, 1000), 1);
  assert.equal(fraccionRapidez(500, 1000), 0.5);
  assert.equal(fraccionRapidez(5000, 1000), 0);
  assert.equal(fraccionRapidez(Infinity), 0);
  assert.equal(fraccionRapidez(-3), 0);
});

test('puntosAcierto suma base, rapidez y racha con tope', () => {
  assert.equal(puntosAcierto({ ms: 0, objetivo: 1000 }), 150);
  assert.equal(puntosAcierto({ primerIntento: false }), 50);
  assert.equal(puntosAcierto({ racha: 3 }), 130);
  assert.equal(puntosAcierto({ racha: 50 }), 175);
});

test('teclaAOpcion acepta números y letras dentro del rango', () => {
  assert.equal(teclaAOpcion('1', 4), 0);
  assert.equal(teclaAOpcion('D', 4), 3);
  assert.equal(teclaAOpcion('e', 4), -1);
  assert.equal(teclaAOpcion('5', 4), -1);
  assert.equal(teclaAOpcion('Enter', 4), -1);
});

test('indiceInsercion respeta filas y centros', () => {
  const cajas = [
    { left: 0, right: 100, top: 0, bottom: 40 },
    { left: 110, right: 210, top: 0, bottom: 40 },
    { left: 0, right: 100, top: 50, bottom: 90 },
  ];
  assert.equal(indiceInsercion(cajas, 10, 20), 0);
  assert.equal(indiceInsercion(cajas, 80, 20), 1);
  assert.equal(indiceInsercion(cajas, 300, 20), 2); // fin de la primera fila → antes de la ficha de la fila siguiente
  assert.equal(indiceInsercion(cajas, 90, 70), 3);
  assert.equal(indiceInsercion([], 0, 0), 0);
});

test('moverEn e insertarEn no mutan y limitan la posición', () => {
  const l = [1, 2, 3];
  assert.deepEqual(moverEn(l, 0, 2), [2, 3, 1]);
  assert.deepEqual(moverEn(l, 2, 0), [3, 1, 2]);
  assert.deepEqual(insertarEn(l, 9, 1), [1, 9, 2, 3]);
  assert.deepEqual(insertarEn(l, 9, 99), [1, 2, 3, 9]);
  assert.deepEqual(l, [1, 2, 3]);
});

test('palabrasEnSuLugar compara con la normalización dada', () => {
  const norm = (s) => s.toLowerCase().replace(/[.,!?]/g, '');
  assert.deepEqual(palabrasEnSuLugar(['I', 'like', 'cats.'], 'I like cats', norm), [true, true, true]);
  assert.deepEqual(palabrasEnSuLugar(['like', 'I', 'cats'], 'I like cats', norm), [false, false, true]);
});

test('vidasDe, medallaDe y mediaSegundos', () => {
  assert.equal(vidasDe({}), 3);
  assert.equal(vidasDe({ vidas: 5 }), 5);
  assert.equal(vidasDe({ vidas: false }), null);
  assert.equal(vidasDe({ vidas: 'x' }), 3);
  assert.equal(medallaDe(true, 1), 'oro');
  assert.equal(medallaDe(true, 2), 'plata');
  assert.equal(medallaDe(false, 2), 'nada');
  assert.equal(mediaSegundos([1000, 2000]), 1.5);
  assert.equal(mediaSegundos(), 0);
});
