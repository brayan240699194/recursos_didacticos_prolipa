import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIVELES, PIEZAS, PIEZAS_NIVEL, configDe, evaluarRespuesta, explicacionRonda, formato, generarPartida, generarPiezas, generarPrecio, generarRonda, pistaRonda, problemasDinero, suma } from '../src/dominio/juegos/dineroLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('formato de dinero', () => {
  assert.equal(formato(5), '5 ¢');
  assert.equal(formato(75), '75 ¢');
  assert.equal(formato(100), '$1');
  assert.equal(formato(125), '$1,25');
  assert.equal(formato(1005), '$10,05');
  assert.equal(formato(2000), '$20');
});

test('configDe y problemas', () => {
  assert.deepEqual(configDe({}), { modo: 'mixto', nivel: 'mixto', rondas: 8 });
  assert.equal(configDe({ nivel: 'x' }).nivel, 'mixto');
  assert.deepEqual(problemasDinero({}), []);
  assert.ok(problemasDinero({ rondas: 40 })[0].includes('entre 3 y 15'));
});

test('precios y piezas caben en cada nivel', () => {
  for (let s = 1; s <= 300; s++) for (const n of Object.keys(NIVELES)) {
    const p = generarPrecio(n, semilla(s));
    assert.ok(Number.isInteger(p) && p > 0, `${n} ${p}`);
    if (n === 'centavos') assert.ok(p < 100 && p % 5 === 0);
    if (n === 'dolares') assert.ok(p % 100 === 0 && p <= 1900);
    if (n === 'mixto') assert.ok(p % 5 === 0 && p < 1000);
    const piezas = generarPiezas(n, semilla(s));
    assert.ok(piezas.length >= 3 && piezas.every((x) => PIEZAS_NIVEL[n].includes(x) && PIEZAS[x]));
  }
});

test('contar: la correcta es la suma y no hay opciones repetidas', () => {
  for (let s = 1; s <= 200; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('contar', configDe({ nivel }), semilla(s));
    assert.equal(r.total, suma(r.piezas));
    assert.equal(r.opciones.length, 4);
    assert.equal(new Set(r.opciones).size, 4);
    assert.equal(r.opciones[r.correcta], r.total);
    assert.ok(r.opciones.every((o) => o > 0));
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, (r.correcta + 1) % 4), false);
  }
});

test('vuelto: pago > precio y la correcta es la resta', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('vuelto', configDe({ nivel }), semilla(s));
    assert.ok(r.pago > r.precio, `${nivel}: ${r.pago} vs ${r.precio}`);
    assert.equal(r.cambio, r.pago - r.precio);
    assert.equal(r.opciones[r.correcta], r.cambio);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.match(explicacionRonda(r), /Ese es el vuelto/);
  }
});

test('pagar: acierta con cualquier combinación que suma justo', () => {
  const r = { tipo: 'pagar', precio: 75, producto: 'un pan' };
  assert.equal(evaluarRespuesta(r, [50, 25]), true);
  assert.equal(evaluarRespuesta(r, [25, 25, 25]), true);
  assert.equal(evaluarRespuesta(r, [50, 10, 10, 5]), true);
  assert.equal(evaluarRespuesta(r, [50]), false);
  assert.equal(evaluarRespuesta(r, [100]), false);
  assert.equal(evaluarRespuesta(r, []), false);
  assert.match(pistaRonda(r, [50]), /falta dinero/);
  assert.match(pistaRonda(r, [100]), /te pasaste/);
});

test('se puede pagar justo con las piezas del nivel', () => {
  for (let s = 1; s <= 200; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('pagar', configDe({ nivel }), semilla(s));
    const menor = Math.min(...PIEZAS_NIVEL[nivel]);
    assert.equal(r.precio % menor, 0, `${nivel} ${r.precio}`);
  }
});

test('partida: rondas pedidas y modos alternados', () => {
  const p = generarPartida(configDe({ rondas: 9 }), semilla(3));
  assert.equal(p.length, 9);
  assert.deepEqual(new Set(p.slice(0, 3).map((r) => r.tipo)).size, 3);
  assert.ok(generarPartida(configDe({ modo: 'pagar' }), semilla(1)).every((r) => r.tipo === 'pagar'));
});
