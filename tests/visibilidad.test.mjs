import { test } from 'node:test';
import assert from 'node:assert/strict';
import { impactoOcultar, soloVisible } from '../src/dominio/contenido/visibilidad.js';

const datos = () => ({
  materias: [{ id: 'mat' }, { id: 'len', visible: false }],
  grados: [
    {
      id: 'g1',
      unidades: [
        { id: 'u1', lecciones: [{ id: 'l1', modulo: 'mat' }, { id: 'l2', modulo: 'len' }] },
        { id: 'u2', visible: false, lecciones: [{ id: 'l3', modulo: 'mat' }] },
      ],
    },
    { id: 'g2', visible: false, unidades: [{ id: 'u3', lecciones: [{ id: 'l4', modulo: 'mat' }] }] },
  ],
});

test('oculta en cascada grados, unidades y lecciones de asignaturas ocultas', () => {
  const v = soloVisible(datos());
  assert.deepEqual(v.grados.map((g) => g.id), ['g1']);
  assert.deepEqual(v.grados[0].unidades.map((u) => u.id), ['u1']);
  assert.deepEqual(v.grados[0].unidades[0].lecciones.map((l) => l.id), ['l1']);
  assert.deepEqual(v.materias.map((m) => m.id), ['mat']);
});

test('no modifica el original (los registros se conservan)', () => {
  const d = datos();
  soloVisible(d);
  assert.equal(d.grados.length, 2);
  assert.equal(d.grados[0].unidades[0].lecciones.length, 2);
});

test('sin marcas de visibilidad, todo se ve', () => {
  const d = { materias: [{ id: 'a' }], grados: [{ id: 'g', unidades: [{ id: 'u', lecciones: [{ id: 'l', modulo: 'a' }] }] }] };
  assert.deepEqual(soloVisible(d), d);
});

test('calcula el impacto de ocultar', () => {
  const d = datos();
  assert.deepEqual(impactoOcultar(d, 'grado', 'g1'), { unidades: 2, lecciones: 3 });
  assert.deepEqual(impactoOcultar(d, 'unidad', 'u1'), { unidades: 0, lecciones: 2 });
  assert.deepEqual(impactoOcultar(d, 'materia', 'mat'), { unidades: 0, lecciones: 3 });
});

test('un grado puede ocultar una asignatura solo para él', () => {
  const d = datos();
  d.grados[0].materiasOcultas = ['mat'];
  d.grados[1].visible = true;
  const v = soloVisible(d);
  assert.deepEqual(v.grados[0].unidades[0].lecciones.map((l) => l.id), []);
  assert.deepEqual(v.grados[1].unidades[0].lecciones.map((l) => l.id), ['l4']);
  assert.deepEqual(v.materias.map((m) => m.id), ['mat']);
  assert.deepEqual(impactoOcultar(d, 'materia-grado', { grado: 'g1', materia: 'mat' }), { unidades: 0, lecciones: 2 });
});
