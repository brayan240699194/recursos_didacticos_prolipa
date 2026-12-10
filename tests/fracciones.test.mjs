import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEN_MAX,
  DEN_MIN,
  INTENTOS_RONDA,
  RONDAS_MAX,
  RONDAS_MIN,
  clave,
  comparar,
  configDe,
  evaluarRespuesta,
  explicacionRonda,
  fraccionesDe,
  generarPartida,
  generarRonda,
  iguales,
  nombreFraccion,
  nombrePartes,
  parsearFraccion,
  partesPintadas,
  pistaRonda,
  problemasFracciones,
  puntosFraccion,
} from '../src/dominio/juegos/fraccionesLogica.js';

/** Aleatorio repetible (mulberry32). */
function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const propia = (f) => f && Number.isInteger(f.num) && Number.isInteger(f.den) && f.num >= 1 && f.num < f.den && f.den >= 2;

test('parsearFraccion acepta fracciones propias y rechaza lo demás', () => {
  assert.deepEqual(parsearFraccion('3/4'), { num: 3, den: 4 });
  assert.deepEqual(parsearFraccion(' 1 / 12 '), { num: 1, den: 12 });
  for (const mal of ['4/4', '5/4', '0/3', '1/1', '1/0', '1/13', 'a/b', '1/2/3', '', null, '3,4', '1.5/2']) assert.equal(parsearFraccion(mal), null, `«${mal}»`);
});

test('fraccionesDe limpia la lista del docente', () => {
  assert.deepEqual(fraccionesDe({ fracciones: ['1/2', ' 3/4 ', '1/2', 'x', '5/4', ''] }), [{ num: 1, den: 2 }, { num: 3, den: 4 }]);
  assert.deepEqual(fraccionesDe({}), []);
  assert.deepEqual(fraccionesDe({ fracciones: '1/2' }), []);
});

test('configDe pone valores por defecto y respeta los límites', () => {
  assert.deepEqual(configDe({}), { modo: 'mixto', figura: 'mixta', maxDen: 8, rondas: 8, fracciones: [] });
  const c = configDe({ modo: 'pintar', figura: 'barra', maxDenominador: 99, rondas: 1 });
  assert.deepEqual([c.modo, c.figura, c.maxDen, c.rondas], ['pintar', 'barra', DEN_MAX, RONDAS_MIN]);
  assert.equal(configDe({ maxDenominador: 1, rondas: 99 }).maxDen, DEN_MIN);
  assert.equal(configDe({ rondas: 99 }).rondas, RONDAS_MAX);
  assert.equal(configDe({ modo: 'raro', figura: 'cubo' }).modo, 'mixto');
  assert.equal(configDe({ maxDenominador: '', rondas: '' }).maxDen, 8, 'los campos vacíos del formulario usan el valor por defecto');
});

test('problemasFracciones avisa en lenguaje sencillo', () => {
  assert.deepEqual(problemasFracciones({ modo: 'mixto', fracciones: ['1/2', '', ' '], maxDenominador: 6, rondas: 8 }), []);
  assert.deepEqual(problemasFracciones({}), []);
  assert.ok(problemasFracciones({ fracciones: ['5/4'] })[0].includes('«5/4» no es una fracción válida'));
  assert.ok(problemasFracciones({ maxDenominador: 20 })[0].includes('entre 3 y 12'));
  assert.ok(problemasFracciones({ rondas: 50 })[0].includes('entre 3 y 15'));
});

test('comparar e iguales usan el producto cruzado', () => {
  assert.equal(comparar({ num: 3, den: 4 }, { num: 2, den: 3 }), 1);
  assert.equal(comparar({ num: 1, den: 3 }, { num: 1, den: 2 }), -1);
  assert.equal(comparar({ num: 1, den: 2 }, { num: 2, den: 4 }), 0);
  assert.ok(iguales({ num: 2, den: 6 }, { num: 1, den: 3 }));
  assert.equal(iguales({ num: 1, den: 3 }, { num: 1, den: 4 }), false);
});

test('nombres: «un medio», «tres cuartos», «once doceavos»', () => {
  assert.equal(nombreFraccion({ num: 1, den: 2 }), 'un medio');
  assert.equal(nombreFraccion({ num: 2, den: 3 }), 'dos tercios');
  assert.equal(nombreFraccion({ num: 3, den: 4 }), 'tres cuartos');
  assert.equal(nombreFraccion({ num: 5, den: 8 }), 'cinco octavos');
  assert.equal(nombreFraccion({ num: 11, den: 12 }), 'once doceavos');
  assert.equal(nombrePartes(4), 'cuartos');
  for (let den = 2; den <= DEN_MAX; den++) for (let num = 1; num < den; num++) assert.ok(!/undefined|NaN/.test(nombreFraccion({ num, den })), `${num}/${den}`);
});

test('leer: la figura coincide con la respuesta y solo hay UNA opción buena', () => {
  for (let s = 1; s <= 300; s++) {
    const cfg = configDe({ maxDenominador: 3 + (s % 10) });
    const r = generarRonda('leer', cfg, semilla(s));
    assert.equal(r.tipo, 'leer');
    assert.ok(propia(r) && r.den <= cfg.maxDen);
    assert.ok(r.opciones.length >= 2 && r.opciones.length <= 4, `opciones: ${r.opciones.length}`);
    assert.ok(r.opciones.every(propia));
    assert.deepEqual(r.opciones[r.correcta], { num: r.num, den: r.den }, 'la correcta es la fracción pintada');
    assert.equal(r.opciones.filter((o) => iguales(o, r)).length, 1, `solo una vale ${clave(r)}`);
    assert.equal(new Set(r.opciones.map(clave)).size, r.opciones.length, 'sin opciones repetidas');
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, (r.correcta + 1) % r.opciones.length), false);
  }
});

test('comparar: la respuesta correcta es la que dice el producto cruzado', () => {
  let iguales2 = 0;
  for (let s = 1; s <= 400; s++) {
    const cfg = configDe({ maxDenominador: 4 + (s % 9) });
    const r = generarRonda('comparar', cfg, semilla(s));
    assert.ok(propia(r.a) && propia(r.b) && r.a.den <= cfg.maxDen && r.b.den <= cfg.maxDen);
    const c = comparar(r.a, r.b);
    assert.equal(r.correcta, c > 0 ? 0 : c < 0 ? 1 : 2, `${clave(r.a)} vs ${clave(r.b)}`);
    assert.notEqual(clave(r.a), clave(r.b), 'nunca la misma fracción dos veces');
    if (r.correcta === 2) iguales2++;
    assert.equal(evaluarRespuesta(r, r.correcta), true);
  }
  assert.ok(iguales2 > 5 && iguales2 < 120, `hay algunas parejas iguales (${iguales2}) pero no son la mayoría`);
});

test('con una lista del docente solo salen sus fracciones', () => {
  const cfg = configDe({ fracciones: ['1/2', '3/4', '1/4'] });
  const permitidas = new Set(['1/2', '3/4', '1/4']);
  for (let s = 1; s <= 100; s++) {
    for (const tipo of ['leer', 'pintar']) {
      const r = generarRonda(tipo, cfg, semilla(s));
      assert.ok(permitidas.has(clave(r)), `${tipo}: ${clave(r)}`);
    }
    const c = generarRonda('comparar', cfg, semilla(s));
    assert.ok(permitidas.has(clave(c.a)) && permitidas.has(clave(c.b)));
  }
});

test('pintar: acierta con la cantidad exacta de partes, sin importar cuáles', () => {
  const r = { tipo: 'pintar', figura: 'pizza', num: 3, den: 8, pregunta: 'Pinta 3/8' };
  const sel = (...i) => Array.from({ length: 8 }, (_, k) => i.includes(k));
  assert.equal(evaluarRespuesta(r, sel(0, 1, 2)), true);
  assert.equal(evaluarRespuesta(r, sel(1, 4, 7)), true);
  assert.equal(evaluarRespuesta(r, sel(0, 1)), false);
  assert.equal(evaluarRespuesta(r, sel(0, 1, 2, 3)), false);
  assert.equal(evaluarRespuesta(r, sel()), false);
  assert.equal(partesPintadas(sel(0, 5)), 2);
  assert.match(pistaRonda(r, sel(0)), /Pintaste 1 y necesitas 3: te faltan 2/);
  assert.match(pistaRonda(r, sel(0, 1, 2, 3, 4)), /te sobran 2/);
  assert.match(pistaRonda(r, sel(0, 1)), /te falta 1/);
  assert.match(pistaRonda(r, sel(0, 1, 2, 3)), /te sobra 1/);
});

test('una partida tiene las rondas pedidas y en «mixto» se turnan los tres modos', () => {
  const cfg = configDe({ rondas: 9 });
  const p = generarPartida(cfg, semilla(7));
  assert.equal(p.length, 9);
  for (let k = 0; k < 9; k += 3) assert.deepEqual(p.slice(k, k + 3).map((r) => r.tipo).sort(), ['comparar', 'leer', 'pintar']);
  for (const modo of ['leer', 'pintar', 'comparar']) assert.ok(generarPartida(configDe({ modo, rondas: 5 }), semilla(3)).every((r) => r.tipo === modo));
  assert.ok(generarPartida(configDe({ figura: 'pizza' }), semilla(1)).every((r) => r.figura === 'pizza'));
  assert.ok(generarPartida(configDe({ figura: 'barra' }), semilla(1)).every((r) => r.figura === 'barra'));
  const figuras = new Set(generarPartida(configDe({ rondas: 15 }), semilla(2)).map((r) => r.figura));
  assert.deepEqual([...figuras].sort(), ['barra', 'pizza'], '«mixta» usa las dos');
});

test('no se repite la misma fracción en rondas seguidas', () => {
  for (let s = 1; s <= 50; s++) {
    const p = generarPartida(configDe({ modo: 'pintar', rondas: 10, maxDenominador: 6 }), semilla(s));
    for (let k = 1; k < p.length; k++) assert.notEqual(clave(p[k]), clave(p[k - 1]));
  }
});

test('las explicaciones dicen la verdad', () => {
  assert.equal(explicacionRonda({ tipo: 'leer', num: 3, den: 4 }), 'Hay 4 partes iguales y 3 están pintadas: 3/4 (tres cuartos).');
  assert.match(explicacionRonda({ tipo: 'pintar', num: 2, den: 5 }), /Para pintar 2\/5 \(dos quintos\) se pintan 2 de las 5 partes iguales/);
  assert.match(explicacionRonda({ tipo: 'comparar', a: { num: 3, den: 8 }, b: { num: 2, den: 8 }, correcta: 0 }), /mismo tamaño.*3\/8 es mayor que 2\/8/);
  assert.match(explicacionRonda({ tipo: 'comparar', a: { num: 1, den: 8 }, b: { num: 1, den: 4 }, correcta: 1 }), /los cuartos son más grandes que los octavos: 1\/4 es mayor que 1\/8/);
  assert.match(explicacionRonda({ tipo: 'comparar', a: { num: 1, den: 2 }, b: { num: 2, den: 4 }, correcta: 2 }), /valen lo mismo/);
  assert.match(explicacionRonda({ tipo: 'comparar', a: { num: 3, den: 4 }, b: { num: 2, den: 3 }, correcta: 0 }), /3\/4 es mayor que 2\/3/);
});

test('puntos: 100 al primer intento, 50 al segundo, más racha', () => {
  assert.deepEqual(puntosFraccion({ intento: 1, racha: 1 }), { base: 100, racha: 0, total: 100 });
  assert.equal(puntosFraccion({ intento: 2, racha: 1 }).total, 50);
  assert.equal(puntosFraccion({ intento: 1, racha: 3 }).total, 140);
  assert.equal(puntosFraccion({ intento: 1, racha: 99 }).total, 200);
  assert.equal(INTENTOS_RONDA, 2);
});
