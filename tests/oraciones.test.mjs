import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANCO, NIVELES, TIPOS_ORACION, configDe, desordenar, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, oracionesDe, parsearOracion, pistaRonda, problemasOraciones } from '../src/dominio/juegos/oracionesLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('parsearOracion reconoce el tipo y arma la oración final', () => {
  assert.deepEqual(parsearOracion('El gato duerme.'), { oracion: 'El gato duerme', palabras: ['el', 'gato', 'duerme'], clase: 'punto', final: 'El gato duerme.' });
  const p = parsearOracion('¿Dónde está Ana?');
  assert.equal(p.clase, 'pregunta');
  assert.deepEqual(p.palabras, ['dónde', 'está', 'Ana'], 'los nombres propios del medio conservan la mayúscula');
  assert.equal(p.final, '¿Dónde está Ana?');
  assert.equal(parsearOracion('¡qué susto!').final, '¡Qué susto!');
  assert.equal(parsearOracion('Mi casa es grande').final, 'Mi casa es grande.');
  assert.equal(parsearOracion('Hola, amigo mío.').palabras.length, 3);
  for (const mal of ['', 'Hola', '   ', 'uno dos tres cuatro cinco seis siete ocho nueve diez once', null, 'Esto ¿es? raro']) assert.equal(parsearOracion(mal), null, `«${mal}»`);
});

test('todo el banco es válido y su nivel coincide con la cantidad de palabras', () => {
  const rango = { facil: [2, 4], medio: [5, 6], dificil: [7, 10] };
  for (const [nivel, lista] of Object.entries(BANCO)) for (const t of lista) {
    const o = parsearOracion(t);
    assert.ok(o, t);
    assert.ok(o.palabras.length >= rango[nivel][0] && o.palabras.length <= rango[nivel][1], `${nivel}: ${t} (${o.palabras.length})`);
  }
  for (const nivel of Object.keys(NIVELES)) assert.ok(BANCO[nivel].some((t) => t.startsWith('¿')) && BANCO[nivel].some((t) => t.startsWith('¡')) && BANCO[nivel].some((t) => /\.$/.test(t)), `${nivel} tiene los tres tipos`);
});

test('lista del docente y problemas', () => {
  assert.equal(oracionesDe({ oraciones: ['El gato duerme.', 'el gato duerme', '¿Dónde está Ana?', 'Hola'] }).length, 2, 'sin repetidas ni inválidas');
  assert.deepEqual(problemasOraciones({ oraciones: ['El gato duerme.', ' '] }), []);
  assert.ok(problemasOraciones({ oraciones: ['Hola'] })[0].includes('no se puede usar'));
  assert.ok(problemasOraciones({ rondas: 0 })[0].includes('entre 3 y 15'));
});

test('desordenar nunca devuelve el mismo orden', () => {
  for (let s = 1; s <= 200; s++) {
    const a = ['el', 'gato', 'duerme', 'mucho'];
    assert.notDeepEqual(desordenar(a, semilla(s)), a);
  }
  assert.notDeepEqual(desordenar(['a', 'b'], () => 0), ['a', 'b']);
});

test('ordenar: acierta solo con el orden exacto (también con palabras repetidas)', () => {
  const r = generarRonda('ordenar', configDe({ oraciones: ['El perro y el gato juegan.'] }), semilla(1));
  assert.equal(r.tipo, 'ordenar');
  assert.deepEqual([...r.mezcladas].sort(), [...r.palabras].sort());
  assert.equal(evaluarRespuesta(r, r.palabras), true);
  assert.equal(evaluarRespuesta(r, r.mezcladas), false);
  assert.equal(evaluarRespuesta(r, r.palabras.slice(0, -1)), false);
  const m = { tipo: 'ordenar', palabras: ['el', 'gato', 'duerme'] };
  assert.match(pistaRonda(m, ['el', 'duerme']), /primeras 1 palabra va bien|primeras 1 palabra/);
  assert.match(pistaRonda(m, ['gato']), /qué palabra va primero/);
  assert.match(pistaRonda(m, ['el', 'gato', 'x']), /primeras 2 palabras van bien/);
});

test('signos: la correcta es el tipo de la oración', () => {
  for (let s = 1; s <= 200; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('signos', configDe({ nivel }), semilla(s));
    assert.equal(r.tipo, 'signos');
    assert.equal(TIPOS_ORACION[r.correcta], r.clase);
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, (r.correcta + 1) % 3), false);
  }
  assert.match(explicacionRonda({ final: '¿Dónde está Ana?', clase: 'pregunta' }), /¿Dónde está Ana\?» Empieza con mayúscula y es una pregunta/);
  assert.deepEqual(generarPartida(configDe({ rondas: 4 }), semilla(2)).map((r) => r.tipo), ['ordenar', 'signos', 'ordenar', 'signos']);
});
