import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ABRE_BOCA,
  CIERRA_BOCA,
  RADIO_X,
  RADIO_Y,
  aperturaDe,
  bocaEnEscena,
  burbujaBajo,
  crearLectorBoca,
  leerBoca,
  posicionesBurbujas,
  problemasBoca,
  rondasBoca,
} from '../src/dominio/juegos/bocaLogica.js';

test('boca: rondas con todas las opciones y una sola correcta', () => {
  const act = { rondas: [{ pregunta: '2 + 2', opciones: ['3', '4', '5'], correcta: 1 }, { pregunta: 'mal', opciones: ['x'] }] };
  const rondas = rondasBoca(act, () => 0.3);
  assert.equal(rondas.length, 1);
  assert.equal(rondas[0].opciones.length, 3);
  assert.deepEqual(rondas[0].opciones.filter((o) => o.correcta).map((o) => o.texto), ['4']);
  assert.deepEqual(problemasBoca(act), []);
  assert.equal(problemasBoca({ rondas: [] }).length, 1);
});

test('boca: las burbujas nunca se solapan', () => {
  for (const n of [2, 3, 4]) {
    for (const r of [() => 0, () => 0.5, () => 0.999]) {
      const b = posicionesBurbujas(n, r);
      assert.equal(b.length, n);
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const separadas = Math.abs(b[i].x - b[j].x) > 2 * RADIO_X || Math.abs(b[i].y - b[j].y) > 2 * RADIO_Y;
          assert.ok(separadas, `n=${n}: ${i} y ${j}`);
        }
    }
  }
});

test('boca: burbuja bajo la boca (la más cercana y solo activas)', () => {
  const b = [{ x: 0.2, y: 0.3 }, { x: 0.8, y: 0.3, activa: false }];
  assert.equal(burbujaBajo(0.22, 0.32, b), 0);
  assert.equal(burbujaBajo(0.8, 0.3, b), -1);
  assert.equal(burbujaBajo(0.5, 0.5, b), -1);
});

test('boca: posición espejada y ampliada desde la zona central', () => {
  const p = [];
  p[13] = { x: 0.3, y: 0.5 };
  p[14] = { x: 0.3, y: 0.5 };
  const e = bocaEnEscena(p);
  assert.ok(Math.abs(e.x - (0.7 - 0.2) / 0.6) < 1e-9); // x espejada 0.7 → 0.833
  assert.ok(Math.abs(e.y - 0.5) < 1e-9);
  p[13] = p[14] = { x: 0.95, y: 0.01 };
  assert.deepEqual(bocaEnEscena(p), { x: 0, y: 0 });
  assert.equal(bocaEnEscena([]), null);
});

test('boca: abrir una vez = un mordisco (histéresis)', () => {
  const l = crearLectorBoca();
  assert.equal(leerBoca(l, 0.1).recienAbierta, false);
  assert.equal(leerBoca(l, ABRE_BOCA + 0.05).recienAbierta, true);
  assert.equal(leerBoca(l, 0.35).recienAbierta, false); // sigue abierta: no repite
  assert.equal(leerBoca(l, ABRE_BOCA + 0.1).recienAbierta, false);
  leerBoca(l, CIERRA_BOCA - 0.05); // se cierra
  assert.equal(leerBoca(l, 0.6).recienAbierta, true);
});

test('boca: apertura con blendshape o con la distancia entre labios', () => {
  assert.equal(aperturaDe({ jawOpen: 0.7 }, null), 0.7);
  const p = [];
  p[10] = { x: 0.5, y: 0.2 };
  p[152] = { x: 0.5, y: 0.7 };
  p[13] = { x: 0.5, y: 0.55 };
  p[14] = { x: 0.5, y: 0.55 };
  assert.equal(aperturaDe({}, p), 0);
  p[14] = { x: 0.5, y: 0.61 }; // 0,06 de 0,5 de alto
  assert.ok(aperturaDe(null, p) > ABRE_BOCA);
});
