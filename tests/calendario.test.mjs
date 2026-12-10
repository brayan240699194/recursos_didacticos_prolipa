import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIAS, DIAS_MES, FECHAS, MESES, MIN_FECHAS, configDe, evaluarRespuesta, fechasPropias, generarPartida, generarRonda, problemasCalendario } from '../src/dominio/juegos/calendarioLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('datos del calendario', () => {
  assert.equal(DIAS.length, 7);
  assert.equal(MESES.length, 12);
  assert.equal(DIAS_MES.reduce((a, b) => a + b, 0), 365);
  assert.equal(new Set(FECHAS.map((f) => f[1])).size, FECHAS.length);
  assert.ok(FECHAS.length >= MIN_FECHAS && FECHAS.every((f) => /^\d{1,2} de [a-z]+$/.test(f[1])));
});

test('fechas del docente y problemas', () => {
  assert.deepEqual(fechasPropias({ pares: [['A', '1 de enero'], ['', 'x'], ['B', ''], ['a', 'otra']] }), [['A', '1 de enero']]);
  assert.deepEqual(problemasCalendario({}), []);
  assert.ok(problemasCalendario({ pares: [['A', '1 de enero']] })[0].includes('al menos 4'));
  assert.ok(problemasCalendario({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('secuencia: la respuesta es el día o mes que corresponde', () => {
  for (let s = 1; s <= 400; s++) {
    const r = generarRonda('secuencia', configDe({}), semilla(s));
    const m = r.pregunta.match(/¿Qué (mes|día) viene (antes|después) de (\S+)\?/);
    assert.ok(m, r.pregunta);
    const lista = m[1] === 'mes' ? MESES : DIAS;
    const i = lista.indexOf(m[3]);
    assert.ok(i >= 0);
    const esperado = lista[(i + (m[2] === 'antes' ? lista.length - 1 : 1)) % lista.length];
    assert.equal(r.opciones[r.correcta].toLowerCase(), esperado);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.equal(evaluarRespuesta(r, r.correcta), true);
  }
});

test('días del mes: correcto y 4 opciones distintas', () => {
  for (let s = 1; s <= 300; s++) {
    const r = generarRonda('dias', configDe({}), semilla(s));
    const mes = r.pregunta.match(/tiene (\S+)\?/)[1];
    assert.equal(Number(r.opciones[r.correcta]), DIAS_MES[MESES.indexOf(mes)]);
    assert.equal(r.opciones.length, 4);
    assert.equal(new Set(r.opciones).size, 4);
  }
});

test('fechas: preparadas y del docente', () => {
  for (let s = 1; s <= 200; s++) {
    const r = generarRonda('fechas', configDe({}), semilla(s));
    const celeb = r.pregunta.slice('¿Cuándo es: '.length, -1);
    assert.equal(r.opciones[r.correcta], FECHAS.find((f) => f[0] === celeb)[1]);
  }
  const pares = [['Fiesta A', '3 de marzo'], ['Fiesta B', '4 de abril'], ['Fiesta C', '5 de junio'], ['Fiesta D', '6 de julio']];
  const p = generarPartida(configDe({ modo: 'fechas', pares, rondas: 6 }), semilla(2));
  assert.ok(p.every((r) => r.opciones.every((o) => pares.some((x) => x[1] === o))));
});

test('mixto alterna los tres modos', () => {
  assert.deepEqual(generarPartida(configDe({ rondas: 3 }), semilla(1)).map((r) => r.tipo), ['secuencia', 'dias', 'fechas']);
});
