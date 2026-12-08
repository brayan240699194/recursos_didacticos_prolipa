import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validarCurriculo } from '../src/dominio/contenido/validacion.js';
import { limitar, mezclar } from '../src/dominio/comun/utilidades.js';

const base = JSON.parse(readFileSync(new URL('../public/curriculo-data.json', import.meta.url), 'utf8'));
const clon = (o) => JSON.parse(JSON.stringify(o));
const primeraLeccion = (d) => d.grados[0].unidades[0].lecciones[0];

test('el contenido base no tiene problemas de integridad', () => {
  assert.deepEqual(validarCurriculo(base), []);
});

test('detecta ids repetidos, asignaturas inexistentes y respuestas fuera de rango', () => {
  const d = clon(base);
  d.materias.push({ ...d.materias[0] });
  const l = primeraLeccion(d);
  l.modulo = 'no-existe';
  d.grados[0].unidades[0].lecciones.push({ ...clon(l), modulo: d.materias[0].id, actividades: [{ tipo: 'opcion-multiple', preguntas: [{ pregunta: '¿?', opciones: ['a', 'b'], correcta: 5 }] }] });
  const textos = validarCurriculo(d).map((p) => p.texto);
  assert.ok(textos.some((t) => t.includes('id de asignatura repetido')));
  assert.ok(textos.some((t) => t.includes('asignatura inexistente')));
  assert.ok(textos.some((t) => t.includes('id de lección repetido')));
  assert.ok(textos.some((t) => t.includes('"correcta" fuera de rango')));
});

test('exige al menos un grado visible y marca dónde corregir cada lección', () => {
  const d = clon(base);
  d.grados.forEach((g) => (g.visible = false));
  primeraLeccion(d).actividades = [];
  const probs = validarCurriculo(d);
  assert.ok(probs.some((p) => p.texto === 'debe haber al menos un grado visible'));
  const sinAct = probs.find((p) => p.texto.endsWith('sin actividades'));
  assert.deepEqual(Object.keys(sinAct.donde).sort(), ['grado', 'leccion', 'materia']);
});

test('incluye los problemas de los juegos en pareja con su pestaña', () => {
  const d = clon(base);
  d.pareja = { juegos: { cohetes: { preguntas: { g1: [{ pregunta: '', opciones: ['a'], correcta: 0 }] } } } };
  const p = validarCurriculo(d).find((x) => x.texto.includes('Juegos en pareja'));
  assert.deepEqual(p.donde, { tab: 'pareja' });
});

test('mezclar no pierde elementos ni muta el original; limitar acota', () => {
  const orig = [1, 2, 3, 4, 5];
  let s = 0.37;
  const m = mezclar(orig, () => (s = (s * 9301 + 49297) % 233280 / 233280));
  assert.deepEqual([...m].sort(), orig);
  assert.deepEqual(orig, [1, 2, 3, 4, 5]);
  assert.equal(limitar(5, 0, 3), 3);
  assert.equal(limitar(-1, 0, 3), 0);
  assert.equal(limitar(0.5), 0.5);
  assert.equal(limitar(2), 1);
});

test('el panel avisa de las oraciones rotas del Detective de ortografía', () => {
  const d = clon(base);
  d.grados[0].unidades[0].lecciones.push({
    ...clon(primeraLeccion(d)),
    id: 'prueba-detective',
    modulo: d.materias[0].id,
    actividades: [{ tipo: 'detective-ortografia', oraciones: [{ frase: 'El campo es verde.', bien: 'tractor', mal: 'tractr' }, { frase: 'Hola mundo.', bien: 'mundo', mal: 'mundo' }] }],
  });
  const textos = validarCurriculo(d).map((p) => p.texto);
  assert.ok(textos.some((t) => t.includes('oración 1') && t.includes('no está en la frase')));
  assert.ok(textos.some((t) => t.includes('oración 2') && t.includes('distinto')));
});
