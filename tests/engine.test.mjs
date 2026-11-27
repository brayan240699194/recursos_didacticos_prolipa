import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parsearNivel, estadoInicial, aplicar, ejecutar, aplanar, contarBloques, calcularEstrellas, desdeCompacto,
} from '../src/features/robotics/engine.js';

const nivel = parsearNivel({ mapa: ['..*', '.#.', '..*'], inicio: { x: 0, y: 0, dir: 'E' }, optimo: 7 });

test('parsea luces y dimensiones', () => {
  assert.equal(nivel.ancho, 3);
  assert.equal(nivel.alto, 3);
  assert.deepEqual(nivel.luces, [{ x: 2, y: 0 }, { x: 2, y: 2 }]);
});

test('avanzar contra un vacío produce choque y no mueve', () => {
  const s = { ...estadoInicial(nivel), x: 0, y: 1, dir: 'E' };
  const r = aplicar(nivel, s, 'avanzar');
  assert.equal(r.evento, 'choque');
  assert.equal(r.estado.x, 0);
});

test('salir del mapa produce choque', () => {
  const r = aplicar(nivel, { ...estadoInicial(nivel), dir: 'N' }, 'avanzar');
  assert.equal(r.evento, 'choque');
});

test('giros con ángulo acumulado (animación sin saltos)', () => {
  let s = estadoInicial(nivel);
  for (let i = 0; i < 4; i++) s = aplicar(nivel, s, 'derecha').estado;
  assert.equal(s.dir, 'E');
  assert.equal(s.angulo, 360);
  s = aplicar(nivel, s, 'izquierda').estado;
  assert.equal(s.dir, 'N');
});

test('la luz se alterna (encender dos veces la apaga)', () => {
  let s = { ...estadoInicial(nivel), x: 2, y: 0 };
  s = aplicar(nivel, s, 'luz').estado;
  assert.equal(s.encendidas.length, 1);
  const r = aplicar(nivel, s, 'luz');
  assert.equal(r.evento, 'luz-off');
  assert.equal(r.estado.encendidas.length, 0);
});

test('luz fuera de baldosa de luz no hace nada', () => {
  assert.equal(aplicar(nivel, estadoInicial(nivel), 'luz').evento, 'sin-luz');
});

test('programa ganador', () => {
  const prog = desdeCompacto(['avanzar', 'avanzar', 'luz', 'derecha', 'avanzar', 'avanzar', 'luz']);
  const r = ejecutar(nivel, prog);
  assert.equal(r.victoria, true);
  assert.equal(calcularEstrellas(nivel, prog, true), 3);
});

test('bucles anidados: aplanado y conteo de bloques', () => {
  const prog = desdeCompacto([{ repetir: 2, cuerpo: [{ repetir: 3, cuerpo: ['avanzar'] }, 'derecha'] }]);
  assert.equal(contarBloques(prog), 4);
  const ops = aplanar(prog).filter((p) => p.op !== 'repetir-vuelta').map((p) => p.op);
  assert.deepEqual(ops, ['avanzar', 'avanzar', 'avanzar', 'derecha', 'avanzar', 'avanzar', 'avanzar', 'derecha']);
});

test('la ejecución se detiene al ganar', () => {
  const lineal = parsearNivel({ mapa: ['.*.*.*'], inicio: { x: 0, y: 0, dir: 'E' } });
  const r = ejecutar(lineal, desdeCompacto([{ repetir: 3, cuerpo: ['avanzar', 'luz', 'avanzar'] }]));
  assert.equal(r.victoria, true);
  assert.equal(r.traza.at(-1).evento, 'luz-on');
});

test('estrellas según bloques usados', () => {
  const prog = desdeCompacto(Array(9).fill('avanzar'));
  assert.equal(calcularEstrellas(nivel, prog, true), 2);
  assert.equal(calcularEstrellas(nivel, prog, false), 0);
});
