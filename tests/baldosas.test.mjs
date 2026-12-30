import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dianaBajo, equipoDeTurno, equiposDe, ganadorEquipos, IMAN_DIANA, problemasBaldosas } from '../src/dominio/juegos/baldosasLogica.js';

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

// Dos dianas en fila con un hueco entre ellas: [0.05–0.48] y [0.52–0.95], en la franja vertical 0.3–0.7.
const FILA = [{ x0: 0.05, y0: 0.3, x1: 0.48, y1: 0.7 }, { x0: 0.52, y0: 0.3, x1: 0.95, y1: 0.7 }];

test('dianaBajo: dentro de la diana la elige y lejos de todas no elige ninguna', () => {
  assert.equal(dianaBajo(FILA, 0.25, 0.5), 0);
  assert.equal(dianaBajo(FILA, 0.75, 0.5), 1);
  assert.equal(dianaBajo(FILA, 0.5, 0.05), null);
  assert.equal(dianaBajo(FILA, 0.25, 0.95), null);
});

test('dianaBajo: la zona de captura es mayor que el dibujo (imán)', () => {
  const h = FILA[0].y1 - FILA[0].y0; // 0.4
  // un poco por debajo del borde de la diana, dentro del imán (8,5 % de su alto)
  assert.equal(dianaBajo(FILA, 0.25, FILA[0].y1 + h * IMAN_DIANA / 2 - 0.005), 0);
  // pasado el imán ya no
  assert.equal(dianaBajo(FILA, 0.25, FILA[0].y1 + h * IMAN_DIANA / 2 + 0.01), null);
});

test('dianaBajo: la señalada se mantiene un poco más allá del borde y las descartadas no se eligen', () => {
  const justo = FILA[0].y1 + (FILA[0].y1 - FILA[0].y0) * IMAN_DIANA * 0.8;
  assert.equal(dianaBajo(FILA, 0.25, justo), null);
  assert.equal(dianaBajo(FILA, 0.25, justo, 0), 0);
  assert.equal(dianaBajo(FILA, 0.25, 0.5, null, [0]), null);
});

test('dianaBajo: entre dos dianas elige la más cercana y no parpadea', () => {
  assert.equal(dianaBajo(FILA, 0.49, 0.5), 0);
  assert.equal(dianaBajo(FILA, 0.51, 0.5), 1);
  assert.equal(dianaBajo(FILA, 0.505, 0.5, 0), 0);
});
