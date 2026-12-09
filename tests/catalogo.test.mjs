import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CATALOGO_VERSION, LECCIONES_REUBICADAS, migrarCatalogo } from '../src/dominio/contenido/catalogo.js';

const data = JSON.parse(readFileSync(new URL('../public/curriculo-data.json', import.meta.url), 'utf8'));
const lecciones = (d) => d.grados.flatMap((g) => g.unidades.flatMap((u) => u.lecciones));

test('el JSON base ya usa el catálogo vigente, sin áreas', () => {
  assert.equal(data.catalogo, CATALOGO_VERSION);
  assert.equal('areas' in data, false);
  for (const m of data.materias) assert.equal('area' in m, false, m.id);
  assert.equal(migrarCatalogo(data), data, 'no vuelve a migrar');
});

test('Lengua y Literatura y Ortografía solo tienen contenido en español (sin inglés ni señas)', () => {
  for (const l of lecciones(data).filter((x) => ['comunicacion', 'ortografia'].includes(x.modulo))) {
    for (const a of l.actividades) {
      assert.notEqual(a.tipo, 'senas', l.titulo);
      assert.ok(!a.idioma || a.idioma.startsWith('es'), `${l.titulo}: ${a.idioma}`);
    }
  }
});

test('las lecciones de inglés y señas están en su asignatura', () => {
  for (const l of lecciones(data)) {
    if (l.modulo === 'mixta') continue;
    if (l.actividades.length && l.actividades.every((a) => a.idioma === 'en-US')) assert.equal(l.modulo, 'ingles', l.titulo);
    if (l.actividades.some((a) => a.tipo === 'senas')) assert.equal(l.modulo, 'senas', l.titulo);
    if (l.actividades.some((a) => a.simulador === 'fracciones')) assert.equal(l.modulo, 'matematica', l.titulo);
  }
});

test('migra contenido de la v1: quita áreas y reubica lecciones', () => {
  const viejo = {
    areas: [{ id: 'lenguaje', nombre: 'Lenguaje y comunicación' }],
    materias: [{ id: 'ciencia', area: 'stem' }, { id: 'matematica', area: 'stem' }, { id: 'musica' }],
    grados: [{ id: 'g2', unidades: [{ id: 'g2-u1', lecciones: [{ id: 'g2-u1-l4', modulo: 'ciencia' }, { id: 'g2-u1-l1', modulo: 'ciencia' }] }] }],
  };
  const copia = JSON.parse(JSON.stringify(viejo));
  const n = migrarCatalogo(viejo);
  assert.deepEqual(viejo, copia, 'no modifica el original');
  assert.equal(n.catalogo, CATALOGO_VERSION);
  assert.equal('areas' in n, false);
  assert.deepEqual(n.materias, [{ id: 'ciencia' }, { id: 'matematica' }, { id: 'musica' }]);
  const [l4, l1] = n.grados[0].unidades[0].lecciones;
  assert.equal(l4.modulo, LECCIONES_REUBICADAS['g2-u1-l4']);
  assert.equal(l1.modulo, 'ciencia');
  assert.equal(migrarCatalogo(n), n);
});

test('migra contenido de la v2: quita áreas pero respeta las lecciones que movió el docente', () => {
  const v2 = {
    catalogo: 2,
    areas: [{ id: 'lengua', nombre: 'Lengua y Literatura' }],
    materias: [{ id: 'ciencia', area: 'ciencias', nombre: 'Ciencias' }, { id: 'matematica', area: 'matematica' }],
    grados: [{ id: 'g2', unidades: [{ id: 'g2-u1', lecciones: [{ id: 'g2-u1-l4', modulo: 'ciencia' }] }] }],
  };
  const n = migrarCatalogo(v2);
  assert.equal('areas' in n, false);
  // Conserva el orden en que se veían (por área: Matemática antes que Ciencias).
  assert.deepEqual(n.materias, [{ id: 'matematica' }, { id: 'ciencia', nombre: 'Ciencias' }]);
  assert.equal(n.grados[0].unidades[0].lecciones[0].modulo, 'ciencia');
});
