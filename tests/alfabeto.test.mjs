import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANCO, COMUNES, LETRAS_BANCO, NIVELES, VOCALES, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, letrasPropias, problemasAlfabeto } from '../src/dominio/juegos/alfabetoLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const inicial = (n) => n[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

test('banco: todo nombre empieza con su letra y no hay dibujos repetidos', () => {
  const vistos = new Set();
  for (const [l, lista] of Object.entries(BANCO)) {
    assert.ok(lista.length >= 1);
    for (const [emoji, nombre] of lista) {
      assert.equal(inicial(nombre), l, `${nombre} debería empezar con ${l}`);
      assert.ok(!vistos.has(emoji), `emoji repetido ${emoji}`);
      vistos.add(emoji);
    }
  }
  assert.ok(VOCALES.every((v) => BANCO[v].length >= 3));
  assert.ok(COMUNES.every((l) => BANCO[l]));
  assert.ok(LETRAS_BANCO.length >= 24);
});

test('configDe: letras por nivel y letras propias', () => {
  assert.deepEqual(configDe({}).letras, VOCALES);
  assert.deepEqual(configDe({ nivel: 'comunes' }).letras, COMUNES);
  assert.equal(configDe({ nivel: 'todas' }).letras.length, LETRAS_BANCO.length);
  assert.deepEqual(letrasPropias({ letras: ['m', 'M', 'p', 'x', ''] }), ['M', 'P'], 'sin repetidas ni letras sin dibujo');
  assert.deepEqual(configDe({ letras: ['m', 'p', 's', 'l'] }).letras, ['M', 'P', 'S', 'L']);
  assert.deepEqual(configDe({ letras: ['m', 'p'] }).letras, VOCALES, 'con menos de 4 letras usa el nivel');
  assert.deepEqual(problemasAlfabeto({}), []);
  assert.ok(problemasAlfabeto({ letras: ['m', 'p'] })[0].includes('al menos 4'));
  assert.ok(problemasAlfabeto({ letras: ['m', 'p', 's', 'l', 'x'] })[0].includes('«x»'));
  assert.ok(problemasAlfabeto({ rondas: 99 })[0].includes('entre 3 y 15'));
  assert.ok(Object.keys(NIVELES).length === 3);
});

test('inicial: la letra correcta es la inicial del dibujo', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('inicial', configDe({ nivel }), semilla(s));
    assert.equal(inicial(r.nombre), r.letra);
    assert.equal(r.opciones[r.correcta], r.letra);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.equal(r.opciones.length, 4);
    assert.equal(evaluarRespuesta(r, r.correcta), true);
  }
});

test('imagen: solo UN dibujo empieza con la letra pedida', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('imagen', configDe({ nivel }), semilla(s));
    assert.equal(r.opciones.length, 4);
    assert.equal(r.opciones.filter(([, n]) => inicial(n) === r.letra).length, 1, `${r.letra}: ${r.opciones.map((o) => o[1])}`);
    assert.equal(inicial(r.opciones[r.correcta][1]), r.letra);
  }
});

test('partida alterna y explica', () => {
  assert.deepEqual(generarPartida(configDe({ rondas: 4 }), semilla(1)).map((r) => r.tipo), ['inicial', 'imagen', 'inicial', 'imagen']);
  assert.equal(explicacionRonda({ nombre: 'gato', letra: 'G' }), 'Gato empieza con la letra G (Gg).');
});
