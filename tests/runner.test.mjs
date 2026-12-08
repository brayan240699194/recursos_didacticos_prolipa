import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESCENA_RUNNER as E, VEL_BASE, VEL_MAX, VEL_MIN, direccionDeslizamiento, moverCarril, nuevaVelocidad, perspectiva, proyectar, puntosPortal, repartirCarriles } from '../src/dominio/juegos/runner.js';

test('la perspectiva achica lo lejano y ubica el corredor en el piso', () => {
  assert.equal(perspectiva(0), 1);
  assert.equal(perspectiva(1), 0.25);
  const cerca = proyectar(0, 2);
  const lejos = proyectar(1, 2);
  assert.equal(cerca.y, E.piso);
  assert.equal(lejos.y, E.horizonte);
  assert.ok(cerca.x - E.ancho / 2 > lejos.x - E.ancho / 2, 'los carriles se juntan en el horizonte');
  assert.equal(proyectar(0.5, 1).x, E.ancho / 2);
});

test('la correcta siempre está y hay exactamente 3 carriles', () => {
  for (const n of [2, 3, 4]) {
    for (let k = 0; k < 30; k++) {
      const correcta = k % n;
      const c = repartirCarriles(n, correcta);
      assert.equal(c.length, 3);
      assert.equal(c.filter((x) => x.tipo === 'opcion' && x.indice === correcta).length, 1);
      const indices = c.filter((x) => x.tipo === 'opcion').map((x) => x.indice);
      assert.equal(new Set(indices).size, indices.length, 'sin opciones repetidas');
      if (n === 2) assert.equal(c.filter((x) => x.tipo === 'valla').length, 1);
      else assert.equal(c.filter((x) => x.tipo === 'valla').length, 0);
    }
  }
});

test('deslizar cambia de carril sin salirse de la pista', () => {
  assert.equal(direccionDeslizamiento(50, 5), 1);
  assert.equal(direccionDeslizamiento(-60, 10), -1);
  assert.equal(direccionDeslizamiento(10, 0), 0, 'toque corto');
  assert.equal(direccionDeslizamiento(40, 80), 0, 'gesto vertical (scroll)');
  assert.equal(moverCarril(0, -1), 0);
  assert.equal(moverCarril(2, 1), 2);
  assert.equal(moverCarril(1, 1), 2);
});

test('acertar da turbo y fallar frena, dentro de los límites', () => {
  assert.ok(nuevaVelocidad(VEL_BASE, true) > VEL_BASE);
  assert.ok(nuevaVelocidad(VEL_BASE, false) < VEL_BASE);
  assert.equal(nuevaVelocidad(VEL_MAX, true), VEL_MAX);
  assert.equal(nuevaVelocidad(VEL_MIN, false), VEL_MIN);
});

test('los puntos premian velocidad y racha', () => {
  assert.equal(puntosPortal({ vel: VEL_MIN, racha: 1 }), 100);
  assert.equal(puntosPortal({ vel: VEL_MAX, racha: 1 }), 150);
  assert.equal(puntosPortal({ vel: VEL_MIN, racha: 3 }), 200);
  assert.equal(puntosPortal({ vel: VEL_MIN, racha: 20 }), 300);
});
