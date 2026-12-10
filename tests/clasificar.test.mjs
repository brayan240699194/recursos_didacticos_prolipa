import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_ELEMENTOS, TEMAS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, itemsPropios, problemasClasificar } from '../src/dominio/juegos/clasificarLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('temas: cada grupo tiene elementos y todo elemento tiene un grupo válido', () => {
  for (const [id, t] of Object.entries(TEMAS)) {
    assert.ok(t.grupos.length >= 2 && t.grupos.length <= 4, id);
    assert.ok(t.items.every(([, n, g]) => n && t.grupos.includes(g)), id);
    for (const g of t.grupos) assert.ok(t.items.filter((i) => i[2] === g).length >= 2, `${id}/${g} necesita 2 o más`);
    assert.equal(new Set(t.items.map((i) => i[1])).size, t.items.length);
  }
});

test('elementos del docente y problemas', () => {
  const { items, grupos } = itemsPropios({ pares: [['Sol', 'Día'], ['Luna', 'Noche'], ['', 'x'], ['sol', 'Noche'], ['Café', '']] });
  assert.equal(items.length, 2);
  assert.deepEqual(grupos, ['Día', 'Noche']);
  assert.deepEqual(problemasClasificar({}), []);
  assert.ok(problemasClasificar({ pares: [['a', 'x'], ['b', 'y']] })[0].includes(`al menos ${MIN_ELEMENTOS}`));
  assert.ok(problemasClasificar({ pares: [['a', 'x'], ['b', 'x'], ['c', 'x'], ['d', 'x']] })[0].includes('al menos 2 grupos'));
  assert.ok(problemasClasificar({ pares: [['a', '1'], ['b', '2'], ['c', '3'], ['d', '4'], ['e', '5']] }).some((p) => p.includes('máximo')));
  assert.ok(problemasClasificar({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('la respuesta correcta es el grupo del elemento', () => {
  for (let s = 1; s <= 400; s++) {
    const r = generarRonda(configDe({}), semilla(s));
    const t = Object.values(TEMAS).find((x) => x.nombre === r.tema);
    assert.ok(t.items.some(([, n, g]) => n === r.nombre && g === r.grupo));
    assert.equal(r.opciones[r.correcta], r.grupo);
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, (r.correcta + 1) % r.opciones.length), false);
  }
  assert.equal(explicacionRonda({ nombre: 'Perro', grupo: 'Ser vivo' }), '«Perro» pertenece al grupo «Ser vivo».');
});

test('con grupos propios solo salen esos', () => {
  const pares = [['Sol', 'Día'], ['Luna', 'Noche'], ['Estrella', 'Noche'], ['Almuerzo', 'Día']];
  const p = generarPartida(configDe({ pares, nombreTema: 'Día y noche', rondas: 8 }), semilla(1));
  assert.equal(p.length, 8);
  assert.ok(p.every((r) => r.tema === 'Día y noche' && r.opciones.join() === 'Día,Noche'));
  assert.ok(p.every((r) => pares.some((x) => x[0] === r.nombre)), 'solo elementos del docente');
});
