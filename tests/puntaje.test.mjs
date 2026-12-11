// Puntaje máximo de 10 por juego y reporte del docente: reglas puras.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PUNTAJE_MAXIMO, armarIntento, duracionTexto, problemasPuntaje, puntajeMaxDe, puntajeObtenido, reporteACsv, resumirReporte,
} from '../src/dominio/progreso/puntaje.js';
import { validarCurriculo } from '../src/dominio/contenido/validacion.js';

test('puntajeMaxDe: sin dato vale 10 y nunca pasa de 10', () => {
  assert.equal(puntajeMaxDe({}), PUNTAJE_MAXIMO);
  assert.equal(puntajeMaxDe(null), 10);
  assert.equal(puntajeMaxDe({ puntajeMax: 8 }), 8);
  assert.equal(puntajeMaxDe({ puntajeMax: '7,5'.replace(',', '.') }), 7.5);
  assert.equal(puntajeMaxDe({ puntajeMax: 50 }), 10);
  assert.equal(puntajeMaxDe({ puntajeMax: 0 }), 1);
  assert.equal(puntajeMaxDe({ puntajeMax: 'abc' }), 10);
});

test('puntajeObtenido: proporcional a los aciertos', () => {
  assert.equal(puntajeObtenido({ aciertos: 5, total: 5 }, 10), 10);
  assert.equal(puntajeObtenido({ aciertos: 3, total: 5 }, 10), 6);
  assert.equal(puntajeObtenido({ aciertos: 1, total: 3 }, 10), 3.3);
  assert.equal(puntajeObtenido({ aciertos: 2, total: 4 }, 8), 4);
  assert.equal(puntajeObtenido({ aciertos: 9, total: 5 }, 10), 10, 'no pasa del máximo');
  assert.equal(puntajeObtenido({ aciertos: -2, total: 5 }, 10), 0);
  assert.equal(puntajeObtenido({ aciertos: 0, total: 0 }, 10), 10, 'actividad sin preguntas = completada');
});

test('problemasPuntaje: avisa si el máximo se sale de 1 a 10', () => {
  assert.deepEqual(problemasPuntaje({}), []);
  assert.deepEqual(problemasPuntaje({ puntajeMax: 10 }), []);
  assert.equal(problemasPuntaje({ puntajeMax: 11 }).length, 1);
  assert.equal(problemasPuntaje({ puntajeMax: 0 }).length, 1);
  assert.equal(problemasPuntaje({ puntajeMax: 'x' }).length, 1);
  const data = {
    materias: [{ id: 'mat', nombre: 'Mate' }],
    grados: [{ id: 'g1', nombre: '1.º', unidades: [{ id: 'u1', titulo: 'U', lecciones: [{ id: 'l1', titulo: 'L', modulo: 'mat', actividades: [{ tipo: 'x', puntajeMax: 15 }] }] }] }],
  };
  assert.ok(validarCurriculo(data).some((e) => /puntaje máximo/.test(e.texto)));
});

test('armarIntento: horas, tiempo y puntaje', () => {
  const ini = Date.UTC(2026, 11, 11, 15, 0, 0);
  const i = armarIntento({
    idCliente: 'abc123', leccion: { id: 'l1', titulo: 'Sumas', modulo: 'mat' }, actividad: { tipo: 'rondas', titulo: 'Suma', puntajeMax: 8 },
    indice: 2, materia: { id: 'mat', nombre: 'Matemática' }, gradoId: 'g4', inicio: ini, fin: ini + 125_000, resultado: { aciertos: 3, total: 4 },
  });
  assert.equal(i.segundos, 125);
  assert.equal(i.puntajeMax, 8);
  assert.equal(i.puntaje, 6);
  assert.equal(i.inicio, '2026-12-11T15:00:00.000Z');
  assert.equal(i.materiaNombre, 'Matemática');
  assert.equal(i.practica, false);
  assert.equal(armarIntento({ inicio: ini, fin: ini - 1, resultado: {} }), null, 'fin antes del inicio');
  assert.equal(armarIntento({ inicio: 'x', fin: ini, resultado: {} }), null);
});

test('duracionTexto', () => {
  assert.equal(duracionTexto(45), '45 s');
  assert.equal(duracionTexto(185), '3 min 5 s');
  assert.equal(duracionTexto(3720), '1 h 02 min');
});

test('resumirReporte: promedio sobre 10 y estudiantes distintos', () => {
  const filas = [
    { estudianteId: 1, puntaje: 10, puntajeMax: 10, segundos: 60 },
    { estudianteId: 1, puntaje: 4, puntajeMax: 8, segundos: 120 }, // 5 sobre 10
    { estudianteId: 2, puntaje: 6, puntajeMax: 10, segundos: 90 },
  ];
  const r = resumirReporte(filas);
  assert.equal(r.intentos, 3);
  assert.equal(r.estudiantes, 2);
  assert.equal(r.promedio, 7);
  assert.equal(r.segundos, 90);
  assert.equal(r.aprobados, 1);
  assert.equal(resumirReporte([]).intentos, 0);
});

test('reporteACsv: separador ;, BOM, comillas y protección contra fórmulas', () => {
  const csv = reporteACsv([{ estudiante: '=CMD()', usuario: 'a;b', juego: 'Dijo "hola"', segundos: 65, puntaje: 7.5, puntajeMax: 10, inicio: '2026-12-11T15:00:00.000Z', fin: '2026-12-11T15:01:05.000Z' }]);
  assert.ok(csv.startsWith('\uFEFFEstudiante;Usuario'));
  const [cab, fila] = csv.trim().split('\r\n');
  assert.equal(cab.split(';').length, 18);
  assert.ok(fila.startsWith("'=CMD();\"a;b\";"));
  assert.ok(fila.includes('"Dijo ""hola"""'));
  assert.ok(fila.includes(';7,5;10;'));
});
