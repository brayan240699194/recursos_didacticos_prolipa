import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NIVELES, RONDAS_MAX, RONDAS_MIN, anguloHorario, anguloMinutero, clave, configDe, evaluarRespuesta, explicacionRonda,
  generarHora, generarPartida, generarRonda, horaInicial, moverHora, moverMinutos, nombreHora, pasoMinutos, pistaRonda, problemasReloj, puntosReloj,
} from '../src/dominio/juegos/relojLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const valida = (o) => Number.isInteger(o.h) && o.h >= 1 && o.h <= 12 && Number.isInteger(o.m) && o.m >= 0 && o.m <= 59;

test('configDe: valores por defecto y límites', () => {
  assert.deepEqual(configDe({}), { modo: 'mixto', nivel: 'cuartos', rondas: 8 });
  assert.equal(configDe({ rondas: 99 }).rondas, RONDAS_MAX);
  assert.equal(configDe({ rondas: 1 }).rondas, RONDAS_MIN);
  assert.equal(configDe({ rondas: '' }).rondas, 8);
  assert.equal(configDe({ modo: 'x', nivel: 'y' }).nivel, 'cuartos');
  assert.deepEqual(problemasReloj({ rondas: 8 }), []);
  assert.ok(problemasReloj({ rondas: 50 })[0].includes('entre 3 y 15'));
});

test('nombres en español', () => {
  assert.equal(nombreHora({ h: 1, m: 0 }), 'la una en punto');
  assert.equal(nombreHora({ h: 3, m: 0 }), 'las tres en punto');
  assert.equal(nombreHora({ h: 3, m: 15 }), 'las tres y cuarto');
  assert.equal(nombreHora({ h: 3, m: 30 }), 'las tres y media');
  assert.equal(nombreHora({ h: 2, m: 45 }), 'las tres menos cuarto');
  assert.equal(nombreHora({ h: 12, m: 50 }), 'la una menos diez');
  assert.equal(nombreHora({ h: 4, m: 10 }), 'las cuatro y diez');
  assert.equal(nombreHora({ h: 4, m: 7 }), 'las cuatro y 7');
  for (let h = 1; h <= 12; h++) for (let m = 0; m < 60; m++) assert.ok(!/undefined|NaN/.test(nombreHora({ h, m })), `${h}:${m}`);
});

test('ángulos de las manecillas', () => {
  assert.equal(anguloMinutero({ m: 15 }), 90);
  assert.equal(anguloHorario({ h: 3, m: 0 }), 90);
  assert.equal(anguloHorario({ h: 12, m: 0 }), 0);
  assert.equal(anguloHorario({ h: 6, m: 30 }), 195);
});

test('generarHora respeta el nivel', () => {
  for (let s = 1; s <= 300; s++) for (const [n, { paso }] of Object.entries(NIVELES)) {
    const o = generarHora(n, semilla(s));
    assert.ok(valida(o));
    if (paso < 60) assert.equal(o.m % paso, 0, `${n} ${clave(o)}`);
    else assert.equal(o.m, 0);
  }
});

test('leer: la correcta es la del reloj y las opciones no se repiten', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const r = generarRonda('leer', configDe({ nivel }), semilla(s * 7));
    assert.equal(r.opciones.length, 4, `${nivel}`);
    assert.ok(r.opciones.every(valida));
    assert.equal(new Set(r.opciones.map(clave)).size, 4);
    assert.equal(clave(r.opciones[r.correcta]), clave(r.hora));
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, (r.correcta + 1) % 4), false);
  }
});

test('poner: botones con vuelta y respuesta exacta', () => {
  assert.deepEqual(moverHora({ h: 12, m: 10 }, 1), { h: 1, m: 10 });
  assert.deepEqual(moverHora({ h: 1, m: 0 }, -1), { h: 12, m: 0 });
  assert.deepEqual(moverMinutos({ h: 3, m: 55 }, 1, 5), { h: 3, m: 0 });
  assert.deepEqual(moverMinutos({ h: 3, m: 0 }, -1, 15), { h: 3, m: 45 });
  assert.deepEqual(moverMinutos({ h: 3, m: 0 }, 1, 0), { h: 3, m: 0 }, 'en punto: no hay botón de minutos');
  assert.equal(pasoMinutos('hora'), 0);
  assert.equal(pasoMinutos('cinco'), 5);
  const r = { tipo: 'poner', hora: { h: 7, m: 30 } };
  assert.equal(evaluarRespuesta(r, { h: 7, m: 30 }), true);
  assert.equal(evaluarRespuesta(r, { h: 7, m: 0 }), false);
  for (const nivel of Object.keys(NIVELES)) for (let h = 1; h <= 12; h++) {
    const hora = { h, m: 0 };
    assert.ok(!evaluarRespuesta({ tipo: 'poner', hora }, horaInicial(hora, nivel)), 'nunca empieza resuelto');
  }
  assert.match(pistaRonda(r, { h: 7, m: 0 }), /manecilla larga/);
  assert.match(pistaRonda(r, { h: 8, m: 30 }), /manecilla corta/);
});

test('la partida tiene las rondas pedidas y alterna los modos', () => {
  const p = generarPartida(configDe({ rondas: 8 }), semilla(4));
  assert.equal(p.length, 8);
  assert.deepEqual(p.slice(0, 4).map((r) => r.tipo), ['leer', 'poner', 'leer', 'poner']);
  assert.ok(generarPartida(configDe({ modo: 'poner' }), semilla(2)).every((r) => r.tipo === 'poner'));
  for (let s = 1; s <= 30; s++) {
    const q = generarPartida(configDe({ nivel: 'media', rondas: 10 }), semilla(s));
    for (let k = 1; k < q.length; k++) assert.notEqual(clave(q[k].hora), clave(q[k - 1].hora));
  }
});

test('explicación y puntos', () => {
  assert.equal(explicacionRonda({ hora: { h: 3, m: 30 } }), 'Son las tres y media (3:30): la manecilla corta señala cerca del 3 y la larga está en el 6 (30 minutos).');
  assert.match(explicacionRonda({ hora: { h: 5, m: 0 } }), /el 12/);
  assert.equal(puntosReloj({ intento: 1, racha: 3 }).total, 140);
  assert.equal(puntosReloj({ intento: 2, racha: 1 }).total, 50);
});
