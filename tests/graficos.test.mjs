import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIVELES, configDe, evaluarRespuesta, explicacionRonda, generarDatos, generarPartida, generarRonda, pistaRonda, problemasGraficos } from '../src/dominio/juegos/graficosLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('configDe y problemas', () => {
  assert.deepEqual(configDe({}), { modo: 'mixto', nivel: 'facil', rondas: 8 });
  assert.deepEqual(problemasGraficos({}), []);
  assert.ok(problemasGraficos({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('datos: n barras, valores distintos y dentro del máximo', () => {
  for (let s = 1; s <= 200; s++) for (const [nivel, { n, max }] of Object.entries(NIVELES)) {
    const d = generarDatos(nivel, semilla(s));
    assert.equal(d.barras.length, n);
    assert.equal(new Set(d.barras.map((b) => b.valor)).size, n);
    assert.ok(d.barras.every((b) => b.valor >= 1 && b.valor <= max));
    assert.equal(new Set(d.barras.map((b) => b.nombre)).size, n);
  }
});

test('leer: la respuesta correcta es verdad según los datos', () => {
  const vistos = new Set();
  for (let s = 1; s <= 500; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('leer', configDe({ nivel }), semilla(s));
    vistos.add(r.kind);
    const v = r.datos.barras;
    const ord = [...v].sort((a, b) => b.valor - a.valor);
    assert.equal(new Set(r.opciones.map(String)).size, r.opciones.length);
    assert.ok(r.opciones.length >= 3);
    const resp = r.opciones[r.correcta];
    if (r.kind === 'valor') assert.equal(resp, r.objetivo.valor);
    if (r.kind === 'mayor') assert.equal(resp, `${ord[0].emoji} ${ord[0].nombre}`);
    if (r.kind === 'menor') assert.equal(resp, `${ord.at(-1).emoji} ${ord.at(-1).nombre}`);
    if (r.kind === 'diferencia') assert.equal(resp, ord[0].valor - ord[1].valor);
    if (r.kind === 'total') assert.equal(resp, v.reduce((t, b) => t + b.valor, 0));
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, (r.correcta + 1) % r.opciones.length), false);
    assert.ok(explicacionRonda(r).length > 5);
  }
  assert.deepEqual([...vistos].sort(), ['diferencia', 'mayor', 'menor', 'total', 'valor']);
});

test('armar: iguales a la tabla; la pista cuenta barras mal', () => {
  const r = generarRonda('armar', configDe({ nivel: 'medio' }), semilla(3));
  const ok = r.datos.barras.map((b) => b.valor);
  assert.equal(evaluarRespuesta(r, ok), true);
  assert.equal(evaluarRespuesta(r, ok.map((x, i) => (i === 0 ? x + 1 : x))), false);
  assert.equal(evaluarRespuesta(r, [0, 0, 0, 0]), false);
  assert.match(pistaRonda(r, ok.map(() => 0)), /Hay 4 barras que no coinciden/);
  assert.match(pistaRonda(r, ok.map((x, i) => (i === 0 ? 0 : x))), /Hay 1 barra que no coincide/);
});

test('partida alterna leer y armar', () => {
  assert.deepEqual(generarPartida(configDe({ rondas: 4 }), semilla(2)).map((r) => r.tipo), ['leer', 'armar', 'leer', 'armar']);
});
