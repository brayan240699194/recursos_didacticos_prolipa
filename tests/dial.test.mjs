import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIAL, anguloDesde, claridad, deltaAngulo, emisoraCercana, frecuenciaDe, girarDial, posicionesEmisoras, senal, volumenRuido } from '../src/dominio/juegos/dial.js';

const cerca = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('anguloDesde: 0 arriba, 90 a la derecha, 180 abajo, -90 a la izquierda', () => {
  assert.ok(cerca(anguloDesde(0, 0, 0, -10), 0));
  assert.ok(cerca(anguloDesde(0, 0, 10, 0), 90));
  assert.ok(cerca(anguloDesde(0, 0, 0, 10), 180));
  assert.ok(cerca(anguloDesde(0, 0, -10, 0), -90));
});

test('deltaAngulo no salta al cruzar ±180°', () => {
  assert.equal(deltaAngulo(170, -170), 20);
  assert.equal(deltaAngulo(-170, 170), -20);
  assert.equal(deltaAngulo(10, 30), 20);
  assert.equal(deltaAngulo(350, 10), 20);
});

test('el giro se acumula a lo largo de varias vueltas y se limita al rango', () => {
  // Un dedo que da una vuelta completa en pasos de 10° (cruza ±180°)
  let valor = 0;
  let previo = 0;
  for (let a = 10; a <= 360; a += 10) {
    const actual = ((a + 180) % 360) - 180;
    valor = girarDial(valor, deltaAngulo(previo, actual));
    previo = actual;
  }
  assert.ok(cerca(valor, 360 / DIAL.gradosPorUnidad, 1e-6));
  assert.equal(girarDial(99, 100), DIAL.max);
  assert.equal(girarDial(1, -100), DIAL.min);
});

test('frecuenciaDe va de 88.0 a 108.0', () => {
  assert.equal(frecuenciaDe(0), 88);
  assert.equal(frecuenciaDe(100), 108);
  assert.equal(frecuenciaDe(50), 98);
});

test('las emisoras quedan espaciadas, en rango y lejos del inicio del dial', () => {
  for (const n of [2, 3, 4]) {
    for (let r = 0; r < 50; r++) {
      const p = posicionesEmisoras(n);
      assert.equal(p.length, n);
      assert.ok(p.every((x) => x > DIAL.anchoSenal + 1 && x < DIAL.max));
      for (let i = 1; i < n; i++) assert.ok(p[i] - p[i - 1] > DIAL.anchoSenal * 2, `separación ${p[i] - p[i - 1]}`);
    }
  }
  assert.ok(posicionesEmisoras(4, () => 0)[0] > DIAL.anchoSenal);
  assert.ok(posicionesEmisoras(4, () => 0.999)[3] <= DIAL.max);
});

test('claridad: 1 sobre la emisora, 0 lejos, decrece con la distancia', () => {
  assert.equal(claridad(0), 1);
  assert.equal(claridad(DIAL.anchoSenal), 0);
  assert.equal(claridad(50), 0);
  assert.ok(claridad(1) > claridad(3) && claridad(3) > claridad(5));
  assert.equal(claridad(-2), claridad(2));
});

test('emisoraCercana y senal: todas las emisoras se sintonizan igual de limpio', () => {
  const pos = [20, 50, 80];
  assert.deepEqual(emisoraCercana(47, pos), { indice: 1, distancia: 3 });
  const a = senal(20, pos);
  const b = senal(80, pos);
  assert.equal(a.indice, 0);
  assert.equal(b.indice, 2);
  assert.equal(a.claridad, b.claridad);
  const lejos = senal(35, pos);
  assert.equal(lejos.indice, -1);
  assert.equal(lejos.sintonizada, false);
  assert.equal(lejos.claridad, 0);
});

test('el ruido baja al sintonizar y nunca es fuerte', () => {
  assert.ok(volumenRuido(1) < volumenRuido(0));
  assert.ok(volumenRuido(0) <= 0.06);
  assert.ok(volumenRuido(1) > 0);
});
