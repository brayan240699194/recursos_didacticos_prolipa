import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ETAPAS, MIN_ETAPAS, PROCESOS, configDe, desordenar, etapasPropias, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, pistaRonda, problemasCiclos } from '../src/dominio/juegos/ciclosLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('procesos preparados: etapas completas y textos distintos', () => {
  for (const [id, p] of Object.entries(PROCESOS)) {
    assert.ok(p.etapas.length >= 4 && p.etapas.length <= MAX_ETAPAS, id);
    assert.equal(new Set(p.etapas.map((e) => e[1])).size, p.etapas.length, `${id}: etapas repetidas`);
    assert.ok(p.etapas.every(([emoji, texto]) => emoji && texto.length > 3));
  }
});

test('etapas del docente y problemas', () => {
  assert.deepEqual(etapasPropias({ pasos: ['Uno', '', ' uno ', 'Dos'] }).map((e) => e[1]), ['Uno', 'Dos']);
  assert.deepEqual(problemasCiclos({}), []);
  assert.ok(problemasCiclos({ pasos: ['a', 'b'] })[0].includes('al menos 3'));
  assert.ok(problemasCiclos({ pasos: 'abcdefgh'.split('') })[0].includes('máximo es 7'));
  assert.deepEqual(problemasCiclos({ pasos: ['a', 'b', 'c'] }), []);
  assert.ok(problemasCiclos({ rondas: 99 })[0].includes('entre 3 y 15'));
  assert.ok(MIN_ETAPAS === 3);
});

test('desordenar nunca devuelve el orden correcto', () => {
  for (let s = 1; s <= 200; s++) for (const n of [3, 4, 6]) {
    const o = desordenar(n, semilla(s));
    assert.equal(o.length, n);
    assert.ok(o.some((x, k) => x !== k));
    assert.deepEqual([...o].sort(), Array.from({ length: n }, (_, i) => i));
  }
});

test('ordenar: solo el orden exacto acierta y la pista cuenta las bien puestas', () => {
  const r = generarRonda('ordenar', configDe({ proceso: 'agua' }), semilla(1));
  assert.equal(r.etapas.length, 5);
  assert.equal(evaluarRespuesta(r, [0, 1, 2, 3, 4]), true);
  assert.equal(evaluarRespuesta(r, [0, 1, 3, 2, 4]), false);
  assert.equal(evaluarRespuesta(r, [0, 1, 2]), false);
  assert.match(pistaRonda(r, [0, 1, 3]), /primeras 2 etapas van bien/);
  assert.match(pistaRonda(r, [0, 2]), /primeras 1 etapa van bien/);
  assert.match(pistaRonda(r, [2]), /empieza todo/);
  assert.match(explicacionRonda(r), /^El orden es: 1\) el sol calienta el agua; 2\)/);
});

test('siguiente: la correcta es la etapa que viene después y no hay opciones repetidas', () => {
  for (let s = 1; s <= 300; s++) for (const proceso of ['todos', 'rana', 'planta']) {
    const r = generarRonda('siguiente', configDe({ proceso }), semilla(s));
    assert.ok(r.actual >= 0 && r.actual < r.etapas.length - 1);
    assert.equal(r.opciones[r.correcta][1], r.etapas[r.actual + 1][1]);
    assert.equal(new Set(r.opciones.map((o) => o[1])).size, r.opciones.length);
    assert.ok(r.opciones.length >= 3);
    assert.ok(!r.opciones.some((o) => o[1] === r.etapas[r.actual][1]), 'la etapa actual no es opción');
    assert.equal(evaluarRespuesta(r, r.correcta), true);
    assert.equal(evaluarRespuesta(r, (r.correcta + 1) % r.opciones.length), false);
  }
});

test('con etapas del docente se usan solo esas', () => {
  const cfg = configDe({ nombreProceso: 'Lavarse las manos', pasos: ['Mojar las manos', 'Poner jabón', 'Frotar', 'Enjuagar', 'Secar'], rondas: 6 });
  const p = generarPartida(cfg, semilla(1));
  assert.equal(p.length, 6);
  assert.ok(p.every((r) => r.proceso === 'Lavarse las manos' && r.etapas.length === 5));
  assert.deepEqual(p.slice(0, 2).map((r) => r.tipo), ['ordenar', 'siguiente']);
});
