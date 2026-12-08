import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, tokenizar, evaluarPronunciacion, similitud } from '../src/dominio/comun/texto.js';
import {
  actualizarRacha, rachaVigente, nivelDesdeXp, calcularRecompensa, evaluarInsignias, progresoInicial, sumarXp,
} from '../src/dominio/progreso/gamificacion.js';

// ---------- Evaluación de pronunciación ----------
test('normaliza tildes, signos y mayúsculas', () => {
  assert.equal(normalizar('¡Hola, Niño! ¿Qué tal?'), 'hola nino que tal');
  assert.equal(normalizar("Don't stop"), 'dont stop');
});

test('convierte cifras en palabras según idioma', () => {
  assert.deepEqual(tokenizar('I wake up at 7', 'en-US'), ['i', 'wake', 'up', 'at', 'seven']);
  assert.deepEqual(tokenizar('Tengo 3 gatos', 'es-EC'), ['tengo', 'tres', 'gatos']);
});

test('frase perfecta = 100 %', () => {
  const r = evaluarPronunciacion('The robot waters the plants', 'the robot waters the plants', 'en-US');
  assert.equal(r.puntaje, 1);
  assert.ok(r.palabras.every((p) => p.estado === 'ok'));
});

test('palabra omitida se marca como falta', () => {
  const r = evaluarPronunciacion('Turn on the light', 'turn the light', 'en-US');
  assert.equal(r.palabras[1].estado, 'falta');
  assert.equal(r.puntaje, 0.75);
});

test('pronunciación aproximada se marca como "casi"', () => {
  const r = evaluarPronunciacion('I like dogs', 'i like docks', 'en-US');
  assert.ok(['casi', 'ok'].includes(r.palabras[2].estado));
  assert.ok(r.puntaje > 0.8);
});

test('palabras extra no penalizan', () => {
  const r = evaluarPronunciacion('Hello', 'um hello hello', 'en-US');
  assert.equal(r.puntaje, 1);
});

test('similitud', () => {
  assert.equal(similitud('casa', 'casa'), 1);
  assert.equal(similitud('casa', ''), 0);
});

// ---------- Gamificación ----------
test('racha: días consecutivos, mismo día y ruptura', () => {
  let r = actualizarRacha({}, '2026-11-01');
  assert.equal(r.actual, 1);
  r = actualizarRacha(r, '2026-11-01');
  assert.equal(r.actual, 1);
  r = actualizarRacha(r, '2026-11-02');
  assert.equal(r.actual, 2);
  r = actualizarRacha(r, '2026-11-05');
  assert.equal(r.actual, 1);
  assert.equal(r.mejor, 2);
  assert.equal(rachaVigente({ actual: 4, ultimoDia: '2026-11-01' }, '2026-11-02'), 4);
  assert.equal(rachaVigente({ actual: 4, ultimoDia: '2026-11-01' }, '2026-11-03'), 0);
});

test('racha a través de fin de mes', () => {
  assert.equal(actualizarRacha({ actual: 3, mejor: 3, ultimoDia: '2026-11-30' }, '2026-12-01').actual, 4);
});

test('niveles por XP', () => {
  assert.equal(nivelDesdeXp(0).nivel, 1);
  assert.equal(nivelDesdeXp(99).nivel, 1);
  assert.equal(nivelDesdeXp(100).nivel, 2);
  assert.equal(nivelDesdeXp(300).nivel, 3);
});

test('recompensas: primera vez vs repetición', () => {
  const l = { xp: 20, monedas: 6 };
  assert.deepEqual(calcularRecompensa(l, null, 2), { xp: 20, monedas: 6 });
  assert.deepEqual(calcularRecompensa(l, null, 3), { xp: 25, monedas: 6 });
  assert.deepEqual(calcularRecompensa(l, { estrellas: 2 }, 3), { xp: 10, monedas: 2 });
  assert.deepEqual(calcularRecompensa(l, { estrellas: 3 }, 3), { xp: 10, monedas: 0 });
});

test('insignias', () => {
  const catalogo = [
    { id: 'a', criterio: { tipo: 'lecciones', valor: 1 } },
    { id: 'b', criterio: { tipo: 'modulo', modulo: 'robotica', valor: 1 } },
    { id: 'c', criterio: { tipo: 'xp', valor: 1000 } },
  ];
  const p = { ...progresoInicial(), xp: 50, lecciones: { x: { estrellas: 3 } } };
  assert.deepEqual(evaluarInsignias(catalogo, p, new Map([['x', 'robotica']])), ['a', 'b']);
  assert.deepEqual(evaluarInsignias(catalogo, { ...p, insignias: { a: 'hoy' } }, new Map()), []);
});

test('sumarXp actualiza meta diaria y racha', () => {
  let p = progresoInicial();
  p = sumarXp(p, 10, '2026-11-27');
  p = sumarXp(p, 15, '2026-11-27');
  assert.equal(p.xp, 25);
  assert.equal(p.xpHoy.xp, 25);
  assert.equal(p.racha.actual, 1);
  p = sumarXp(p, 5, '2026-11-28');
  assert.equal(p.xpHoy.xp, 5);
  assert.equal(p.racha.actual, 2);
});
