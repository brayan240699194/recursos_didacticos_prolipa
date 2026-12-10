import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODOS, NIVELES, ORGANOS, SISTEMAS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, organosDe, pistaRonda, problemasOrganos } from '../src/dominio/juegos/organosLogica.js';
import { ORGANOS_DIBUJO } from '../src/dominio/juegos/organosGeometria.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('hay 9 órganos con datos completos y dibujo', () => {
  assert.equal(ORGANOS.length, 9);
  assert.equal(new Set(ORGANOS.map((o) => o.id)).size, 9);
  assert.equal(new Set(ORGANOS.map((o) => o.funcion)).size, 9, 'dos órganos con la misma función');
  for (const o of ORGANOS) {
    assert.ok(o.nombre && o.funcion && SISTEMAS[o.sistema]);
    assert.ok(ORGANOS_DIBUJO[o.id]?.principal.d.startsWith('M'), `falta el dibujo de ${o.id}`);
  }
});

test('niveles: cantidad de órganos', () => {
  assert.deepEqual(Object.keys(NIVELES).map((n) => organosDe(n).length), [5, 7, 9]);
});

test('configuración y validación', () => {
  assert.equal(configDe({ modo: 'xx' }).modo, 'mixto');
  assert.deepEqual(problemasOrganos({ rondas: 8 }), []);
  assert.ok(problemasOrganos({ rondas: 99 }).length > 0);
});

test('las partidas generan rondas válidas en todos los modos y niveles', () => {
  for (const modo of Object.keys(MODOS)) for (const nivel of Object.keys(NIVELES)) {
    const partida = generarPartida({ modo, nivel, rondas: 12 }, semilla(5));
    assert.equal(partida.length, 12);
    for (const ronda of partida) {
      assert.ok(organosDe(nivel).some((o) => o.id === ronda.organo));
      assert.ok(explicacionRonda(ronda) && pistaRonda(ronda, ronda.organo));
      if (ronda.tipo === 'ubicar') { assert.ok(evaluarRespuesta(ronda, ronda.organo)); assert.ok(!evaluarRespuesta(ronda, 'nada')); }
      else { assert.ok(evaluarRespuesta(ronda, ronda.correcta)); assert.equal(new Set(ronda.opciones).size, ronda.opciones.length); }
    }
  }
});

test('la concordancia (singular y plural) y las respuestas correctas', () => {
  const r = semilla(1);
  const pulmones = { nivel: 'dificil' };
  for (let i = 0; i < 40; i++) {
    const ronda = generarRonda('funcion', pulmones, r);
    const o = ORGANOS.find((x) => x.id === ronda.organo);
    assert.ok(ronda.pregunta.includes(o.plural ? 'sirven' : 'sirve'));
    assert.equal(ronda.opciones[ronda.correcta], o.funcion);
  }
  const s = generarRonda('sistema', pulmones, semilla(2));
  assert.equal(s.opciones[s.correcta], ORGANOS.find((x) => x.id === s.organo).sistema);
});
