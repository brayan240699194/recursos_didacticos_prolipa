import test from 'node:test';
import assert from 'node:assert/strict';
import { armarActividad, claveDePlantilla, limitarOpciones } from '../src/dominio/contenido/recursoPlataforma.js';
import { vidasJuego } from '../src/dominio/lecciones/arcadeLogica.js';

const opcion = { formato: 'opcion', pregunta: '¿2+2?', opciones: ['3', '4', '5', '6', '7'], correcta: 1 };
const vf = { formato: 'vf', pregunta: 'El sol es una estrella.', verdadero: true };

test('claveDePlantilla detecta el formato', () => {
  assert.equal(claveDePlantilla({ preguntas: [] }), 'preguntas');
  assert.equal(claveDePlantilla({ rondas: [] }), 'rondas');
  assert.equal(claveDePlantilla({ afirmaciones: [] }), 'afirmaciones');
  assert.equal(claveDePlantilla({ pares: [] }), "pares");
  assert.equal(claveDePlantilla({ palabras: [] }), 'palabras');
  assert.equal(claveDePlantilla({ items: [] }), null);
});

test('limitarOpciones conserva la correcta y recorta a 4', () => {
  const r = limitarOpciones(['a', 'b', 'c', 'd', 'e', 'f'], 4);
  assert.equal(r.opciones.length, 4);
  assert.equal(r.opciones[r.correcta], 'e');
  const corta = limitarOpciones(['a', 'b'], 1);
  assert.deepEqual(corta, { opciones: ['a', 'b'], correcta: 1 });
});

test('plantilla de rondas: opción y verdadero/falso se convierten', () => {
  const { actividad, usadas, omitidas } = armarActividad({ tipo: 'carrera-carriles', titulo: 'Prueba' }, [opcion, vf], { tipo: 'carrera-carriles', rondas: [], vidas: 3 });
  assert.equal(usadas, 2);
  assert.equal(omitidas, 0);
  assert.equal(actividad.vidas, 3);
  assert.equal(actividad.rondas[0].opciones.length, 4);
  assert.equal(actividad.rondas[0].opciones[actividad.rondas[0].correcta], '4');
  assert.deepEqual(actividad.rondas[1], { pregunta: vf.pregunta, opciones: ['Verdadero', 'Falso'], correcta: 0 });
});

test('plantilla de afirmaciones: solo verdadero/falso', () => {
  const { actividad, usadas, omitidas } = armarActividad({ tipo: 'desliza', titulo: 'VF' }, [opcion, vf], { tipo: 'desliza', afirmaciones: [] });
  assert.equal(usadas, 1);
  assert.equal(omitidas, 1);
  assert.deepEqual(actividad.afirmaciones, [{ texto: vf.pregunta, verdadero: true }]);
});

test('sin preguntas útiles devuelve error y no actividad', () => {
  const r = armarActividad({ tipo: 'desliza', titulo: 'VF' }, [opcion], { tipo: 'desliza', afirmaciones: [] });
  assert.equal(r.actividad, null);
  assert.ok(r.error);
  assert.equal(armarActividad({ tipo: 'sin-datos' }, [vf], { tipo: 'sin-datos' }).actividad, null);
});

test('la configuración del recurso pisa los valores por defecto y el puntaje máximo se limita a 10', () => {
  const { actividad } = armarActividad({ tipo: 'carrera-carriles', titulo: 'x', config: { vidas: 5 }, puntaje_max: 20 }, [vf], { rondas: [], vidas: 3 });
  assert.equal(actividad.vidas, 5);
  assert.equal(actividad.puntajeMax, 10);
});

test('parejas (unir/memoria): enunciado ↔ respuesta correcta, sin repetidas ni largas', () => {
  const largo = { formato: 'opcion', pregunta: 'x'.repeat(100), opciones: ['a', 'b'], correcta: 0 };
  const repetida = { formato: 'opcion', pregunta: 'Otra', opciones: ['3', '4'], correcta: 1 };
  const { actividad, usadas } = armarActividad({ tipo: 'unir', titulo: 'U' }, [opcion, vf, largo, repetida], { tipo: 'unir', pares: [['', '']] });
  assert.equal(usadas, 1);
  assert.deepEqual(actividad.pares, [['¿2+2?', '4']]);
});

test('unir admite como máximo 6 parejas y memoria 8', () => {
  const muchas = Array.from({ length: 12 }, (_, i) => ({ formato: 'opcion', pregunta: 'P' + i, opciones: ['r' + i, 'z'], correcta: 0 }));
  assert.equal(armarActividad({ tipo: 'unir', titulo: 'U' }, muchas, { pares: [] }).actividad.pares.length, 6);
  assert.equal(armarActividad({ tipo: 'memoria', titulo: 'M' }, muchas, { pares: [] }).actividad.pares.length, 8);
});

test('laberintos: laberintos × llaves = preguntas usadas', () => {
  const muchas = Array.from({ length: 7 }, (_, i) => ({ formato: 'opcion', pregunta: 'P' + i, opciones: ['a', 'b'], correcta: 0 }));
  const { actividad } = armarActividad({ tipo: 'voz-laberinto', titulo: 'V' }, muchas, { preguntas: [{}], laberintos: 2, llaves: 2 });
  assert.equal(actividad.preguntas.length, actividad.laberintos * actividad.llaves);
  assert.equal(actividad.preguntas.length, 6);
});

const multiple = { formato: 'multiple', pregunta: 'Números pares', correctas: ['dos', 'cuatro'], incorrectas: ['tres'] };
const capital = { formato: 'opcion', pregunta: '¿Capital de Ecuador?', opciones: ['Quito', 'Lima'], correcta: 0 };

test('sopa de letras: las respuestas correctas son las palabras y la pregunta su pista', () => {
  const { actividad, usadas } = armarActividad({ tipo: 'sopa-letras', titulo: 'S' }, [capital, multiple, opcion, vf], { tipo: 'sopa-letras', palabras: ['', ''], nivel: 'facil' });
  assert.deepEqual(actividad.palabras, ['Quito', 'dos', 'cuatro']);
  assert.equal(usadas, 3);
  assert.equal(actividad.pistasPalabras.QUITO, '¿Capital de Ecuador?');
  assert.equal(actividad.pistasPalabras.DOS, 'Números pares');
});

test('ahorcado: «palabra: pista», solo una palabra de letras', () => {
  const dos = { formato: 'opcion', pregunta: 'Dos palabras', opciones: ['San José', 'x'], correcta: 0 };
  const { actividad } = armarActividad({ tipo: 'ahorcado', titulo: 'A' }, [capital, dos, multiple], { tipo: 'ahorcado', nivel: 'facil', rondas: 8 });
  assert.deepEqual(actividad.palabras, ['Quito: ¿Capital de Ecuador?', 'dos: Números pares', 'cuatro: Números pares']);
  assert.equal(actividad.rondas, 3);
});

test('las preguntas con varias correctas no entran a los juegos de opciones', () => {
  const r = armarActividad({ tipo: 'carrera-carriles', titulo: 'C' }, [multiple, capital], { rondas: [] });
  assert.equal(r.actividad.rondas.length, 1);
});

test('vidasJuego usa las vidas del recurso y, si no son válidas, las del juego', () => {
  assert.equal(vidasJuego({ vidas: 5 }, 3), 5);
  assert.equal(vidasJuego({ vidas: 1 }, 3), 1);
  assert.equal(vidasJuego({}, 3), 3);
  assert.equal(vidasJuego({ vidas: 0 }, 3), 3);
  assert.equal(vidasJuego({ vidas: 12 }, 5), 5);
  assert.equal(vidasJuego({ vidas: 'x' }, 5), 5);
  assert.equal(vidasJuego(undefined, 4), 4);
});

test('armarActividad deja pasar config.vidas a la actividad', () => {
  const r = armarActividad({ tipo: 'carrera', titulo: 'T', config: { vidas: 6 } }, [opcion, opcion, opcion], { rondas: [] });
  assert.equal(r.actividad.vidas, 6);
});
