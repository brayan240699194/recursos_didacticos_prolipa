import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRAMOS_MAX, armarPartida, problemasEscalada, resbalar, rondasDe, subir } from '../src/dominio/juegos/escaladaLogica.js';

const Q = (pregunta, opciones, correcta) => ({ pregunta, opciones, correcta });
const buenas = [Q('2+2', ['3', '4'], 1), Q('Capital de Ecuador', ['Quito', 'Lima', 'Bogotá'], 0), Q('Color del cielo', ['azul', 'rojo'], 0)];

test('rondasDe: descarta preguntas mal formadas', () => {
  const mal = [Q('', ['a', 'b'], 0), Q('x', ['a'], 0), Q('x', ['a', 'b'], 5), Q('x', ['a', ''], 0), null, Q('x', ['a', 'b', 'c', 'd', 'e'], 0)];
  assert.equal(rondasDe({ rondas: [...buenas, ...mal] }).length, 3);
  assert.equal(rondasDe({ preguntas: buenas }).length, 3);
  assert.deepEqual(rondasDe({}), []);
});

test('problemasEscalada: pide al menos 3 preguntas y avisa de las incompletas', () => {
  assert.equal(problemasEscalada({ rondas: buenas }).length, 0);
  assert.match(problemasEscalada({ rondas: buenas.slice(0, 2) })[0], /al menos 3/);
  assert.match(problemasEscalada({ rondas: [...buenas, Q('x', ['a'], 0)] })[0], /1 pregunta/);
});

test('armarPartida: mezcla las respuestas sin perder cuál es la correcta y respeta el máximo', () => {
  const muchas = Array.from({ length: 15 }, (_, i) => Q(`p${i}`, [`a${i}`, `b${i}`, `c${i}`], i % 3));
  for (let s = 0; s < 20; s++) {
    const p = armarPartida({ rondas: muchas });
    assert.equal(p.length, TRAMOS_MAX);
    for (const r of p) {
      const i = Number(r.pregunta.slice(1));
      assert.equal(r.opciones[r.correcta], ['a', 'b', 'c'][i % 3] + i);
      assert.equal(new Set(r.opciones).size, 3);
    }
  }
});

test('subir y resbalar', () => {
  assert.equal(subir(0, 5), 1);
  assert.equal(subir(5, 5), 5);
  assert.deepEqual(resbalar({ vidas: 3 }), { vidas: 2, racha: 0, termina: false });
  assert.deepEqual(resbalar({ vidas: 1 }), { vidas: 0, racha: 0, termina: true });
  assert.equal(resbalar({ vidas: 0 }).vidas, 0);
});
