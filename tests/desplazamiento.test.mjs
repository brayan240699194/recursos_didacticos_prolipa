import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICONOS_HASTA_PX, OCULTA_HASTA_PX, progresoBarra } from '../src/dominio/comun/desplazamiento.js';

test('progresoBarra: primero se encoge a íconos y después desaparece', () => {
  assert.deepEqual(progresoBarra(0), { p: 0, q: 0 });
  assert.deepEqual(progresoBarra(-40), { p: 0, q: 0 }); // rebote del navegador arriba
  assert.deepEqual(progresoBarra(ICONOS_HASTA_PX / 2), { p: 0.5, q: 0 });
  assert.deepEqual(progresoBarra(ICONOS_HASTA_PX), { p: 1, q: 0 });
  assert.equal(progresoBarra((ICONOS_HASTA_PX + OCULTA_HASTA_PX) / 2).q, 0.5);
  assert.deepEqual(progresoBarra(5000), { p: 1, q: 1 });
});
