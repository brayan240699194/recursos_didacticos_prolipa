import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BONUS_MAX,
  TIEMPO_CARTA,
  VIDAS,
  aplicarRespuesta,
  bonusRapidez,
  decisionArrastre,
  estadoInicial,
  letreroRacha,
  mensajeAnimo,
  multiplicador,
  puntosRespuesta,
} from '../src/dominio/juegos/deslizaLogica.js';

test('desliza: multiplicador por racha', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7, 8, 20].map(multiplicador), [1, 1, 1, 1.5, 1.5, 2, 2, 3, 3]);
});

test('desliza: bonus de rapidez nunca negativo y 0 al agotarse el anillo', () => {
  assert.equal(bonusRapidez(0), BONUS_MAX);
  assert.equal(bonusRapidez(TIEMPO_CARTA / 2), 25);
  assert.equal(bonusRapidez(TIEMPO_CARTA), 0);
  assert.equal(bonusRapidez(60), 0);
  assert.equal(bonusRapidez(-3), BONUS_MAX);
  assert.equal(bonusRapidez(NaN), 0);
});

test('desliza: puntos = (base + rapidez) × multiplicador', () => {
  assert.deepEqual(puntosRespuesta(0, 1), { base: 100, rapidez: 50, mult: 1, total: 150 });
  assert.equal(puntosRespuesta(10, 3).total, 150);
  assert.equal(puntosRespuesta(10, 8).total, 300);
});

test('desliza: letreros de racha', () => {
  assert.equal(letreroRacha(3), '¡EN RACHA!');
  assert.equal(letreroRacha(5), '¡IMPARABLE!');
  assert.equal(letreroRacha(8), '¡LEYENDA!');
  assert.equal(letreroRacha(4), null);
});

test('desliza: aciertos y errores actualizan vidas, racha y puntos', () => {
  let e = estadoInicial();
  ({ estado: e } = aplicarRespuesta(e, true, 0));
  ({ estado: e } = aplicarRespuesta(e, true, 0));
  assert.equal(e.racha, 2);
  assert.equal(e.aciertos, 2);
  assert.equal(e.puntos, 300);
  const r = aplicarRespuesta(e, false, 1);
  assert.equal(r.estado.racha, 0);
  assert.equal(r.estado.vidas, VIDAS - 1);
  assert.equal(r.estado.mejorRacha, 2);
  assert.equal(r.estado.respondidas, 3);
  assert.equal(r.evento.sinVidas, false);
});

test('desliza: escudo a los 5 seguidos (máx. 1) y protege la siguiente vida', () => {
  let e = estadoInicial();
  let ev;
  for (let k = 0; k < 5; k++) ({ estado: e, evento: ev } = aplicarRespuesta(e, true, 0));
  assert.equal(ev.escudoGanado, true);
  assert.equal(e.escudo, true);
  for (let k = 0; k < 5; k++) ({ estado: e, evento: ev } = aplicarRespuesta(e, true, 0));
  assert.equal(ev.escudoGanado, false); // ya tenía uno
  assert.equal(e.escudosGanados, 1);
  ({ estado: e, evento: ev } = aplicarRespuesta(e, false, 0));
  assert.equal(ev.escudoUsado, true);
  assert.equal(e.vidas, VIDAS);
  assert.equal(e.escudo, false);
  assert.equal(e.escudosUsados, 1);
  ({ estado: e } = aplicarRespuesta(e, false, 0));
  assert.equal(e.vidas, VIDAS - 1);
});

test('desliza: sin vidas termina', () => {
  let e = estadoInicial();
  let ev;
  for (let k = 0; k < VIDAS; k++) ({ estado: e, evento: ev } = aplicarRespuesta(e, false, 0));
  assert.equal(e.vidas, 0);
  assert.equal(ev.sinVidas, true);
});

test('desliza: decisión del arrastre', () => {
  assert.equal(decisionArrastre(100, 0, 90), true);
  assert.equal(decisionArrastre(-100, 0, 90), false);
  assert.equal(decisionArrastre(20, 0, 90), null);
  assert.equal(decisionArrastre(10, -1, 90), false);
});

test('desliza: mensajes siempre positivos', () => {
  for (let n = 0; n < 8; n++) {
    const m = mensajeAnimo(false, true, n);
    assert.match(m, /Era verdadero 💪$/);
    assert.doesNotMatch(m, /incorrect|mal|😢|☹/i);
  }
  assert.match(mensajeAnimo(true, false, 0), /Es falso/);
});
