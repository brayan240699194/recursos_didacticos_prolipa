import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AREAS, AREA_DE_MATERIA, CATALOGO_VERSION, LECCIONES_REUBICADAS, migrarCatalogo } from '../src/dominio/contenido/catalogo.js';

const data = JSON.parse(readFileSync(new URL('../public/curriculo-data.json', import.meta.url), 'utf8'));
const lecciones = (d) => d.grados.flatMap((g) => g.unidades.flatMap((u) => u.lecciones));
const areaDe = (d, modulo) => d.materias.find((m) => m.id === modulo)?.area;

test('el JSON base ya usa el catálogo vigente y cada materia está en un área existente', () => {
  assert.equal(data.catalogo, CATALOGO_VERSION);
  assert.deepEqual(data.areas.map((a) => a.id), AREAS.map((a) => a.id));
  for (const m of data.materias) assert.ok(data.areas.some((a) => a.id === m.area), `${m.id} → ${m.area}`);
  for (const [id, area] of Object.entries(AREA_DE_MATERIA)) assert.equal(areaDe(data, id), area, id);
  assert.equal(migrarCatalogo(data), data, 'no vuelve a migrar');
});

test('Lengua y Literatura solo tiene contenido en español (sin inglés ni señas)', () => {
  const lengua = data.materias.filter((m) => m.area === 'lengua').map((m) => m.id);
  assert.deepEqual(lengua.sort(), ['comunicacion', 'ortografia']);
  for (const l of lecciones(data).filter((x) => lengua.includes(x.modulo))) {
    for (const a of l.actividades) {
      assert.notEqual(a.tipo, 'senas', l.titulo);
      assert.ok(!a.idioma || a.idioma.startsWith('es'), `${l.titulo}: ${a.idioma}`);
    }
  }
  assert.equal(areaDe(data, 'ingles'), 'extranjera');
  assert.equal(areaDe(data, 'senas'), 'inclusion');
});

test('las lecciones de inglés y señas están en su asignatura', () => {
  for (const l of lecciones(data)) {
    if (l.modulo === 'mixta') continue;
    if (l.actividades.length && l.actividades.every((a) => a.idioma === 'en-US')) assert.equal(l.modulo, 'ingles', l.titulo);
    if (l.actividades.some((a) => a.tipo === 'senas')) assert.equal(l.modulo, 'senas', l.titulo);
    if (l.actividades.some((a) => a.simulador === 'fracciones')) assert.equal(l.modulo, 'matematica', l.titulo);
  }
});

test('migra contenido publicado con la organización anterior y respeta lo creado en el admin', () => {
  const viejo = {
    areas: [{ id: 'lenguaje', nombre: 'Lenguaje y comunicación' }, { id: 'stem', nombre: 'STEM' }, { id: 'arte', nombre: 'Arte y cultura' }],
    materias: [
      { id: 'ingles', area: 'lenguaje' },
      { id: 'senas', area: 'lenguaje' },
      { id: 'comunicacion', area: 'lenguaje' },
      { id: 'ciencia', area: 'stem' },
      { id: 'matematica', area: 'stem' },
      { id: 'musica', area: 'arte' }, // materia creada en el admin
      { id: 'robotica', area: 'arte' }, // reubicada a propósito por el admin
    ],
    grados: [{ id: 'g2', unidades: [{ id: 'g2-u1', lecciones: [{ id: 'g2-u1-l4', modulo: 'ciencia' }, { id: 'g2-u1-l1', modulo: 'ciencia' }] }] }],
  };
  const copia = JSON.parse(JSON.stringify(viejo));
  const n = migrarCatalogo(viejo);
  assert.deepEqual(viejo, copia, 'no modifica el original');
  assert.equal(n.catalogo, CATALOGO_VERSION);
  assert.ok(n.areas.some((a) => a.id === 'arte'), 'conserva áreas propias');
  assert.ok(!n.areas.some((a) => a.id === 'lenguaje' || a.id === 'stem'));
  const area = Object.fromEntries(n.materias.map((m) => [m.id, m.area]));
  assert.deepEqual(area, { ingles: 'extranjera', senas: 'inclusion', comunicacion: 'lengua', ciencia: 'ciencias', matematica: 'matematica', musica: 'arte', robotica: 'arte' });
  const [l4, l1] = n.grados[0].unidades[0].lecciones;
  assert.equal(l4.modulo, LECCIONES_REUBICADAS['g2-u1-l4']);
  assert.equal(l1.modulo, 'ciencia');
  assert.equal(migrarCatalogo(n), n);
});
