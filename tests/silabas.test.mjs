import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BANCO, MAX_LETRAS, NIVELES, configDe, cortesDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, palabrasDe, parsearPalabra, pistaRonda, problemasSilabas, silabear,
} from '../src/dominio/juegos/silabasLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('el separador automático coincide con TODO el banco escrito a mano', () => {
  for (const [nivel, lista] of Object.entries(BANCO)) for (const w of lista) {
    assert.deepEqual(silabear(w.replaceAll('-', '')), w.split('-'), `${nivel}: ${w}`);
  }
});

test('casos de separación del español', () => {
  const caso = (p, s) => assert.deepEqual(silabear(p), s.split('-'), p);
  caso('guitarra', 'gui-ta-rra');
  caso('pingüino', 'pin-güi-no');
  caso('murciélago', 'mur-cié-la-go');
  caso('instrumento', 'ins-tru-men-to');
  caso('explorar', 'ex-plo-rar');
  caso('construir', 'cons-truir');
  caso('rápido', 'rá-pi-do');
  caso('chocolate', 'cho-co-la-te');
  caso('aire', 'ai-re');
  caso('Ecuador', 'e-cua-dor');
  caso('piedra', 'pie-dra');
  caso('teatro', 'te-a-tro');
  caso('cocodrilo', 'co-co-dri-lo');
  caso('sol', 'sol');
  assert.deepEqual(silabear(''), []);
});

test('cortesDe: posiciones dentro de la palabra', () => {
  assert.deepEqual(cortesDe(['ma', 'ri', 'po', 'sa']), [2, 4, 6]);
  assert.deepEqual(cortesDe(['sol']), []);
});

test('parsearPalabra y la lista del docente', () => {
  assert.deepEqual(parsearPalabra('ma-ri-po-sa'), { palabra: 'mariposa', silabas: ['ma', 'ri', 'po', 'sa'] });
  assert.deepEqual(parsearPalabra(' Casa '), { palabra: 'casa', silabas: ['ca', 'sa'] });
  assert.deepEqual(parsearPalabra('sol'), { palabra: 'sol', silabas: ['sol'] });
  for (const mal of ['', 'a', 'ca sa', 'ca--sa', '-casa', 'casa-', 'c4sa', 'abcdefghijklmnño', null]) assert.equal(parsearPalabra(mal), null, `«${mal}»`);
  assert.equal(palabrasDe({ palabras: ['casa', 'Casa', 'x1', 'ma-ri-po-sa'] }).length, 2, 'sin repetidas ni inválidas');
  assert.deepEqual(problemasSilabas({ palabras: ['casa', ' '] }), []);
  assert.ok(problemasSilabas({ palabras: ['c4sa'] })[0].includes('«c4sa» no se puede usar'));
  assert.ok(problemasSilabas({ rondas: 99 })[0].includes('entre 3 y 15'));
  assert.ok(MAX_LETRAS >= 12);
});

test('cortar: acierta solo con los cortes exactos', () => {
  const r = generarRonda('cortar', configDe({}), () => 0);
  assert.equal(r.tipo, 'cortar');
  assert.equal(evaluarRespuesta(r, [...r.cortes].reverse()), true, 'el orden no importa');
  assert.equal(evaluarRespuesta(r, [...r.cortes, 99]), false);
  const m = { tipo: 'cortar', silabas: ['ma', 'no'], cortes: [2] };
  assert.equal(evaluarRespuesta(m, []), false);
  assert.equal(evaluarRespuesta(m, [1]), false);
  assert.match(pistaRonda(m, []), /Faltan cortes/);
  assert.match(pistaRonda(m, [1, 2]), /Sobran cortes/);
  assert.match(pistaRonda(m, [1]), /alguno está en otro lugar/);
});

test('contar y partida', () => {
  for (let s = 1; s <= 200; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('contar', configDe({ nivel }), semilla(s));
    assert.equal(r.opciones[r.correcta], r.silabas.length);
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    assert.equal(r.silabas.join(''), r.palabra);
  }
  const p = generarPartida(configDe({ rondas: 4, palabras: ['casa', 'mariposa'] }), semilla(2));
  assert.ok(p.every((r) => ['casa', 'mariposa'].includes(r.palabra)), 'usa solo las del docente');
  assert.deepEqual(p.map((r) => r.tipo), ['cortar', 'contar', 'cortar', 'contar']);
  assert.equal(explicacionRonda({ palabra: 'casa', silabas: ['ca', 'sa'] }), 'casa → ca - sa: 2 sílabas.');
  assert.equal(explicacionRonda({ palabra: 'sol', silabas: ['sol'] }), 'sol → sol: 1 sílaba.');
});

test('ayudaCortar: con guía dice cuántos cortes lleva la palabra', async () => {
  const { ayudaCortar } = await import('../src/dominio/juegos/silabasLogica.js');
  assert.match(ayudaCortar({ guia: true, cortes: [2] }), /2 sílabas: pon 1 corte\./);
  assert.match(ayudaCortar({ guia: true, cortes: [2, 4] }), /3 sílabas: pon 2 cortes/);
  assert.match(ayudaCortar({ guia: true, cortes: [] }), /1 sílaba: no lleva cortes/);
  assert.equal(ayudaCortar({ guia: false, cortes: [2] }), 'Toca entre las letras para poner un corte.');
  assert.equal(generarRonda('cortar', configDe({ nivel: 'dificil' }), () => 0).guia, false);
  assert.equal(generarRonda('cortar', configDe({}), () => 0).guia, true);
});
