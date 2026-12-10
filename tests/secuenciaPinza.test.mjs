import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALTO_RANURAS, MAX_ETAPAS, MIN_ETAPAS, configDe, evaluarColocacion, generarPartida, posCartaInicial, posRanura, problemasSecuenciaPinza, ranuraBajo, tarjetaCercana, textoPista } from '../src/dominio/juegos/secuenciaPinzaLogica.js';
import { PROCESOS } from '../src/dominio/juegos/ciclosLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('todos los procesos preparados caben en la pantalla', () => {
  for (const [id, p] of Object.entries(PROCESOS)) assert.ok(p.etapas.length >= MIN_ETAPAS && p.etapas.length <= MAX_ETAPAS, id);
});

test('etapas del docente y problemas', () => {
  assert.deepEqual(problemasSecuenciaPinza({}), []);
  assert.ok(problemasSecuenciaPinza({ pasos: ['a', 'b'] })[0].includes('al menos 3'));
  assert.ok(problemasSecuenciaPinza({ pasos: 'abcdefg'.split('') })[0].includes('máximo es 6'));
  assert.deepEqual(problemasSecuenciaPinza({ pasos: ['a', '', 'b', 'c'] }), []);
  assert.equal(configDe({ pasos: 'abcdefgh'.split('') }).propias.length, MAX_ETAPAS);
});

test('partida: tarjetas siempre desordenadas y con las etapas en el orden correcto', () => {
  for (let s = 1; s <= 200; s++) {
    const p = generarPartida(configDe({}), semilla(s));
    assert.equal(p.orden.length, p.etapas.length);
    assert.deepEqual([...p.orden].sort(), p.etapas.map((_, i) => i));
    assert.ok(p.orden.some((r, j) => r !== j));
  }
  const propio = generarPartida(configDe({ nombreProceso: 'Lavarse las manos', pasos: ['Mojar', 'Jabón', 'Frotar', 'Enjuagar'] }), semilla(1));
  assert.equal(propio.nombre, 'Lavarse las manos');
  assert.deepEqual(propio.etapas.map((e) => e[1]), ['Mojar', 'Jabón', 'Frotar', 'Enjuagar']);
  assert.equal(generarPartida(configDe({ proceso: 'rana' }), semilla(2)).nombre, 'El ciclo de la rana');
});

test('casilleros y tarjetas: dentro de la escena y sin encimarse', () => {
  for (const n of [3, 4, 5, 6]) {
    const ranuras = Array.from({ length: n }, (_, k) => posRanura(k, n));
    const cartas = Array.from({ length: n }, (_, j) => posCartaInicial(j, n));
    assert.ok([...ranuras, ...cartas].every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1));
    assert.ok(cartas.every((p) => p.y > ALTO_RANURAS), 'las tarjetas empiezan debajo de los casilleros');
    assert.equal(new Set(cartas.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`)).size, n);
    ranuras.forEach((p, k) => assert.equal(ranuraBajo(p.x, p.y, n), k));
    assert.equal(ranuraBajo(0.5, 0.8, n), -1);
    assert.equal(ranuraBajo(1.2, 0.1, n), -1);
    assert.equal(ranuraBajo(0, 0, n), 0);
    assert.equal(ranuraBajo(0.999, 0.1, n), n - 1);
  }
});

test('tarjetaCercana y evaluarColocacion', () => {
  const pos = [{ x: 0.2, y: 0.7 }, { x: 0.8, y: 0.7 }, { x: 0.5, y: 0.7 }];
  assert.equal(tarjetaCercana(pos, new Set(), 0.22, 0.72), 0);
  assert.equal(tarjetaCercana(pos, new Set([0]), 0.22, 0.72), -1, 'una tarjeta ya colocada no se vuelve a agarrar');
  assert.equal(tarjetaCercana(pos, new Set([0]), 0.46, 0.72), 2);
  assert.equal(tarjetaCercana(pos, new Set(), 0.5, 0.1), -1, 'lejos de todas');
  assert.equal(evaluarColocacion(1, 1, new Set()), 'bien');
  assert.equal(evaluarColocacion(1, 2, new Set()), 'mal');
  assert.equal(evaluarColocacion(1, 1, new Set([1])), 'ocupada');
});

test('textoPista guía a la siguiente etapa', () => {
  const etapas = [['🌰', 'Se siembra'], ['🌱', 'Brota'], ['🌳', 'Crece']];
  assert.match(textoPista(etapas, new Set()), /empieza todo/);
  assert.match(textoPista(etapas, new Set([0])), /Ya está «se siembra»/);
  assert.equal(textoPista(etapas, new Set([0, 1, 2])), '');
});
