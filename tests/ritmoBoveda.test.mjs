import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BPM_BASE,
  LINEA_IMPACTO,
  VENTANA_BIEN,
  asignarCarriles,
  bpmValido,
  carrilDeTecla,
  duracionTiempo,
  esquemaPorTecla,
  evaluarToque,
  instanteGolpe,
  notaPerdida,
  patronPista,
  posicionFila,
  puntosGolpe,
  siguienteCompas,
} from '../src/dominio/juegos/ritmoLogica.js';
import {
  MIN_SECTORES_UNICO,
  anguloDePunto,
  combinacionCorrecta,
  construirAnillos,
  encajar,
  giroParaSector,
  girosIniciales,
  lectura,
  normalizarDelta,
  puntosApertura,
  radiosAnillos,
  sectorEnVentana,
  separarRepetidos,
} from '../src/dominio/juegos/bovedaLogica.js';

// Generador pseudoaleatorio reproducible
const semilla = (s = 7) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

// ---------------- Ritmo ----------------
test('bpm: valor por defecto y límites', () => {
  assert.equal(bpmValido(undefined), BPM_BASE);
  assert.equal(bpmValido('abc'), BPM_BASE);
  assert.equal(bpmValido(300), 124);
  assert.equal(bpmValido(40), 88);
  assert.equal(duracionTiempo(120), 0.5);
});

test('el golpe cae en un inicio de compás y deja tiempo para leer', () => {
  const b = duracionTiempo(104);
  for (const ahora of [-0.2, 0, 1.3, 7.77, 20]) {
    const g = instanteGolpe(ahora, 104);
    const compases = g / (4 * b);
    assert.ok(Math.abs(compases - Math.round(compases)) < 1e-9, 'alineado al compás');
    assert.ok(g - ahora >= 12 * b - 1e-9, 'al menos 12 tiempos de margen (lectura + caída lenta)');
    assert.ok(g - ahora < 16 * b + 1e-9);
  }
  assert.equal(siguienteCompas(0, 120), 0);
  assert.equal(siguienteCompas(0.1, 120), 2);
});

test('posición de la fila: aparece arriba, cruza la línea en el golpe', () => {
  const b = duracionTiempo(104);
  const g = 10;
  assert.equal(posicionFila(g - 8 * b - 0.01, g, 104), null);
  assert.ok(Math.abs(posicionFila(g - 8 * b, g, 104)) < 1e-9);
  assert.ok(Math.abs(posicionFila(g, g, 104) - LINEA_IMPACTO) < 1e-9);
  assert.ok(posicionFila(g + 0.5, g, 104) > LINEA_IMPACTO);
});

test('evaluarToque: ventanas de precisión y castigos', () => {
  assert.equal(evaluarToque({ carril: 1, correcto: 1, dt: 0.05 }), 'perfecto');
  assert.equal(evaluarToque({ carril: 1, correcto: 1, dt: -0.1 }), 'perfecto');
  assert.equal(evaluarToque({ carril: 1, correcto: 1, dt: 0.2 }), 'bien');
  assert.equal(evaluarToque({ carril: 1, correcto: 1, dt: -0.4 }), 'pronto');
  assert.equal(evaluarToque({ carril: 1, correcto: 1, dt: -2 }), 'ignorar');
  assert.equal(evaluarToque({ carril: 0, correcto: 1, dt: -0.4 }), 'error');
  assert.equal(evaluarToque({ carril: 0, correcto: 1, dt: 0.1 }), 'error');
  assert.equal(evaluarToque({ carril: 0, correcto: 1, dt: -1.5 }), 'ignorar');
  assert.equal(evaluarToque({ carril: 1, correcto: 1, dt: VENTANA_BIEN + 0.01 }), 'ignorar');
  assert.equal(notaPerdida(10 + VENTANA_BIEN + 0.01, 10), true);
  assert.equal(notaPerdida(10.1, 10), false);
});

test('puntos: precisión y combo (máximo ×2)', () => {
  assert.equal(puntosGolpe('perfecto', 1), 100);
  assert.equal(puntosGolpe('bien', 1), 60);
  assert.equal(puntosGolpe('perfecto', 3), 120);
  assert.equal(puntosGolpe('perfecto', 50), 200);
  assert.equal(puntosGolpe('error', 4), 0);
});

test('carriles: permutación de las opciones', () => {
  for (const n of [2, 3, 4]) {
    const c = asignarCarriles(n, semilla(n));
    assert.deepEqual([...c].sort(), Array.from({ length: n }, (_, k) => k));
  }
});

test('teclado: ASDF, DFJK y números', () => {
  assert.equal(carrilDeTecla('KeyA', 'asdf', 4), 0);
  assert.equal(carrilDeTecla('KeyF', 'asdf', 4), 3);
  assert.equal(carrilDeTecla('KeyD', 'dfjk', 4), 0);
  assert.equal(carrilDeTecla('KeyK', 'dfjk', 4), 3);
  assert.equal(carrilDeTecla('Digit2', 'asdf', 4), 1);
  assert.equal(carrilDeTecla('Numpad4', 'dfjk', 4), 3);
  assert.equal(carrilDeTecla('KeyF', 'asdf', 3), -1, 'carril inexistente con 3 opciones');
  assert.equal(carrilDeTecla('KeyQ', 'asdf', 4), -1);
  assert.equal(esquemaPorTecla('KeyJ', 'asdf'), 'dfjk');
  assert.equal(esquemaPorTecla('KeyS', 'dfjk'), 'asdf');
  assert.equal(esquemaPorTecla('KeyD', 'dfjk'), 'dfjk');
});

test('pista: bombo en cada tiempo, palmas en 2 y 4, bajo presente', () => {
  const pasos = Array.from({ length: 16 }, (_, k) => patronPista(k));
  assert.deepEqual(pasos.map((p, k) => (p.bombo ? k : -1)).filter((k) => k >= 0), [0, 4, 8, 12]);
  assert.deepEqual(pasos.map((p, k) => (p.palmada ? k : -1)).filter((k) => k >= 0), [4, 12]);
  assert.ok(pasos.some((p) => p.bajo));
  assert.notEqual(patronPista(0).bajo, patronPista(16).bajo, 'cambia la armonía por compás');
});

// ---------------- Caja fuerte ----------------
test('respuesta de una palabra: un anillo con al menos 6 sectores y una sola correcta', () => {
  const r = { opciones: ['París', 'Roma'], correcta: 0 };
  const { modo, anillos } = construirAnillos(r, semilla(3));
  assert.equal(modo, 'opciones');
  assert.equal(anillos.length, 1);
  assert.ok(anillos[0].items.length >= MIN_SECTORES_UNICO);
  assert.equal(anillos[0].items.filter((x) => x === 'París').length, 1);
  assert.equal(anillos[0].items[anillos[0].correcto], 'París');
});

test('respuesta de 2-3 palabras: un anillo por palabra con distractores de la misma posición', () => {
  const r = { opciones: ['agua dulce fría', 'agua salada tibia', 'hielo seco frío'], correcta: 1 };
  const { modo, anillos } = construirAnillos(r, semilla(11));
  assert.equal(modo, 'palabras');
  assert.equal(anillos.length, 3);
  assert.deepEqual(anillos.map((a) => a.items[a.correcto]), ['agua', 'salada', 'tibia']);
  assert.ok(anillos[0].items.includes('hielo'));
  assert.ok(anillos[1].items.includes('dulce') && anillos[1].items.includes('seco'));
  for (const a of anillos) assert.equal(new Set(a.items).size, a.items.length, 'sin repetidos');
});

test('palabras sin distractores posibles → modo opciones', () => {
  const r = { opciones: ['sí sí', 'sí'], correcta: 0 };
  const { modo } = construirAnillos(r, semilla(2));
  assert.equal(modo, 'opciones');
});

test('respuesta larga (4+ palabras) usa un solo anillo con frases completas', () => {
  const r = { opciones: ['la célula es la unidad', 'el átomo'], correcta: 0 };
  const { modo, anillos } = construirAnillos(r, semilla(5));
  assert.equal(modo, 'opciones');
  assert.equal(anillos[0].items[anillos[0].correcto], 'la célula es la unidad');
});

test('separarRepetidos evita vecinos iguales cuando es posible', () => {
  const r = separarRepetidos(['a', 'a', 'b', 'b', 'c', 'c']);
  for (let k = 0; k < r.length; k++) assert.notEqual(r[k], r[(k + 1) % r.length]);
});

test('ángulos: normalización, sector en ventana y encaje', () => {
  assert.equal(normalizarDelta(350), -10);
  assert.equal(normalizarDelta(-190), 170);
  assert.equal(normalizarDelta(180), 180);
  assert.ok(Math.abs(anguloDePunto(0, -1)) < 1e-9);
  assert.ok(Math.abs(anguloDePunto(1, 0) - 90) < 1e-9);
  assert.equal(sectorEnVentana(0, 6), 0);
  assert.equal(sectorEnVentana(-60, 6), 1);
  assert.equal(sectorEnVentana(60, 6), 5);
  assert.equal(sectorEnVentana(-845, 6), 2); // vueltas completas acumuladas
  assert.equal(encajar(29, 6), 0);
  assert.equal(encajar(31, 6), 60);
  const g = giroParaSector(1000, 2, 6);
  assert.equal(sectorEnVentana(g, 6), 2);
  assert.ok(Math.abs(g - 1000) <= 180, 'no da vueltas de más');
});

test('lectura, combinación correcta y giros iniciales', () => {
  const { anillos } = construirAnillos({ opciones: ['gato negro', 'perro blanco', 'pez rojo'], correcta: 0 }, semilla(9));
  const ini = girosIniciales(anillos, semilla(4));
  anillos.forEach((a, k) => assert.notEqual(sectorEnVentana(ini[k], a.items.length), a.correcto));
  assert.equal(combinacionCorrecta(anillos, ini), false);
  const ok = anillos.map((a) => giroParaSector(0, a.correcto, a.items.length));
  assert.equal(combinacionCorrecta(anillos, ok), true);
  assert.equal(lectura(anillos, ok), 'gato negro');
});

test('radios y puntos de apertura', () => {
  const r = radiosAnillos(3);
  assert.equal(r.length, 3);
  assert.ok(r[0].exterior > r[1].exterior && r[1].exterior > r[2].exterior);
  assert.ok(r.every((x) => x.interior < x.exterior));
  assert.equal(puntosApertura(0, 1), 100);
  assert.equal(puntosApertura(1, 1), 150);
  assert.equal(puntosApertura(0.5, 3), 150);
});
