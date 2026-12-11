import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERSONAJES, ORDENES_MAX, aplicarOrden, armarPartida, configVoz, direccionInicial, ordenesDe, problemasVozLaberinto, puntosLaberinto, siguienteOrden, vecino,
} from '../src/dominio/juegos/vozLaberintoLogica.js';
import { camino, generarLaberinto } from '../src/dominio/juegos/robotLaberintoLogica.js';

// Un generador repetible (mulberry32) para que los laberintos de la prueba no cambien.
const semilla = (a) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test('ordenesDe entiende solo las palabras que se muestran, con tildes y mayúsculas', () => {
  assert.deepEqual(ordenesDe('Arriba'), ['arriba']);
  assert.deepEqual(ordenesDe('izquierda, luego abajo y después DERECHA'), ['izquierda', 'abajo', 'derecha']);
  assert.deepEqual(ordenesDe('¡Arriba!'), ['arriba']);
  assert.deepEqual(ordenesDe('ve a la izquierda'), ['izquierda']);
});

test('ordenesDe no acepta sinónimos ni las palabras antiguas: solo las de los botones', () => {
  assert.deepEqual(ordenesDe('avanza adelante sigue camina'), []);
  assert.deepEqual(ordenesDe('recto atrás regresa'), []);
  assert.deepEqual(ordenesDe('derechos izquierdas'), []);
});

test('ordenesDe ignora lo que no es una orden y limita el ruido', () => {
  assert.deepEqual(ordenesDe(''), []);
  assert.deepEqual(ordenesDe('hola profe qué bonito día'), []);
  assert.equal(ordenesDe('arriba '.repeat(40)).length, ORDENES_MAX);
});

test('el personaje mira siempre hacia una casilla abierta al empezar', () => {
  for (let k = 1; k <= 20; k++) {
    const lab = generarLaberinto(6, 5, semilla(k));
    assert.ok(vecino(lab, lab.inicio, direccionInicial(lab)) >= 0, `laberinto ${k}`);
  }
});

test('aplicarOrden: las direcciones son las de la pantalla, no las del personaje', () => {
  const lab = generarLaberinto(5, 4, semilla(7));
  // Desde cualquier casilla, cada orden mueve hacia ese lado de la pantalla (o choca), mire a donde mire el personaje.
  const lados = { arriba: [0, -1], derecha: [1, 0], abajo: [0, 1], izquierda: [-1, 0] };
  for (let i = 0; i < lab.cols * lab.filas; i++) {
    for (const dir of [0, 1, 2, 3]) {
      for (const [orden, [dx, dy]] of Object.entries(lados)) {
        const r = aplicarOrden(lab, { i, dir }, orden);
        if (r.resultado === 'pared') {
          assert.equal(r.estado.i, i);
        } else {
          assert.equal(r.estado.i % lab.cols - (i % lab.cols), dx);
          assert.equal(Math.floor(r.estado.i / lab.cols) - Math.floor(i / lab.cols), dy);
        }
      }
    }
  }
});

test('chocar con una pared no mueve al personaje y una orden desconocida no hace nada', () => {
  const lab = generarLaberinto(5, 4, semilla(3));
  const inicio = { i: lab.inicio, dir: 0 }; // esquina de arriba a la izquierda: arriba e izquierda son pared
  assert.equal(aplicarOrden(lab, inicio, 'arriba').resultado, 'pared');
  assert.equal(aplicarOrden(lab, inicio, 'izquierda').resultado, 'pared');
  assert.equal(aplicarOrden(lab, inicio, 'izquierda').estado.i, lab.inicio);
  assert.equal(aplicarOrden(lab, inicio, 'bailar').resultado, 'nada');
});

test('llegar a la casilla de la meta devuelve «meta»', () => {
  const lab = generarLaberinto(5, 4, semilla(11));
  const ruta = camino(lab, lab.inicio, lab.meta);
  const penultima = { i: ruta[ruta.length - 2], dir: 0 };
  assert.equal(aplicarOrden(lab, penultima, siguienteOrden(lab, penultima)).resultado, 'meta');
});

test('siguiendo la pista siempre se llega a la meta en el mínimo de órdenes', () => {
  for (let k = 1; k <= 30; k++) {
    const lab = generarLaberinto(8, 6, semilla(k));
    let estado = { i: lab.inicio, dir: direccionInicial(lab) };
    const optimo = camino(lab, lab.inicio, lab.meta).length - 1;
    let ordenes = 0;
    let resultado = '';
    while (resultado !== 'meta' && ordenes < 200) {
      const orden = siguienteOrden(lab, estado);
      assert.ok(orden, 'debe haber pista mientras no se llegue');
      ({ estado, resultado } = aplicarOrden(lab, estado, orden));
      assert.notEqual(resultado, 'pared', 'la pista nunca choca');
      ordenes += 1;
    }
    assert.equal(resultado, 'meta');
    assert.equal(ordenes, optimo);
    assert.equal(siguienteOrden(lab, estado), null);
  }
});

test('configVoz y armarPartida: valores seguros y laberintos del tamaño pedido', () => {
  assert.deepEqual(configVoz({}), { nivel: 'facil', laberintos: 2, personaje: 'raton' });
  assert.deepEqual(configVoz({ nivel: 'raro', laberintos: 99, personaje: 'dragon' }), { nivel: 'facil', laberintos: 3, personaje: 'raton' });
  assert.deepEqual(configVoz({ nivel: 'dificil', laberintos: '1', personaje: 'gato' }), { nivel: 'dificil', laberintos: 1, personaje: 'gato' });
  const p = armarPartida({ nivel: 'medio', laberintos: 3 }, semilla(5));
  assert.equal(p.length, 3);
  for (const { lab, optimo, dir } of p) {
    assert.equal(lab.cols, 6);
    assert.equal(lab.filas, 5);
    assert.ok(optimo >= 1);
    assert.ok(vecino(lab, lab.inicio, dir) >= 0);
  }
});

test('armarPartida en vertical hace laberintos más altos que anchos', () => {
  const [v] = armarPartida({ nivel: 'medio', laberintos: 1 }, semilla(9), true);
  assert.equal(v.lab.cols, 5);
  assert.equal(v.lab.filas, 6);
  assert.ok(vecino(v.lab, v.lab.inicio, v.dir) >= 0);
});

test('cada personaje tiene su emoji, su meta y lo que busca', () => {
  for (const p of Object.values(PERSONAJES)) assert.ok(p.nombre && p.emoji && p.meta && p.busca);
});

test('puntosLaberinto premia ir directo y resta choques, con un mínimo', () => {
  assert.equal(puntosLaberinto({ ordenes: 8, optimo: 8, choques: 0 }), 200);
  assert.equal(puntosLaberinto({ ordenes: 16, optimo: 8, choques: 0 }), 150);
  assert.equal(puntosLaberinto({ ordenes: 8, optimo: 8, choques: 3 }), 170);
  assert.equal(puntosLaberinto({ ordenes: 100, optimo: 8, choques: 9 }), 50);
});

test('problemasVozLaberinto avisa de datos mal puestos y acepta los vacíos', () => {
  assert.deepEqual(problemasVozLaberinto({ tipo: 'voz-laberinto' }), []);
  assert.deepEqual(problemasVozLaberinto({ nivel: 'medio', laberintos: 2 }), []);
  assert.equal(problemasVozLaberinto({ nivel: 'gigante' }).length, 1);
  assert.equal(problemasVozLaberinto({ laberintos: 7 }).length, 1);
  assert.equal(problemasVozLaberinto({ personaje: 'dragon' }).length, 1);
  assert.deepEqual(problemasVozLaberinto({ personaje: 'perro' }), []);
});
