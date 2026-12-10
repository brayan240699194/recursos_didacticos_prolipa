import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANCO, NIVELES, claseSinonimos, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, parejasDe, problemasSinonimos } from '../src/dominio/juegos/sinonimosLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const todos = (tipo) => Object.values(BANCO[tipo]).flat();

test('banco: parejas completas y sin palabras repetidas dentro de cada lista', () => {
  for (const tipo of ['sinonimos', 'antonimos']) {
    const lista = todos(tipo);
    assert.ok(lista.length >= 30);
    const palabras = lista.flat().map((w) => w.toLowerCase());
    assert.equal(new Set(palabras).size, palabras.length, `${tipo}: ninguna palabra se repite`);
    assert.ok(lista.every(([a, b]) => a && b && a !== b));
  }
  for (const nivel of Object.keys(NIVELES)) assert.equal(BANCO.sinonimos[nivel].length, 10);
});

test('claseSinonimos: cierre transitivo', () => {
  const c = claseSinonimos('bonito', [['bonito', 'hermoso'], ['hermoso', 'lindo'], ['feo', 'horrible']]);
  assert.deepEqual([...c].sort(), ['bonito', 'hermoso', 'lindo']);
});

test('configDe, parejas del docente y problemas', () => {
  assert.deepEqual(parejasDe({ pares: [['frío', 'caliente'], ['', 'x'], ['a', 'A'], ['frío', 'caliente'], ['sol', 'luna']] }), [['frío', 'caliente'], ['sol', 'luna']]);
  assert.equal(configDe({}).modo, 'mixto');
  assert.deepEqual(problemasSinonimos({}), []);
  const cuatro = [['a', 'b'], ['c', 'd'], ['e', 'f'], ['g', 'h']];
  assert.deepEqual(problemasSinonimos({ modo: 'antonimos', pares: cuatro }), []);
  assert.ok(problemasSinonimos({ modo: 'antonimos', pares: [['a', 'b']] })[0].includes('al menos 4'));
  assert.ok(problemasSinonimos({ modo: 'mixto', pares: cuatro }).some((t) => t.includes('Solo sinónimos')));
  assert.ok(problemasSinonimos({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('la respuesta correcta es de verdad una pareja del banco, y ningún distractor también lo es', () => {
  const sinTodos = todos('sinonimos');
  for (let s = 1; s <= 400; s++) for (const nivel of Object.keys(NIVELES)) for (const modo of ['sinonimo', 'antonimo']) {
    const r = generarRonda(modo, configDe({ nivel }), semilla(s));
    const lista = todos(modo === 'sinonimo' ? 'sinonimos' : 'antonimos');
    assert.ok(lista.some(([a, b]) => (a === r.palabra && b === r.respuesta) || (b === r.palabra && a === r.respuesta)), `${modo}: ${r.palabra} → ${r.respuesta}`);
    assert.equal(r.opciones[r.correcta], r.respuesta);
    assert.equal(new Set(r.opciones.map((o) => o.toLowerCase())).size, r.opciones.length);
    assert.ok(!r.opciones.includes(r.palabra), 'la palabra preguntada no es una opción');
    const buenas = claseSinonimos(r.respuesta, sinTodos);
    const malos = r.opciones.filter((o, k) => k !== r.correcta);
    assert.ok(malos.every((o) => !buenas.has(o.toLowerCase())), `distractor equivalente en ${r.palabra}`);
    assert.ok(r.opciones.length >= 3);
    assert.equal(evaluarRespuesta(r, r.correcta), true);
  }
});

test('con parejas del docente solo salen sus palabras', () => {
  const cfg = configDe({ modo: 'antonimos', pares: [['sol', 'luna'], ['día', 'noche'], ['frío', 'calor'], ['alto', 'bajo']] });
  const permitidas = new Set(['sol', 'luna', 'día', 'noche', 'frío', 'calor', 'alto', 'bajo']);
  for (const r of generarPartida({ ...cfg, rondas: 15 }, semilla(4))) {
    assert.equal(r.tipo, 'antonimo');
    assert.ok(permitidas.has(r.palabra) && r.opciones.every((o) => permitidas.has(o)));
  }
  assert.ok(generarPartida({ ...cfg, modo: 'mixto' }, semilla(1)).every((r) => r.tipo === 'sinonimo'), 'con parejas propias y «mixto» no inventa antónimos');
  assert.equal(explicacionRonda({ tipo: 'antonimo', palabra: 'día', respuesta: 'noche' }), '«día» y «noche» son antónimos: significan lo contrario.');
});

test('partida alterna en mixto', () => {
  assert.deepEqual(generarPartida(configDe({ rondas: 4 }), semilla(2)).map((r) => r.tipo), ['sinonimo', 'antonimo', 'sinonimo', 'antonimo']);
});
