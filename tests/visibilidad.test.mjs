import { test } from 'node:test';
import assert from 'node:assert/strict';
import { impactoOcultar, soloMateriasDelCurso, soloVisible } from '../src/dominio/contenido/visibilidad.js';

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

test('soloMateriasDelCurso deja en el grado del curso solo sus asignaturas', () => {
  const d = {
    materias: [{ id: 'mat' }, { id: 'len' }, { id: 'arte' }],
    grados: [
      { id: 'g4', unidades: [{ id: 'u1', lecciones: [{ id: 'a', modulo: 'mat' }, { id: 'b', modulo: 'len' }, { id: 'c', modulo: 'arte' }] }] },
      { id: 'g5', unidades: [{ id: 'u2', lecciones: [{ id: 'd', modulo: 'len' }] }] },
    ],
  };
  const f = soloMateriasDelCurso(d, 'g4', ['mat', 'arte']);
  assert.deepEqual(f.grados[0].unidades[0].lecciones.map((l) => l.id), ['a', 'c']);
  assert.equal(f.grados[1], d.grados[1], 'los otros grados no cambian');
  assert.equal(d.grados[0].unidades[0].lecciones.length, 3, 'no modifica el original');
  assert.equal(soloMateriasDelCurso(d, 'g4', null), d, 'sin lista no filtra');
  assert.equal(soloMateriasDelCurso(d, 'g4', []), d, 'lista vacía = el docente aún no eligió');
  assert.equal(soloMateriasDelCurso(d, null, ['mat']), d);
});

test('soloVisible no muestra a los estudiantes los temas sin juegos', () => {
  const d = {
    materias: [{ id: 'm1' }],
    grados: [{ id: 'g1', unidades: [{ id: 'u1', lecciones: [
      { id: 'vacio', modulo: 'm1', actividades: [] },
      { id: 'lleno', modulo: 'm1', actividades: [{ tipo: 'x' }] },
    ] }] }],
  };
  const ids = soloVisible(d).grados[0].unidades[0].lecciones.map((l) => l.id);
  assert.deepEqual(ids, ['lleno']);
});
