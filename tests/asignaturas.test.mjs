// En qué grados está cada asignatura (panel «Asignaturas»).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agregarMateriaAGrados, gradosDeMateria, leccionesEnGrado, quitarMateriaDeGrado } from '../src/dominio/contenido/asignaturas.js';

const datos = () => ({
  materias: [{ id: 'mate', nombre: 'Matemática', icono: '➗' }, { id: 'musica', nombre: 'Música', icono: '🎵' }],
  grados: [
    { id: 'g1', unidades: [{ id: 'g1-u1', materia: 'mate', lecciones: [{ id: 'l1', modulo: 'mate' }] }] },
    { id: 'g2', unidades: [{ id: 'g2-u1', lecciones: [{ id: 'l2', modulo: 'mate' }] }] },
    { id: 'g3', unidades: [] },
  ],
});
let n = 0;
const nuevoId = (p) => `${p}-${++n}`;

test('gradosDeMateria reconoce unidades etiquetadas y lecciones sueltas', () => {
  assert.deepEqual(gradosDeMateria(datos(), 'mate'), ['g1', 'g2']);
  assert.deepEqual(gradosDeMateria(datos(), 'musica'), []);
  assert.equal(leccionesEnGrado(datos(), 'mate', 'g2'), 1);
  assert.equal(leccionesEnGrado(datos(), 'mate', 'g3'), 0);
});

test('agregarMateriaAGrados crea una unidad vacía solo donde falta', () => {
  n = 0;
  const musica = datos().materias[1];
  const r = agregarMateriaAGrados(datos(), musica, ['g1', 'g3'], nuevoId);
  assert.deepEqual(gradosDeMateria(r, 'musica'), ['g1', 'g3']);
  assert.deepEqual(r.grados[2].unidades, [{ id: 'g3-u-2', titulo: 'Música', descripcion: '', icono: '🎵', materia: 'musica', lecciones: [] }]);
  // Un grado que ya la tiene no cambia.
  const otra = agregarMateriaAGrados(datos(), datos().materias[0], ['g1'], nuevoId);
  assert.equal(otra.grados[0].unidades.length, 1);
});

test('quitarMateriaDeGrado borra unidades vacías y se niega si hay lecciones', () => {
  n = 0;
  const conMusica = agregarMateriaAGrados(datos(), datos().materias[1], ['g1', 'g3'], nuevoId);
  const sin = quitarMateriaDeGrado(conMusica, 'musica', 'g3');
  assert.deepEqual(gradosDeMateria(sin, 'musica'), ['g1']);
  assert.equal(quitarMateriaDeGrado(datos(), 'mate', 'g1'), null);
  assert.equal(quitarMateriaDeGrado(datos(), 'mate', 'g2'), null);
});
