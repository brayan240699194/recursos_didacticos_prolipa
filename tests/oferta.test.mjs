import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAJA_MISTERIOSA, formatoReloj, media, planStock, puntosOferta, rondasDe, separarEmoji, stockEn, teclaAOpcion } from '../src/features/games/ofertaLogica.js';

test('rondasDe acepta el alias preguntas y descarta rondas mal formadas', () => {
  const ok = { pregunta: '¿2+2?', opciones: ['3', '4'], correcta: 1 };
  assert.equal(rondasDe({ rondas: [ok] }).length, 1);
  assert.equal(rondasDe({ preguntas: [ok, { pregunta: 'x', opciones: ['a'], correcta: 0 }, { pregunta: 'y', opciones: ['a', 'b'], correcta: 5 }] }).length, 1);
  assert.equal(rondasDe({ rondas: [{ pregunta: 'z', opciones: ['a', 'b', 'c', 'd', 'e'], correcta: 0 }] }).length, 0);
  assert.deepEqual(rondasDe({}), []);
});

test('separarEmoji usa el emoji inicial como imagen o una caja misteriosa', () => {
  assert.deepEqual(separarEmoji('🔋 Batería'), { emoji: '🔋', nombre: 'Batería', misterio: false });
  assert.deepEqual(separarEmoji('❤️ Corazón'), { emoji: '❤️', nombre: 'Corazón', misterio: false });
  assert.equal(separarEmoji('👩‍🚀 Astronauta').emoji, '👩‍🚀');
  assert.equal(separarEmoji('👍🏽 Bien').nombre, 'Bien');
  assert.deepEqual(separarEmoji('Gato'), { emoji: CAJA_MISTERIOSA, nombre: 'Gato', misterio: true });
  assert.equal(separarEmoji('12 manzanas').misterio, true, 'un número no es emoji');
  assert.equal(separarEmoji('🍎').nombre, '🍎', 'si solo hay emoji, se usa como nombre');
});

test('la correcta nunca se agota y como mucho un distractor se agota', () => {
  for (const n of [2, 3, 4]) {
    for (let k = 0; k < 200; k++) {
      const correcta = k % n;
      const plan = planStock(n, correcta);
      assert.equal(plan.length, n);
      for (let t = 0; t <= 1.0001; t += 0.01) assert.ok(stockEn(plan[correcta], t) >= 1, 'la correcta tiene stock hasta el final');
      const agotados = plan.filter((p) => stockEn(p, 1) === 0);
      assert.ok(agotados.length <= (n >= 3 ? 1 : 0));
      assert.notEqual(stockEn(plan[correcta], 1), 0);
    }
  }
});

test('el stock baja sin subir nunca y cada producto empieza con varias unidades', () => {
  for (let k = 0; k < 100; k++) {
    for (const item of planStock(4, k % 4)) {
      assert.ok(stockEn(item, 0) >= 9);
      let previo = Infinity;
      for (let t = 0; t <= 1.0001; t += 0.02) {
        const s = stockEn(item, t);
        assert.ok(s <= previo);
        previo = s;
      }
    }
  }
});

test('puntos: base, rapidez y racha', () => {
  assert.deepEqual(puntosOferta({ fraccion: 1, racha: 1 }), { base: 100, rapidez: 50, racha: 0, total: 150 });
  assert.equal(puntosOferta({ fraccion: 0, racha: 3 }).total, 140);
  assert.equal(puntosOferta({ fraccion: 0.5, racha: 99, primerIntento: false }).total, 50 + 25 + 100);
});

test('teclas, reloj y media', () => {
  assert.equal(teclaAOpcion('1', 3), 0);
  assert.equal(teclaAOpcion('C', 3), 2);
  assert.equal(teclaAOpcion('d', 3), -1);
  assert.equal(teclaAOpcion('Enter'), -1);
  assert.equal(formatoReloj(12), '0:12');
  assert.equal(formatoReloj(3.2), '0:04');
  assert.equal(media([2, 3]), 2.5);
  assert.equal(media([]), 0);
});
