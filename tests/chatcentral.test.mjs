import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as chat from '../src/features/games/chatLogica.js';
import * as central from '../src/features/games/centralLogica.js';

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

test('central: datos de llamada por defecto y personalizados', () => {
  const d = central.datosLlamada(R, 0);
  assert.equal(d.llamante, central.LLAMANTES[0]);
  assert.equal(d.ubicacion, central.SECTORES[0]);
  assert.equal(d.linea, 1);
  const p = central.datosLlamada({ ...R, llamante: 'Profe Ana', ubicacion: 'Laboratorio', contexto: '¡Se apagó todo!' }, 5);
  assert.deepEqual([p.llamante, p.ubicacion, p.apertura], ['Profe Ana', 'Laboratorio', '¡Se apagó todo!']);
});

test('central: iconos y códigos de unidad', () => {
  assert.equal(central.codigoUnidad(0), 'UNIDAD A');
  assert.equal(central.codigoUnidad(3), 'UNIDAD D');
  assert.equal(central.iconoUnidad(R, 1), central.ICONOS_UNIDAD[1]);
  assert.equal(central.iconoUnidad({ ...R, iconos: ['🧪'] }, 0), '🧪');
  assert.equal(central.iconoUnidad({ ...R, iconos: ['🧪'] }, 1), central.ICONOS_UNIDAD[1]);
});

test('central: transcripción progresiva', () => {
  assert.equal(central.caracteresVisibles(100, 0), 0);
  assert.equal(central.caracteresVisibles(100, 1000, 48), 48);
  assert.equal(central.caracteresVisibles(100, 99999), 100);
});

test('central: ruta por calles desde la base al incidente', () => {
  const { base, paso, ancho, alto } = central.MAPA;
  for (let i = 0; i < 8; i++) {
    const p = central.puntoIncidente(i);
    assert.equal(p.x % paso, 0);
    assert.equal(p.y % paso, 0);
    assert.ok(p.x > 0 && p.x < ancho && p.y > 0 && p.y < alto);
  }
  const dest = central.puntoIncidente(0);
  assert.equal(central.rutaCalles(base, dest), `M${base.x} ${base.y} H${dest.x} V${dest.y}`);
  assert.equal(central.largoRuta(base, dest), Math.abs(dest.x - base.x) + Math.abs(dest.y - base.y));
});

test('central: puntos, señal, reloj, teclas y tiempo medio', () => {
  assert.equal(central.puntosDespacho({ fraccion: 0, racha: 1 }), 100);
  assert.equal(central.puntosDespacho({ fraccion: 1, racha: 1 }), 180);
  assert.equal(central.puntosDespacho({ fraccion: 0, racha: 10 }), 200);
  assert.deepEqual([1, 0.76, 0.5, 0.2, 0.01, 0].map(central.barrasSenal), [4, 4, 2, 1, 1, 0]);
  assert.equal(central.horaConsola(new Date(2026, 0, 1, 9, 3, 7)), '09:03:07');
  assert.equal(central.teclaAProtocolo('b', 2), 1);
  assert.equal(central.teclaAProtocolo('3', 2), -1);
  assert.equal(central.tiempoMedio([4000, 6000]), 5);
});
