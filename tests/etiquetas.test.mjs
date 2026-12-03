import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ajustarEtiqueta, anchoEm } from '../src/features/games/etiquetas.js';

test('una respuesta corta va en una línea con letra grande', () => {
  const r = ajustarEtiqueta('⬆️ Avanzar', 88);
  assert.equal(r.lineas.length, 1);
  assert.ok(r.tam >= 14);
});

test('una respuesta larga se parte por palabras y cabe en el arco', () => {
  const ancho = 59; // arco más angosto (4 respuestas)
  const r = ajustarEtiqueta('Los mamíferos acuáticos', ancho);
  assert.ok(r.lineas.length >= 2, JSON.stringify(r));
  for (const l of r.lineas) assert.ok(anchoEm(l) * r.tam <= ancho + 0.01, `${l} no cabe`);
  assert.ok(r.alto <= 48);
  // no se pierden palabras
  assert.equal(r.lineas.join(' ').replace(/-\s?/g, ''), 'Los mamíferos acuáticos');
});

test('una palabra larguísima se corta con guion sin desbordar', () => {
  const r = ajustarEtiqueta('Electroencefalografista', 59);
  for (const l of r.lineas) assert.ok(anchoEm(l) * r.tam <= 59 + 0.01, `${l} no cabe`);
  assert.ok(r.lineas.length >= 2);
  // trozos parejos: ninguno queda con una sola letra
  for (const l of r.lineas) assert.ok(l.replace('-', '').length >= 3, `trozo muy corto: ${l}`);
});

test('prefiere letra más grande repartiendo en dos líneas antes que diminuta en una', () => {
  const r = ajustarEtiqueta('Gira a la derecha', 88);
  assert.equal(r.lineas.length, 2);
  assert.ok(r.tam >= 13);
});
