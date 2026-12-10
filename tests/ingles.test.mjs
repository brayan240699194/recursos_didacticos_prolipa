import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_PALABRAS, TEMAS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, palabrasPropias, problemasIngles } from '../src/dominio/juegos/inglesLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('temas: sin palabras ni dibujos repetidos', () => {
  const emojis = new Set();
  for (const [id, t] of Object.entries(TEMAS)) {
    assert.ok(t.palabras.length >= 8, id);
    assert.equal(new Set(t.palabras.map((p) => p[0])).size, t.palabras.length);
    assert.equal(new Set(t.palabras.map((p) => p[1])).size, t.palabras.length);
    for (const [en, es, emoji] of t.palabras) { assert.ok(en && es && emoji); assert.ok(!emojis.has(emoji), `emoji repetido ${emoji}`); emojis.add(emoji); }
  }
});

test('palabras del docente y problemas', () => {
  assert.deepEqual(palabrasPropias({ pares: [['dog', '🐶'], ['', '🐱'], ['cat', ''], ['Dog', '🐕'], ['bird', '🐶'], ['fish', '🐟']] }), [['dog', 'dog', '🐶'], ['fish', 'fish', '🐟']]);
  assert.deepEqual(problemasIngles({}), []);
  assert.ok(problemasIngles({ pares: [['dog', '🐶']] })[0].includes(`al menos ${MIN_PALABRAS}`));
  assert.ok(problemasIngles({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('imagen, palabra y español: la correcta es verdadera y las opciones no se repiten', () => {
  for (let s = 1; s <= 300; s++) for (const tema of ['todos', 'animales']) {
    const cfg = configDe({ tema });
    const i = generarRonda('imagen', cfg, semilla(s));
    assert.equal(i.opciones[i.correcta][0], i.en);
    assert.equal(new Set(i.opciones.map((o) => o[2])).size, i.opciones.length);
    assert.equal(i.opciones.length, 4);
    const p = generarRonda('palabra', cfg, semilla(s));
    assert.equal(p.opciones[p.correcta], p.en);
    assert.equal(new Set(p.opciones).size, 4);
    const e = generarRonda('espanol', cfg, semilla(s));
    assert.equal(e.opciones[e.correcta], e.es);
    assert.equal(evaluarRespuesta(e, e.correcta), true);
  }
  assert.equal(explicacionRonda({ emoji: '🐶', en: 'dog', es: 'perro' }), '🐶 dog = perro');
});

test('con palabras propias no hay traducción y solo salen esas', () => {
  const pares = [['dog', '🐶'], ['cat', '🐱'], ['fish', '🐟'], ['bird', '🐦']];
  const p = generarPartida(configDe({ pares, rondas: 9 }), semilla(1));
  assert.ok(p.every((r) => r.tipo !== 'espanol'), 'sin traducción, «significado» pasa a «palabra»');
  assert.ok(p.every((r) => pares.some((x) => x[0] === r.en)));
  assert.equal(explicacionRonda(p[0]), `${p[0].emoji} = ${p[0].en}`);
});
