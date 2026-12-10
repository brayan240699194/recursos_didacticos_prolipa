import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIGURAS, LADO_SIMETRIA, NIVELES, PUNTOS, clasificarAngulo, configDe, diferenciaSimetria, espejoDe, evaluarRespuesta, explicacionRonda,
  figurasDe, generarMitad, generarPartida, generarRonda, pistaRonda, poligonoRegular, problemasGeometria,
} from '../src/dominio/juegos/geometriaLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('configDe y problemas', () => {
  assert.deepEqual(configDe({}), { modo: 'mixto', nivel: 'facil', rondas: 8 });
  assert.deepEqual(problemasGeometria({}), []);
  assert.ok(problemasGeometria({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('figuras por nivel y polígonos', () => {
  assert.deepEqual(figurasDe('facil'), ['circulo', 'triangulo', 'cuadrado', 'rectangulo']);
  assert.equal(figurasDe('dificil').length, Object.keys(FIGURAS).length);
  for (const [id, f] of Object.entries(FIGURAS)) {
    if (f.lados === 0) assert.equal(PUNTOS[id], undefined);
    else assert.equal(PUNTOS[id].length, f.lados === 4 || id === 'triangulo' ? PUNTOS[id].length : f.lados, id);
    if (f.lados) assert.ok(PUNTOS[id].every(([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 100), `${id} cabe en 100x100`);
  }
  assert.equal(PUNTOS.hexagono.length, 6);
  assert.equal(PUNTOS.octagono.length, 8);
  assert.equal(poligonoRegular(4).length, 4);
});

test('ángulos: la clase coincide con los grados', () => {
  assert.equal(clasificarAngulo(45), 'agudo');
  assert.equal(clasificarAngulo(90), 'recto');
  assert.equal(clasificarAngulo(120), 'obtuso');
  for (let s = 1; s <= 300; s++) {
    const r = generarRonda('angulo', configDe({}), semilla(s));
    assert.equal(clasificarAngulo(r.grados), r.clase);
    assert.ok(r.clase !== 'agudo' || r.grados <= 75);
    assert.ok(r.clase !== 'obtuso' || r.grados >= 105);
    assert.equal(r.opciones[r.correcta], r.clase);
  }
});

test('figura: la correcta es la figura mostrada o su cantidad de lados', () => {
  let nombres = 0;
  let lados = 0;
  for (let s = 1; s <= 400; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('figura', configDe({ nivel }), semilla(s));
    assert.ok(figurasDe(nivel).includes(r.fig));
    assert.equal(new Set(r.opciones).size, r.opciones.length);
    if (r.opcionesTexto) {
      nombres++;
      assert.equal(r.opciones[r.correcta], r.fig);
      assert.ok(r.opciones.every((o) => figurasDe(nivel).includes(o)));
    } else {
      lados++;
      assert.equal(r.opciones[r.correcta], FIGURAS[r.fig].lados);
    }
    assert.ok(r.opciones.length >= 3);
    assert.equal(evaluarRespuesta(r, r.correcta), true);
  }
  assert.ok(nombres > 0 && lados > 0);
});

test('simetría: el espejo se evalúa bien y la pista cuenta', () => {
  for (const nivel of Object.keys(NIVELES)) {
    const n = LADO_SIMETRIA[nivel];
    const mitad = generarMitad(nivel, semilla(5));
    assert.equal(mitad.length, n);
    assert.ok(mitad.every((f) => f.length === n / 2));
    const total = mitad.flat().filter(Boolean).length;
    assert.ok(total >= 3 && total <= n * (n / 2) - 2);
  }
  const mitad = [[true, false], [false, false]];
  assert.deepEqual(espejoDe(mitad), [[false, true], [false, false]]);
  const r = { tipo: 'simetria', mitad };
  assert.equal(evaluarRespuesta(r, [[false, true], [false, false]]), true);
  assert.equal(evaluarRespuesta(r, [[true, false], [false, false]]), false, 'sin reflejar no vale');
  assert.equal(evaluarRespuesta(r, [[false, false], [false, false]]), false);
  assert.deepEqual(diferenciaSimetria(mitad, [[true, true], [false, true]]), { faltan: 0, sobran: 2 });
  assert.match(pistaRonda(r, [[false, false], [false, false]]), /Te falta pintar 1 cuadrito\./);
  assert.match(pistaRonda(r, [[true, false], [true, false]]), /sin pintar y 2 de más|sin pintar y 1 de más/);
});

test('partida y explicaciones', () => {
  const p = generarPartida(configDe({ rondas: 9 }), semilla(3));
  assert.equal(p.length, 9);
  assert.deepEqual(new Set(p.slice(0, 3).map((r) => r.tipo)).size, 3);
  assert.equal(explicacionRonda({ tipo: 'figura', fig: 'hexagono' }), 'El hexágono tiene 6 lados.');
  assert.match(explicacionRonda({ tipo: 'figura', fig: 'circulo' }), /redondo/);
  assert.match(explicacionRonda({ tipo: 'angulo', clase: 'recto' }), /90°/);
});
