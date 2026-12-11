import { test } from 'node:test';
import assert from 'node:assert/strict';
import { equipoDeTurno, equiposDe, ganadorEquipos, problemasBaldosas } from '../src/dominio/juegos/baldosasLogica.js';

test('equiposDe, turnos y ganador', () => {
  assert.equal(equiposDe({}), 1);
  assert.equal(equiposDe({ equipos: 2 }), 2);
  assert.equal(equiposDe({ equipos: '2' }), 2);
  assert.equal(equiposDe({ equipos: '3' }), 1);
  assert.deepEqual([0, 1, 2, 3].map((i) => equipoDeTurno(i)), [0, 1, 0, 1]);
  assert.equal(equipoDeTurno(5, 1), 0);
  assert.equal(ganadorEquipos([300, 200]), 0);
  assert.equal(ganadorEquipos([100, 250]), 1);
  assert.equal(ganadorEquipos([200, 200]), -1);
});

test('problemasBaldosas: pide al menos 3 preguntas completas', () => {
  const q = (p) => ({ pregunta: p, opciones: ['a', 'b'], correcta: 0 });
  assert.equal(problemasBaldosas({ rondas: [q('1'), q('2'), q('3')] }).length, 0);
  assert.match(problemasBaldosas({ rondas: [q('1')] })[0], /al menos 3/);
});
