import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALFABETO, BANCO, MAX_ERRORES, casilleros, completa, configDe, erroresDe, generarPartida, normalizar, palabrasDe, parsearPalabra, perdida, probarLetra, problemasAhorcado } from '../src/dominio/juegos/ahorcadoLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('normalizar: sin tildes, pero la Ñ se conserva', () => {
  assert.equal(normalizar('á'), 'A');
  assert.equal(normalizar('ü'), 'U');
  assert.equal(normalizar('ñ'), 'Ñ');
  assert.equal(normalizar('Ñ'), 'Ñ');
  assert.equal(normalizar('z'), 'Z');
  assert.ok(ALFABETO.includes('Ñ') && ALFABETO.length === 27);
});

test('todas las palabras del banco son válidas, con pista y letras del alfabeto', () => {
  for (const [nivel, lista] of Object.entries(BANCO)) {
    assert.ok(lista.length >= 8, nivel);
    for (const [p, pista] of lista) {
      assert.ok(parsearPalabra(p), `${nivel}: ${p}`);
      assert.ok(pista.length > 5);
      assert.ok([...p].every((c) => ALFABETO.includes(normalizar(c))), p);
    }
  }
});

test('parsearPalabra y la lista del docente', () => {
  assert.deepEqual(parsearPalabra('gato: animal que maúlla'), { palabra: 'gato', pista: 'animal que maúlla' });
  assert.deepEqual(parsearPalabra('Luna'), { palabra: 'luna', pista: 'Tiene 4 letras' });
  for (const mal of ['', 'a', 'dos palabras', 'c4sa', 'abcdefghijklmno', ':pista', null]) assert.equal(parsearPalabra(mal), null, `«${mal}»`);
  assert.equal(palabrasDe({ palabras: ['gato', 'Gato', 'x', 'luna: de noche'] }).length, 2);
  assert.deepEqual(problemasAhorcado({ palabras: ['gato', ' '] }), []);
  assert.ok(problemasAhorcado({ palabras: ['dos palabras'] })[0].includes('no se puede usar'));
  assert.ok(problemasAhorcado({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('jugar una palabra: aciertos, errores, tildes y fin', () => {
  let u = [];
  let r = probarLetra('murciélago', u, 'e');
  assert.equal(r.estado, 'acierto');
  u = r.usadas;
  assert.deepEqual(casilleros('murciélago', u).filter((c) => c.visible).map((c) => c.letra), ['É']);
  r = probarLetra('murciélago', u, 'E');
  assert.equal(r.estado, 'repetida', 'la misma letra no cuenta dos veces');
  assert.equal(probarLetra('gato', [], '5').estado, 'repetida');
  // la tilde cuenta como la letra sin tilde
  assert.ok(casilleros('canción', normalizar('o') ? ['O']  : []).some((c) => c.letra === 'Ó' && c.visible));
  // ganar
  u = [];
  for (const l of 'gato') u = probarLetra('gato', u, l).usadas;
  assert.equal(completa('gato', u), true);
  assert.equal(erroresDe('gato', u), 0);
  // perder: 6 letras que no están
  u = [];
  let estado;
  for (const l of 'BCDEFH') ({ usadas: u, estado } = probarLetra('gato', u, l));
  assert.equal(erroresDe('gato', u), MAX_ERRORES);
  assert.equal(perdida('gato', u), true);
  assert.equal(estado, 'perdio');
  assert.equal(casilleros('gato', [], true).every((c) => c.visible), true);
});

test('la partida usa solo las palabras del docente y trae la cantidad pedida', () => {
  const p = generarPartida(configDe({ rondas: 5, palabras: ['gato', 'luna: de noche'] }), semilla(1));
  assert.equal(p.length, 5);
  assert.ok(p.every((x) => ['gato', 'luna'].includes(x.palabra)));
  assert.equal(new Set(generarPartida(configDe({ rondas: 6 }), semilla(2)).map((x) => x.palabra)).size, 6, 'sin repetir mientras haya palabras');
});
