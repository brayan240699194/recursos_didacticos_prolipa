import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AJUSTES_JUEGO, MINIMO_PROPIAS as MINIMO_PROPIAS_DE, configJuego, conConfigJuego, conParejaActiva, conPropiasDeGrado, TODOS_LOS_GRADOS, juegosDelGrado, parejaActiva, presentarJuego, problemasPareja, resumenPareja } from '../src/dominio/pareja/configPareja.js';
import {
  META_PULSADOR, TURNOS_TERRITORIOS, crearPulsador, crearTerritorios, elegirTerritorio, finPulsador, finTerritorios, gradosCercanos, paresParaMemoria, preguntasParaDuelo, pulsar, puntosApuesta,
  puntosTerritorios, recolectarPreguntas, responderTerritorio, resultadoApuesta, siguientePulsador,
} from '../src/dominio/pareja/parejaLogica.js';

const data = JSON.parse(readFileSync(new URL('../public/curriculo-data.json', import.meta.url), 'utf8'));
const semilla = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const P = (pregunta) => ({ pregunta, opciones: ['Sí', 'No'], correcta: 0 });
const BASICOS = ['cohetes', 'cuerda', 'memoria', 'raya'];
const TODOS = [...BASICOS, 'pulsador', 'apuesta', 'territorios'];

test('sin configuración: los juegos de jóvenes solo desde 8.º; los demás en todos los grados', () => {
  assert.ok(parejaActiva(data));
  for (const g of ['g1', 'g7']) assert.deepEqual(juegosDelGrado(data, g), BASICOS);
  for (const g of ['g8', 'g10', 'bgu3']) assert.deepEqual(juegosDelGrado(data, g), TODOS);
  assert.equal(configJuego(data, 'cohetes').cantidad, AJUSTES_JUEGO.cohetes.cantidad);
  const r = resumenPareja(data, 'g1');
  assert.equal(r.emojis, '🚀🪢🃏⭕');
  assert.equal(r.lista, 'duelo, cuerda, memoria y tres en raya');
  // Mostrar un juego de jóvenes en todos los grados se guarda (no vuelve al valor por defecto).
  const todos = conConfigJuego(data, 'pulsador', { gradosOcultos: [] });
  assert.deepEqual(todos.pareja.juegos.pulsador.gradosOcultos, []);
  assert.ok(juegosDelGrado(todos, 'g1').includes('pulsador'));
});

test('ocultar el módulo, un juego o un juego en un grado', () => {
  assert.deepEqual(juegosDelGrado(conParejaActiva(data, false), 'g1'), []);
  assert.equal(conParejaActiva(conParejaActiva(data, false), true).pareja.visible, undefined);
  const d = conConfigJuego(conConfigJuego(data, 'cuerda', { visible: false }), 'raya', { gradosOcultos: ['g1'] });
  assert.deepEqual(juegosDelGrado(d, 'g1'), ['cohetes', 'memoria']);
  assert.deepEqual(juegosDelGrado(d, 'g2'), ['cohetes', 'memoria', 'raya']);
  // Volver a los valores por defecto limpia la configuración.
  const limpio = conConfigJuego(conConfigJuego(d, 'cuerda', { visible: true }), 'raya', { gradosOcultos: [] });
  assert.deepEqual(limpio.pareja.juegos, {});
});

test('nombre, emoji y descripción editados; cantidad acotada a sus límites', () => {
  const d = conConfigJuego(data, 'cohetes', { nombre: 'Carrera espacial', emoji: '🛸', cantidad: 99 });
  const j = presentarJuego({ id: 'cohetes', nombre: 'Duelo de cohetes', emoji: '🚀', descripcion: 'x' }, d);
  assert.equal(j.nombre, 'Carrera espacial');
  assert.equal(j.emoji, '🛸');
  assert.equal(j.descripcion, 'x');
  assert.equal(configJuego(d, 'cohetes').cantidad, AJUSTES_JUEGO.cohetes.max);
  assert.ok(resumenPareja(d, 'g1').emojis.startsWith('🛸'));
});

test('preguntas propias primero; «solo propias» no completa; filtro por asignatura', () => {
  const propias = [P('¿Propia 1?'), P('¿Propia 2?'), P('¿Propia 3?')];
  const mezcla = preguntasParaDuelo(data, 'g1', 8, semilla(3), { propias });
  assert.equal(mezcla.length, 8);
  for (const p of propias) assert.ok(mezcla.some((x) => x.pregunta === p.pregunta));
  const solo = preguntasParaDuelo(data, 'g1', 8, semilla(3), { propias, soloPropias: true });
  assert.deepEqual(solo.map((x) => x.pregunta).sort(), propias.map((p) => p.pregunta).sort());
  for (const p of solo) assert.equal(p.opciones[p.correcta], 'Sí');

  const mate = new Set(recolectarPreguntas(data, 'g1', ['matematica']).map((p) => p.pregunta));
  assert.ok(mate.size >= 4);
  for (const p of preguntasParaDuelo(data, 'g1', 4, semilla(5), { materias: ['matematica'] })) assert.ok(mate.has(p.pregunta), p.pregunta);
  // Si la asignatura no alcanza, se completa con las demás.
  assert.equal(preguntasParaDuelo(data, 'g1', 15, semilla(5), { materias: ['ia'] }).length, 15);
});

test('preguntas propias por grado: cada grado usa solo las suyas', () => {
  let d = conPropiasDeGrado(data, 'cohetes', 'g1', [P('¿Propia de primero?')]);
  d = conPropiasDeGrado(d, 'cohetes', 'bgu3', [P('¿Propia de bachillerato?')]);
  assert.deepEqual(configJuego(d, 'cohetes', 'g1').preguntas.map((p) => p.pregunta), ['¿Propia de primero?']);
  assert.deepEqual(configJuego(d, 'cohetes', 'g5').preguntas, []);
  const c = configJuego(d, 'cohetes', 'bgu3');
  const ps = preguntasParaDuelo(d, 'bgu3', 8, semilla(4), { propias: c.preguntas });
  assert.ok(ps.some((p) => p.pregunta === '¿Propia de bachillerato?'));
  assert.ok(!ps.some((p) => p.pregunta === '¿Propia de primero?'));
  // Quitar todas las de un grado limpia la clave.
  assert.equal(conPropiasDeGrado(d, 'cohetes', 'g1', []).pareja.juegos.cohetes.preguntas.g1, undefined);
  // Memoria: parejas propias por grado.
  const m = conPropiasDeGrado(data, 'memoria', 'g8', [['Sol', '☀️'], ['Luna', '🌙']]);
  assert.equal(configJuego(m, 'memoria', 'g8').pares.length, 2);
  const pares = paresParaMemoria(m, 'g8', 8, semilla(2), { propias: configJuego(m, 'memoria', 'g8').pares });
  assert.equal(pares.length, 8);
  assert.ok(pares.some((p) => p[0] === 'Sol'));
  assert.equal(paresParaMemoria(m, 'g8', 8, semilla(2), { propias: [['Sol', '☀️'], ['Luna', '🌙']], soloPropias: true }).length, 2);
});

test('cada grado tiene su propio banco y solo se completa con grados vecinos', () => {
  const numero = (id) => data.grados.find((g) => g.id === id).numero;
  for (const g of data.grados) {
    const vecinos = gradosCercanos(data, g.id);
    assert.equal(vecinos[0], g.id);
    for (const v of vecinos) assert.ok(Math.abs(numero(v) - g.numero) <= 3, `${g.id} ← ${v}`);
    assert.ok(recolectarPreguntas(data, g.id).length >= 20, `${g.id} tiene pocas preguntas propias`);
  }
  // 10.º y bachillerato nunca reciben preguntas de los primeros grados.
  const deNinos = new Set(['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].flatMap((id) => recolectarPreguntas(data, id).map((p) => p.pregunta)));
  const deMayores = new Set(['g8', 'g9', 'g10', 'bgu1', 'bgu2', 'bgu3'].flatMap((id) => recolectarPreguntas(data, id).map((p) => p.pregunta)));
  for (const id of ['g10', 'bgu1', 'bgu2', 'bgu3'])
    for (let k = 1; k <= 5; k++)
      for (const p of preguntasParaDuelo(data, id, 25, semilla(k))) assert.ok(!deNinos.has(p.pregunta) || deMayores.has(p.pregunta), `${id}: ${p.pregunta}`);
  // Verdadero/falso conserva el orden de sus opciones.
  const vf = preguntasParaDuelo(data, 'bgu2', 25, semilla(9)).filter((p) => p.pregunta.startsWith('¿Verdadero o falso?'));
  assert.ok(vf.length);
  for (const p of vf) assert.deepEqual(p.opciones, ['Verdadero', 'Falso']);
  // Memoria de bachillerato sin las parejas básicas de los pequeños.
  for (const p of paresParaMemoria(data, 'bgu2', 8, semilla(1))) assert.ok(!['🍎', '🍎🍎', '🐶', '🐱'].includes(p[1]), p.join());
});

test('pulsador: el primero que acierta gana; si falla queda fuera; meta de 5', () => {
  let t = crearPulsador();
  assert.equal(pulsar(t, 'j1', 1, true), null, 'pregunta vieja');
  t = pulsar(t, 'j1', 0, false);
  assert.deepEqual(t.fuera, ['j1']);
  assert.equal(pulsar(t, 'j1', 0, true), null, 'ya respondió');
  assert.equal(siguientePulsador(t, 0), null, 'aún no se resuelve');
  t = pulsar(t, 'j2', 0, true);
  assert.equal(t.gano, 'j2');
  assert.equal(pulsar(t, 'j1', 0, true), null, 'llegó tarde');
  t = siguientePulsador(t, 0);
  assert.equal(t.q, 1);
  assert.equal(siguientePulsador(t, 0), null, 'idempotente');
  assert.equal(finPulsador({ ...t, pts: { j1: 0, j2: META_PULSADOR } }, 15), 'j2');
  assert.equal(finPulsador({ ...crearPulsador(), q: 15, pts: { j1: 2, j2: 2 } }, 15), 'empate');
  assert.equal(finPulsador({ ...crearPulsador(), q: 14, pts: { j1: 2, j2: 2 } }, 15), null);
});

test('apuesta segura: suma o resta lo apostado; desempata por aciertos y tiempo', () => {
  assert.equal(puntosApuesta(0, 3, true), 3);
  assert.equal(puntosApuesta(3, 2, false), 1);
  assert.equal(resultadoApuesta({ pts: 5, aciertos: 3, ms: 9 }, { pts: 4, aciertos: 5, ms: 1 }), 'gano');
  assert.equal(resultadoApuesta({ pts: 5, aciertos: 3, ms: 9 }, { pts: 5, aciertos: 3, ms: 1 }), 'pierdo');
  assert.equal(resultadoApuesta({ pts: 5, aciertos: 3, ms: 1 }, { pts: 5, aciertos: 3, ms: 1 }), 'empate');
});

test('territorios: conquistar, robar y ganar por puntos tras 16 turnos', () => {
  let t = crearTerritorios(semilla(2));
  assert.equal(t.celdas.reduce((s, c) => s + c.v, 0), 3 * 4 + 2 * 6 + 6);
  t = responderTerritorio(elegirTerritorio(t, 0, 'j1'), 'j1', true);
  assert.equal(t.celdas[0].d, 'j1');
  assert.equal(elegirTerritorio(t, 0, 'j1'), null, 'no se elige una casilla propia');
  t = responderTerritorio(elegirTerritorio(t, 0, 'j2'), 'j2', true);
  assert.equal(t.celdas[0].d, 'j2');
  assert.ok(t.ult.robo);
  t = responderTerritorio(elegirTerritorio(t, 1, 'j1'), 'j1', false);
  assert.equal(t.celdas[1].d, null);
  assert.equal(finTerritorios(t), null);
  t = { ...t, turnos: TURNOS_TERRITORIOS };
  assert.equal(finTerritorios(t), 'j2');
  assert.equal(puntosTerritorios(t).j2, t.celdas[0].v);
  assert.equal(elegirTerritorio(t, 2, 'j1'), null, 'terminado');
});

test('validación: preguntas o parejas incompletas y «solo propias» con muy pocas', () => {
  let d = conPropiasDeGrado(data, 'cohetes', 'g1', [P('¿Bien?'), { pregunta: '', opciones: ['a'], correcta: 3 }]);
  d = conConfigJuego(d, 'cohetes', { soloPropias: true });
  d = conPropiasDeGrado(d, 'memoria', 'g2', [['gato', 'Gato']]);
  const p = problemasPareja(d);
  assert.ok(p.some((t) => /1\.º: la pregunta propia 2/.test(t)));
  assert.ok(p.some((t) => /al menos 4/.test(t)));
  assert.ok(p.some((t) => /2\.º: la pareja propia 1/.test(t)));
  assert.deepEqual(problemasPareja(data), []);
});

test('cada juego en pareja está en los tres registros: módulos, ajustes y reglas de Firestore', () => {
  const ids = Object.keys(AJUSTES_JUEGO).sort();
  const indice = readFileSync(new URL('../src/features/pareja/juegos/index.js', import.meta.url), 'utf8');
  const registro = indice.match(/export const JUEGOS = \{([^}]*)\}/)[1].split(',').map((x) => x.split(':')[0].trim()).filter(Boolean).sort();
  assert.deepEqual(registro, ids, 'src/features/pareja/juegos/index.js');
  const reglas = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const lista = reglas.match(/d\.juego in \[([^\]]*)\]/)[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1)).sort();
  assert.deepEqual(lista, ids, 'firestore.rules (juego in [...])');
  for (const id of ids) assert.ok(MINIMO_PROPIAS_DE[id] > 0, `MINIMO_PROPIAS.${id}`);
});

test('preguntas propias para todos los grados: se suman a las de cada grado', () => {
  let d = conPropiasDeGrado(data, 'cohetes', TODOS_LOS_GRADOS, [P('¿Común?')]);
  d = conPropiasDeGrado(d, 'cohetes', 'g1', [P('¿Solo de primero?')]);
  assert.deepEqual(configJuego(d, 'cohetes', 'g1').preguntas.map((p) => p.pregunta), ['¿Común?', '¿Solo de primero?']);
  assert.deepEqual(configJuego(d, 'cohetes', 'bgu3').preguntas.map((p) => p.pregunta), ['¿Común?']);
  assert.equal(conPropiasDeGrado(d, 'cohetes', TODOS_LOS_GRADOS, []).pareja.juegos.cohetes.preguntas.todos, undefined);
  const malo = conPropiasDeGrado(data, 'cohetes', TODOS_LOS_GRADOS, [{ pregunta: '', opciones: ['a'], correcta: 0 }]);
  assert.ok(problemasPareja(malo).some((t) => t.includes('Tus preguntas')));
});
