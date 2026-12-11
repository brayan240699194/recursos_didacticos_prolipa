import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NIVELES_PORTALES, armarPartidaPortales, salidasDe, colocarPortales, configPortales, ordenHacia, pasoConPortales, portalEn, problemasPortales, puntosLaberintoPortales,
} from '../src/dominio/juegos/portalesLogica.js';
import { camino, generarLaberinto } from '../src/dominio/juegos/robotLaberintoLogica.js';
import { vecino } from '../src/dominio/juegos/vozLaberintoLogica.js';

// Un generador repetible (mulberry32).
const semilla = (a) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pregunta = (n) => ({ pregunta: `Pregunta ${n}`, opciones: ['uno', 'dos', 'tres'], correcta: 1 });

test('configPortales: valores seguros y límites', () => {
  assert.deepEqual(configPortales({}), { nivel: 'facil', personaje: 'raton', personajeImagen: '', laberintos: 2, llaves: 2, portales: 1 });
  const c = configPortales({ nivel: 'raro', laberintos: 99, llaves: 99, portales: 99, personaje: 'dragon' });
  assert.deepEqual([c.nivel, c.laberintos, c.llaves, c.portales, c.personaje], ['facil', 5, 5, 3, 'raton']);
  assert.equal(configPortales({ portales: 0 }).portales, 0);
});

test('colocarPortales: parejas en casillas libres, distintas y en caminos lejanos', () => {
  for (let k = 1; k <= 20; k++) {
    const lab = generarLaberinto(9, 6, semilla(k));
    const ocupadas = [3, 20];
    const pares = colocarPortales(lab, 3, ocupadas, semilla(k + 100));
    const todas = pares.flat();
    assert.equal(new Set(todas).size, todas.length, 'sin casillas repetidas');
    for (const c of todas) assert.ok(![lab.inicio, lab.meta, ...ocupadas].includes(c));
    for (const [a, b] of pares) assert.ok(camino(lab, a, b).length - 1 >= 4);
  }
});

test('portalEn y pasoConPortales: pisar un portal lleva al otro y no se reactiva al aparecer', () => {
  const lab = generarLaberinto(7, 5, semilla(4));
  const pares = colocarPortales(lab, 1, [], semilla(9));
  assert.equal(pares.length, 1);
  const [a, b] = pares[0];
  assert.deepEqual(portalEn(pares, a), { pareja: 0, destino: b });
  assert.deepEqual(portalEn(pares, b), { pareja: 0, destino: a });
  assert.equal(portalEn(pares, lab.inicio), null);
  // un vecino de `a` con paso libre: al entrar en `a` aparece en `b`
  const DIR = ['arriba', 'derecha', 'abajo', 'izquierda'];
  const dirA = [0, 1, 2, 3].find((d) => vecino(lab, a, d) >= 0);
  const desde = vecino(lab, a, dirA);
  const opuesta = DIR[(dirA + 2) % 4];
  const r = pasoConPortales(lab, { i: desde, dir: 1 }, opuesta, pares);
  assert.equal(r.resultado, 'portal');
  assert.equal(r.estado.i, b);
  assert.deepEqual(r.portal, { desde: a, hasta: b, pareja: 0, salidas: salidasDe(lab, b) });
  assert.ok(r.portal.salidas.length >= 1, 'siempre hay por dónde seguir');
  assert.ok(r.portal.salidas.every((o) => vecino(lab, b, ['arriba', 'derecha', 'abajo', 'izquierda'].indexOf(o)) >= 0));
  // sin portales es un paso normal
  assert.equal(pasoConPortales(lab, { i: desde, dir: 1 }, opuesta, []).resultado, 'avanza');
});

test('ordenHacia sigue al dedo sin atravesar paredes', () => {
  const lab = generarLaberinto(7, 5, semilla(2));
  const i = lab.inicio;
  const x = i % lab.cols;
  const y = Math.floor(i / lab.cols);
  assert.equal(ordenHacia(lab, i, x + 0.5, y + 0.5), null, 'el dedo sobre el personaje no lo mueve');
  for (const [dx, dy, orden, dir] of [[3, 0, 'derecha', 1], [-3, 0, 'izquierda', 3], [0, 3, 'abajo', 2], [0, -3, 'arriba', 0]]) {
    const o = ordenHacia(lab, i, x + 0.5 + dx, y + 0.5 + dy);
    if (o) assert.equal(o, orden); // si hay pared por ese lado, prueba el otro eje o se queda
    if (vecino(lab, i, dir) < 0) assert.notEqual(o, orden);
  }
  // en un pasillo recto cualquier dedo lejano lo hace avanzar por donde se puede
  const [a, b] = camino(lab, lab.inicio, lab.meta);
  assert.ok(b != null);
  const ax = a % lab.cols;
  const bx = b % lab.cols;
  const por = ordenHacia(lab, a, (b % lab.cols) + 0.5 + (bx - ax) * 2, Math.floor(b / lab.cols) + 0.5 + (Math.floor(b / lab.cols) - Math.floor(a / lab.cols)) * 2);
  assert.ok(por);
});

test('armarPartidaPortales: llaves, preguntas y portales por laberinto', () => {
  const propias = [1, 2, 3, 4, 5, 6].map(pregunta);
  const p = armarPartidaPortales({ nivel: 'medio', laberintos: 3, llaves: 2, portales: 2, preguntas: propias }, semilla(7));
  assert.equal(p.length, 3);
  for (const { lab, llaves, preguntas, portales, dir } of p) {
    assert.equal(lab.cols, NIVELES_PORTALES.medio.cols);
    assert.equal(llaves.length, 2);
    assert.equal(preguntas.length, 2);
    assert.ok(portales.length >= 1 && portales.length <= 2);
    assert.ok(vecino(lab, lab.inicio, dir) >= 0);
    for (const c of portales.flat()) assert.ok(!llaves.includes(c));
  }
  assert.equal(new Set(p.flatMap((l) => l.preguntas.map((q) => q.pregunta))).size, 6);
  const v = armarPartidaPortales({ nivel: 'medio', laberintos: 1, llaves: 0 }, semilla(3), true)[0];
  assert.ok(v.lab.filas > v.lab.cols, 'en vertical es más alto que ancho');
  assert.deepEqual(v.llaves, []);
});

test('problemasPortales avisa cuántas preguntas faltan y datos mal puestos', () => {
  assert.deepEqual(problemasPortales({ llaves: 0 }), []);
  assert.deepEqual(problemasPortales({ laberintos: 2, llaves: 1, preguntas: [1, 2].map(pregunta) }), []);
  assert.match(problemasPortales({ laberintos: 2, llaves: 2, preguntas: [1, 2, 3].map(pregunta) })[0], /Faltan 1 pregunta/);
  assert.equal(problemasPortales({ laberintos: 6, llaves: 0 }).length, 1);
  assert.equal(problemasPortales({ portales: 4, llaves: 0 }).length, 1);
  assert.equal(problemasPortales({ nivel: 'gigante', llaves: 0 }).length, 1);
  assert.equal(problemasPortales({ llaves: 0, personajeImagen: 'http://x/y.png' }).length, 1);
});

test('puntosLaberintoPortales resta por respuestas mal, con mínimo', () => {
  assert.equal(puntosLaberintoPortales(0), 100);
  assert.equal(puntosLaberintoPortales(2), 80);
  assert.equal(puntosLaberintoPortales(9), 50);
});
