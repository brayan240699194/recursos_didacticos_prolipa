import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INICIO_FILAS,
  MONEDAS_OLA,
  SEP_FILA,
  carrilMonedas,
  distanciaParaRepetir,
  filaTieneCorrecta,
  normalizarRondas,
  pasadaQuitaVida,
  planificarOla,
  resolverFila,
  trazarOla,
} from '../src/dominio/juegos/kartLogica.js';

const semilla = (n) => () => {
  n = (n * 9301 + 49297) % 233280;
  return n / 233280;
};

test('normaliza rondas, acepta «preguntas» y «correcta» como texto', () => {
  assert.deepEqual(normalizarRondas({}), []);
  const r = normalizarRondas({
    preguntas: [
      { pregunta: '¿2 + 1?', opciones: ['2', '3'], correcta: 1 },
      { pregunta: 'Animal', opciones: ['🐶 Perro', '🚗 Auto'], correcta: '🐶 Perro' },
      { pregunta: 'Sin opciones', opciones: ['a'] },
      { pregunta: '', opciones: ['a', 'b'] },
      { pregunta: 'Fuera de rango', opciones: ['a', 'b', 'c', 'd', 'e'], correcta: 9 },
    ],
  });
  assert.equal(r.length, 3);
  assert.equal(r[0].correcta, 1);
  assert.equal(r[1].correcta, 0);
  assert.equal(r[2].opciones.length, 4);
  assert.equal(r[2].correcta, 0);
});

test('olas: 2 y 3 opciones en una fila; 4 opciones en dos filas', () => {
  for (let s = 1; s < 40; s++) {
    const rng = semilla(s);
    const dos = planificarOla(2, 1, rng);
    assert.equal(dos.length, 1);
    assert.equal(dos[0].length, 3);
    assert.equal(dos[0].filter((it) => it.tipo === 'cono').length, 1);
    assert.ok(filaTieneCorrecta(dos[0], 1));

    const tres = planificarOla(3, 2, rng);
    assert.equal(tres.length, 1);
    assert.deepEqual(tres[0].map((it) => it.indice).sort(), [0, 1, 2]);

    const cuatro = planificarOla(4, 3, rng);
    assert.equal(cuatro.length, 2);
    const indices = cuatro.flat().filter((it) => it.tipo === 'opcion').map((it) => it.indice).sort();
    assert.deepEqual(indices, [0, 1, 2, 3], 'aparecen las 4 opciones una sola vez');
    assert.equal(cuatro.filter((f) => filaTieneCorrecta(f, 3)).length, 1);
    // Siempre hay por dónde pasar sin recoger una incorrecta
    for (const fila of cuatro) assert.ok(fila.some((it) => it.tipo !== 'opcion' || it.indice === 3));
  }
});

test('resolver una fila', () => {
  const fila = [{ tipo: 'opcion', indice: 0 }, { tipo: 'cono' }, { tipo: 'opcion', indice: 1 }];
  assert.equal(resolverFila(fila, 0, 0), 'acierto');
  assert.equal(resolverFila(fila, 2, 0), 'error');
  assert.equal(resolverFila(fila, 1, 0), 'cono');
  const esquivar = [{ tipo: 'opcion', indice: 2 }, { tipo: 'libre' }, { tipo: 'opcion', indice: 3 }];
  assert.equal(resolverFila(esquivar, 1, 0), 'sigue');
  assert.equal(resolverFila(esquivar, 0, 0), 'error');
  const conLibre = [{ tipo: 'opcion', indice: 0 }, { tipo: 'libre' }, { tipo: 'opcion', indice: 1 }];
  assert.equal(resolverFila(conLibre, 1, 0), 'pasada');
});

test('reglas: la 1.ª pasada es gratis; posiciones de la ola', () => {
  assert.equal(pasadaQuitaVida(1), false);
  assert.equal(pasadaQuitaVida(2), true);
  const ola = trazarOla(2);
  assert.deepEqual(ola.filas, [INICIO_FILAS, INICIO_FILAS + SEP_FILA]);
  assert.equal(ola.monedas.length, MONEDAS_OLA);
  assert.ok(Math.max(...ola.monedas) < ola.filas[0], 'las monedas llegan antes que los ítems');
  assert.deepEqual(trazarOla(1, { conMonedas: false }).monedas, []);
  assert.equal(distanciaParaRepetir(INICIO_FILAS + SEP_FILA), INICIO_FILAS + SEP_FILA - 1);
  for (let s = 1; s < 20; s++) assert.notEqual(carrilMonedas(1, semilla(s)), 1);
});
