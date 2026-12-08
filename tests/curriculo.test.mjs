import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { conDemos, esCurriculoValido } from '../src/dominio/contenido/curriculo.js';
import { normalizarPreguntas } from '../src/dominio/ia/preguntas.js';

const base = JSON.parse(readFileSync(new URL('../public/curriculo-data.json', import.meta.url), 'utf8'));
const ids = (d) => d.grados.flatMap((g) => g.unidades.flatMap((u) => u.lecciones.map((l) => l.id)));

test('esCurriculoValido acepta el JSON base y rechaza estructuras rotas', () => {
  assert.equal(esCurriculoValido(base), true);
  for (const malo of [null, {}, { grados: [], materias: [] }, { grados: [{ id: 'g1' }], materias: [] }, { grados: [{ id: 'g1', unidades: [{ id: 'u' }] }], materias: [] }])
    assert.equal(esCurriculoValido(malo), false, JSON.stringify(malo));
});

test('conDemos agrega las lecciones demo y asignaturas que falten, sin duplicar', () => {
  const demos = ids(base).filter((id) => id.includes('-demo-'));
  const sinDemos = {
    ...base,
    materias: base.materias.slice(1),
    grados: base.grados.map((g) => ({ ...g, unidades: g.unidades.map((u) => ({ ...u, lecciones: u.lecciones.filter((l) => !l.id.includes('-demo-')) })) })),
  };
  const out = conDemos(sinDemos, base);
  for (const id of demos) assert.ok(ids(out).includes(id), id);
  assert.ok(out.materias.some((m) => m.id === base.materias[0].id));
  const otraVez = conDemos(out, base);
  assert.equal(ids(otraVez).length, new Set(ids(otraVez)).size, 'sin lecciones repetidas');
});

test('conDemos oculta los tipos de actividad retirados', () => {
  const g = base.grados[0];
  const l = g.unidades[0].lecciones[0];
  const publicado = {
    ...base,
    grados: [{ ...g, unidades: [{ ...g.unidades[0], lecciones: [{ ...l, actividades: [{ tipo: 'tildes' }, ...l.actividades] }, { ...l, id: 'solo-retiradas', actividades: [{ tipo: 'entrenar-ia' }] }] }] }],
  };
  const out = conDemos(publicado, base);
  const lecciones = out.grados[0].unidades[0].lecciones;
  assert.ok(!lecciones.some((x) => x.id === 'solo-retiradas'));
  assert.ok(lecciones.every((x) => x.actividades.every((a) => a.tipo !== 'tildes')));
});

test('normalizarPreguntas descarta inválidas y mantiene la respuesta correcta al mezclar', () => {
  const r = normalizarPreguntas(
    [
      { pregunta: ' 2+2 ', opciones: ['3', '4', '5', ' '], correcta: 1, pista: ' suma ' },
      { pregunta: 'sin opciones', opciones: ['a'], correcta: 0 },
      { pregunta: '', opciones: ['a', 'b'], correcta: 0 },
      { pregunta: 'fuera de rango', opciones: ['a', 'b'], correcta: 5 },
    ],
    10,
    () => 0,
  );
  assert.equal(r.length, 1);
  assert.equal(r[0].pregunta, '2+2');
  assert.equal(r[0].opciones.length, 3);
  assert.equal(r[0].opciones[r[0].correcta], '4');
  assert.equal(r[0].pista, 'suma');
});
