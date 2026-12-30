import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CENTRO,
  DURACION_TORMENTA,
  LADO,
  RADIO_INICIO,
  RADIO_LIMITE,
  RADIO_PUERTAS,
  alcanzado,
  asignarEsquinas,
  centroRefugio,
  dentroDelMapa,
  moverDireccion,
  moverHacia,
  normalizarRondas,
  puntoExpulsion,
  radioTormenta,
  refugioEn,
  refugioTocado,
  refugios,
  sacarDe,
  tiempoMedio,
  tiempoRestante,
} from '../src/dominio/juegos/zonaLogica.js';

test('los 4 refugios están en las esquinas, dentro del mapa y sin tocarse', () => {
  const r = refugios();
  assert.equal(r.length, 4);
  for (const q of r) {
    assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= LADO && q.y + q.h <= LADO);
  }
  assert.ok(r[0].x < CENTRO.x && r[0].y < CENTRO.y);
  assert.ok(r[2].x > CENTRO.x && r[2].y > CENTRO.y);
  assert.ok(r[0].x + r[0].w < r[1].x, 'no se solapan');
});

test('cada opción queda en una esquina distinta; las demás vacías', () => {
  for (const n of [2, 3, 4]) {
    for (let k = 0; k < 40; k++) {
      const a = asignarEsquinas(n);
      assert.equal(a.length, 4);
      const usadas = a.filter((x) => x != null);
      assert.equal(usadas.length, n);
      assert.deepEqual([...usadas].sort(), Array.from({ length: n }, (_, i) => i));
    }
  }
});

test('la tormenta se cierra de forma constante y llega a las puertas al acabar el tiempo', () => {
  assert.equal(radioTormenta(0), RADIO_INICIO);
  assert.equal(radioTormenta(DURACION_TORMENTA), RADIO_LIMITE);
  const a = RADIO_INICIO - radioTormenta(2);
  const b = radioTormenta(2) - radioTormenta(4);
  assert.ok(Math.abs(a - b) < 1e-9, 'velocidad constante');
  assert.ok(RADIO_LIMITE > RADIO_PUERTAS);
  assert.equal(radioTormenta(1e6), 0);
  assert.equal(tiempoRestante(DURACION_TORMENTA + 3), 0);
  assert.equal(radioTormenta(10, 20, 200, 100), 150);
});

test('en el centro se está a salvo; fuera del círculo, la tormenta alcanza', () => {
  assert.equal(alcanzado(CENTRO, RADIO_INICIO), false);
  assert.equal(alcanzado({ x: 10, y: 10 }, 100), true);
  assert.equal(alcanzado({ x: CENTRO.x + 50, y: CENTRO.y }, 80), false);
});

test('se puede llegar a una puerta antes de que la tormenta la cubra', () => {
  const r = refugios();
  const asig = [0, 1, null, null];
  // Camina desde el centro hacia el refugio 0 a velocidad máxima
  let pos = { ...CENTRO };
  let t = 0;
  let dentro = -1;
  while (t < DURACION_TORMENTA && dentro < 0) {
    pos = moverHacia(pos, { x: r[0].x + 40, y: r[0].y + 40 }, 1 / 60);
    t += 1 / 60;
    assert.equal(alcanzado(pos, radioTormenta(t)), false, 'no lo alcanza en el camino');
    dentro = refugioEn(pos, asig);
  }
  assert.equal(dentro, 0);
  assert.ok(t < 3, 'el camino es corto: lo difícil es la pregunta');
});

test('refugios vacíos o cerrados no cuentan', () => {
  const r = refugios();
  const dentro2 = { x: r[2].x + 50, y: r[2].y + 50 };
  assert.equal(refugioEn(dentro2, [0, 1, null, null]), -1);
  assert.equal(refugioEn(dentro2, [0, 1, 2, null]), 2);
  assert.equal(refugioEn(dentro2, [0, 1, 2, null], [2]), -1);
  const fuera = sacarDe(dentro2, r[2]);
  assert.ok(fuera.x < r[2].x || fuera.y < r[2].y || fuera.x > r[2].x + r[2].w || fuera.y > r[2].y + r[2].h);
});

test('movimiento con velocidad limitada y dentro del mapa', () => {
  const p = moverHacia({ x: 0, y: 0 }, { x: 300, y: 400 }, 1, 100);
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - 100) < 1e-9);
  assert.deepEqual(moverHacia({ x: 0, y: 0 }, { x: 3, y: 4 }, 1, 100), { x: 3, y: 4 });
  const d = moverDireccion({ x: 0, y: 0 }, { x: 1, y: 1 }, 1, 100);
  assert.ok(Math.abs(Math.hypot(d.x, d.y) - 100) < 1e-9, 'la diagonal no es más rápida');
  const m = dentroDelMapa({ x: -50, y: LADO + 50 });
  assert.ok(m.x > 0 && m.y < LADO);
});

test('la expulsión devuelve al personaje hacia el centro y fuera del refugio', () => {
  const r = refugios();
  for (const q of r) {
    const p = puntoExpulsion(q);
    assert.equal(refugioEn(p, [0, 1, 2, 3]), -1);
    assert.equal(alcanzado(p, RADIO_LIMITE), false);
  }
});

test('tiempo medio', () => {
  assert.equal(tiempoMedio([]), 0);
  assert.equal(tiempoMedio([2, 3]), 2.5);
});

test('normaliza datos: alias preguntas, límites de opciones y correcta inválida', () => {
  const r = normalizarRondas({ preguntas: [{ pregunta: '¿2+2?', opciones: ['3', '4', '5', '6', '7'], correcta: 1 }, { pregunta: 'x', opciones: ['a'] }, { pregunta: 'y', opciones: ['a', 'b'], correcta: 9 }] });
  assert.equal(r.length, 2);
  assert.equal(r[0].opciones.length, 4);
  assert.equal(r[1].correcta, 0);
});

test('tocar un refugio (o cerca de él) elige ese refugio; el centro lleva dentro de él', () => {
  const r = refugios();
  const asig = [0, null, 1, 2];
  assert.equal(refugioTocado(centroRefugio(r[0]), asig), 0);
  assert.equal(refugioTocado({ x: r[2].x - 8, y: r[2].y + 10 }, asig), 2, 'tolera un toque algo fuera del borde');
  assert.equal(refugioTocado(centroRefugio(r[1]), asig), -1, 'una esquina sin refugio no cuenta');
  assert.equal(refugioTocado(centroRefugio(r[3]), asig, [3]), -1, 'un refugio cerrado no cuenta');
  assert.equal(refugioTocado(CENTRO, asig), -1);
  for (const q of r) assert.equal(refugioEn(centroRefugio(q), [0, 1, 2, 3]), q.esquina);
});
