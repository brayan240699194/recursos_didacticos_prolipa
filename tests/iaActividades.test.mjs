import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERADORES, idiomaDe, limpiarPreguntas } from '../src/services/iaActividades.js';

const ctx = { titulo: 'Tema', cantidad: 5, dificultad: 'media', idioma: 'es-EC' };

test('todos los generadores tienen consigna, esquema y armar', () => {
  for (const [id, g] of Object.entries(GENERADORES)) {
    assert.ok(g.nombre && g.grupo && g.unidad, id);
    assert.equal(typeof g.consigna(5, ctx), 'string', id);
    assert.equal(g.esquema.type, 'OBJECT', id);
    assert.equal(typeof g.armar, 'function', id);
  }
  assert.ok(Object.keys(GENERADORES).length >= 20);
});

test('limpiarPreguntas descarta inválidas, quita repetidas y respeta el largo', () => {
  const ps = limpiarPreguntas([
    { pregunta: '2+2', opciones: ['4', '5', '4', '6'], correcta: 0 },
    { pregunta: 'mal', opciones: ['a'], correcta: 3 },
    { pregunta: 'larga', opciones: ['muy muy larga opción', 'b'], correcta: 0 },
  ], { maxLargo: 14 });
  assert.equal(ps.length, 1);
  assert.deepEqual([...ps[0].opciones].sort(), ['4', '5', '6']);
  assert.equal(ps[0].opciones[ps[0].correcta], '4');
});

test('clasificar asocia tarjetas por nombre de categoría', () => {
  const a = GENERADORES.clasificar.armar({
    categorias: [{ nombre: 'Vertebrados', icono: '🦴' }, { nombre: 'Invertebrados', icono: '🐛' }],
    elementos: [{ texto: 'Perro', icono: '🐶', categoria: 'vertebrados' }, { texto: 'Araña', icono: '🕷️', categoria: 'Invertebrados' }, { texto: 'X', icono: '?', categoria: 'Otra' }],
  }, ctx);
  assert.equal(a.elementos.length, 2);
  assert.ok(a.elementos.every((e) => a.categorias.some((c) => c.id === e.categoria)));
});

test('tildes, sopa y completar-letra cumplen las reglas del validador', () => {
  const t = GENERADORES.tildes.armar({ items: [{ palabra: 'arbol', correcta: 'árbol', regla: 'grave' }, { palabra: 'x', correcta: 'compañía', regla: 'hiato' }, { correcta: 'sin tilde' }] }, ctx);
  assert.deepEqual(t.items.map((x) => x.palabra), ['arbol', 'compañia']);
  const s = GENERADORES['sopa-letras'].armar({ palabras: ['Ratón', 'niño', 'dos palabras', 'ab', 'ratón'] }, ctx);
  assert.deepEqual(s.palabras, ['RATON', 'NIÑO']);
  const c = GENERADORES['completar-letra'].armar({ items: [{ plantilla: '_aca', respuesta: 'V', opciones: ['b', 'v', 'v'] }, { plantilla: 'sin', respuesta: 'a', opciones: ['a', 'b'] }] }, ctx);
  assert.equal(c.items.length, 1);
  assert.ok(c.items[0].opciones.includes('v') && c.items[0].opciones.length === 2);
});

test('ordenar la frase crea una actividad por frase; falla si no hay datos', () => {
  const r = GENERADORES['ordenar-palabras'].armar({ frases: [{ frase: 'I like apples', traduccion: 'Me gustan las manzanas' }, { frase: 'Hola' }] }, { ...ctx, idioma: 'en-US' });
  assert.equal(r.length, 1);
  assert.equal(r[0].traduccion, 'Me gustan las manzanas');
  assert.throws(() => GENERADORES.memoria.armar({ pares: [] }, ctx));
});

test('idioma según la asignatura', () => {
  assert.equal(idiomaDe('Inglés'), 'en-US');
  assert.equal(idiomaDe('Matemática'), 'es-EC');
});
