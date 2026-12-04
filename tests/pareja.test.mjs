import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { codigoValido, elegirPreguntas, preguntasParaDuelo, generarCodigo, normalizarCodigo, nuevoJugador, recolectarPreguntas, resultado, termino, textoTiempo } from '../src/features/pareja/parejaLogica.js';

const data = JSON.parse(readFileSync(new URL('../public/curriculo-data.json', import.meta.url), 'utf8'));
const semilla = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

test('códigos: 5 caracteres válidos y fáciles de dictar', () => {
  const r = semilla(7);
  for (let i = 0; i < 200; i++) {
    const c = generarCodigo(r);
    assert.ok(codigoValido(c), c);
    assert.doesNotMatch(c, /[O0I1L]/);
  }
  assert.equal(normalizarCodigo(' k7p-2x '), 'K7P2X');
  assert.equal(normalizarCodigo('abcdefg'), 'ABCDE');
  assert.equal(codigoValido('ABC'), false);
});

test('recolecta preguntas válidas y sin repetir del grado', () => {
  const pool = recolectarPreguntas(data, 'g1');
  assert.ok(pool.length >= 16, `hay ${pool.length}`);
  const claves = new Set(pool.map((p) => p.pregunta.toLowerCase()));
  assert.equal(claves.size, pool.length);
  for (const p of pool) assert.ok(p.correcta >= 0 && p.correcta < p.opciones.length);
  assert.ok(pool.every((p) => !/^chat,/i.test(p.pregunta)), 'sin prefijo «Chat,»');
  assert.deepEqual(recolectarPreguntas(data, 'no-existe'), []);
});

test('todos los grados arman un duelo de 8 preguntas distintas', () => {
  for (const g of data.grados) {
    const el = preguntasParaDuelo(data, g.id, 8, semilla(5));
    assert.equal(el.length, 8, g.id);
    assert.equal(new Set(el.map((p) => p.pregunta)).size, 8, g.id);
  }
});

test('elegir preguntas conserva la respuesta correcta al barajar', () => {
  const pool = recolectarPreguntas(data, 'g1');
  const el = elegirPreguntas(pool, 8, semilla(3));
  assert.equal(el.length, 8);
  for (const p of el) {
    const original = pool.find((x) => x.pregunta === p.pregunta);
    assert.equal(p.opciones[p.correcta], original.opciones[original.correcta]);
  }
});

test('resultado: más aciertos gana; empate por tiempo con tolerancia', () => {
  const a = { ...nuevoJugador({ id: 'a', nombre: 'Ana' }), ronda: 8, aciertos: 6, ms: 40000 };
  const b = { ...nuevoJugador({ id: 'b', nombre: 'Beto' }), ronda: 8, aciertos: 5, ms: 20000 };
  assert.equal(resultado(a, b), 'gano');
  assert.equal(resultado(b, a), 'pierdo');
  assert.equal(resultado(a, { ...a, ms: 40500 }), 'empate');
  assert.equal(resultado(a, { ...a, ms: 50000 }), 'gano');
  assert.ok(termino(a, 8));
  assert.equal(termino({ ...a, ronda: 3 }, 8), false);
  assert.equal(textoTiempo(42000), '42 s');
  assert.equal(textoTiempo(65000), '1 min 05 s');
});
