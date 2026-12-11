import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoHorario, firmaHorarios, leccionEnHorario, problemasHorario, proximoCambioHorario } from '../src/dominio/contenido/horario.js';
import { soloVisible } from '../src/dominio/contenido/visibilidad.js';

const t = (s) => Date.parse(s);
const act = { tipo: 'quiz', desde: '2026-12-10T08:00', hasta: '2026-12-10T10:00' };

test('horario: antes, durante y después', () => {
  assert.equal(estadoHorario(act, t('2026-12-10T07:59')), 'pronto');
  assert.equal(estadoHorario(act, t('2026-12-10T08:00')), 'abierta');
  assert.equal(estadoHorario(act, t('2026-12-10T10:00')), 'cerrada');
  assert.equal(estadoHorario({ tipo: 'quiz' }, 0), 'abierta');
  assert.equal(estadoHorario({ hasta: '2026-12-10T10:00' }, t('2026-01-01T00:00')), 'abierta');
});

test('horario: la lección sin programación se devuelve igual (misma referencia)', () => {
  const l = { id: 'l', actividades: [{ tipo: 'quiz' }] };
  assert.equal(leccionEnHorario(l, 0), l);
});

test('horario: quita las actividades cerradas y la lección si no queda ninguna', () => {
  const libre = { tipo: 'libre' };
  const l = { id: 'l', actividades: [act, libre] };
  assert.deepEqual(leccionEnHorario(l, t('2026-12-11T00:00')).actividades, [libre]);
  assert.equal(leccionEnHorario({ id: 's', actividades: [act] }, t('2026-12-11T00:00')), null);
  assert.equal(leccionEnHorario(l, t('2026-12-10T09:00')), l);
});

test('horario: soloVisible con hora filtra; sin hora no', () => {
  const d = { materias: [{ id: 'm' }], grados: [{ id: 'g', unidades: [{ id: 'u', lecciones: [{ id: 'l', modulo: 'm', actividades: [act] }] }] }] };
  assert.equal(soloVisible(d).grados[0].unidades[0].lecciones.length, 1);
  assert.equal(soloVisible(d, t('2026-12-09T00:00')).grados[0].unidades[0].lecciones.length, 0);
  assert.equal(soloVisible(d, t('2026-12-10T09:00')).grados[0].unidades[0].lecciones.length, 1);
});

test('horario: próximo cambio y firma', () => {
  const d = { grados: [{ unidades: [{ lecciones: [{ actividades: [act, { tipo: 'x' }] }] }] }] };
  assert.equal(proximoCambioHorario(d, t('2026-12-10T07:00')), t('2026-12-10T08:00'));
  assert.equal(proximoCambioHorario(d, t('2026-12-10T09:00')), t('2026-12-10T10:00'));
  assert.equal(proximoCambioHorario(d, t('2026-12-10T11:00')), null);
  assert.notEqual(firmaHorarios(d, t('2026-12-10T07:00')), firmaHorarios(d, t('2026-12-10T09:00')));
  assert.equal(firmaHorarios(d, t('2026-12-10T08:30')), firmaHorarios(d, t('2026-12-10T09:30')));
});

test('horario: valida fechas', () => {
  assert.deepEqual(problemasHorario(act), []);
  assert.equal(problemasHorario({ desde: '2026-12-10T10:00', hasta: '2026-12-10T08:00' }).length, 1);
  assert.equal(problemasHorario({ desde: 'mañana' }).length, 1);
});
