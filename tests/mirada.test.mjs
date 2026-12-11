import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CALIBRACION_MS,
  GRACIA_MS,
  PERMANENCIA_MS,
  calibrar,
  crearCalibracion,
  crearPermanencia,
  cursorDe,
  direccionDe,
  leerPermanencia,
  lugaresTarjetas,
  problemasMirada,
  rondasMirada,
  tarjetaBajo,
} from '../src/dominio/juegos/miradaLogica.js';

/** Malla mínima: nariz (1), lados (234, 454), frente (10) y mentón (152). `nx`/`ny` mueven la nariz. */
function malla(nx = 0.5, ny = 0.5) {
  const p = [];
  p[1] = { x: nx, y: ny };
  p[234] = { x: 0.35, y: 0.5 };
  p[454] = { x: 0.65, y: 0.5 };
  p[10] = { x: 0.5, y: 0.3 };
  p[152] = { x: 0.5, y: 0.7 };
  return p;
}

test('mirada: rondas con opciones mezcladas y la correcta bien ubicada', () => {
  const act = { rondas: [{ pregunta: '2 + 2', opciones: ['3', '4', '5', '6'], correcta: 1 }, { pregunta: 'sin opciones', opciones: ['x'] }] };
  const rondas = rondasMirada(act, () => 0.3);
  assert.equal(rondas.length, 1);
  assert.equal(rondas[0].opciones[rondas[0].correcta], '4');
  assert.equal(rondas[0].opciones.length, 4);
  assert.deepEqual(problemasMirada(act), []);
  assert.equal(problemasMirada({ rondas: [] }).length, 1);
});

test('mirada: tarjetas lejos del centro y sin encimarse', () => {
  for (const n of [2, 3, 4]) {
    const l = lugaresTarjetas(n);
    assert.equal(l.length, n);
    assert.equal(tarjetaBajo({ x: 0.5, y: 0.5 }, l), -1, `el centro queda libre con ${n}`);
    for (const r of l) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1 && r.y + r.h <= 1);
  }
  const cuatro = lugaresTarjetas(4);
  assert.equal(tarjetaBajo({ x: 0.1, y: 0.1 }, cuatro), 0);
  assert.equal(tarjetaBajo({ x: 0.9, y: 0.9 }, cuatro), 3);
});

test('mirada: girar a su izquierda lleva el cursor a la izquierda de la pantalla', () => {
  const centro = direccionDe(malla());
  assert.deepEqual(centro, { x: 0, y: 0 });
  // En la imagen sin espejar, girar a su izquierda corre la nariz hacia la derecha de la imagen.
  const izq = cursorDe(direccionDe(malla(0.55)), centro);
  assert.ok(izq.x < 0.2, `x = ${izq.x}`);
  const abajo = cursorDe(direccionDe(malla(0.5, 0.56)), centro);
  assert.ok(abajo.y > 0.8, `y = ${abajo.y}`);
  // Los ojos también mueven el cursor (mirar a su derecha sin girar la cabeza).
  const ojos = cursorDe(direccionDe(malla(), { eyeLookInLeft: 0.6, eyeLookOutRight: 0.6 }), centro);
  assert.ok(ojos.x > 0.7, `x = ${ojos.x}`);
  assert.equal(direccionDe([]), null);
});

test('mirada: la calibración usa la mediana de lo que mira al centro', () => {
  const cal = crearCalibracion();
  let r;
  for (let t = 0; t <= CALIBRACION_MS; t += 50) r = calibrar(cal, { x: t === 100 ? 5 : 0.1, y: -0.02 }, t);
  assert.deepEqual(r.centro, { x: 0.1, y: -0.02 }); // un salto suelto no arruina el centro
  assert.equal(r.progreso, 1);
});

test('mirada: sostener sobre una tarjeta la elige; después hay que salir de ella', () => {
  const p = crearPermanencia();
  assert.equal(leerPermanencia(p, 2, 0).progreso, 0);
  const medio = leerPermanencia(p, 2, PERMANENCIA_MS / 2);
  assert.ok(medio.progreso > 0.4 && medio.progreso < 0.6);
  assert.equal(leerPermanencia(p, 2, PERMANENCIA_MS).elegido, 2);
  assert.equal(leerPermanencia(p, 2, PERMANENCIA_MS + 2000).elegido, -1, 'bloqueada mientras siga encima');
  leerPermanencia(p, -1, 5000);
  leerPermanencia(p, 2, 6000);
  assert.equal(leerPermanencia(p, 2, 6000 + PERMANENCIA_MS).elegido, 2);
});

test('mirada: un temblor corto no reinicia la cuenta; salir de verdad sí', () => {
  const p = crearPermanencia();
  leerPermanencia(p, 0, 0);
  leerPermanencia(p, 0, 400);
  assert.equal(leerPermanencia(p, -1, 500).indice, 0); // tembló
  assert.ok(leerPermanencia(p, 0, 600).progreso >= 600 / PERMANENCIA_MS - 0.01, 'siguió contando desde 0');
  leerPermanencia(p, -1, 700);
  assert.equal(leerPermanencia(p, -1, 700 + GRACIA_MS + 10).indice, -1);
  assert.equal(leerPermanencia(p, 0, 1200).progreso, 0);
});

test('mirada: solo cuenta mirar la tarjeta (entre tarjetas no se elige nada)', () => {
  const cuatro = lugaresTarjetas(4);
  assert.equal(tarjetaBajo({ x: 0.5, y: 0.2 }, cuatro), -1);
  assert.equal(tarjetaBajo({ x: 0.2, y: 0.5 }, cuatro), -1);
  assert.equal(tarjetaBajo({ x: 0.39, y: 0.2 }, cuatro), 0, 'con un pequeño margen');
  assert.equal(tarjetaBajo({ x: 0.3, y: 0.5 }, lugaresTarjetas(2)), 0);
});
