import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIGURAS,
  FIGURAS_BASICAS,
  configDibujo,
  cuentaComo,
  evaluarDibujo,
  explicacionDibujo,
  figuraIncompleta,
  generarRondas,
  pistaDibujo,
  plantilla,
  problemasDibujo,
  reconocerFigura,
  rellenar,
  validarCompletar,
} from '../src/dominio/juegos/dibujoLogica.js';

// Azar repetible (mulberry32) para el «temblor» de la mano.
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Trazo a mano por los vértices dados (segmentos rectos con temblor). */
function aMano(vertices, r, { temblor = 1.5, porLado = 18, cerrar = true } = {}) {
  const pts = cerrar ? [...vertices, vertices[0]] : vertices;
  const out = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k];
    const b = pts[k + 1];
    for (let j = 0; j < porLado; j++) {
      const t = j / porLado;
      out.push({ x: a.x + (b.x - a.x) * t + (r() - 0.5) * 2 * temblor, y: a.y + (b.y - a.y) * t + (r() - 0.5) * 2 * temblor });
    }
  }
  out.push({ ...pts[pts.length - 1] });
  return out;
}

function circuloAMano(r, { cx = 50, cy = 50, rx = 30, ry = 30, desde = 0, vuelta = 1.06, temblor = 0.04 } = {}) {
  return Array.from({ length: 80 }, (_, k) => {
    const a = desde + (k / 79) * 2 * Math.PI * vuelta;
    const f = 1 + (r() - 0.5) * 2 * temblor;
    return { x: cx + rx * f * Math.cos(a), y: cy + ry * f * Math.sin(a) };
  });
}

const reconocer = (trazos) => reconocerFigura(trazos).id;

test('dibujo: reconoce círculos y óvalos de niños (aunque se pasen del inicio)', () => {
  for (let s = 1; s <= 12; s++) {
    const r = azar(s);
    assert.equal(reconocer([circuloAMano(r, { desde: r() * 6, rx: 25 + r() * 10, ry: 25 + r() * 8 })]), 'circulo', `semilla ${s}`);
  }
});

test('dibujo: reconoce triángulos, cuadrados, rectángulos y rombos con temblor', () => {
  for (let s = 1; s <= 10; s++) {
    const r = azar(100 + s);
    const tri = [{ x: 50, y: 15 + r() * 6 }, { x: 82 + r() * 6, y: 80 }, { x: 14 + r() * 6, y: 78 + r() * 4 }];
    assert.equal(reconocer([aMano(tri, r)]), 'triangulo', `triángulo ${s}`);
    const l = 55 + r() * 10;
    const cuad = [{ x: 20, y: 20 }, { x: 20 + l, y: 21 }, { x: 20 + l, y: 20 + l }, { x: 21, y: 20 + l }];
    assert.equal(reconocer([aMano(cuad, r)]), 'cuadrado', `cuadrado ${s}`);
    const rect = [{ x: 10, y: 30 }, { x: 88, y: 31 }, { x: 87, y: 68 }, { x: 11, y: 69 }];
    assert.equal(reconocer([aMano(rect, r)]), 'rectangulo', `rectángulo ${s}`);
    const rombo = [{ x: 50, y: 8 }, { x: 74, y: 50 }, { x: 50, y: 92 }, { x: 26, y: 50 }];
    assert.equal(reconocer([aMano(rombo, r)]), 'rombo', `rombo ${s}`);
  }
});

test('dibujo: un triángulo en tres trazos sueltos y desordenados', () => {
  const r = azar(7);
  const a = { x: 50, y: 15 };
  const b = { x: 85, y: 80 };
  const c = { x: 15, y: 80 };
  const lado = (p, q) => aMano([p, q], r, { cerrar: false });
  assert.equal(reconocer([lado(a, b), lado(a, c), lado(c, b)]), 'triangulo');
});

test('dibujo: líneas rectas, estrellas y figuras abiertas', () => {
  const r = azar(9);
  assert.equal(reconocer([aMano([{ x: 10, y: 80 }, { x: 90, y: 25 }], r, { cerrar: false })]), 'linea');
  const contorno = plantilla('estrella').vertices;
  assert.equal(reconocer([aMano(contorno, r, { porLado: 8, temblor: 0.8 })]), 'estrella');
  const pentagrama = [0, 2, 4, 1, 3].map((k) => contorno[k * 2]);
  assert.equal(reconocer([aMano(pentagrama, r, { porLado: 16 })]), 'estrella');
  const u = aMano([{ x: 20, y: 20 }, { x: 20, y: 80 }, { x: 80, y: 80 }, { x: 80, y: 20 }], r, { cerrar: false });
  assert.equal(reconocerFigura([u]).motivo, 'abierta');
  assert.equal(reconocerFigura([[{ x: 50, y: 50 }, { x: 52, y: 51 }]]).motivo, 'pequena');
  assert.equal(reconocerFigura([]).motivo, 'vacio');
});

test('dibujo: un garabato no pasa por cuadrado ni por círculo', () => {
  for (let s = 1; s <= 20; s++) {
    const r = azar(500 + s);
    let x = 50;
    let y = 50;
    const garabato = Array.from({ length: 120 }, () => {
      x = Math.min(95, Math.max(5, x + (r() - 0.5) * 22));
      y = Math.min(95, Math.max(5, y + (r() - 0.5) * 22));
      return { x, y };
    });
    const id = reconocer([garabato]);
    assert.ok(id !== 'cuadrado' && id !== 'circulo' && id !== 'rectangulo', `semilla ${s} dio ${id}`);
  }
});

test('dibujo: el cuadrado también cuenta como rectángulo y rombo', () => {
  assert.ok(cuentaComo('cuadrado', 'rectangulo'));
  assert.ok(cuentaComo('cuadrado', 'rombo'));
  assert.ok(!cuentaComo('rectangulo', 'cuadrado'));
});

test('dibujo: completar un lado o el arco que falta', () => {
  const r = azar(3);
  const tri = figuraIncompleta('triangulo', () => 0); // falta el lado del vértice 0 al 1
  const [a, b] = tri.extremos;
  assert.ok(validarCompletar(tri, [aMano([a, b], r, { cerrar: false })]).ok);
  assert.ok(validarCompletar(tri, [aMano([b, a], r, { cerrar: false })]).ok, 'al revés también vale');
  const curvo = [a, { x: (a.x + b.x) / 2 + 25, y: (a.y + b.y) / 2 }, b];
  assert.equal(validarCompletar(tri, [aMano(curvo, r, { cerrar: false })]).motivo, 'recta');
  assert.equal(validarCompletar(tri, [aMano([{ x: 5, y: 95 }, { x: 40, y: 95 }], r, { cerrar: false })]).motivo, 'lejos');

  const circ = figuraIncompleta('circulo', () => 0);
  assert.ok(validarCompletar(circ, [circ.falta.map((p) => ({ x: p.x + (r() - 0.5) * 2, y: p.y + (r() - 0.5) * 2 }))]).ok);
  const [c1, c2] = circ.extremos;
  assert.equal(validarCompletar(circ, [aMano([c1, c2], r, { cerrar: false })]).ok, false, 'una recta no completa el círculo');
  assert.equal(figuraIncompleta('linea'), null);
});

test('dibujo: configuración, rondas, pistas y problemas', () => {
  assert.deepEqual(configDibujo({}).figuras, FIGURAS_BASICAS);
  const cfg = configDibujo({ figuras: ['triangulo', 'linea', 'xx'], modo: 'completar', rondas: 6 });
  assert.deepEqual(cfg.figuras, ['triangulo', 'linea']);
  const rondas = generarRondas(cfg, azar(1));
  assert.equal(rondas.length, 6);
  for (const ronda of rondas) assert.equal(ronda.tipo, ronda.figura === 'linea' ? 'dibujar' : 'completar');
  for (let k = 1; k < rondas.length; k++) assert.notEqual(rondas[k].figura, rondas[k - 1].figura);
  const mixto = generarRondas(configDibujo({ modo: 'mixto', rondas: 4 }), azar(2));
  assert.deepEqual(mixto.map((x) => x.tipo), ['dibujar', 'completar', 'dibujar', 'completar']);

  const pide = { tipo: 'dibujar', figura: 'cuadrado', pregunta: '' };
  const circulo = [circuloAMano(azar(4))];
  assert.equal(evaluarDibujo(pide, circulo).ok, false);
  assert.match(pistaDibujo(pide, circulo), /parece un círculo/);
  assert.match(explicacionDibujo({ figura: 'linea' }), /^La línea recta/);
  assert.match(explicacionDibujo({ figura: 'triangulo' }), /3 lados/);
  for (const id of Object.keys(FIGURAS)) assert.ok(plantilla(id));

  assert.deepEqual(problemasDibujo({ figuras: ['circulo'], modo: 'dibujar', rondas: 5 }), []);
  assert.equal(problemasDibujo({ figuras: ['pez'] }).length, 1);
  assert.equal(problemasDibujo({ rondas: 40 }).length, 1);
});

test('dibujo libre: una ronda por consigna, siempre vale', () => {
  const cfg = configDibujo({ modo: 'libre', consignas: ['Dibuja tu familia', '  ', 'Dibuja una célula y colorea el núcleo'] });
  const rondas = generarRondas(cfg);
  assert.deepEqual(rondas.map((x) => x.pregunta), ['Dibuja tu familia', 'Dibuja una célula y colorea el núcleo']);
  assert.ok(rondas.every((x) => x.tipo === 'libre'));
  assert.equal(evaluarDibujo(rondas[0], []).ok, true);
  assert.equal(generarRondas(configDibujo({ modo: 'libre' })).length, 1, 'sin consignas: una genérica');
  assert.deepEqual(problemasDibujo({ modo: 'libre', consignas: ['Dibuja un árbol'] }), []);
});

test('bote de pintura: rellena dentro de un contorno sin salirse y tapa el borde suavizado', () => {
  const W = 20;
  const datos = new Uint8ClampedArray(W * W * 4).fill(255);
  const pintar = (x, y, v) => datos.set([v, v, v, 255], (y * W + x) * 4);
  for (let k = 4; k <= 15; k++) {
    for (const [x, y] of [[k, 4], [k, 15], [4, k], [15, k]]) pintar(x, y, 0);
  }
  pintar(5, 8, 200); // píxel suavizado junto al borde (gris claro)
  const n = rellenar(datos, W, W, 10, 10, [255, 0, 0]);
  assert.ok(n > 90 && n <= 100, `pintó ${n}`);
  const en = (x, y) => [...datos.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];
  assert.deepEqual(en(10, 10), [255, 0, 0]);
  assert.deepEqual(en(1, 1), [255, 255, 255], 'afuera no se pinta');
  assert.deepEqual(en(5, 8), [255, 0, 0], 'el gris del borde también');
  assert.equal(rellenar(datos, W, W, 10, 10, [255, 0, 0]), 0, 'ya tenía ese color');
  assert.equal(rellenar(datos, W, W, -1, 3, [0, 0, 255]), 0);
});
