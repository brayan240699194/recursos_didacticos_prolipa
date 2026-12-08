import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agregarActividad, crearLeccionCon, ejemploDeTipo, leccionesDe, usosPorTipo } from '../src/dominio/contenido/plantillas.js';
import { validarCurriculo } from '../src/dominio/contenido/validacion.js';

const base = JSON.parse(readFileSync(new URL('../public/curriculo-data.json', import.meta.url), 'utf8'));
let n = 0;
const nuevoId = (p) => `${p}-t${++n}`;

test('usosPorTipo cuenta las actividades por tipo', () => {
  const u = usosPorTipo(base);
  assert.ok(u.globos > 0 && u.unir > 0);
  assert.equal(u['no-existe'], undefined);
});

test('ejemploDeTipo toma una actividad real y no comparte referencias', () => {
  const e = ejemploDeTipo(base, 'unir');
  assert.equal(e.actividad.tipo, 'unir');
  assert.ok(e.origen.leccion && e.origen.grado);
  e.actividad.pares.push(['x', 'y']);
  assert.notDeepEqual(ejemploDeTipo(base, 'unir').actividad, e.actividad);
});

test('sin ejemplos, una plantilla de preguntas se rellena con preguntas reales', () => {
  const e = ejemploDeTipo(base, 'tipo-sin-uso', { tipo: 'tipo-sin-uso', titulo: '', preguntas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] });
  assert.equal(e.origen, null);
  assert.ok(e.actividad.preguntas.length >= 1 && e.actividad.preguntas.every((p) => p.pregunta));
  assert.equal(ejemploDeTipo(base, 'tipo-sin-uso', { tipo: 'x', mapa: [] }), null);
});

test('agregarActividad la pone al final de la lección indicada sin tocar el original', () => {
  const g = base.grados[0];
  const l = g.unidades[0].lecciones[0];
  const d = agregarActividad(base, l.id, { tipo: 'desliza', afirmaciones: [{ texto: 'a', verdadero: true }] });
  const l2 = d.grados[0].unidades[0].lecciones[0];
  assert.equal(l2.actividades.length, l.actividades.length + 1);
  assert.equal(l2.actividades.at(-1).tipo, 'desliza');
  assert.equal(base.grados[0].unidades[0].lecciones[0].actividades.length, l.actividades.length);
});

test('crearLeccionCon usa la unidad de la asignatura o crea una nueva; el resultado es válido', () => {
  const g = base.grados[0];
  const m = base.materias.find((x) => leccionesDe(base, g.id, x.id).length);
  const antes = leccionesDe(base, g.id, m.id).length;
  const act = ejemploDeTipo(base, 'memoria').actividad;
  const r = crearLeccionCon(base, g.id, m, act, { nuevoId });
  assert.equal(leccionesDe(r.data, g.id, m.id).length, antes + 1);
  assert.equal(r.data.grados[0].unidades.length, g.unidades.length);
  assert.deepEqual(validarCurriculo(r.data), []);

  const sinUso = base.materias.find((x) => !leccionesDe(base, g.id, x.id).length && !g.unidades.some((u) => u.materia === x.id));
  const r2 = crearLeccionCon(base, g.id, sinUso, act, { nuevoId, titulo: 'Prueba' });
  assert.equal(r2.data.grados[0].unidades.length, g.unidades.length + 1);
  assert.deepEqual(leccionesDe(r2.data, g.id, sinUso.id).map((l) => l.titulo), ['Prueba']);
  assert.deepEqual(validarCurriculo(r2.data), []);
});
