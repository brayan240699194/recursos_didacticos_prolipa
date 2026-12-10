import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESCENA, ESPERA_DESTINO_MS, NIVELES, PASO_CAMARA_MS, PASO_TOQUE_MS, TAMANOS, camino, casillaEn, configDe, debeAvanzar, generarLaberinto, generarPartida, pasoDireccion, preguntaDeOperacion, preguntasDePuertas, preguntasPropias, problemasRobot, progresoEspera, puertasEn, siguientePaso } from '../src/dominio/juegos/robotLaberintoLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const preguntas = [{ pregunta: '¿2+2?', opciones: ['3', '4'], correcta: 1 }, { pregunta: '¿Capital?', opciones: ['Quito', 'Lima', 'Cali'], correcta: 0 }];

test('laberinto: perfecto (conexo y sin ciclos) y con pasos simétricos', () => {
  for (let s = 1; s <= 100; s++) for (const n of Object.keys(NIVELES)) {
    const { cols, filas } = TAMANOS[n];
    const lab = generarLaberinto(cols, filas, semilla(s));
    const aristas = lab.pasos.reduce((a, p) => a + p.length, 0) / 2;
    assert.equal(aristas, cols * filas - 1, 'un árbol: n−1 pasillos');
    assert.ok(lab.pasos.every((p, i) => p.every((j) => lab.pasos[j].includes(i))));
    assert.ok(camino(lab, lab.inicio, lab.meta).length >= cols + filas - 1);
  }
});

test('puertas: sobre el camino, sin inicio ni meta, y cantidad pedida', () => {
  for (let s = 1; s <= 100; s++) for (const n of Object.keys(NIVELES)) {
    const lab = generarLaberinto(TAMANOS[n].cols, TAMANOS[n].filas, semilla(s));
    const ruta = camino(lab, lab.inicio, lab.meta);
    const pu = puertasEn(lab, 4);
    assert.ok(pu.length >= 2 && pu.length <= 4);
    assert.ok(pu.every((p) => ruta.includes(p) && p !== lab.inicio && p !== lab.meta));
    assert.deepEqual(pu, [...pu].sort((a, b) => ruta.indexOf(a) - ruta.indexOf(b)), 'en orden de recorrido');
    assert.equal(new Set(pu).size, pu.length);
  }
});

test('casillaEn cubre toda la escena y respeta los bordes', () => {
  const lab = generarLaberinto(6, 5, semilla(1));
  assert.equal(casillaEn(lab, 0, 0), 0);
  assert.equal(casillaEn(lab, 1, 1), 6 * 5 - 1);
  assert.equal(casillaEn(lab, -3, 9), 24);
  for (let k = 0; k < 200; k++) { const c = casillaEn(lab, k / 200, (k * 7 % 200) / 200); assert.ok(c >= 0 && c < 30); }
});

test('siguientePaso: avanza por pasillos, no cruza puertas cerradas y nunca atraviesa paredes', () => {
  for (let s = 1; s <= 60; s++) {
    const lab = generarLaberinto(6, 5, semilla(s));
    const pu = new Set(puertasEn(lab, 3));
    // casillas alcanzables sin cruzar puertas cerradas (se pueden pisar, no atravesar)
    const zona = new Set([lab.inicio]);
    const cola = [lab.inicio];
    for (let k = 0; k < cola.length; k++) { const c = cola[k]; if (c !== lab.inicio && pu.has(c)) continue; for (const j of lab.pasos[c]) if (!zona.has(j)) { zona.add(j); cola.push(j); } }
    let i = lab.inicio;
    for (let k = 0; k < 200; k++) {
      const j = siguientePaso(lab, i, lab.meta, pu);
      assert.ok(j === i || lab.pasos[i].includes(j), 'solo pasos entre casillas conectadas');
      assert.ok(zona.has(j), 'no cruza una puerta cerrada');
      i = j;
      if (pu.has(i)) break; // al pisar una puerta el juego se detiene a preguntar
    }
    if (!pu.has(i)) assert.equal(siguientePaso(lab, i, lab.meta, pu), i, 'se detiene en la casilla más cercana a la meta');
    const abiertas = new Set();
    let q = lab.inicio;
    for (let k = 0; k < 200 && q !== lab.meta; k++) q = siguientePaso(lab, q, lab.meta, abiertas);
    assert.equal(q, lab.meta, 'con todo abierto llega a la meta');
  }
  const lab = generarLaberinto(5, 4, semilla(2));
  assert.equal(siguientePaso(lab, 3, 3), 3);
});

test('con el dedo en la meta, el robot llega hasta la primera puerta (no se atasca en un callejón)', () => {
  for (let s = 1; s <= 100; s++) for (const nivel of Object.keys(NIVELES)) {
    const lab = generarLaberinto(TAMANOS[nivel].cols, TAMANOS[nivel].filas, semilla(s));
    const puertas = puertasEn(lab, 3);
    const cerradas = new Set(puertas);
    let i = lab.inicio;
    for (let k = 0; k < 300 && !cerradas.has(i); k++) i = siguientePaso(lab, i, lab.meta, cerradas);
    assert.equal(i, puertas[0], `${nivel} ${s}`);
  }
});

test('pasoDireccion respeta paredes y bordes', () => {
  const lab = { cols: 2, filas: 2, pasos: [[1], [0, 3], [3], [1, 2]], inicio: 0, meta: 3 };
  assert.equal(pasoDireccion(lab, 0, 1, 0), 1);
  assert.equal(pasoDireccion(lab, 0, 0, 1), 0, 'pared');
  assert.equal(pasoDireccion(lab, 0, -1, 0), 0, 'borde');
  assert.equal(pasoDireccion(lab, 1, 0, 1), 3);
  assert.equal(pasoDireccion(lab, 1, 1, 0, new Set([1])), 1, 'sobre una puerta cerrada no se avanza');
});

test('preguntas del docente, configuración y problemas', () => {
  assert.equal(preguntasPropias({ preguntas: [...preguntas, { pregunta: '', opciones: ['a', 'b'], correcta: 0 }, { pregunta: 'x', opciones: ['a', 'a'], correcta: 0 }, { pregunta: 'y', opciones: ['a', 'b'], correcta: 5 }, { pregunta: 'z', opciones: ['a', ''], correcta: 0 }] }).length, 2);
  assert.equal(preguntasPropias({ rondas: preguntas }).length, 2);
  assert.deepEqual(configDe({}), { nivel: 'facil', puertas: 3, operaciones: 'ninguna', propias: [] });
  assert.equal(configDe({ nivel: 'dificil' }).puertas, 5);
  assert.equal(configDe({ puertas: 99 }).puertas, 6);
  assert.equal(configDe({ puertas: 1 }).puertas, 2);
  assert.ok(problemasRobot({})[0].includes('al menos una pregunta'));
  assert.deepEqual(problemasRobot({ preguntas }), []);
  assert.deepEqual(problemasRobot({ operaciones: 'suma' }), []);
  assert.ok(problemasRobot({ preguntas: [{ pregunta: 'x', opciones: ['a', 'a'], correcta: 0 }], operaciones: 'suma' })[0].includes('revisa tus preguntas'));
  assert.ok(problemasRobot({ preguntas, puertas: 9 })[0].includes('entre 2 y 6'));
});

test('operaciones: la respuesta correcta es la verdadera y las opciones no se repiten', () => {
  for (let s = 1; s <= 200; s++) for (const m of ['suma', 'resta', 'multiplicacion', 'mixto']) {
    const q = preguntaDeOperacion(m, semilla(s));
    assert.equal(new Set(q.opciones).size, q.opciones.length);
    assert.ok(q.opciones.length >= 3);
    const resp = Number(q.explicacion.split('=').pop());
    assert.equal(Number(q.opciones[q.correcta]), resp);
    assert.ok(q.opciones.every((o) => Number(o) >= 0));
  }
});

test('preguntas de las puertas: propias primero (con la respuesta bien seguida) y luego operaciones', () => {
  for (let s = 1; s <= 100; s++) {
    const cfg = configDe({ preguntas, operaciones: 'suma' });
    const q = preguntasDePuertas(cfg, 4, semilla(s));
    assert.equal(q.length, 4);
    const propias = q.filter((x) => preguntas.some((p) => p.pregunta === x.pregunta));
    assert.equal(propias.length, 2);
    for (const x of propias) assert.equal(x.opciones[x.correcta], preguntas.find((p) => p.pregunta === x.pregunta).opciones[preguntas.find((p) => p.pregunta === x.pregunta).correcta]);
  }
  assert.equal(preguntasDePuertas(configDe({ preguntas }), 5, semilla(1)).length, 5, 'si faltan se repiten');
  assert.equal(preguntasDePuertas(configDe({}), 3, semilla(1)).length, 0);
  const partida = generarPartida(configDe({ preguntas, nivel: 'medio', puertas: 4 }), semilla(5));
  assert.equal(partida.preguntas.length, partida.puertas.length);
});

test('escena vertical: el laberinto se gira y llena una escena 4×5', () => {
  for (const nivel of Object.keys(NIVELES)) {
    const { cols, filas } = TAMANOS[nivel];
    const { lab, puertas } = generarPartida(configDe({ nivel, operaciones: 'suma' }), semilla(3), true);
    assert.deepEqual([lab.cols, lab.filas], [filas, cols]);
    assert.ok(lab.filas >= lab.cols, 'más alto que ancho');
    assert.equal(puertas.length, TAMANOS[nivel].puertas);
    assert.equal(camino(lab, lab.inicio, lab.meta).at(-1), lab.meta);
  }
  assert.deepEqual([...Object.values(ESCENA.vertical)], [4, 5]);
});

test('casillaEn con la escena vertical cubre los bordes', () => {
  const lab = generarLaberinto(4, 5, semilla(2));
  assert.equal(casillaEn(lab, 0, 0, ESCENA.vertical), 0);
  assert.equal(casillaEn(lab, 1, 1, ESCENA.vertical), 4 * 5 - 1);
  assert.equal(casillaEn(lab, 0.99, 0, ESCENA.vertical), 3);
  assert.equal(casillaEn(lab, 0, 0.99, ESCENA.vertical), 16);
  // Sin el argumento sigue siendo la escena horizontal 4×3
  const h = generarLaberinto(6, 5, semilla(1));
  assert.equal(casillaEn(h, 1, 1), 29);
});

test('ritmo del robot: al tacto sigue al dedo, con cámara espera y va más despacio', () => {
  // Tacto: un paso cada PASO_TOQUE_MS, sin esperar al dedo
  assert.equal(debeAvanzar({ camara: false, t: 1000, tPaso: 1000 - PASO_TOQUE_MS, tDestino: 999 }), true);
  assert.equal(debeAvanzar({ camara: false, t: 1000, tPaso: 1000 - PASO_TOQUE_MS + 1, tDestino: 0 }), false);
  // Cámara: el dedo debe llevar ESPERA_DESTINO_MS sobre la casilla…
  assert.equal(debeAvanzar({ camara: true, t: 5000, tPaso: 0, tDestino: 5000 - ESPERA_DESTINO_MS + 1 }), false);
  assert.equal(debeAvanzar({ camara: true, t: 5000, tPaso: 0, tDestino: 5000 - ESPERA_DESTINO_MS }), true);
  // …y pasar PASO_CAMARA_MS desde el paso anterior
  assert.equal(debeAvanzar({ camara: true, t: 5000, tPaso: 5000 - PASO_CAMARA_MS + 1, tDestino: 0 }), false);
  assert.equal(debeAvanzar({ camara: true, t: 5000, tPaso: 5000 - PASO_CAMARA_MS, tDestino: 0 }), true);
  assert.ok(PASO_CAMARA_MS > PASO_TOQUE_MS * 2, 'con cámara es bastante más lento');
});

test('progresoEspera va de 0 a 1 y no se pasa', () => {
  assert.equal(progresoEspera(100, 100), 0);
  assert.equal(progresoEspera(100 + ESPERA_DESTINO_MS / 2, 100), 0.5);
  assert.equal(progresoEspera(100 + ESPERA_DESTINO_MS * 9, 100), 1);
  assert.equal(progresoEspera(50, 100), 0);
});
