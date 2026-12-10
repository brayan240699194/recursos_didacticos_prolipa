import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acercar, crearFiltro } from '../src/dominio/camara/filtro.js';

test('filtro: el primer valor pasa tal cual', () => {
  const f = crearFiltro();
  assert.equal(f.filtrar(0.4, 1000), 0.4);
});

test('filtro: en reposo atenúa el temblor', () => {
  const f = crearFiltro();
  let t = 0;
  f.filtrar(0.5, t);
  let maximo = 0;
  for (let i = 0; i < 60; i++) {
    t += 33;
    const ruido = i % 2 ? 0.01 : -0.01; // temblor de ±1 %
    maximo = Math.max(maximo, Math.abs(f.filtrar(0.5 + ruido, t) - 0.5));
  }
  assert.ok(maximo < 0.006, `temblor filtrado: ${maximo}`);
});

test('filtro: al moverse rápido sigue a la mano casi sin retraso', () => {
  const f = crearFiltro();
  let t = 0;
  f.filtrar(0, t);
  let v = 0;
  for (let i = 0; i < 10; i++) {
    t += 33;
    v = f.filtrar((i + 1) * 0.08, t); // cruza la pantalla en ~1/3 s
  }
  assert.ok(0.8 - v < 0.12, `retraso: ${0.8 - v}`);
});

test('filtro: reiniciar olvida la posición anterior', () => {
  const f = crearFiltro();
  f.filtrar(0.1, 0);
  f.reiniciar();
  assert.equal(f.filtrar(0.9, 33), 0.9);
});

test('acercar: depende del tiempo, no de los cuadros', () => {
  // Dos pasos de 8 ms llegan al mismo punto que uno de 16 ms.
  const dos = acercar(acercar(0, 1, 8), 1, 8);
  assert.ok(Math.abs(dos - acercar(0, 1, 16)) < 1e-9);
  assert.equal(acercar(0.3, 0.3, 16), 0.3);
  assert.equal(acercar(0, 1, 0), 0);
});
