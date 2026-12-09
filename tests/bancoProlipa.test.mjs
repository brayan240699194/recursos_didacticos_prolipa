import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clasificarPregunta, elegirJuegos, elegirLibros, estadoJuego, gradoDeTexto, limpiarOpcion,
  limpiarTexto, materiaDeArea, serieDeNombre,
} from '../src/dominio/contenido/bancoProlipa.js';

test('limpiarTexto recorta, colapsa espacios y quita etiquetas HTML simples', () => {
  assert.equal(limpiarTexto('  Hola   mundo  '), 'Hola mundo');
  assert.equal(limpiarTexto('<p>El <b>sol</b>&nbsp;sale</p>'), 'El sol sale');
  assert.equal(limpiarTexto('Lee:<br/>  “Un  poema”\r\n\n\n fin'), 'Lee:\n“Un poema”\nfin');
  assert.equal(limpiarTexto('6,08 < 6,081'), '6,08 < 6,081', 'un «<» suelto no es etiqueta');
  assert.equal(limpiarTexto(null), '');
  assert.equal(limpiarTexto(undefined), '');
});

test('limpiarOpcion quita los prefijos de opción', () => {
  assert.equal(limpiarOpcion('A) Observar la imagen'), 'Observar la imagen');
  assert.equal(limpiarOpcion('b. Movimientos ecologistas'), 'Movimientos ecologistas');
  assert.equal(limpiarOpcion('1) Vacío'), 'Vacío');
  assert.equal(limpiarOpcion('C)Fluidez.'), 'Fluidez.');
  assert.equal(limpiarOpcion('a'), 'a', 'una sola letra es la opción');
  assert.equal(limpiarOpcion('1.5 metros'), '1.5 metros', 'un decimal no es prefijo');
  assert.equal(limpiarOpcion('Verdadero'), 'Verdadero');
});

test('serieDeNombre toma el texto antes del guion', () => {
  assert.equal(serieDeNombre('Sinapsis - Lengua 4'), 'Sinapsis');
  assert.equal(serieDeNombre('Manantial - Matemática 3'), 'Manantial');
  assert.equal(serieDeNombre('Sinapsis BG - Lengua 1'), 'Sinapsis BG');
  assert.equal(serieDeNombre('Sinapsis PLUS – Matemática 8 (Segunda Edición)'), 'Sinapsis PLUS');
  assert.equal(serieDeNombre('ECA 2'), null);
  assert.equal(serieDeNombre('Educación para la ciudadania - 1BG'), null, 'antes del guion hay una asignatura');
  assert.equal(serieDeNombre(''), null);
});

test('materiaDeArea traduce las áreas conocidas e ignora las demás', () => {
  assert.equal(materiaDeArea(1), 'comunicacion');
  assert.equal(materiaDeArea('2'), 'matematica');
  assert.equal(materiaDeArea(15), 'ciencia');
  assert.equal(materiaDeArea(84), 'civica');
  assert.equal(materiaDeArea(999), null);
  assert.equal(materiaDeArea(null), null);
});

test('gradoDeTexto reconoce las formas escritas a mano', () => {
  const casos = {
    '8VO': 'g8', '8vo': 'g8', '8 EGB': 'g8', Octavo: 'g8', 'Octavo año EGB': 'g8', '8avo': 'g8',
    'Primer Grado': 'g1', '1ro': 'g1', primero: 'g1', '1° grado': 'g1',
    '5 EGB': 'g5', 'QUINTO C': 'g5', 'Quinto año de eduación general básica': 'g5',
    '2.° EGB': 'g2', 'Segundo Grado de Educación General Básica': 'g2', '3ro.': 'g3', 'Tercero "A"': 'g3',
    'Décimo.': 'g10', '10mo EGB': 'g10', '10°': 'g10', 'Séptimo B': 'g7', 'media 6': 'g6',
    '2BGU': 'bgu2', '2do BGU': 'bgu2', '2 A BGU': 'bgu2', 'Segundo de Bachillerato': 'bgu2',
    '1Bgu': 'bgu1', 'PRIMERO BACH': 'bgu1', '1ero bachillerato': 'bgu1', 'Tercero BGU': 'bgu3',
    'Química 2': 'bgu2', 'Lengua y Literatura BGU 2': 'bgu2',
  };
  for (const [texto, grado] of Object.entries(casos)) assert.equal(gradoDeTexto(texto), grado, texto);
});

test('gradoDeTexto devuelve null con textos ambiguos, inicial o basura', () => {
  for (const texto of [null, '', 'qeqweqwe', 'Inicial 2', 'Preparatoria', 'Manantial Inicial 1', '6TO-7MO',
    'Superior', 'Sexo grado', '11', '4 BGU', 'LENGUAJE']) {
    assert.equal(gradoDeTexto(texto), null, String(texto));
  }
});

const vf = (correctaVerdadero = true) => [
  { texto: 'Verdadero', correcta: correctaVerdadero ? 1 : 0 },
  { texto: 'Falso', correcta: correctaVerdadero ? 0 : 1 },
];

test('clasificarPregunta: preguntas aptas', () => {
  assert.deepEqual(clasificarPregunta({ tipo: 3, enunciado: 'El sol es una estrella.', opciones: vf() }),
    { estado: 'apta', observacion: null });
  assert.equal(clasificarPregunta({ tipo: 5, enunciado: '¿2 + 2?', imagen: '', opciones: [
    { texto: 'A) 3', correcta: 0 }, { texto: 'B) 4', correcta: 1 }] }).estado, 'apta');
  assert.equal(clasificarPregunta({ tipo: 1, enunciado: '¿Capital de Ecuador?', opciones: [
    { texto: 'Quito', correcta: true }, { texto: 'Lima', correcta: false }] }).estado, 'apta');
});

test('clasificarPregunta: descartadas', () => {
  assert.deepEqual(clasificarPregunta({ tipo: 6, enunciado: 'Explica…', opciones: [] }),
    { estado: 'descartada', observacion: 'respuesta abierta: no sirve para juego' });
  assert.equal(clasificarPregunta({ tipo: 2, enunciado: 'Completa', opciones: vf() }).estado, 'descartada');
  assert.equal(clasificarPregunta({ tipo: 5, enunciado: '  <p> </p> ', opciones: vf() }).estado, 'descartada');
  assert.equal(clasificarPregunta({ tipo: 5, enunciado: 'El ........ es rojo', opciones: vf() }).estado, 'descartada');
});

test('clasificarPregunta: para revisar, con su motivo', () => {
  const motivo = (p) => clasificarPregunta(p).observacion;
  assert.equal(motivo({ tipo: 5, enunciado: '¿Cuál es la gráfica?', imagen: 'g.png', opciones: vf() }), 'necesita imagen');
  assert.equal(motivo({ tipo: 5, enunciado: '¿Cuál?', opciones: [{ texto: '', imagen: 'a.png', correcta: 1 }, { texto: 'b', correcta: 0 }] }), 'necesita imagen');
  assert.equal(motivo({ tipo: 3, enunciado: 'x es y', opciones: [{ texto: 'Verdadero', correcta: 0 }, { texto: 'Falso', correcta: 0 }] }), 'sin respuesta correcta');
  assert.equal(motivo({ tipo: 5, enunciado: '¿Cuál?', opciones: [{ texto: 'a', correcta: 1 }, { texto: 'b', correcta: 1 }] }), 'más de una respuesta correcta');
  assert.equal(motivo({ tipo: 5, enunciado: '¿Cuál?', opciones: [{ texto: 'a', correcta: 1 }, { texto: '  ', correcta: 0 }] }), 'menos de 2 opciones');
  assert.equal(motivo({ tipo: 1, enunciado: 'Marca las correctas', opciones: [
    { texto: 'a', correcta: 1 }, { texto: 'b', correcta: 1 }, { texto: 'c', correcta: 0 }] }), 'varias correctas: revisar formato');
  assert.equal(clasificarPregunta({ tipo: 1, enunciado: 'Marca', opciones: [{ texto: 'a', correcta: 1 }, { texto: 'b', correcta: 1 }] }).estado, 'revisar');
});

test('elegirLibros toma el libro con más preguntas jugables por grado y materia', () => {
  const elegidos = elegirLibros([
    { id: 10, grado: 'g2', materia: 'comunicacion', jugables: 193 },
    { id: 1282, grado: 'g2', materia: 'comunicacion', jugables: 171 },
    { id: 19, grado: 'g2', materia: 'matematica', jugables: 0 },
    { id: 7, grado: null, materia: 'matematica', jugables: 50 },
    { id: 30, grado: 'g2', materia: 'arte', jugables: 94 },
  ]);
  assert.deepEqual(elegidos.map((l) => l.id), [30, 10]);
});

test('elegirJuegos toma hasta 4 por tipo, con grado reconocido y prefiriendo grados distintos', () => {
  const juegos = [
    { id: 1, tipo: 1, grado: 'g4', elementos: 20 },
    { id: 2, tipo: 1, grado: 'g4', elementos: 19 },
    { id: 3, tipo: 1, grado: 'g5', elementos: 5 },
    { id: 4, tipo: 1, grado: null, elementos: 99 },
    { id: 5, tipo: 1, grado: 'g6', elementos: 1 },
    { id: 6, tipo: 1, grado: 'g7', elementos: 0 },
    { id: 7, tipo: 1, grado: 'g4', elementos: 18 },
    { id: 8, tipo: 2, grado: 'bgu1', elementos: 3 },
  ];
  const elegidos = elegirJuegos(juegos);
  assert.deepEqual(elegidos.map((j) => j.id), [1, 3, 5, 6, 8]);
  assert.equal(elegirJuegos(juegos, 1).length, 2);
  assert.equal(estadoJuego(3), 'apto');
  assert.equal(estadoJuego(0), 'revisar');
});
