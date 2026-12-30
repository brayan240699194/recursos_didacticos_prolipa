import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALIAS_LABERINTO, MANDOS, VIDAS_LABERINTO, armarPartidaLaberinto, configLaberinto, esTipoLaberinto, mandoSugerido, problemasLaberinto, tamanoLaberinto, vidasTras,
} from '../src/dominio/juegos/laberintoLogica.js';
import { aplicarOrden } from '../src/dominio/juegos/vozLaberintoLogica.js';
import { pasoConPortales } from '../src/dominio/juegos/portalesLogica.js';
import { PROBLEMAS_POR_TIPO } from '../src/dominio/juegos/validadores.js';

const semilla = (a) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pregunta = (n) => ({ pregunta: `Pregunta ${n}`, opciones: ['uno', 'dos', 'tres'], correcta: 1 });

test('los ids antiguos son alias de «laberinto» con su mando sugerido', () => {
  assert.deepEqual(ALIAS_LABERINTO, { 'voz-laberinto': 'voz', 'camara-portales': 'gesto' });
  assert.equal(esTipoLaberinto('laberinto'), true);
  assert.equal(esTipoLaberinto('voz-laberinto'), true);
  assert.equal(esTipoLaberinto('camara-portales'), true);
  assert.equal(esTipoLaberinto('kart'), false);
  assert.equal(mandoSugerido({ tipo: 'voz-laberinto' }), 'voz');
  assert.equal(mandoSugerido({ tipo: 'camara-portales' }), 'gesto');
  assert.equal(mandoSugerido({ tipo: 'laberinto' }), null);
  assert.equal(mandoSugerido({ tipo: 'laberinto', mando: 'tactil' }), 'tactil');
  assert.equal(mandoSugerido({ tipo: 'voz-laberinto', mando: 'gesto' }), 'gesto');
  assert.equal(mandoSugerido({ tipo: 'laberinto', mando: 'raro' }), null);
  assert.deepEqual(Object.keys(MANDOS), ['voz', 'gesto', 'tactil']);
});

test('configLaberinto: valores seguros; portales 1 por defecto y 0 en «voz-laberinto» antiguo', () => {
  const c = configLaberinto({ tipo: 'laberinto' });
  assert.deepEqual([c.nivel, c.laberintos, c.llaves, c.portales, c.personaje, c.respuestas], ['facil', 2, 2, 1, 'raton', 'numeros']);
  assert.equal(configLaberinto({ tipo: 'voz-laberinto' }).portales, 0);
  assert.equal(configLaberinto({ tipo: 'camara-portales' }).portales, 1);
  assert.equal(configLaberinto({ portales: 99 }).portales, 3);
  assert.equal(configLaberinto({ portales: 0 }).portales, 0);
  assert.equal(configLaberinto({ nivel: 'experto' }).nivel, 'experto');
});

test('NO se pierde vida por chocar: solo una respuesta incorrecta quita una', () => {
  assert.equal(VIDAS_LABERINTO, 3);
  for (const evento of ['pared', 'cerrada', 'nada', 'avanza', 'portal', 'meta']) assert.equal(vidasTras(3, evento), 3, evento);
  assert.equal(vidasTras(3, 'respuesta-mala'), 2);
  assert.equal(vidasTras(0, 'respuesta-mala'), 0);
  // y las reglas del tablero confirman que un choque es solo un resultado, sin costo
  const [{ lab }] = armarPartidaLaberinto({ llaves: 0 }, 'tactil', semilla(1));
  const r = aplicarOrden(lab, { i: lab.inicio, dir: 0 }, 'arriba');
  assert.equal(r.resultado, 'pared');
  assert.equal(r.estado.i, lab.inicio);
  assert.equal(vidasTras(VIDAS_LABERINTO, r.resultado), VIDAS_LABERINTO);
});

test('tamaño por mando: la mano usa casillas más grandes y no tiene «experto»', () => {
  assert.deepEqual([tamanoLaberinto('facil', 'voz').cols, tamanoLaberinto('facil', 'tactil').cols], [5, 5]);
  assert.equal(tamanoLaberinto('facil', 'gesto').cols, 7);
  assert.equal(tamanoLaberinto('experto', 'voz').cols, 11);
  assert.equal(tamanoLaberinto('experto', 'gesto').cols, 12);
});

test('armarPartidaLaberinto: preguntas por llave y portales para los tres mandos', () => {
  for (const mando of ['voz', 'tactil', 'gesto']) {
    for (const vertical of [false, true]) {
      const act = { tipo: 'laberinto', nivel: 'medio', laberintos: 2, llaves: 2, portales: 1, preguntas: [1, 2, 3, 4].map(pregunta) };
      const partida = armarPartidaLaberinto(act, mando, semilla(7), vertical);
      assert.equal(partida.length, 2, mando);
      for (const p of partida) {
        assert.equal(p.preguntas.length, 2);
        assert.equal(p.llaves.length, 2);
        assert.ok(Array.isArray(p.portales));
        assert.ok(p.portales.length <= 1);
        for (const [a, b] of p.portales) assert.ok(![p.lab.inicio, p.lab.meta, ...p.llaves].includes(a) && ![p.lab.inicio, p.lab.meta, ...p.llaves].includes(b));
      }
    }
  }
  const sinPortales = armarPartidaLaberinto({ portales: 0, llaves: 0 }, 'voz', semilla(3));
  assert.deepEqual(sinPortales[0].portales, []);
});

test('un portal no cuesta nada y lleva a la otra casilla', () => {
  const [{ lab, portales }] = armarPartidaLaberinto({ nivel: 'dificil', laberintos: 1, llaves: 0, portales: 1 }, 'voz', semilla(11));
  assert.ok(portales.length >= 1);
  const [a, b] = portales[0];
  const vecinoLibre = lab.pasos[a][0];
  const r = pasoConPortales(lab, { i: vecinoLibre, dir: 0 }, ['arriba', 'derecha', 'abajo', 'izquierda'].find((o) => aplicarOrden(lab, { i: vecinoLibre, dir: 0 }, o).estado.i === a), portales);
  assert.equal(r.resultado, 'portal');
  assert.equal(r.estado.i, b);
  assert.equal(vidasTras(3, r.resultado), 3);
});

test('problemasLaberinto: datos mal puestos, mando y preguntas que faltan', () => {
  assert.deepEqual(problemasLaberinto({ tipo: 'laberinto', llaves: 0 }), []);
  assert.equal(problemasLaberinto({ llaves: 0, mando: 'cabeza' }).length, 1);
  assert.deepEqual(problemasLaberinto({ llaves: 0, mando: 'gesto', nivel: 'experto' }), []);
  assert.equal(problemasLaberinto({ llaves: 0, portales: 4 }).length, 1);
  assert.equal(problemasLaberinto({ llaves: 0, nivel: 'gigante' }).length, 1);
  assert.match(problemasLaberinto({ laberintos: 2, llaves: 2 })[0], /Faltan 4 preguntas/);
  assert.deepEqual(problemasLaberinto({ laberintos: 2, llaves: 2, preguntas: [1, 2, 3, 4].map(pregunta) }), []);
});

test('los tres ids usan el mismo validador', () => {
  assert.equal(PROBLEMAS_POR_TIPO.laberinto, problemasLaberinto);
  assert.equal(PROBLEMAS_POR_TIPO['voz-laberinto'], problemasLaberinto);
  assert.equal(PROBLEMAS_POR_TIPO['camara-portales'], problemasLaberinto);
});
