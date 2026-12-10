import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumenCurriculo } from '../src/dominio/contenido/resumen.js';

const base = JSON.parse(readFileSync(new URL('../public/curriculo-data.json', import.meta.url), 'utf8'));
const clon = (o) => JSON.parse(JSON.stringify(o));

test('el resumen cuenta grados, lecciones y actividades del contenido base', () => {
  const r = resumenCurriculo(base);
  assert.equal(r.grados.total, base.grados.length);
  assert.equal(r.porGrado.length, base.grados.length);
  assert.ok(r.lecciones.visibles > 0 && r.lecciones.visibles <= r.lecciones.total);
  assert.ok(r.actividades.visibles >= r.lecciones.visibles);
  assert.equal(r.porGrado.reduce((n, g) => n + g.lecciones, 0), r.lecciones.visibles);
  assert.equal(r.pareja.total, 7);
});

test('lo oculto no cuenta como visible, en cascada', () => {
  const d = clon(base);
  d.grados[0].visible = false;
  const r = resumenCurriculo(d);
  const antes = resumenCurriculo(base);
  assert.equal(r.grados.visibles, antes.grados.visibles - 1);
  assert.equal(r.porGrado[0].lecciones, 0);
  assert.equal(r.lecciones.total, antes.lecciones.total);
  assert.ok(r.lecciones.visibles < antes.lecciones.visibles);
});

test('juegos en pareja: activos y preguntas propias', () => {
  const d = clon(base);
  d.pareja = { juegos: { raya: { visible: false }, cohetes: { preguntas: { g1: [{ pregunta: '¿2+2?', opciones: ['4', '5'], correcta: 0 }] } } } };
  const r = resumenCurriculo(d);
  assert.equal(r.pareja.activos, 6);
  assert.equal(r.pareja.propias, 1);
  d.pareja.visible = false;
  assert.equal(resumenCurriculo(d).pareja.activos, 0);
});

test('no se rompe sin datos', () => {
  const r = resumenCurriculo(null);
  assert.equal(r.grados.total, 0);
  assert.equal(r.lecciones.visibles, 0);
});

test('etapaDe: agrupa los grados por etapa', async () => {
  const { etapaDe } = await import('../src/dominio/contenido/resumen.js');
  assert.equal(etapaDe(1), 'Básica elemental');
  assert.equal(etapaDe(4), 'Básica elemental');
  assert.equal(etapaDe(5), 'Básica media');
  assert.equal(etapaDe(8), 'Básica superior');
  assert.equal(etapaDe(10), 'Básica superior');
  assert.equal(etapaDe(11), 'Bachillerato');
  assert.equal(etapaDe(13), 'Bachillerato');
});
