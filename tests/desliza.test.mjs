import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VIDAS, aplicarRespuesta, decisionArrastre, estadoInicial, mensajeAnimo, umbralArrastre } from '../src/dominio/juegos/deslizaLogica.js';

test('desliza: aciertos y errores actualizan aciertos, fallos y vidas', () => {
  let e = estadoInicial();
  ({ estado: e } = aplicarRespuesta(e, true));
  ({ estado: e } = aplicarRespuesta(e, true));
  assert.equal(e.aciertos, 2);
  assert.equal(e.vidas, VIDAS);
  const r = aplicarRespuesta(e, false);
  assert.equal(r.estado.aciertos, 2);
  assert.equal(r.estado.fallos, 1);
  assert.equal(r.estado.vidas, VIDAS - 1);
  assert.equal(r.estado.respondidas, 3);
  assert.equal(r.evento.sinVidas, false);
});

test('desliza: sin vidas termina', () => {
  let e = estadoInicial();
  let ev;
  for (let k = 0; k < VIDAS; k++) ({ estado: e, evento: ev } = aplicarRespuesta(e, false));
  assert.equal(e.vidas, 0);
  assert.equal(ev.sinVidas, true);
});

test('desliza: las vidas nunca bajan de 0 y el estado original no cambia', () => {
  const e0 = estadoInicial(1);
  const { estado } = aplicarRespuesta(aplicarRespuesta(e0, false).estado, false);
  assert.equal(estado.vidas, 0);
  assert.equal(e0.vidas, 1);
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
    assert.equal(m.resto, 'Era verdadero');
    assert.doesNotMatch(m.frase, /incorrect|mal|😢|☹/i);
  }
  assert.equal(mensajeAnimo(true, false, 0).resto, 'Es falso');
});

test('desliza: el ánimo llega al tercer acierto seguido y se reinicia al fallar', () => {
  let e = estadoInicial();
  const frases = [];
  for (const ok of [true, true, true, true, false, true, true, true]) {
    ({ estado: e } = aplicarRespuesta(e, ok));
    frases.push(mensajeAnimo(ok, true, 0, e.seguidas).frase);
  }
  assert.equal(frases[0], '¡Correcto!');
  assert.equal(frases[2], '¡Bien!');
  assert.equal(frases[3], '¡Correcto!');
  assert.doesNotMatch(frases[4], /Bien|Excelente/);
  assert.equal(frases[7], '¡Bien!');
  assert.equal(e.seguidas, 3);
});

test('desliza: el umbral de arrastre es menor en pantallas pequeñas', () => {
  assert.equal(umbralArrastre(360), 58);
  assert.equal(umbralArrastre(390), 62);
  assert.equal(umbralArrastre(1200), 90);
  assert.equal(umbralArrastre(200), 48);
  assert.equal(umbralArrastre(undefined), 90);
});
