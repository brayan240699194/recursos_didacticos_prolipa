import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ESPACIO,
  MAX_PIEZAS,
  VEL_ARRASTRE,
  caerPiezas,
  cajaNave,
  carriles,
  elegirOpcion,
  intervaloAparicion,
  moverNave,
  planificarAparicion,
  tocaNave,
  velocidadCaida,
  velocidadHaciaDedo,
} from '../src/dominio/juegos/espacio.js';

/** Generador pseudoaleatorio reproducible. */
function semilla(s = 1) {
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('la caída es tranquila y acelera un poco con las rondas', () => {
  const v0 = velocidadCaida(0, 6);
  const vf = velocidadCaida(5, 6);
  assert.ok(v0 >= 50 && v0 <= 80, `inicio ${v0}`);
  assert.ok(vf > v0 && vf <= 120, `final ${vf}`);
  assert.equal(velocidadCaida(0, 1), v0);
  assert.ok(intervaloAparicion(5, 6) < intervaloAparicion(0, 6));
  // Una pieza tarda varios segundos en cruzar la pantalla
  assert.ok(ESPACIO.alto / vf > 4);
});

test('los carriles caben en el tablero sin que las piezas se toquen', () => {
  const xs = carriles();
  assert.ok(xs.length >= 3);
  for (let k = 1; k < xs.length; k++) assert.ok(xs[k] - xs[k - 1] >= 2 * ESPACIO.radioPieza);
  assert.ok(xs[0] - ESPACIO.radioPieza >= 0 && xs[xs.length - 1] + ESPACIO.radioPieza <= ESPACIO.ancho);
});

test('la correcta aparece obligatoriamente tras 2 apariciones sin salir', () => {
  const rng = () => 0.99; // nunca por azar
  assert.equal(elegirOpcion({ n: 4, correcta: 2, sinCorrecta: 2, rng }), 2);
  assert.notEqual(elegirOpcion({ n: 4, correcta: 2, sinCorrecta: 0, rng }), 2);
});

test('nunca caen dos copias de la correcta a la vez', () => {
  const rng = semilla(7);
  for (let k = 0; k < 200; k++) {
    const op = elegirOpcion({ n: 2, correcta: 0, enPantalla: [0], sinCorrecta: 5, rng });
    assert.equal(op, 1);
  }
});

test('evita repetir una incorrecta que ya está en pantalla si hay otra', () => {
  const op = elegirOpcion({ n: 3, correcta: 0, enPantalla: [0, 1], rng: () => 0.5 });
  assert.equal(op, 2);
});

test('en una partida simulada la correcta sale con frecuencia', () => {
  const rng = semilla(3);
  let sinCorrecta = 0;
  let maxSin = 0;
  let correctas = 0;
  for (let k = 0; k < 300; k++) {
    const op = elegirOpcion({ n: 4, correcta: 1, sinCorrecta, rng });
    if (op === 1) {
      correctas += 1;
      sinCorrecta = 0;
    } else sinCorrecta += 1;
    maxSin = Math.max(maxSin, sinCorrecta);
  }
  assert.ok(maxSin <= 2, `pasaron ${maxSin} sin la correcta`);
  assert.ok(correctas / 300 > 0.35);
});

test('las piezas nacen separadas y escalonadas', () => {
  const rng = semilla(11);
  let piezas = [];
  let creadas = 0;
  for (let t = 0; t < 4000; t++) {
    const nueva = planificarAparicion({ piezas, n: 4, correcta: 0, rng });
    if (nueva) {
      // ninguna pieza en pantalla se superpone con la nueva
      for (const p of piezas) assert.ok(Math.hypot(p.x - nueva.x, p.y - nueva.y) >= 2 * ESPACIO.radioPieza, 'separadas');
      piezas.push({ ...nueva, id: creadas, vel: 80 });
      creadas += 1;
    }
    assert.ok(piezas.length <= MAX_PIEZAS);
    piezas = caerPiezas(piezas, 1 / 60).piezas;
  }
  assert.ok(creadas > 20);
});

test('no aparece nada si ya hay el máximo de piezas', () => {
  const piezas = Array.from({ length: MAX_PIEZAS }, (_, k) => ({ x: 60 + k * 120, y: 300, opcion: k }));
  assert.equal(planificarAparicion({ piezas, n: 4, correcta: 0 }), null);
});

test('caerPiezas separa las que escaparon por abajo', () => {
  const r = caerPiezas(
    [
      { id: 1, x: 60, y: 100, vel: 100 },
      { id: 2, x: 180, y: ESPACIO.alto + ESPACIO.radioPieza - 1, vel: 100 },
    ],
    0.1,
  );
  assert.deepEqual(
    r.piezas.map((p) => p.id),
    [1],
  );
  assert.equal(r.piezas[0].y, 110);
  assert.deepEqual(
    r.escapadas.map((p) => p.id),
    [2],
  );
});

test('la nave se mueve suave y no sale del tablero', () => {
  let nave = { x: 180, vx: 0 };
  nave = moverNave(nave, 400, 1 / 60);
  assert.ok(nave.vx > 0 && nave.vx < 400, 'acelera de a poco');
  for (let k = 0; k < 300; k++) nave = moverNave(nave, 400, 1 / 60);
  assert.equal(nave.x, ESPACIO.ancho - ESPACIO.naveAncho / 2 - 4);
  for (let k = 0; k < 300; k++) nave = moverNave(nave, -400, 1 / 60);
  assert.equal(nave.x, ESPACIO.naveAncho / 2 + 4);
});

test('siguiendo el dedo la nave llega sin pasarse', () => {
  let nave = { x: 60, vx: 0 };
  assert.equal(velocidadHaciaDedo(0, 1000), VEL_ARRASTRE);
  for (let k = 0; k < 120; k++) nave = moverNave(nave, velocidadHaciaDedo(nave.x, 250), 1 / 60);
  assert.ok(Math.abs(nave.x - 250) < 3, `quedó en ${nave.x}`);
});

test('choque con la nave: más fácil atrapar la correcta que chocar con una incorrecta', () => {
  const caja = cajaNave(180);
  const r = ESPACIO.radioPieza;
  // Pieza al costado de la nave, rozando
  const pieza = { x: caja.x + caja.w + r * 0.85, y: ESPACIO.naveY };
  assert.ok(tocaNave(pieza, 180, true), 'la correcta se atrapa con un roce');
  assert.ok(!tocaNave(pieza, 180, false), 'la incorrecta perdona el roce');
  assert.ok(tocaNave({ x: 180, y: ESPACIO.naveY }, 180, false));
  assert.ok(!tocaNave({ x: 180, y: 100 }, 180, true));
});

test('una incorrecta en el carril vecino no golpea a la nave que atrapa', () => {
  const xs = carriles();
  assert.ok(!tocaNave({ x: xs[0], y: ESPACIO.naveY }, xs[1], false));
});

test('tableroEspacio: se adapta a la forma de la escena y deja pasar a la nave', async () => {
  const { tableroEspacio, carriles, moverNave } = await import('../src/dominio/juegos/espacio.js');
  const v = tableroEspacio(390, 700);
  assert.equal(v.ancho, 360);
  assert.ok(v.alto > v.ancho);
  const h = tableroEspacio(1366, 520);
  assert.ok(Math.abs(h.ancho / h.alto - 1366 / 520) < 0.01, 'llena todo el ancho sin bandas');
  for (const t of [v, h, tableroEspacio(740, 250), tableroEspacio(0, 0)]) {
    assert.ok(t.naveY + t.naveAlto / 2 < t.alto, 'la nave cabe dentro del tablero');
    assert.ok(carriles(t.ancho, t.radioPieza).length >= 3, 'hay al menos 3 carriles');
    assert.ok(t.kx >= 1 && t.ky > 0);
    const n = moverNave({ x: t.ancho, vx: 0 }, 1000, 0.05, t);
    assert.ok(n.x <= t.ancho - t.naveAncho / 2);
  }
});
