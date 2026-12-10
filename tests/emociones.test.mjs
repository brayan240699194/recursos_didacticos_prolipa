import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMOCIONES, MIN_SITUACIONES, NOMBRES, SITUACIONES, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, problemasEmociones, situacionesPropias } from '../src/dominio/juegos/emocionesLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('datos: emociones con carita y situaciones válidas', () => {
  assert.equal(new Set(Object.values(EMOCIONES)).size, NOMBRES.length);
  assert.ok(SITUACIONES.every(([s, e]) => s && EMOCIONES[e]));
  for (const e of NOMBRES) assert.ok(SITUACIONES.filter((x) => x[1] === e).length >= 2, `${e} necesita 2 situaciones`);
  assert.equal(new Set(SITUACIONES.map((s) => s[0])).size, SITUACIONES.length);
});

test('situaciones del docente y problemas', () => {
  assert.deepEqual(situacionesPropias({ pares: [['A', 'Alegría'], ['B', 'inventada'], ['', 'miedo'], ['a', 'enojo'], ['C', ' miedo ']] }), [['A', 'alegría'], ['C', 'miedo']]);
  assert.deepEqual(problemasEmociones({}), []);
  assert.ok(problemasEmociones({ pares: [['A', 'felicidad']] })[0].includes('debe ser una de'));
  assert.ok(problemasEmociones({ pares: [['A', 'alegría']] })[0].includes(`al menos ${MIN_SITUACIONES}`));
  assert.deepEqual(problemasEmociones({ pares: [['A', 'alegría'], ['B', 'miedo'], ['C', 'enojo'], ['D', 'asco']] }), []);
  assert.ok(problemasEmociones({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('cara y situación: la opción correcta es la emoción real', () => {
  for (let s = 1; s <= 300; s++) {
    const c = generarRonda('cara', configDe({}), semilla(s));
    assert.equal(c.emoji, EMOCIONES[c.emocion]);
    assert.equal(c.opciones[c.correcta].toLowerCase(), c.emocion);
    assert.equal(c.opciones.length, 4);
    assert.equal(new Set(c.opciones).size, 4);
    const t = generarRonda('situacion', configDe({}), semilla(s));
    assert.ok(SITUACIONES.some(([x, e]) => x === t.situacion && e === t.emocion));
    assert.ok(t.opciones[t.correcta].toLowerCase().endsWith(t.emocion));
    assert.equal(evaluarRespuesta(t, t.correcta), true);
  }
  assert.equal(explicacionRonda({ tipo: 'cara', emocion: 'miedo' }), 'Esa cara muestra miedo.');
});

test('con situaciones propias solo salen esas', () => {
  const pares = [['Uno', 'alegría'], ['Dos', 'miedo'], ['Tres', 'enojo'], ['Cuatro', 'asco']];
  const p = generarPartida(configDe({ modo: 'situacion', pares, rondas: 6 }), semilla(1));
  assert.ok(p.every((r) => pares.some((x) => x[0] === r.situacion && x[1] === r.emocion)));
  assert.deepEqual(generarPartida(configDe({ rondas: 4 }), semilla(1)).map((r) => r.tipo), ['cara', 'situacion', 'cara', 'situacion']);
});
