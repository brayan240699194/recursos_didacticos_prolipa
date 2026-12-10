import { test } from 'node:test';
import assert from 'node:assert/strict';
import { N, PISTAS, configDe, conflictos, contarSoluciones, evaluarRespuesta, generarPartida, generarSolucion, generarTablero, pistaRonda, problemasSudoku } from '../src/dominio/juegos/sudokuLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const valido = (g) => {
  const grupos = [];
  for (let k = 0; k < N; k++) {
    grupos.push(g.filter((_, i) => Math.floor(i / N) === k), g.filter((_, i) => i % N === k), g.filter((_, i) => (Math.floor(Math.floor(i / N) / 2) * 2 + Math.floor((i % N) / 2)) === k));
  }
  return grupos.every((x) => [...x].sort().join('') === '1234');
};

test('las soluciones generadas son sudokus válidos', () => {
  for (let s = 1; s <= 200; s++) assert.ok(valido(generarSolucion(semilla(s))), `semilla ${s}`);
});

test('cada tablero tiene solución única, respeta sus pistas y tiene pocas', () => {
  for (let s = 1; s <= 80; s++) for (const nivel of ['facil', 'medio', 'dificil']) {
    const t = generarTablero(nivel, semilla(s));
    assert.equal(contarSoluciones([...t.inicial]), 1, `${nivel} ${s}`);
    assert.ok(t.inicial.every((v, i) => v === 0 || v === t.solucion[i]));
    assert.ok(valido(t.solucion));
    const pistas = t.inicial.filter(Boolean).length;
    assert.ok(pistas >= 4 && pistas <= PISTAS[nivel] + 2, `${nivel}: ${pistas} pistas`);
    assert.ok(pistas < 16);
  }
  const f = generarTablero('facil', semilla(9)).inicial.filter(Boolean).length;
  const d = generarTablero('dificil', semilla(9)).inicial.filter(Boolean).length;
  assert.ok(f >= d);
});

test('evaluar, conflictos y pistas', () => {
  const t = generarTablero('medio', semilla(3));
  assert.equal(evaluarRespuesta(t, t.solucion), true);
  const mal = [...t.solucion];
  mal[0] = mal[0] === 1 ? 2 : 1;
  assert.equal(evaluarRespuesta(t, mal), false);
  assert.equal(evaluarRespuesta(t, t.inicial), false);
  assert.equal(evaluarRespuesta(t, [1, 2]), false);
  assert.deepEqual(conflictos(t.solucion), []);
  assert.ok(conflictos([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).length === 2);
  assert.match(pistaRonda(t, [1, 1, ...Array(14).fill(0)]), /se repite/);
  assert.match(pistaRonda(t, t.inicial), /Te faltan \d+ casilla/);
  assert.match(pistaRonda(t, mal.map((v, i) => (i === 0 ? v : t.solucion[i]))), /(se repite|algún número)/);
});

test('configuración y partida', () => {
  assert.equal(configDe({}).rondas, 3);
  assert.equal(configDe({ rondas: 5 }).rondas, 5);
  assert.deepEqual(problemasSudoku({}), []);
  assert.ok(problemasSudoku({ rondas: 99 })[0].includes('entre 3 y 15'));
  const p = generarPartida(configDe({ nivel: 'dificil' }), semilla(1));
  assert.equal(p.length, 3);
  assert.equal(new Set(p.map((t) => t.id)).size, 3);
});
