import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODOS, PAISES, SUBREGIONES, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, pistaRonda, paisesDe, problemasMapaAmerica } from '../src/dominio/juegos/mapaAmericaLogica.js';
import { GEOMETRIA_AMERICA } from '../src/dominio/juegos/mapaAmericaGeometria.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('América tiene 35 países con datos completos y silueta', () => {
  assert.equal(PAISES.length, 35);
  assert.equal(new Set(PAISES.map((p) => p.id)).size, 35);
  assert.equal(new Set(PAISES.map((p) => p.capital)).size, 35);
  const cuenta = (r) => PAISES.filter((p) => p.subregion === r).length;
  assert.deepEqual([cuenta('norte'), cuenta('centro'), cuenta('caribe'), cuenta('sur')], [3, 7, 13, 12]);
  for (const p of PAISES) {
    assert.ok(SUBREGIONES[p.subregion] && p.capital && p.nombre);
    assert.ok(GEOMETRIA_AMERICA[p.id]?.d.startsWith('M'), `falta la silueta de ${p.id}`);
  }
});

test('niveles: cantidad de países', () => {
  assert.deepEqual([paisesDe('facil').length, paisesDe('medio').length, paisesDe('dificil').length], [12, 24, 35]);
});

test('configuración y validación', () => {
  assert.equal(configDe({ modo: 'xx' }).modo, 'mixto');
  assert.deepEqual(problemasMapaAmerica({ rondas: 8 }), []);
  assert.ok(problemasMapaAmerica({ rondas: 99 }).length > 0);
});

test('las partidas generan rondas válidas en todos los modos y niveles', () => {
  for (const modo of Object.keys(MODOS)) for (const nivel of ['facil', 'medio', 'dificil']) {
    const partida = generarPartida({ modo, nivel, rondas: 10 }, semilla(7));
    assert.equal(partida.length, 10);
    for (const ronda of partida) {
      assert.ok(paisesDe(nivel).some((p) => p.id === ronda.pais));
      assert.ok(explicacionRonda(ronda) && pistaRonda(ronda, ronda.pais));
      if (ronda.tipo === 'ubicar') { assert.ok(evaluarRespuesta(ronda, ronda.pais)); assert.ok(!evaluarRespuesta(ronda, 'XXX')); }
      else { assert.ok(evaluarRespuesta(ronda, ronda.correcta)); assert.equal(new Set(ronda.opciones).size, ronda.opciones.length); }
    }
  }
});

test('capital: la opción correcta es la capital del país', () => {
  const r = generarRonda('capital', { nivel: 'dificil' }, semilla(3));
  const p = PAISES.find((x) => x.id === r.pais);
  assert.equal(r.opciones[r.correcta], p.capital);
});
