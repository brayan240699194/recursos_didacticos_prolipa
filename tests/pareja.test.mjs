import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { META_CUERDA, cerrarCartas, crearRaya, crearTablero, elegirCelda, finCuerda, finRaya, ganadorRaya, memoriaTerminada, paresParaMemoria, posicionCuerda, puntosMemoria, recolectarPares, responderRaya, voltear, codigoValido, elegirPreguntas, preguntasParaDuelo, generarCodigo, normalizarCodigo, nuevoJugador, recolectarPreguntas, resultado, termino, textoTiempo } from '../src/features/pareja/parejaLogica.js';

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
  assert.ok(pool.every((p) => !/^[¿¡]?\p{Ll}/u.test(p.pregunta)), 'empiezan con mayúscula');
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

test('tira y afloja: la cuerda sale de los aciertos y gana quien llega a la meta', () => {
  const j = (aciertos, ronda = aciertos) => ({ aciertos, ronda, ms: 0 });
  assert.equal(posicionCuerda(j(3), j(1)), 2);
  assert.equal(finCuerda(j(3), j(1), 30), null);
  assert.equal(finCuerda(j(META_CUERDA + 1), j(1), 30), 'j1');
  assert.equal(finCuerda(j(0), j(META_CUERDA), 30), 'j2');
  assert.equal(finCuerda(j(4, 30), j(4, 30), 30), 'empate');
  assert.equal(finCuerda(j(6, 30), j(3, 30), 30), 'j1');
});

test('memoria: parejas para todos los grados y turno con aciertos/fallos', () => {
  assert.ok(recolectarPares(data, 'g1').length >= 6);
  for (const g of data.grados) {
    const pares = paresParaMemoria(data, g.id, 6, semilla(2));
    assert.equal(pares.length, 6, g.id);
    assert.equal(new Set(pares.flat().map((x) => x.toLowerCase())).size, 12, g.id);
  }
  const tab = crearTablero([['A', 'a'], ['B', 'b']], semilla(4));
  assert.equal(tab.cartas.length, 4);
  const iA = tab.cartas.findIndex((c) => c.t === 'A');
  const ia = tab.cartas.findIndex((c) => c.t === 'a');
  const iB = tab.cartas.findIndex((c) => c.t === 'B');
  const ib = tab.cartas.findIndex((c) => c.t === 'b');
  let r = voltear(tab, iA, 'j1');
  assert.equal(r.fase, 'una');
  assert.equal(voltear(r.tab, iA, 'j1').fase, 'invalida');
  r = voltear(r.tab, iB, 'j1');
  assert.equal(r.fase, 'fallo');
  assert.equal(voltear(r.tab, ib, 'j1').fase, 'invalida', 'con dos abiertas no se voltea otra');
  let t = cerrarCartas(r.tab);
  t = voltear(voltear(t, iA, 'j2').tab, ia, 'j2').tab;
  assert.deepEqual(puntosMemoria(t), { j1: 0, j2: 1 });
  assert.equal(memoriaTerminada(t), false);
  t = voltear(voltear(t, iB, 'j1').tab, ib, 'j1').tab;
  assert.ok(memoriaTerminada(t));
  assert.deepEqual(puntosMemoria(t), { j1: 1, j2: 1 });
});

test('tres en raya: casilla solo si acierta, línea gana, tablero lleno empata', () => {
  let t = crearRaya();
  t = elegirCelda(t, 4);
  assert.equal(t.pend, 4);
  assert.equal(elegirCelda(t, 0), null, 'no se elige otra mientras hay una pendiente');
  t = responderRaya(t, 'j1', false);
  assert.equal(t.celdas[4], null);
  assert.equal(t.q, 1);
  for (const i of [0, 1, 2]) t = responderRaya(elegirCelda(t, i), 'j2', true);
  assert.deepEqual(ganadorRaya(t.celdas), { rol: 'j2', linea: [0, 1, 2] });
  assert.equal(finRaya(t), 'j2');
  assert.equal(finRaya({ celdas: ['j1', 'j2', 'j1', 'j1', 'j2', 'j2', 'j2', 'j1', 'j1'] }), 'empate');
  assert.equal(finRaya(crearRaya()), null);
});
