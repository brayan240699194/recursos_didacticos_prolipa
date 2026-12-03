import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTACTO, ESCENA, anzueloY, carriles, crearPeces, enContacto, pezEnAnzuelo, posicionPez, puntosPesca } from '../src/features/games/pesca.js';
import {
  ESCENA_MONSTRUO,
  anchoEtiqueta,
  aperturaBoca,
  dentroDeBoca,
  enArco,
  esToque,
  lugaresComida,
  mirada,
  puntosComida,
} from '../src/features/games/alimenta.js';
import { ajustarEtiqueta, anchoEm } from '../src/features/games/etiquetas.js';

// Generador pseudoaleatorio con semilla (pruebas reproducibles)
const semilla = (s) => () => {
  s = (s * 16807) % 2147483647;
  return (s - 1) / 2147483646;
};

// ---------------- Pesca ----------------

test('el anzuelo empieza arriba, baja hasta el fondo a mitad del ciclo y vuelve', () => {
  const p = ESCENA.periodoAnzuelo;
  assert.equal(anzueloY(0), ESCENA.anzueloArriba);
  assert.ok(Math.abs(anzueloY(p / 2) - ESCENA.anzueloAbajo) < 1e-9);
  assert.ok(Math.abs(anzueloY(p) - ESCENA.anzueloArriba) < 1e-9);
  // movimiento suave: nunca sale del recorrido y no da saltos grandes entre cuadros
  let prev = anzueloY(0);
  for (let t = 0; t < 3 * p; t += 1 / 60) {
    const y = anzueloY(t);
    assert.ok(y >= ESCENA.anzueloArriba - 1e-9 && y <= ESCENA.anzueloAbajo + 1e-9);
    assert.ok(Math.abs(y - prev) < 5, `salto en t=${t}`);
    prev = y;
  }
});

test('los carriles están dentro del alcance del anzuelo y separados para no confundir peces', () => {
  for (let n = 2; n <= 4; n++) {
    const ys = carriles(n);
    assert.equal(ys.length, n);
    for (const y of ys) assert.ok(y > ESCENA.anzueloArriba && y < ESCENA.anzueloAbajo);
    for (let i = 1; i < n; i++) assert.ok(ys[i] - ys[i - 1] > 2 * CONTACTO.ry, 'zonas de contacto superpuestas');
  }
});

test('los peces van y vienen dentro de la escena, con velocidades distintas y cambiando de sentido', () => {
  const peces = crearPeces(4, semilla(7));
  assert.equal(new Set(peces.map((p) => p.periodo)).size, 4);
  for (const pez of peces) {
    const sentidos = new Set();
    let prev = posicionPez(pez, 0).x;
    for (let t = 0; t < 40; t += 1 / 30) {
      const pos = posicionPez(pez, t);
      assert.ok(pos.x >= pez.min - 1e-9 && pos.x <= pez.max + 1e-9);
      assert.ok(Math.abs(pos.x - prev) < 4, 'velocidad tranquila');
      sentidos.add(pos.dir);
      prev = pos.x;
    }
    assert.deepEqual([...sentidos].sort(), [-1, 1]);
  }
});

test('detección de contacto entre anzuelo y pez', () => {
  const pez = { x: 180, y: 300 };
  assert.ok(enContacto({ x: 180, y: 300 }, pez));
  assert.ok(enContacto({ x: 180 + CONTACTO.rx - 1, y: 300 }, pez));
  assert.ok(!enContacto({ x: 180, y: 300 + CONTACTO.ry + 1 }, pez));
  // elige el más cercano e ignora los que ya escaparon (null)
  const anzuelo = { x: 180, y: 300 };
  assert.equal(pezEnAnzuelo(anzuelo, [{ x: 230, y: 300 }, { x: 185, y: 302 }]), 1);
  assert.equal(pezEnAnzuelo(anzuelo, [null, { x: 400, y: 300 }]), -1);
  assert.equal(pezEnAnzuelo(anzuelo, [null, { x: 200, y: 290 }]), 1);
});

test('cada pez se puede pescar varias veces en un minuto (el juego es justo)', () => {
  for (let n = 2; n <= 4; n++) {
    const peces = crearPeces(n, semilla(n * 13));
    const ventanas = peces.map(() => 0);
    const enContactoAntes = peces.map(() => false);
    for (let t = 0; t < 60; t += 1 / 30) {
      const anzuelo = { x: ESCENA.anzueloX, y: anzueloY(t) };
      const k = pezEnAnzuelo(anzuelo, peces.map((p) => posicionPez(p, t)));
      peces.forEach((_, i) => {
        const ahora = k === i;
        if (ahora && !enContactoAntes[i]) ventanas[i] += 1;
        enContactoAntes[i] = ahora;
      });
    }
    for (const v of ventanas) assert.ok(v >= 3, `pocas oportunidades: ${ventanas}`);
  }
});

test('puntos de pesca con racha', () => {
  assert.equal(puntosPesca(1), 10);
  assert.equal(puntosPesca(2), 15);
  assert.equal(puntosPesca(10), 30);
});

test('la etiqueta más larga cabe en el cartel del pez', () => {
  const r = ajustarEtiqueta('Los mamíferos acuáticos', 84, { altoMax: 40, max: 18, min: 9 });
  for (const l of r.lineas) assert.ok(anchoEm(l) * r.tam <= 84 + 0.01);
  assert.ok(r.alto <= 40);
});

// ---------------- Alimenta al monstruo ----------------

test('las comidas se reparten a lo ancho sin salirse y con etiquetas que no se pisan', () => {
  for (let n = 2; n <= 4; n++) {
    const l = lugaresComida(n);
    assert.equal(l.length, n);
    const ancho = anchoEtiqueta(n);
    for (const p of l) {
      assert.ok(p.x - ancho / 2 >= 0 && p.x + ancho / 2 <= ESCENA_MONSTRUO.ancho);
      assert.equal(p.y, ESCENA_MONSTRUO.filaComida);
    }
    for (let i = 1; i < n; i++) assert.ok(l[i].x - l[i - 1].x >= ancho);
  }
});

test('la boca se abre más cuanto más cerca está la comida', () => {
  const { boca } = ESCENA_MONSTRUO;
  assert.equal(aperturaBoca(null), 0);
  assert.equal(aperturaBoca({ x: boca.x, y: boca.y + 400 }), 0);
  assert.equal(aperturaBoca(boca), 1);
  let prev = 0;
  for (let d = 300; d >= 0; d -= 10) {
    const a = aperturaBoca({ x: boca.x, y: boca.y + d });
    assert.ok(a >= prev - 1e-9 && a >= 0 && a <= 1);
    prev = a;
  }
});

test('soltar dentro o fuera de la boca', () => {
  const { boca, radioBoca } = ESCENA_MONSTRUO;
  assert.ok(dentroDeBoca(boca));
  assert.ok(dentroDeBoca({ x: boca.x + radioBoca - 1, y: boca.y }));
  assert.ok(!dentroDeBoca({ x: boca.x, y: boca.y + radioBoca + 1 }));
  assert.ok(!dentroDeBoca(lugaresComida(3)[1]), 'la comida en la bandeja no está en la boca');
});

test('la mirada apunta hacia la comida sin salirse del ojo', () => {
  const ojo = { x: 140, y: 120 };
  const m = mirada(ojo, { x: 140, y: 500 }, 7);
  assert.ok(Math.abs(m.x) < 1e-9 && m.y > 6.9 && m.y <= 7);
  const izq = mirada(ojo, { x: 0, y: 120 }, 7);
  assert.ok(izq.x < 0);
  assert.deepEqual(mirada(ojo, null), { x: 0, y: 0 });
  assert.deepEqual(mirada(ojo, ojo), { x: 0, y: 0 });
});

test('toque simple frente a arrastre', () => {
  assert.ok(esToque({ x: 0, y: 0 }, { x: 4, y: 3 }, 200));
  assert.ok(!esToque({ x: 0, y: 0 }, { x: 40, y: 0 }, 200));
  assert.ok(!esToque({ x: 0, y: 0 }, { x: 2, y: 0 }, 900));
});

test('el arco del escupitajo empieza y termina en su sitio y sube en medio', () => {
  const a = { x: 180, y: 222 };
  const b = { x: 60, y: 432 };
  assert.deepEqual(enArco(a, b, 0), a);
  assert.deepEqual(enArco(a, b, 1), b);
  const medio = enArco(a, b, 0.5, 80);
  assert.ok(medio.y < (a.y + b.y) / 2);
});

test('puntos por comida con racha', () => {
  assert.equal(puntosComida(1), 10);
  assert.equal(puntosComida(3), 20);
});
