import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONJUNTOS, MIN_PARTES, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, partesPropias, problemasPartes } from '../src/dominio/juegos/partesLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('conjuntos: partes y funciones completas y distintas', () => {
  for (const [id, c] of Object.entries(CONJUNTOS)) {
    assert.ok(c.partes.length >= MIN_PARTES, id);
    assert.equal(new Set(c.partes.map((p) => p[0])).size, c.partes.length);
    assert.equal(new Set(c.partes.map((p) => p[1])).size, c.partes.length);
  }
});

test('partes del docente y problemas', () => {
  assert.deepEqual(partesPropias({ pares: [['A', 'hace a'], ['', 'x'], ['B', ''], ['a', 'otra'], ['C', 'hace c']] }), [['A', 'hace a'], ['C', 'hace c']]);
  assert.deepEqual(problemasPartes({}), []);
  assert.ok(problemasPartes({ pares: [['A', 'a']] })[0].includes('al menos 4'));
  assert.ok(problemasPartes({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('función y parte: la correcta pertenece al conjunto y no hay opciones repetidas', () => {
  for (let s = 1; s <= 300; s++) for (const modo of ['funcion', 'parte']) {
    const r = generarRonda(modo, configDe({}), semilla(s));
    const c = Object.values(CONJUNTOS).find((x) => x.nombre === r.conjunto);
    assert.ok(c.partes.some(([p, f]) => p === r.parte && f === r.funcion));
    assert.equal(r.opciones[r.correcta], modo === 'funcion' ? r.funcion : r.parte);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.ok(r.opciones.length >= 3);
    assert.ok(r.opciones.every((o) => c.partes.some((p) => p[0] === o || p[1] === o)));
    assert.equal(evaluarRespuesta(r, r.correcta), true);
  }
  assert.match(explicacionRonda({ parte: 'La raíz', funcion: 'Sujeta la planta' }), /^La raíz: sujeta la planta\.$/);
});

test('con partes propias solo salen esas', () => {
  const pares = [['Pata', 'Camina'], ['Ala', 'Vuela'], ['Pico', 'Come'], ['Ojo', 'Ve']];
  const p = generarPartida(configDe({ pares, nombreTodo: 'El ave', rondas: 6 }), semilla(1));
  assert.deepEqual(p.slice(0, 2).map((r) => r.tipo), ['funcion', 'parte']);
  assert.ok(p.every((r) => r.conjunto === 'El ave' && pares.some((x) => x[0] === r.parte)));
});
