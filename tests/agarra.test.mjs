import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarPartida, CAJAS, cajaAmpliada, enCaja, posicionesTarjetas, problemasAgarra, tarjetaMasCercana } from '../src/dominio/juegos/agarraLogica.js';

const q = (p, n = 3) => ({ pregunta: p, opciones: Array.from({ length: n }, (_, i) => `r${i}`), correcta: 1 });

test('problemasAgarra: pide al menos 3 preguntas completas', () => {
  assert.equal(problemasAgarra({ rondas: [q('1'), q('2'), q('3')] }).length, 0);
  assert.match(problemasAgarra({ rondas: [q('1')] })[0], /al menos 3/);
});

test('posicionesTarjetas: una posición por respuesta, dentro de la escena y sin montarse', () => {
  for (const n of [2, 3, 4]) {
    const p = posicionesTarjetas(n);
    assert.equal(p.length, n);
    p.forEach((c) => assert.ok(c.x > 0 && c.x < 1 && c.y > 0.5 && c.y < 1));
    assert.equal(new Set(p.map((c) => `${c.x},${c.y}`)).size, n);
  }
});

test('tarjetaMasCercana: elige la más próxima y nada si está lejos', () => {
  const pos = posicionesTarjetas(2);
  assert.equal(tarjetaMasCercana(pos, 0.3, 0.8), 0);
  assert.equal(tarjetaMasCercana(pos, 0.7, 0.8), 1);
  assert.equal(tarjetaMasCercana(pos, 0.5, 0.2), -1);
});

test('posicionesTarjetas: la columna del celular y la fila baja no se montan y caben en la escena', () => {
  for (const modo of ['vertical', 'fila']) {
    for (const n of [2, 3, 4]) {
      const p = posicionesTarjetas(n, modo);
      assert.equal(p.length, n);
      p.forEach((c) => assert.ok(c.x > 0 && c.x < 1 && c.y > CAJAS[modo].y + CAJAS[modo].alto / 2 + 0.04 && c.y < 1));
      assert.equal(new Set(p.map((c) => `${c.x},${c.y}`)).size, n);
    }
  }
  const col = posicionesTarjetas(4, 'vertical');
  col.slice(1).forEach((c, i) => assert.ok(c.y - col[i].y >= 0.1));
});

test('tarjetaMasCercana: la relación de la escena cambia la distancia vertical', () => {
  const pos = [{ x: 0.5, y: 0.5 }];
  assert.equal(tarjetaMasCercana(pos, 0.5, 0.66, 0.18, 4 / 3), 0);
  assert.equal(tarjetaMasCercana(pos, 0.5, 0.66, 0.18, 1), 0);
  assert.equal(tarjetaMasCercana(pos, 0.5, 0.7, 0.18, 1), -1);
  assert.equal(tarjetaMasCercana(pos, 0.5, 0.7, 0.18, 2), 0);
});

test('enCaja: dentro y fuera de la caja', () => {
  assert.ok(enCaja(0.5, 0.42));
  assert.ok(!enCaja(0.1, 0.34));
  assert.ok(!enCaja(0.5, 0.8));
  assert.ok(enCaja(0.9, 0.36, CAJAS.vertical));
  assert.ok(!enCaja(0.9, 0.36));
});

test('armarPartida: la correcta se conserva al mezclar', () => {
  const partida = armarPartida({ rondas: [q('1'), q('2'), q('3')] });
  assert.equal(partida.length, 3);
  partida.forEach((r) => assert.equal(r.opciones[r.correcta], 'r1'));
});

test('cajaAmpliada: es más grande que la caja y ninguna tarjeta en reposo cae dentro de ella', () => {
  for (const modo of Object.keys(CAJAS)) {
    const caja = CAJAS[modo];
    const grande = cajaAmpliada(caja);
    assert.ok(grande.ancho > caja.ancho && grande.alto > caja.alto);
    assert.ok(enCaja(caja.x + caja.ancho / 2 + 0.01, caja.y, grande));
    for (const n of [2, 3, 4]) posicionesTarjetas(n, modo).forEach((p) => assert.ok(!enCaja(p.x, p.y, grande), `${modo} ${n}`));
  }
});
