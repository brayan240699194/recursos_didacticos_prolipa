import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CALIBRAR_MS, afirmacionesSino, cabeceoDe, crearLectorGesto, giroDe, leerGesto, pedirQuieto, problemasSino, vaivenes } from '../src/dominio/juegos/sinoLogica.js';

// Cara de frente: ojos en (0.4, 0.4) y (0.6, 0.4); `dx` y `dy` mueven la nariz.
const cara = (dx = 0, dy = 0) => [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }, { x: 0.5 + dx, y: 0.52 + dy }];

/** Pasa a `lector` una lectura cada 33 ms durante `ms`, con giro y cabeceo dados por funciones del tiempo. */
function mover(lector, ms, g, c, t0 = 0) {
  let gesto = null;
  let ultimo;
  for (let t = 0; t <= ms; t += 33) {
    ultimo = leerGesto(lector, g(t), c(t), t0 + t);
    gesto ||= ultimo.gesto;
  }
  return { gesto, ultimo };
}
const onda = (amp, periodo) => (t) => amp * Math.sin((2 * Math.PI * t) / periodo);
const fijo = (v) => () => v;
const temblor = (amp) => () => (Math.random() * 2 - 1) * amp;

test('sí o no: afirmaciones válidas y problemas', () => {
  const act = { afirmaciones: [{ texto: 'El sol es una estrella', verdadero: true }, { texto: '', verdadero: false }, { texto: 'Sin dato' }, { texto: '2 + 2 = 5', verdadero: false, explicacion: 'Son 4.' }] };
  const lista = afirmacionesSino(act, () => 0);
  assert.equal(lista.length, 2);
  assert.deepEqual(problemasSino(act), []);
  assert.equal(problemasSino({ afirmaciones: [{ texto: 'Una sola', verdadero: true }] }).length, 1);
});

test('sí o no: cabeceo y giro desde la nariz', () => {
  assert.ok(Math.abs(cabeceoDe(cara()) - 0.6) < 1e-9);
  assert.ok(cabeceoDe(cara(0, 0.05)) > cabeceoDe(cara()));
  assert.equal(giroDe(cara()), 0);
  assert.equal(cabeceoDe([]), null);
});

test('sí o no: cuenta cambios de dirección con banda muerta', () => {
  assert.equal(vaivenes([0, 0.1, 0, 0.1, 0], 0.05).cambios, 3);
  assert.equal(vaivenes([0, 0.02, 0, 0.02, 0], 0.05).cambios, 0);
  assert.equal(vaivenes([0, 0.1, 0.2, 0.3], 0.05).cambios, 0);
});

test('sí o no: asentir es «sí» y negar es «no»', () => {
  const asentir = mover(crearLectorGesto(), 1600, temblor(0.01), (t) => 0.6 + onda(0.14, 600)(t));
  assert.equal(asentir.gesto, 'si');
  const negar = mover(crearLectorGesto(), 1600, onda(0.22, 650), (t) => 0.6 + temblor(0.01)(t));
  assert.equal(negar.gesto, 'no');
});

test('sí o no: un movimiento pequeño o un solo cabeceo no responden', () => {
  assert.equal(mover(crearLectorGesto(), 2000, temblor(0.01), (t) => 0.6 + onda(0.05, 500)(t)).gesto, null, 'cabeceo pequeño');
  assert.equal(mover(crearLectorGesto(), 2000, onda(0.08, 550), (t) => 0.6 + temblor(0.01)(t)).gesto, null, 'giro pequeño');
  // Un solo «sí» (bajar y subir una vez) no basta: hacen falta dos.
  const uno = (t) => 0.6 + (t < 500 ? 0.14 * Math.sin((Math.PI * t) / 500) : 0);
  assert.equal(mover(crearLectorGesto(), 1500, temblor(0.01), uno).gesto, null, 'un solo cabeceo');
});

test('sí o no: quieto, temblor o un solo giro largo no responden', () => {
  assert.equal(mover(crearLectorGesto(), 2000, temblor(0.02), (t) => 0.6 + temblor(0.015)(t)).gesto, null);
  // Mira a un lado, se queda y vuelve: un solo cambio de dirección.
  const giroLargo = (t) => (t < 300 ? 0 : t < 1200 ? 0.4 : 0);
  assert.equal(mover(crearLectorGesto(), 1800, giroLargo, fijo(0.6)).gesto, null);
  // Agacharse a leer y volver tampoco es asentir.
  assert.equal(mover(crearLectorGesto(), 1800, fijo(0), (t) => (t < 300 ? 0.6 : t < 1200 ? 0.8 : 0.6)).gesto, null);
});

test('sí o no: tras un gesto hay que quedarse quieto; sin cara se reinicia', () => {
  const l = crearLectorGesto();
  pedirQuieto(l);
  assert.equal(leerGesto(l, 0, 0.6, 0).estado, 'quieto');
  // Moviéndose sigue esperando.
  assert.equal(mover(l, 600, onda(0.15, 500), fijo(0.6), 33).ultimo.estado, 'quieto');
  // Quieto medio segundo: listo.
  assert.equal(mover(l, 600, fijo(0), fijo(0.6), 700).ultimo.estado, 'listo');
  assert.equal(leerGesto(l, null, null, 1400).estado, 'sinCara');
  assert.equal(l.historial.length, 0);
});

test('sí o no: al empezar calibra ~1 s quieto, con el avance para el anillo', () => {
  const l = crearLectorGesto(CALIBRAR_MS);
  const ini = leerGesto(l, 0, 0.6, 0);
  assert.equal(ini.estado, 'quieto');
  assert.equal(ini.progreso, 0);
  const mitad = mover(l, 400, fijo(0), fijo(0.6), 33).ultimo;
  assert.equal(mitad.estado, 'quieto');
  assert.ok(mitad.progreso > 0.3 && mitad.progreso < 0.7, `progreso ${mitad.progreso}`);
  // Sigue quieto un segundo entero: se libera y ya se puede responder.
  mover(l, 1000, fijo(0), fijo(0.6), 500);
  assert.equal(l.quieto, false);
  assert.equal(leerGesto(l, 0, 0.6, 1600).estado, 'listo');
  // Un lector sin calibración (como antes) lee gestos desde el primer cuadro.
  assert.equal(crearLectorGesto().quieto, false);
});

test('sí o no: moverse reinicia la calibración', () => {
  const l = crearLectorGesto(CALIBRAR_MS);
  mover(l, 600, fijo(0), fijo(0.6), 0);
  const r = mover(l, 300, onda(0.3, 200), fijo(0.6), 700).ultimo;
  assert.equal(r.estado, 'quieto');
  assert.ok(r.progreso < 0.5);
});

test('sí o no: cuenta los cabeceos hechos (0 a 2) para el contador', () => {
  const l = crearLectorGesto();
  let max = 0;
  let completo = null;
  for (let t = 0; t <= 1600; t += 33) {
    const r = leerGesto(l, 0, 0.6 + onda(0.14, 600)(t), t);
    max = Math.max(max, r.pasos);
    if (r.gesto) completo = r;
  }
  assert.equal(max, 2);
  assert.equal(completo.pasos, 2);
  assert.equal(leerGesto(crearLectorGesto(), 0, 0.6, 0).pasos, 0);
});
