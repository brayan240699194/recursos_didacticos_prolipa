import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIVELES, configDe, evaluarRespuesta, explicacionRonda, formatoCm, generarPartida, generarRonda, problemasMedidas } from '../src/dominio/juegos/medidasLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('configDe, formato y problemas', () => {
  assert.deepEqual(configDe({}), { modo: 'mixto', nivel: 'facil', rondas: 8 });
  assert.equal(configDe({ nivel: 'x' }).nivel, 'facil');
  assert.equal(formatoCm(7.5), '7,5 cm');
  assert.equal(formatoCm(8), '8 cm');
  assert.deepEqual(problemasMedidas({}), []);
  assert.ok(problemasMedidas({ rondas: 1 })[0].includes('entre 3 y 15'));
});

test('regla: el largo cabe en la regla, la correcta es el largo y las opciones son distintas', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const { max, medios } = NIVELES[nivel];
    const r = generarRonda('regla', configDe({ nivel }), semilla(s));
    assert.ok(r.largo > 0 && r.largo < max, `${nivel} ${r.largo}`);
    if (!medios) assert.ok(Number.isInteger(r.largo));
    assert.equal(r.escala, max);
    assert.equal(r.opciones[r.correcta], r.largo);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.ok(r.opciones.every((o) => o > 0 && o <= max));
    assert.ok(r.opciones.length >= 2);
  }
});

test('balanza: lo que falta + lo conocido = el total', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('balanza', configDe({ nivel }), semilla(s));
    assert.equal(r.conocido + r.faltante, r.total);
    assert.ok(r.conocido >= 1 && r.faltante >= 1);
    assert.equal(r.opciones[r.correcta], r.faltante);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, r.correcta + 1), false);
    assert.match(explicacionRonda(r), new RegExp(`${r.total} − ${r.conocido} = ${r.faltante}`));
  }
});

test('partida alterna regla y balanza', () => {
  const p = generarPartida(configDe({ rondas: 6 }), semilla(4));
  assert.deepEqual(p.slice(0, 4).map((r) => r.tipo), ['regla', 'balanza', 'regla', 'balanza']);
  assert.ok(generarPartida(configDe({ modo: 'regla' }), semilla(1)).every((r) => r.tipo === 'regla'));
});
