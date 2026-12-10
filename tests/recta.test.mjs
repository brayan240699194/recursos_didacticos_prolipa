import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NIVELES, configDe, evaluarRespuesta, formato, generarPartida, generarRonda, marcas, pistaRonda, problemasRecta } from '../src/dominio/juegos/rectaLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('configDe, formato y problemas', () => {
  assert.deepEqual(configDe({}), { modo: 'mixto', nivel: 'diez', rondas: 8 });
  assert.equal(formato(0.3), '0,3');
  assert.equal(formato(-4), '−4');
  assert.deepEqual(problemasRecta({}), []);
  assert.ok(problemasRecta({ rondas: 0 })[0].includes('entre 3 y 15'));
});

test('marcas: cantidad, extremos y decimales sin errores de coma flotante', () => {
  assert.equal(marcas('diez').length, 11);
  assert.equal(marcas('veinte').length, 21);
  assert.equal(marcas('cien').length, 11);
  assert.equal(marcas('negativos').length, 21);
  assert.deepEqual(marcas('decimales').map((m) => m.valor), [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
  for (const n of Object.keys(NIVELES)) {
    const m = marcas(n);
    assert.equal(m[0].valor, NIVELES[n].min);
    assert.equal(m.at(-1).valor, NIVELES[n].max);
    assert.ok(m[0].escribir && m.at(-1).escribir);
  }
  assert.deepEqual(marcas('veinte').filter((m) => m.escribir).map((m) => m.valor), [0, 5, 10, 15, 20]);
});

test('ubicar: el valor es una marca de la recta', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('ubicar', configDe({ nivel }), semilla(s));
    assert.ok(marcas(nivel).some((m) => m.valor === r.valor), `${nivel} ${r.valor}`);
    assert.equal(evaluarRespuesta(r, r.valor), true);
    assert.equal(evaluarRespuesta(r, r.valor + NIVELES[nivel].paso), false);
  }
  assert.match(pistaRonda({ tipo: 'ubicar', valor: 7 }, 3), /más a la derecha/);
  assert.match(pistaRonda({ tipo: 'ubicar', valor: 2 }, 6), /más a la izquierda/);
});

test('leer: la bandera cae en una marca SIN número escrito (hay que contar) cuando se puede', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of ['veinte', 'negativos']) {
    const r = generarRonda('leer', configDe({ nivel }), semilla(s));
    assert.ok(!marcas(nivel).find((m) => m.valor === r.valor).escribir, `${nivel} ${r.valor}`);
  }
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('leer', configDe({ nivel }), semilla(s));
    assert.equal(r.opciones[r.correcta], r.valor);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.ok(r.opciones.length >= 3);
    assert.ok(r.opciones.every((o) => marcas(nivel).some((m) => m.valor === o)), 'opciones dentro de la recta');
  }
});

test('partida alterna ubicar y leer', () => {
  assert.deepEqual(generarPartida(configDe({ rondas: 4 }), semilla(2)).map((r) => r.tipo), ['ubicar', 'leer', 'ubicar', 'leer']);
});
