import { test } from 'node:test';
import assert from 'node:assert/strict';
import { configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, pistaRonda, problemasArreglos } from '../src/dominio/juegos/arreglosLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('configDe y problemas', () => {
  assert.deepEqual(configDe({}), { modo: 'mixto', maxFactor: 5, rondas: 8 });
  assert.equal(configDe({ maxFactor: '10' }).maxFactor, 10);
  assert.equal(configDe({ maxFactor: 8 }).maxFactor, 5);
  assert.deepEqual(problemasArreglos({}), []);
  assert.ok(problemasArreglos({ rondas: 30 })[0].includes('entre 3 y 15'));
});

test('contar: el total es filas × columnas y las opciones son distintas', () => {
  for (let s = 1; s <= 300; s++) for (const maxFactor of [5, 7, 10]) {
    const r = generarRonda('contar', configDe({ maxFactor }), semilla(s));
    assert.ok(r.f >= 2 && r.f <= maxFactor && r.c >= 2 && r.c <= maxFactor);
    assert.equal(r.total, r.f * r.c);
    assert.equal(r.opciones[r.correcta], r.total);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.ok(r.opciones.length >= 3);
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, (r.correcta + 1) % r.opciones.length), false);
  }
});

test('armar: exacto, y la pista dice qué revisar', () => {
  const r = { tipo: 'armar', f: 3, c: 4 };
  assert.equal(evaluarRespuesta(r, { f: 3, c: 4 }), true);
  assert.equal(evaluarRespuesta(r, { f: 4, c: 3 }), false, '3 filas de 4 no es 4 filas de 3');
  assert.match(pistaRonda(r, { f: 3, c: 5 }), /revisa las columnas/);
  assert.match(pistaRonda(r, { f: 2, c: 4 }), /revisa las filas/);
  assert.match(pistaRonda(r, { f: 2, c: 5 }), /Ni las filas ni las columnas/);
  assert.equal(explicacionRonda(r), '3 filas de 4 puntos: 3 × 4 = 12.');
});

test('partida alterna los dos modos', () => {
  assert.deepEqual(generarPartida(configDe({ rondas: 4 }), semilla(1)).map((r) => r.tipo), ['contar', 'armar', 'contar', 'armar']);
});
