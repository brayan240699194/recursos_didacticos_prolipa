import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activarModoEvaluacion, enModoEvaluacion, esTextoDeRacha, opcionesEvaluacion, quitarRacha, reglasSinRacha, revelarCorrecta } from '../src/dominio/comun/modoEvaluacion.js';

test('el modo evaluación se enciende y se apaga', () => {
  assert.equal(enModoEvaluacion(), false);
  activarModoEvaluacion(true);
  assert.equal(enModoEvaluacion(), true);
  activarModoEvaluacion(false);
  assert.equal(enModoEvaluacion(), false);
});

test('las opciones de la evaluación tienen valores por defecto y se pueden cambiar', () => {
  activarModoEvaluacion(true);
  assert.deepEqual(opcionesEvaluacion(), { mostrarNota: true, vistaPrevia: false });
  activarModoEvaluacion(true, { mostrarNota: false, vistaPrevia: true });
  assert.deepEqual(opcionesEvaluacion(), { mostrarNota: false, vistaPrevia: true });
  activarModoEvaluacion(false);
});

test('quitarRacha limpia los avisos y mensajes finales', () => {
  assert.equal(quitarRacha('¡Correcto! · racha de 3'), '¡Correcto!');
  assert.equal(quitarRacha('¡Correcto! · racha ×2'), '¡Correcto!');
  assert.equal(quitarRacha('¡Correcto! · 4 seguidos'), '¡Correcto!');
  assert.equal(quitarRacha('¡PUM! · ¡5 seguidos!'), '¡PUM!');
  assert.equal(quitarRacha('¡Muy bien! Mejor racha: 3 seguidas.'), '¡Muy bien!');
  assert.equal(quitarRacha('¡Lo lograste! Mejor racha: 4.'), '¡Lo lograste!');
  assert.equal(quitarRacha('¡Llegaste a la meta! Mejor racha: 2 portales seguidos.'), '¡Llegaste a la meta!');
  assert.equal(quitarRacha('¡Tema completo! Mejor combo: ×3.'), '¡Tema completo!');
  assert.equal(quitarRacha('Combo ×2. ¡Bien!'), '¡Bien!');
  assert.equal(quitarRacha('¡Fiesta completa! Racha máxima: 5.'), '¡Fiesta completa!');
});

test('quitarRacha no toca textos normales ni valores que no son texto', () => {
  assert.equal(quitarRacha('¡Correcto!'), '¡Correcto!');
  assert.equal(quitarRacha('Puedes decir varias seguidas'), 'Puedes decir varias seguidas');
  assert.equal(quitarRacha(undefined), undefined);
  assert.equal(quitarRacha(null), null);
});

test('reglasSinRacha quita las reglas de racha y combo', () => {
  const r = reglasSinRacha(['Toca la respuesta', 'Racha = más puntos', 'Sube el combo', 'Tienes 3 vidas']);
  assert.deepEqual(r, ['Toca la respuesta', 'Tienes 3 vidas']);
  assert.equal(reglasSinRacha(undefined), undefined);
});

import { textoDeEvaluacion } from '../src/dominio/comun/modoEvaluacion.js';

test('textoDeEvaluacion cambia juego/jugar por evaluación', () => {
  assert.equal(textoDeEvaluacion('Jugar'), 'Empezar');
  assert.equal(textoDeEvaluacion('Listo para jugar'), 'Listo para empezar');
  assert.equal(textoDeEvaluacion('Jugar de nuevo'), 'Intentar de nuevo');
  assert.equal(textoDeEvaluacion('Juego en pausa.'), 'Evaluación en pausa.');
  assert.equal(textoDeEvaluacion('Terminar partida'), 'Terminar evaluación');
  assert.equal(textoDeEvaluacion('Puedes jugar tocando la pantalla.'), 'Puedes responder tocando la pantalla.');
  assert.equal(textoDeEvaluacion('Pesca la respuesta'), 'Pesca la respuesta');
  assert.equal(textoDeEvaluacion('Un juegote'), 'Un juegote');
  assert.equal(textoDeEvaluacion(undefined), undefined);
});

test('esTextoDeRacha reconoce los chips de racha, combo y escudo que están solos', () => {
  for (const t of ['🔥 ×1.5', '🔥 ×3', '×2', '🔥', '¡3 seguidas!', '5 seguidos', 'Racha de 4', 'Racha', '🛡️ Escudo con 5 seguidas', '¡ESCUDO!', '🛡️ ¡ESCUDO!', '🛡️ ¡Tu escudo te protegió!']) {
    assert.equal(esTextoDeRacha(t), true, t);
  }
});

test('esTextoDeRacha no toca textos normales', () => {
  for (const t of ['¡Muy bien! Es verdadero 🎉', '3 / 4', 'Verdadero', 'Falso', 'La racha de un tren', '4 tarjetas', '3 vidas', '', null, undefined]) {
    assert.equal(esTextoDeRacha(t), false, String(t));
  }
});

test('quitarRacha también quita el fuego y el escudo de los mensajes', () => {
  assert.equal(quitarRacha('¡Mejor racha: 3! 🔥'), '');
  assert.equal(quitarRacha('¡Muy bien! 🔥'), '¡Muy bien!');
  assert.equal(quitarRacha('Correcto. 🛡️ ¡Tu escudo te protegió!'), 'Correcto.');
});

test('reglasSinRacha quita también las reglas de seguidas y escudo', () => {
  assert.deepEqual(reglasSinRacha(['4 tarjetas', '3 vidas', '🛡️ Escudo con 5 seguidas', 'Racha = más puntos']), ['4 tarjetas', '3 vidas']);
});

test('revelarCorrecta: solo fuera de evaluación', () => {
  activarModoEvaluacion(false);
  assert.equal(revelarCorrecta(), true);
  activarModoEvaluacion(true);
  assert.equal(revelarCorrecta(), false);
  activarModoEvaluacion(false);
});
