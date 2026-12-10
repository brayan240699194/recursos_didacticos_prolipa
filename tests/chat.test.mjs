import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as chat from '../src/dominio/juegos/chatLogica.js';

const R = { pregunta: '¿2 + 2?', opciones: ['3', '4'], correcta: 1 };

test('chat: rondas con alias «preguntas» y filtro de rondas inválidas', () => {
  assert.equal(chat.rondasDe({ rondas: [R] }).length, 1);
  assert.equal(chat.rondasDe({ preguntas: [R, { pregunta: 'x', opciones: ['a'], correcta: 0 }, { ...R, correcta: 5 }] }).length, 1);
  assert.deepEqual(chat.rondasDe({}), []);
});

test('chat: personaje por defecto, como texto o parcial', () => {
  assert.deepEqual(chat.personajeDe({}), chat.PERSONAJE_DEFECTO);
  assert.equal(chat.personajeDe({ personaje: 'Leo' }).nombre, 'Leo');
  const p = chat.personajeDe({ personaje: { avatar: '🐙', color: 'rojo' } });
  assert.equal(p.nombre, 'Sofi');
  assert.equal(p.avatar, '🐙');
  assert.equal(p.color, chat.PERSONAJE_DEFECTO.color);
});

test('chat: mensajes de ronda usan contexto o una apertura por defecto', () => {
  assert.deepEqual(chat.mensajesDeRonda({ ...R, contexto: 'Mi código no compila 😰' }, 0), ['Mi código no compila 😰', '¿2 + 2?']);
  assert.equal(chat.mensajesDeRonda(R, 1)[0], chat.APERTURAS[1]);
  assert.equal(chat.mensajesDeRonda(R, chat.APERTURAS.length)[0], chat.APERTURAS[0]);
});

test('chat: puntos premian rapidez y racha', () => {
  assert.equal(chat.puntosChat({ fraccion: 0, racha: 1 }), 100);
  assert.equal(chat.puntosChat({ fraccion: 1, racha: 1 }), 160);
  assert.ok(chat.puntosChat({ fraccion: 0.5, racha: 3 }) > chat.puntosChat({ fraccion: 0.5, racha: 1 }));
  assert.equal(chat.puntosChat({ fraccion: 0, racha: 99 }), 100 + 5 * 15);
  assert.ok(chat.puntosChat({ fraccion: 1, racha: 1, primerIntento: false }) < 160);
});

test('chat: retraso de escritura acotado', () => {
  assert.equal(chat.retrasoEscritura('hola', true), 250);
  assert.equal(chat.retrasoEscritura(''), 550);
  assert.equal(chat.retrasoEscritura('x'.repeat(500)), 1700);
});

test('chat: teclas 1-4 y A-D', () => {
  assert.equal(chat.teclaAOpcion('1', 3), 0);
  assert.equal(chat.teclaAOpcion('C', 3), 2);
  assert.equal(chat.teclaAOpcion('d', 3), -1);
  assert.equal(chat.teclaAOpcion('5', 4), -1);
  assert.equal(chat.teclaAOpcion('Enter', 4), -1);
});

test('chat: hora y media', () => {
  assert.equal(chat.horaChat(new Date(2026, 0, 1, 7, 5)), '07:05');
  assert.equal(chat.mediaSegundos([]), 0);
  assert.equal(chat.mediaSegundos([1000, 2000, 3500]), 2.2);
});
