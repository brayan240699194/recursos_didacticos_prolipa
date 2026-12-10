import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actualizarJugador, actualizarTablero, cerrarSalaPrueba, crearSalaPrueba, esSalaPrueba, jugarTablero, observarSalaPrueba, reiniciarSalaPrueba } from '../src/adaptadores/local/salasPrueba.js';

const nueva = (contenido) => crearSalaPrueba('raya', contenido, [{ nombre: 'Tú' }, { nombre: 'Compañero' }]);
const ultima = (codigo) => {
  let v;
  observarSalaPrueba(codigo, (s) => (v = s))();
  return v;
};

test('la sala de práctica empieza jugando y se reconoce por su código', () => {
  const c = nueva({ preguntas: [{ pregunta: 'a' }], tab: { x: 1 }, turno: 'j1' });
  assert.equal(esSalaPrueba(c), true);
  assert.equal(esSalaPrueba('ABCDE'), false);
  const s = ultima(c);
  assert.equal(s.estado, 'jugando');
  assert.equal(s.j1.nombre, 'Tú');
  assert.equal(s.j2.nombre, 'Compañero');
  assert.deepEqual(s.tabla, { x: 1 });
  assert.equal(s.preguntas.length, 1);
});

test('los oyentes reciben cada cambio de jugador, tablero y turno', async () => {
  const c = nueva({ tab: { n: 0 } });
  const vistos = [];
  const parar = observarSalaPrueba(c, (s) => vistos.push(s));
  await actualizarJugador(c, 'j1', { ronda: 2, aciertos: 1 });
  await actualizarTablero(c, { n: 5 }, 'j2');
  parar();
  await actualizarJugador(c, 'j1', { ronda: 3 }); // ya no escucha
  assert.equal(vistos.length, 3);
  assert.equal(vistos[1].j1.aciertos, 1);
  assert.deepEqual(vistos[2].tabla, { n: 5 });
  assert.equal(vistos[2].turno, 'j2');
});

test('jugarTablero solo aplica el cambio si devuelve una tabla', async () => {
  const c = nueva({ tab: { n: 0 } });
  assert.equal(await jugarTablero(c, () => null), false);
  assert.equal(await jugarTablero(c, (t) => ({ ...t, n: t.n + 1 })), true);
  assert.deepEqual(ultima(c).tabla, { n: 1 });
  const sinTablero = nueva({});
  assert.equal(await jugarTablero(sinTablero, (t) => t), false);
});

test('los datos de la sala se copian: modificar lo recibido no la altera', async () => {
  const c = nueva({ tab: { lista: [1] } });
  const s = ultima(c);
  s.tabla.lista.push(2);
  assert.deepEqual(ultima(c).tabla, { lista: [1] });
});

test('reiniciar deja marcadores en cero, cambia la partida y alterna el turno', async () => {
  const c = nueva({ tab: { n: 1 } });
  await actualizarJugador(c, 'j1', { ronda: 4, aciertos: 3, ms: 900, pts: 20 });
  reiniciarSalaPrueba(c, { tab: { n: 0 }, preguntas: [{ pregunta: 'b' }] });
  const s = ultima(c);
  assert.equal(s.rev, 1);
  assert.equal(s.turno, 'j2');
  assert.deepEqual([s.j1.ronda, s.j1.aciertos, s.j1.ms, s.j1.pts], [0, 0, 0, undefined]);
  assert.deepEqual(s.tabla, { n: 0 });
});

test('una sala cerrada ya no existe', () => {
  const c = nueva({});
  cerrarSalaPrueba(c);
  assert.equal(ultima(c), null);
});
