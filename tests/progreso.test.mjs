import test from 'node:test';
import assert from 'node:assert/strict';
import { rachaEnRiesgo, xpDelDia } from '../src/dominio/progreso/gamificacion.js';

test('rachaEnRiesgo: solo si jugó ayer y hoy aún no', () => {
  assert.equal(rachaEnRiesgo({ actual: 3, ultimoDia: '2026-03-09' }, '2026-03-10'), true);
  assert.equal(rachaEnRiesgo({ actual: 3, ultimoDia: '2026-03-10' }, '2026-03-10'), false); // ya jugó hoy
  assert.equal(rachaEnRiesgo({ actual: 3, ultimoDia: '2026-03-07' }, '2026-03-10'), false); // ya se rompió
  assert.equal(rachaEnRiesgo({}, '2026-03-10'), false);
});

test('xpDelDia: ignora lo ganado en otro día', () => {
  assert.equal(xpDelDia({ xpHoy: { dia: '2026-03-10', xp: 20 } }, '2026-03-10'), 20);
  assert.equal(xpDelDia({ xpHoy: { dia: '2026-03-09', xp: 20 } }, '2026-03-10'), 0);
  assert.equal(xpDelDia({}, '2026-03-10'), 0);
});
