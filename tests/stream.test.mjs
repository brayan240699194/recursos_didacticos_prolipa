import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  VEL_CHAT_BASE,
  VEL_CHAT_MAX,
  FACTOR_REDUCIDO,
  evaluarFijado,
  fluctuarEspectadores,
  generarBloque,
  normalizarRondas,
  sinVocativo,
  puntosFijado,
  tiempoMedio,
  velocidadChat,
} from '../src/dominio/juegos/streamLogica.js';

function semilla(s = 1) {
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const ronda = { pregunta: '¿Capital de Ecuador?', opciones: ['Quito', 'Lima', 'Bogotá', 'Caracas'], correcta: 0 };

test('normaliza rondas, alias preguntas y correcta como texto', () => {
  assert.equal(normalizarRondas({ preguntas: [ronda] }).length, 1);
  const r = normalizarRondas({ rondas: [{ pregunta: 'x', opciones: ['a', 'b'], correcta: 'b' }, { pregunta: 'mal', opciones: ['a'], correcta: 0 }, { opciones: ['a', 'b'], correcta: 5 }] });
  assert.equal(r.length, 1);
  assert.equal(r[0].correcta, 1);
  assert.deepEqual(normalizarRondas({}), []);
});

test('cada bloque trae la correcta, las incorrectas y distractores', () => {
  for (let s = 1; s < 60; s++) {
    for (const n of [2, 3, 4]) {
      const r = { ...ronda, opciones: ronda.opciones.slice(0, n), correcta: s % n };
      const b = generarBloque(r, { aleatorio: semilla(s), bloque: s % 2, idInicial: 100 });
      const correctas = b.filter((m) => m.tipo === 'correcta');
      assert.equal(correctas.length, 2);
      assert.ok(correctas.every((m) => m.texto.includes(r.opciones[r.correcta])));
      assert.notEqual(correctas[0].texto, correctas[1].texto, 'la correcta se escribe de formas distintas');
      for (let k = 0; k < n; k++) if (k !== r.correcta) assert.ok(b.some((m) => m.tipo === 'incorrecta' && m.indice === k));
      assert.ok(b.filter((m) => m.tipo === 'distractor').length >= 5);
      assert.equal(new Set(b.map((m) => m.id)).size, b.length);
      assert.equal(b[0].id, 100);
      for (let k = 1; k < b.length; k++) assert.notEqual(b[k].usuario, b[k - 1].usuario, 'sin usuario repetido seguido');
    }
  }
});

test('el primer bloque da tiempo para leer y ofrece la correcta pronto', () => {
  for (let s = 1; s < 200; s++) {
    const b = generarBloque(ronda, { aleatorio: semilla(s), bloque: 0 });
    assert.equal(b[0].tipo, 'distractor');
    assert.equal(b[1].tipo, 'distractor');
    const primera = b.findIndex((m) => m.tipo === 'correcta');
    assert.ok(primera >= 2 && primera <= 6, `primera correcta en ${primera}`);
  }
});

test('acepta distractores propios', () => {
  const b = generarBloque(ronda, { aleatorio: semilla(3), distractores: ['MENSAJE_PROPIO'], nDistractores: 40 });
  assert.ok(b.some((m) => m.texto === 'MENSAJE_PROPIO'));
});

test('evaluar fijado', () => {
  assert.equal(evaluarFijado({ tipo: 'correcta' }), 'correcto');
  assert.equal(evaluarFijado({ tipo: 'incorrecta' }), 'falso');
  assert.equal(evaluarFijado({ tipo: 'distractor' }), 'distractor');
  assert.equal(evaluarFijado(null), 'nada');
});

test('velocidad sube poco a poco con tope y se reduce con movimiento reducido', () => {
  assert.equal(velocidadChat(0), VEL_CHAT_BASE);
  assert.ok(velocidadChat(1) > velocidadChat(0));
  assert.equal(velocidadChat(100), VEL_CHAT_MAX);
  assert.equal(velocidadChat(0, true), VEL_CHAT_BASE * FACTOR_REDUCIDO);
});

test('puntos por rapidez y racha', () => {
  assert.equal(puntosFijado({ restante: 0, racha: 1 }), 100);
  assert.equal(puntosFijado({ restante: 1, racha: 1 }), 200);
  assert.ok(puntosFijado({ restante: 0.5, racha: 3 }) > puntosFijado({ restante: 0.5, racha: 1 }));
  assert.equal(puntosFijado({ restante: 1, racha: 50 }), 300);
});

test('espectadores acotados y tiempo medio', () => {
  let v = 150;
  const al = semilla(9);
  for (let k = 0; k < 500; k++) v = fluctuarEspectadores(v, al);
  assert.ok(v >= 120);
  assert.equal(tiempoMedio([]), 0);
  assert.equal(tiempoMedio([2, 3, 4.5]), 3.2);
});

test('sinVocativo: quita «Chat,» del inicio para no repetirlo en cada ronda', () => {
  assert.equal(sinVocativo('Chat, ¿cuántos dedos tiene una mano?'), '¿Cuántos dedos tiene una mano?');
  assert.equal(sinVocativo('chat chat, ¿qué animal dice «miau»?'), '¿Qué animal dice «miau»?');
  assert.equal(sinVocativo('¿Qué es un chat?'), '¿Qué es un chat?');
  assert.equal(normalizarRondas({ rondas: [{ pregunta: 'Chat, ¿2 + 2?', opciones: ['4', '5'], correcta: 0 }] })[0].pregunta, '¿2 + 2?');
});

test('sinVocativo: no toca palabras que empiezan con «chat»', () => {
  assert.equal(sinVocativo('Chatbot es un programa que conversa'), 'Chatbot es un programa que conversa');
  assert.equal(sinVocativo('Chat GPT es una IA'), 'Chat GPT es una IA');
});
