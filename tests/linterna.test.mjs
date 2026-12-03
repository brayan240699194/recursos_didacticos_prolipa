import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ESCENA_LINTERNA as E,
  OBJETO,
  SEGUNDOS_BATERIA,
  avanzarRevelado,
  caminoTutorial,
  duracionBateria,
  factorLuzAmbiente,
  gastarBateria,
  limitarLuz,
  moverLuz,
  multiplicadorRacha,
  objetoBajoLuz,
  posicionesObjetos,
  puntosLinterna,
  seSolapan,
} from '../src/features/games/linterna.js';

/** Generador pseudoaleatorio reproducible. */
function semilla(s) {
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('los objetos no se solapan, quedan dentro de la escena y tienen tipos distintos', () => {
  for (const n of [2, 3, 4]) {
    for (let k = 1; k <= 200; k++) {
      const objs = posicionesObjetos(n, semilla(k));
      assert.equal(objs.length, n);
      for (const o of objs) {
        assert.ok(o.x - OBJETO.w / 2 >= 0 && o.x + OBJETO.w / 2 <= E.ancho, `x dentro (${o.x})`);
        assert.ok(o.y - OBJETO.h / 2 >= 0 && o.y + OBJETO.h / 2 <= E.alto, `y dentro (${o.y})`);
      }
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) assert.ok(!seSolapan(objs[a], objs[b]), 'sin solaparse');
      assert.equal(new Set(objs.map((o) => o.tipo)).size, n, 'tipos distintos');
    }
  }
});

test('con 2 objetos quedan en columnas y filas distintas', () => {
  for (let k = 1; k <= 100; k++) {
    const [a, b] = posicionesObjetos(2, semilla(k));
    assert.ok(Math.abs(a.x - b.x) > 100, 'columnas distintas');
    assert.ok(Math.abs(a.y - b.y) > 100, 'filas distintas');
  }
});

test('el centro de la escena (inicio del haz) no ilumina ningún objeto', () => {
  for (let k = 1; k <= 100; k++) {
    const objs = posicionesObjetos(4, semilla(k));
    assert.equal(objetoBajoLuz({ x: E.ancho / 2, y: E.alto / 2 }, objs), -1);
  }
});

test('detecta el objeto bajo el haz, ignora descartados y elige el más cercano', () => {
  const objs = [
    { x: 90, y: 100 },
    { x: 270, y: 100 },
    { x: 90, y: 222 },
  ];
  assert.equal(objetoBajoLuz({ x: 95, y: 105 }, objs), 0);
  assert.equal(objetoBajoLuz({ x: 260, y: 90 }, objs), 1);
  assert.equal(objetoBajoLuz({ x: 180, y: 400 }, objs), -1);
  assert.equal(objetoBajoLuz({ x: 95, y: 105 }, objs, [0]), -1, 'descartado no cuenta');
  // En el borde entre dos cajas gana la más cercana
  const juntos = [{ x: 90, y: 100 }, { x: 90, y: 200 }];
  assert.equal(objetoBajoLuz({ x: 90, y: 145 }, juntos), 0);
  assert.equal(objetoBajoLuz({ x: 90, y: 155 }, juntos), 1);
  assert.equal(objetoBajoLuz({ x: 90, y: 160 }, objs), -1, "hueco entre filas");
});

test('el revelado sube con la luz quieta, se completa en ~1,2 s y baja al alejarse', () => {
  let p = [0, 0, 0];
  let completo = -1;
  let t = 0;
  while (completo < 0 && t < 5) {
    ({ progresos: p, completo } = avanzarRevelado(p, 1, 0.05));
    t += 0.05;
  }
  assert.equal(completo, 1);
  assert.ok(t > 1.1 && t < 1.3, `tarda ~1,2 s (${t.toFixed(2)})`);
  assert.deepEqual([p[0], p[2]], [0, 0]);

  // A medio camino, al alejar la luz, baja suave (no de golpe) hasta 0
  let q = avanzarRevelado([0.5, 0], -1, 0.1).progresos;
  assert.ok(q[0] < 0.5 && q[0] > 0.3, 'baja suave');
  for (let k = 0; k < 20; k++) q = avanzarRevelado(q, -1, 0.1).progresos;
  assert.equal(q[0], 0);
  // Cambiar de objeto: el anterior baja y el nuevo sube
  const r = avanzarRevelado([0.6, 0.1], 1, 0.1).progresos;
  assert.ok(r[0] < 0.6 && r[1] > 0.1);
});

test('la batería se gasta con el tiempo y nunca baja de 0', () => {
  assert.equal(SEGUNDOS_BATERIA, 28);
  let b = 1;
  for (let k = 0; k < 14 * 10; k++) b = gastarBateria(b, 0.1);
  assert.ok(Math.abs(b - 0.5) < 1e-9, 'a mitad de tiempo, media pila');
  for (let k = 0; k < 400; k++) b = gastarBateria(b, 0.1);
  assert.equal(b, 0);
  assert.equal(gastarBateria(1, 10, 20), 0.5);
  assert.equal(duracionBateria({}), SEGUNDOS_BATERIA);
  assert.equal(duracionBateria({ segundosBateria: 40 }), 40);
  assert.equal(duracionBateria({ segundosBateria: 2 }), SEGUNDOS_BATERIA, 'valores absurdos se ignoran');
});

test('puntos: bonus por batería restante y por racha', () => {
  assert.equal(puntosLinterna({ bateria: 0, racha: 1 }), 100);
  assert.equal(puntosLinterna({ bateria: 1, racha: 1 }), 200);
  assert.equal(puntosLinterna({ bateria: 0.5, racha: 2 }), 225);
  assert.equal(multiplicadorRacha(1), 1);
  assert.equal(multiplicadorRacha(3), 2);
  assert.equal(multiplicadorRacha(20), 3);
  assert.ok(puntosLinterna({ bateria: 0.8, racha: 1 }) > puntosLinterna({ bateria: 0.2, racha: 1 }));
});

test('el haz se mantiene dentro de la escena con teclado', () => {
  let p = { x: E.ancho / 2, y: E.alto / 2 };
  for (let k = 0; k < 200; k++) p = moverLuz(p, { x: 1, y: -1 }, 0.05);
  assert.ok(p.x <= E.ancho && p.y >= 0);
  assert.deepEqual(limitarLuz({ x: -50, y: 9999 }), { x: 18, y: E.alto - 18 });
  const d = moverLuz({ x: 100, y: 100 }, { x: 1, y: 1 }, 1, 100);
  assert.ok(Math.abs(Math.hypot(d.x - 100, d.y - 100) - 100) < 1e-9, 'en diagonal no va más rápido');
});

test('sensor de luz: más oscuro → haz más grande; sin lectura no cambia', () => {
  assert.equal(factorLuzAmbiente(null), 1);
  assert.equal(factorLuzAmbiente(NaN), 1);
  assert.equal(factorLuzAmbiente(0), 1.35);
  assert.equal(factorLuzAmbiente(1000), 1);
  const a = factorLuzAmbiente(20);
  const b = factorLuzAmbiente(150);
  assert.ok(a > b && a < 1.35 && b > 1);
});

test('la mano del tutorial recorre la escena sin salirse', () => {
  for (let t = 0; t < 10; t += 0.1) {
    const p = caminoTutorial(t);
    assert.ok(p.x > 0 && p.x < E.ancho && p.y > 0 && p.y < E.alto);
  }
});
