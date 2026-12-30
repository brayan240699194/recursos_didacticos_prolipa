import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTACTO, ESCENA, acercarAnzuelo, anzueloInicial, carriles, limitarAnzuelo, crearPeces, enContacto, pezEnAnzuelo, posicionPez, mundoPesca, radiosToque, MIN_TOQUE_PX } from '../src/dominio/juegos/pesca.js';
import {
  ESCENA_MONSTRUO,
  anchoEtiqueta,
  aperturaBoca,
  dentroDeBoca,
  enArco,
  esToque,
  lugaresComida,
  mirada,
  mundoMonstruo,
  radioToqueBoca,
  BOCA_MIN_PX,
  RADIO_BOCA_MAX,
} from '../src/dominio/juegos/alimenta.js';
import { ajustarEtiqueta, anchoEm } from '../src/dominio/juegos/etiquetas.js';

// Generador pseudoaleatorio con semilla (pruebas reproducibles)
const semilla = (s) => () => {
  s = (s * 16807) % 2147483647;
  return (s - 1) / 2147483646;
};

// ---------------- Pesca ----------------

test('el anzuelo empieza centrado y el estudiante lo mueve sin salirse del agua', () => {
  const ini = anzueloInicial();
  assert.equal(ini.x, ESCENA.anzueloX);
  assert.ok(ini.y > ESCENA.anzueloArriba && ini.y < ESCENA.anzueloAbajo);
  assert.deepEqual(limitarAnzuelo({ x: -50, y: 0 }), { x: ESCENA.margenAnzuelo, y: ESCENA.anzueloArriba });
  assert.deepEqual(limitarAnzuelo({ x: 9999, y: 9999 }), { x: ESCENA.ancho - ESCENA.margenAnzuelo, y: ESCENA.anzueloAbajo });
  assert.deepEqual(limitarAnzuelo({ x: 200, y: 300 }), { x: 200, y: 300 });
  assert.equal(limitarAnzuelo({ x: NaN, y: NaN }).x, ESCENA.anzueloX);
});

test('el anzuelo sigue al dedo con suavidad y llega sin pasarse', () => {
  let a = { x: 100, y: 120 };
  const meta = { x: 400, y: 440 };
  let prev = Infinity;
  for (let i = 0; i < 90; i++) {
    a = acercarAnzuelo(a, meta, 1 / 60);
    const d = Math.hypot(meta.x - a.x, meta.y - a.y);
    assert.ok(d <= prev + 1e-9, 'siempre se acerca');
    prev = d;
  }
  assert.ok(prev < 2, 'llega en 1,5 s');
  assert.deepEqual(acercarAnzuelo({ x: 5, y: 5 }, { x: 50, y: 50 }, 0), { x: 5, y: 5 });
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

test('con el anzuelo sobre un pez siempre se pesca, en cualquier momento', () => {
  for (let n = 2; n <= 4; n++) {
    const peces = crearPeces(n, semilla(n * 13));
    for (let t = 0; t < 60; t += 1 / 5) {
      const pos = peces.map((p) => posicionPez(p, t));
      pos.forEach((p, i) => {
        const anzuelo = limitarAnzuelo({ x: p.x, y: p.y });
        assert.equal(pezEnAnzuelo(anzuelo, pos), i, `no pesca el pez ${i} en t=${t}`);
      });
    }
  }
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

test('mundoPesca: pantallas anchas ensanchan la escena y las altas la hacen más profunda', () => {
  const ancha = mundoPesca(1.8);
  assert.ok(ancha.ancho > ESCENA.ancho && ancha.ancho <= 780);
  assert.equal(ancha.alto, ESCENA.alto);
  const alta = mundoPesca(0.5);
  assert.equal(alta.ancho, 400);
  assert.ok(alta.alto > ESCENA.alto && alta.alto <= 780);
  assert.equal(alta.anzueloAbajo, alta.alto - 52);
  assert.equal(mundoPesca(NaN).ancho, ESCENA.ancho);
  const baja = mundoPesca(3);
  assert.ok(baja.alto < ESCENA.alto && baja.superficie < ESCENA.superficie && baja.anzueloArriba > baja.superficie);
  for (const m of [ancha, alta, baja, mundoPesca(1)]) {
    const peces = crearPeces(4, () => 0.3, m);
    assert.equal(peces.length, 4);
    for (const pz of peces) {
      assert.ok(pz.min < pz.max && pz.min >= 0 && pz.max <= m.ancho);
      assert.ok(pz.y > m.anzueloArriba && pz.y < m.anzueloAbajo);
    }
    const p = limitarAnzuelo({ x: -50, y: 9999 }, m);
    assert.ok(p.x >= m.margenAnzuelo && p.y <= m.anzueloAbajo);
  }
});

test('mundoMonstruo: pantalla alta = escena original; ancha = monstruo a la izquierda y comidas a la derecha', () => {
  const alta = mundoMonstruo(0.5);
  assert.equal(alta.ancho, ESCENA_MONSTRUO.ancho);
  assert.equal(alta.ancha, false);
  assert.deepEqual(alta.boca, ESCENA_MONSTRUO.boca);
  assert.equal(mundoMonstruo(NaN).ancha, false);
  const ancha = mundoMonstruo(1.8);
  assert.equal(ancha.ancha, true);
  assert.ok(ancha.ancho >= 560 && ancha.ancho <= 960);
  assert.equal(ancha.boca.x, ESCENA_MONSTRUO.boca.x + ancha.dx);
  for (const n of [2, 3, 4]) {
    const lugares = lugaresComida(n, ancha);
    assert.equal(lugares.length, n);
    const ancho = anchoEtiqueta(n, ancha);
    assert.ok(ancho >= 80, 'etiqueta legible');
    for (const l of lugares) {
      assert.ok(l.x - ancho / 2 > ancha.boca.x + ancha.radioBoca, 'las comidas quedan a la derecha de la boca');
      assert.ok(l.x + ancho / 2 <= ancha.ancho && l.y + 90 < ancha.suelo + 20);
    }
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const lejos = Math.abs(lugares[a].x - lugares[b].x) >= ancho || Math.abs(lugares[a].y - lugares[b].y) >= 110;
        assert.ok(lejos, `comidas ${a} y ${b} no se pisan (n=${n})`);
      }
    }
  }
});


test('radiosToque: un pez pequeño o un mundo achicado nunca baja de la zona mínima de toque en pantalla', () => {
  const normal = radiosToque(1, 1.4);
  assert.equal(normal.rx, CONTACTO.rx);
  assert.equal(normal.ry, CONTACTO.ry);
  const chico = radiosToque(0.8, 0.6); // celular: pez al 80 % y mundo al 60 %
  assert.ok(chico.rx * 0.6 >= MIN_TOQUE_PX.rx - 1e-9 && chico.ry * 0.6 >= MIN_TOQUE_PX.ry - 1e-9);
  assert.ok(chico.rx > CONTACTO.rx * 0.8 && chico.ry > CONTACTO.ry * 0.8, 'mayor que la zona proporcional');
  assert.deepEqual(radiosToque(0.8, NaN), radiosToque(0.8, 1));
});

test('radioToqueBoca: la boca mide al menos 2 cm en pantalla (radio ≥ 40 px) y tiene tope', () => {
  assert.equal(radioToqueBoca(1.4), ESCENA_MONSTRUO.radioBoca); // pantalla grande: basta el radio normal
  const r = radioToqueBoca(0.6); // celular horizontal: el mundo se ve al 60 %
  assert.ok(r * 0.6 >= BOCA_MIN_PX - 1e-9);
  assert.equal(radioToqueBoca(0.01), RADIO_BOCA_MAX);
  assert.equal(radioToqueBoca(NaN), ESCENA_MONSTRUO.radioBoca);
});
