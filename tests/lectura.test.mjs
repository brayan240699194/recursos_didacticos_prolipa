import test from 'node:test';
import assert from 'node:assert/strict';
import { alinear, dividirOraciones, lineaDeTiempo, palabraEnTiempo, palabrasVisibles, tokenizar, iniciosDePalabras, palabraEnCaracter } from '../src/dominio/comun/texto.js';

const texto = 'Mi escuela es grande. Tengo muchos amigos. Juego y aprendo todos los días.';
const vis = palabrasVisibles(texto);

test('divide en oraciones sin perder palabras', () => {
  const o = dividirOraciones(vis);
  assert.deepEqual(o, [{ desde: 0, hasta: 3 }, { desde: 4, hasta: 6 }, { desde: 7, hasta: 12 }]);
  assert.deepEqual(dividirOraciones(vis, 5), [{ desde: 5, hasta: 6 }, { desde: 7, hasta: 12 }]);
});

test('línea de tiempo es creciente y cubre toda la duración', () => {
  const { inicios, total } = lineaDeTiempo(vis, 2);
  assert.equal(inicios.length, vis.length);
  for (let i = 1; i < inicios.length; i++) assert.ok(inicios[i] > inicios[i - 1]);
  assert.ok(Math.abs(total - vis.length / 2) < 1e-9);
  assert.equal(palabraEnTiempo(inicios, 0), 0);
  assert.equal(palabraEnTiempo(inicios, total + 5), vis.length - 1);
});

test('boundary: la palabra se ubica por carácter', () => {
  const ini = iniciosDePalabras(vis);
  assert.equal(palabraEnCaracter(ini, 0), 0);
  assert.equal(palabraEnCaracter(ini, 3), 1);
});

test('lectura completa y correcta = 100 %', () => {
  const esp = vis.map((p) => tokenizar(p).join(''));
  const r = alinear(esp, tokenizar(texto));
  assert.equal(r.puntaje, 1);
  assert.equal(r.ultimaLeida, vis.length - 1);
});

test('lectura parcial marca hasta donde llegó el niño', () => {
  const esp = vis.map((p) => tokenizar(p).join(''));
  const r = alinear(esp, tokenizar('mi escuela es grande tengo'));
  assert.equal(r.ultimaLeida, 4);
  assert.ok(r.puntaje > 0.3 && r.puntaje < 0.5);
});

test('tolera una palabra mal dicha y palabras de más', () => {
  const esp = vis.map((p) => tokenizar(p).join(''));
  const r = alinear(esp, tokenizar('mi eh escuela es grandes tengo muchos amigos'));
  assert.equal(r.palabras[3].estado, 'ok'); // grande ~ grandes
  assert.ok(r.ultimaLeida >= 6);
});
