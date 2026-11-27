import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generarSopa, lineaEntre, normalizarPalabra, palabraSeleccionada } from '../src/features/games/sopa.js';

test('normaliza palabras de la sopa (mayúsculas, sin tildes, conserva Ñ)', () => {
  assert.equal(normalizarPalabra('Océano'), 'OCEANO');
  assert.equal(normalizarPalabra('niño'), 'NIÑO');
  assert.equal(normalizarPalabra('oso de anteojos'), 'OSODEANTEOJOS');
});

test('genera una sopa que contiene todas las palabras en sus celdas', () => {
  for (const nivel of ['facil', 'medio', 'dificil']) {
    const palabras = ['ROBOT', 'HUERTO', 'PLANTA', 'LUZ', 'AGUA', 'VOLCAN', 'COTOPAXI'];
    const s = generarSopa(palabras, { nivel });
    assert.equal(s.ubicaciones.length, palabras.length);
    for (const u of s.ubicaciones) assert.equal(u.celdas.map(([x, y]) => s.grilla[y][x]).join(''), u.palabra);
    assert.ok(s.grilla.every((f) => f.length === s.tamano && f.every((c) => /^[A-ZÑ]$/.test(c))));
  }
});

test('selección en línea recta y detección en ambos sentidos', () => {
  assert.deepEqual(lineaEntre([0, 0], [3, 3]), [[0, 0], [1, 1], [2, 2], [3, 3]]);
  assert.equal(lineaEntre([0, 0], [2, 3]), null);
  const ubic = [{ palabra: 'SOL', celdas: [[1, 0], [2, 0], [3, 0]] }];
  assert.equal(palabraSeleccionada(ubic, [[1, 0], [2, 0], [3, 0]]), 'SOL');
  assert.equal(palabraSeleccionada(ubic, [[3, 0], [2, 0], [1, 0]]), 'SOL');
  assert.equal(palabraSeleccionada(ubic, [[1, 0], [2, 0]]), null);
});

import { MODOS, aleatorioConSemilla, generarEjercicio } from '../src/features/games/calculo.js';

// Evalúa el texto del ejercicio de forma independiente para comprobar que la respuesta es correcta.
function resolver(texto) {
  const t = texto.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/');
  let m;
  if ((m = t.match(/^(\d+)([²³])$/))) return Number(m[1]) ** (m[2] === '²' ? 2 : 3);
  if ((m = t.match(/^√(\d+)$/))) return Math.sqrt(Number(m[1]));
  if ((m = t.match(/^(\d+)% de (\d+)$/))) return (Number(m[1]) * Number(m[2])) / 100;
  if ((m = t.match(/^(\d+)x ([+-]) (\d+) = (-?\d+)/))) return (Number(m[4]) - (m[2] === '+' ? 1 : -1) * Number(m[3])) / Number(m[1]);
  return Function(`"use strict"; return (${t})`)();
}

test('todos los modos de cálculo generan respuestas correctas y enteras', () => {
  const r = aleatorioConSemilla(42);
  for (const modo of Object.keys(MODOS)) {
    for (let k = 0; k < 200; k++) {
      const e = generarEjercicio(modo, { min: 1, max: 20 }, r);
      assert.ok(Number.isInteger(e.respuesta), `${modo}: ${e.texto} = ${e.respuesta}`);
      assert.equal(resolver(e.texto), e.respuesta, `${modo}: ${e.texto}`);
    }
  }
});

test('restas y divisiones nunca dan negativos ni decimales en Básica', () => {
  const r = aleatorioConSemilla(7);
  for (let k = 0; k < 300; k++) {
    assert.ok(generarEjercicio('resta', { min: 1, max: 20 }, r).respuesta >= 0);
    assert.ok(Number.isInteger(generarEjercicio('division', { min: 1, max: 10 }, r).respuesta));
  }
});
