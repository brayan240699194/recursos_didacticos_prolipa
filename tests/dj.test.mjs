import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  caratula,
  imanSoltar,
  midiAFrecuencia,
  normalizarRondas,
  pasoPista,
  pistaRonda,
  separarEmoji,
  teclaAOpcion,
  zonaSoltar,
} from '../src/dominio/juegos/djLogica.js';

test('separarEmoji: emoji inicial simple, con variante, ZWJ y sin emoji', () => {
  assert.deepEqual(separarEmoji('🔋 Batería'), { emoji: '🔋', texto: 'Batería' });
  assert.deepEqual(separarEmoji('❤️ Corazón'), { emoji: '❤️', texto: 'Corazón' });
  assert.equal(separarEmoji('👩‍🚀 Astronauta').emoji, '👩‍🚀');
  assert.equal(separarEmoji('🇪🇨 Ecuador').emoji, '🇪🇨');
  assert.deepEqual(separarEmoji('Teclado'), { emoji: null, texto: 'Teclado' });
  assert.deepEqual(separarEmoji('3 gatos'), { emoji: null, texto: '3 gatos' });
  assert.equal(separarEmoji('🎵').texto, '🎵'); // solo emoji: no queda vacío
});

test('normalizarRondas: alias preguntas, recorte a 4 y correcta fuera de rango', () => {
  const r = normalizarRondas({
    preguntas: [
      { pregunta: 'a', opciones: ['1', '2', '3', '4', '5'], correcta: 2 },
      { pregunta: 'b', opciones: ['x'], correcta: 0 },
      { pregunta: 'c', opciones: ['x', 'y'], correcta: 7 },
    ],
  });
  assert.equal(r.length, 2);
  assert.equal(r[0].opciones.length, 4);
  assert.equal(r[1].correcta, 0);
  assert.deepEqual(normalizarRondas({}), []);
});

test('teclaAOpcion: 1-4 y A-D según la cantidad de opciones', () => {
  assert.equal(teclaAOpcion('1', 4), 0);
  assert.equal(teclaAOpcion('d', 4), 3);
  assert.equal(teclaAOpcion('C', 3), 2);
  assert.equal(teclaAOpcion('4', 3), -1);
  assert.equal(teclaAOpcion('Enter', 4), -1);
  assert.equal(teclaAOpcion('e', 4), -1);
});

test('zonaSoltar: dentro, cerca y lejos', () => {
  const rect = { left: 100, top: 100, right: 200, bottom: 200 };
  assert.equal(zonaSoltar(150, 150, rect), 'dentro');
  assert.equal(zonaSoltar(90, 150, rect), 'dentro'); // margen de 48 px
  assert.equal(zonaSoltar(150, 260, rect), 'cerca');
  assert.equal(zonaSoltar(500, 500, rect), 'lejos');
  assert.equal(zonaSoltar(0, 0, null), 'lejos');
  assert.equal(zonaSoltar(55, 150, rect), 'dentro'); // el margen ampliado facilita soltar
});

test('imán: atrae hacia el centro del vinilo solo cuando está cerca', () => {
  const rect = { left: 100, top: 100, right: 200, bottom: 200 };
  assert.deepEqual(imanSoltar(600, 600, rect), { dx: 0, dy: 0 });
  assert.deepEqual(imanSoltar(150, 150, null), { dx: 0, dy: 0 });
  const cerca = imanSoltar(100, 260, rect); // 60 px debajo del borde
  assert.ok(cerca.dx > 0 && cerca.dy < 0, 'tira hacia el centro');
  const dentro = imanSoltar(110, 190, rect);
  assert.ok(Math.hypot(dentro.dx, dentro.dy) < Math.hypot(150 - 110, 150 - 190), 'nunca pasa del centro');
  const mas = imanSoltar(100, 205, rect);
  const menos = imanSoltar(100, 290, rect);
  assert.ok(Math.abs(mas.dy) / 55 > Math.abs(menos.dy) / 140, 'más fuerte cuanto más cerca');
});

test('pista: cada ronda cambia y el patrón es coherente', () => {
  const a = pistaRonda(0);
  const b = pistaRonda(1);
  assert.notDeepEqual(a.acordes, b.acordes);
  assert.equal(a.acordes.length, 4);
  assert.ok(a.bpm >= 88 && a.bpm <= 112);
  const p0 = pasoPista(0, a);
  assert.ok(p0.bombo && p0.acorde && p0.bajo);
  assert.equal(pasoPista(4, a).palmada, true);
  assert.equal(pasoPista(16, a).acorde, a.acordes[1]);
  assert.equal(Math.round(midiAFrecuencia(69)), 440);
});

test('carátulas distintas dentro de la misma ronda', () => {
  for (let r = 0; r < 10; r++) {
    const cs = [0, 1, 2, 3].map((k) => caratula(r, k));
    assert.equal(new Set(cs.map((c) => c.colores.join())).size, 4);
    assert.equal(new Set(cs.map((c) => c.motivo)).size, 4);
  }
});
