import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANCO, MIN_HECHOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, hechosPropios, pistaRonda, problemasTiempo } from '../src/dominio/juegos/tiempoLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('banco: años y textos distintos', () => {
  for (const [tema, lista] of Object.entries(BANCO)) {
    assert.ok(lista.length >= 7, tema);
    assert.equal(new Set(lista.map((e) => e[1])).size, lista.length, `${tema}: años repetidos`);
    assert.equal(new Set(lista.map((e) => e[0])).size, lista.length);
  }
});

test('hechos del docente: se descartan vacíos, años malos y repetidos', () => {
  const h = hechosPropios({ pares: [['A', '1990'], ['', '2000'], ['B', 'abc'], ['C', '1990'], ['A', '1991'], ['D', ' 2001 '], ['E', '0'], ['F', '12345']] });
  assert.deepEqual(h, [['A', 1990], ['D', 2001]]);
  assert.deepEqual(problemasTiempo({}), []);
  assert.ok(problemasTiempo({ pares: [['A', '1990']] })[0].includes(`al menos ${MIN_HECHOS}`));
  assert.deepEqual(problemasTiempo({ pares: [['A', '1'], ['B', '2'], ['C', '3'], ['D', '4']] }), []);
  assert.ok(problemasTiempo({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('ordenar: eventos con años distintos y solo el orden exacto acierta', () => {
  for (let s = 1; s <= 200; s++) for (const tema of ['ecuador', 'mundo', 'todos']) {
    const r = generarRonda('ordenar', configDe({ tema }), semilla(s));
    assert.equal(r.eventos.length, 4);
    assert.deepEqual(r.eventos.map((e) => e[1]), [...r.eventos.map((e) => e[1])].sort((a, b) => a - b));
    assert.equal(new Set(r.eventos.map((e) => e[1])).size, 4);
    assert.ok(r.orden.some((x, k) => x !== k));
    assert.equal(evaluarRespuesta(r, [0, 1, 2, 3]), true);
    assert.equal(evaluarRespuesta(r, [1, 0, 2, 3]), false);
  }
  assert.match(pistaRonda({ tipo: 'ordenar' }, [0, 1, 3]), /primeros 2 van bien/);
});

test('primero: la correcta es la más antigua', () => {
  for (let s = 1; s <= 300; s++) {
    const r = generarRonda('primero', configDe({ tema: 'todos' }), semilla(s));
    const anios = r.opciones.map((o) => r.eventos.find((e) => e[0] === o)[1]);
    assert.equal(anios[r.correcta], Math.min(...anios));
    assert.equal(new Set(r.opciones).size, 3);
  }
});

test('anio: la correcta es el año del hecho y los distractores son años válidos distintos', () => {
  for (let s = 1; s <= 300; s++) {
    const r = generarRonda('anio', configDe({ tema: 'todos' }), semilla(s));
    assert.equal(r.opciones[r.correcta], r.anio);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.ok(r.opciones.length >= 3 && r.opciones.every((o) => o >= 1 && o <= 2100));
  }
  assert.match(explicacionRonda({ tipo: 'anio', texto: 'X', anio: 1822 }), /1822/);
});

test('con hechos propios solo salen esos y la partida alterna', () => {
  const pares = [['Uno', '1900'], ['Dos', '1910'], ['Tres', '1920'], ['Cuatro', '1930']];
  const cfg = configDe({ pares, rondas: 6 });
  const p = generarPartida(cfg, semilla(3));
  assert.deepEqual(p.slice(0, 3).map((r) => r.tipo), ['ordenar', 'primero', 'anio']);
  const textos = new Set(pares.map((x) => x[0]));
  assert.ok(p.every((r) => (r.eventos ? r.eventos.every((e) => textos.has(e[0])) : textos.has(r.texto))));
});
