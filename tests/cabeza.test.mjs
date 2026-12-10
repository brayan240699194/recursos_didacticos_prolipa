import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOSTENER_MS, crearLectorGiro, giroDe, leerGiro, pedirCentro, problemasCabeza, rondasCabeza } from '../src/dominio/juegos/cabezaLogica.js';

// Cara de frente: ojos en 0.4 y 0.6, nariz al medio. `n` mueve la nariz.
const cara = (n = 0.5) => [{ x: 0.4, y: 0.4 }, { x: 0.6, y: 0.4 }, { x: n, y: 0.55 }];

test('cabeza: rondas de dos respuestas con la correcta en un lado', () => {
  const act = { rondas: [{ pregunta: '2 + 2', opciones: ['3', '4', '5', '6'], correcta: 1 }, { pregunta: 'mal', opciones: ['x'] }] };
  const rondas = rondasCabeza(act, () => 0);
  assert.equal(rondas.length, 1);
  const r = rondas[0];
  assert.equal(r.correcta === 'izq' ? r.izquierda : r.derecha, '4');
  assert.notEqual(r.izquierda, r.derecha);
  assert.deepEqual(problemasCabeza(act), []);
  assert.equal(problemasCabeza({ rondas: [] }).length, 1);
});

test('cabeza: giro desde la nariz (positivo = hacia la izquierda de la persona)', () => {
  assert.equal(giroDe(cara()), 0);
  assert.ok(giroDe(cara(0.56)) > 0.25);
  assert.ok(giroDe(cara(0.44)) < -0.25);
  assert.equal(giroDe([]), null);
});

/** Pasa lecturas al lector cada 33 ms y devuelve la última respuesta. */
function lecturas(lector, valores, t0 = 0) {
  let r;
  valores.forEach((v, k) => (r = leerGiro(lector, v, t0 + k * 33)));
  return r;
}

test('cabeza: calibra el frente, luego confirma el giro sostenido', () => {
  const l = crearLectorGiro();
  assert.equal(leerGiro(l, 0.05, 0).estado, 'calibrando');
  lecturas(l, Array(6).fill(0.05)); // frente ≈ 0.05 (cámara algo de lado)
  const corto = lecturas(l, Array(5).fill(0.4), 1000);
  assert.equal(corto.lado, 'izq');
  assert.equal(corto.elegido, null);
  const n = Math.ceil(SOSTENER_MS / 33) + 2;
  let elegido = null;
  for (let k = 0; k < n; k++) elegido ||= leerGiro(l, 0.4, 1200 + k * 33).elegido;
  assert.equal(elegido, 'izq');
});

test('cabeza: tras responder hay que volver al frente', () => {
  const l = crearLectorGiro();
  lecturas(l, Array(6).fill(0));
  pedirCentro(l);
  assert.equal(leerGiro(l, -0.5, 500).estado, 'alCentro');
  assert.equal(leerGiro(l, 0, 600).estado, 'listo');
  assert.equal(leerGiro(l, -0.5, 700).lado, 'der');
});

test('cabeza: un vistazo corto o perder la cara no responde', () => {
  const l = crearLectorGiro();
  lecturas(l, Array(6).fill(0));
  assert.equal(leerGiro(l, 0.5, 100).elegido, null);
  assert.equal(leerGiro(l, null, 200).estado, 'sinCara');
  assert.equal(leerGiro(l, 0.5, SOSTENER_MS - 50 + 200).elegido, null); // el conteo volvió a empezar
});
