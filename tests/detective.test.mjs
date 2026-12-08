import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limpiarPalabra, opcionesDe, oracionesValidas, partirOracion, problemasOracion, rondasDetective } from '../src/dominio/juegos/detectiveLogica.js';

const campo = { frase: 'Mi tío tiene un campo de maíz en la Sierra.', bien: 'campo', mal: 'canpo', otras: ['cambo', 'kampo'], regla: 'Antes de p y de b se escribe m.' };
const viaje = { frase: '¿Cuándo es el viaje, mamá?', bien: 'viaje', mal: 'biaje' };
const camion = { frase: 'El camión llegó tarde.', bien: 'camión', mal: 'camion' };
const sinAzar = (a) => a;

test('limpia los signos pegados a la palabra', () => {
  assert.equal(limpiarPalabra('¿Cuándo'), 'Cuándo');
  assert.equal(limpiarPalabra('viaje,'), 'viaje');
  assert.equal(limpiarPalabra('«hola».'), 'hola');
});

test('parte la oración y cambia solo la palabra con el error', () => {
  const p = partirOracion(campo);
  assert.equal(p.length, 10);
  assert.deepEqual(p.filter((x) => x.mal).map((x) => x.t), ['canpo']);
  assert.equal(p.map((x) => x.t).join(' '), 'Mi tío tiene un canpo de maíz en la Sierra.');
});

test('conserva los signos de la palabra y su mayúscula inicial', () => {
  const p = partirOracion(viaje);
  assert.equal(p.map((x) => x.t).join(' '), '¿Cuándo es el biaje, mamá?');
  assert.equal(p.find((x) => x.mal).solo, 'biaje');
  const mayus = partirOracion({ frase: 'Campo y ciudad.', bien: 'campo', mal: 'canpo' });
  assert.equal(mayus[0].t, 'Canpo');
});

test('las tildes cuentan: «camión» no se confunde con «camion»', () => {
  assert.deepEqual(problemasOracion(camion), []);
  assert.equal(partirOracion(camion).find((x) => x.mal).t, 'camion');
  assert.ok(problemasOracion({ ...camion, bien: 'camion' }).some((e) => e.includes('no está en la frase')));
});

test('detecta oraciones mal formadas', () => {
  assert.deepEqual(problemasOracion(campo), []);
  assert.ok(problemasOracion({}).length >= 3);
  assert.ok(problemasOracion({ ...campo, bien: 'tractor' })[0].includes('no está en la frase'));
  assert.ok(problemasOracion({ ...campo, frase: 'El campo y el campo.' })[0].includes('2 veces'));
  assert.ok(problemasOracion({ ...campo, mal: 'campo' }).some((e) => e.includes('distinto')));
  assert.ok(problemasOracion({ ...campo, otras: ['a', 'b', 'c'] }).some((e) => e.includes('como máximo')));
  assert.ok(problemasOracion({ ...campo, otras: ['cambo', 'Cambo'] }).some((e) => e.includes('repetidas')));
  assert.ok(problemasOracion({ ...campo, otras: ['campo'] }).some((e) => e.includes('palabra correcta')));
  assert.deepEqual(problemasOracion({ ...campo, otras: ['', ''] }), []); // los vacíos del formulario se ignoran
});

test('las opciones llevan la correcta y no se repiten', () => {
  assert.deepEqual(opcionesDe(campo, sinAzar), ['campo', 'cambo', 'kampo']);
  assert.deepEqual(opcionesDe(viaje, sinAzar), ['viaje', 'biaje']); // sin «otras»: usa el error
  assert.deepEqual(opcionesDe({ ...campo, otras: ['cambo', 'cambo'] }, sinAzar), ['campo', 'cambo']);
  for (let i = 0; i < 20; i++) assert.ok(opcionesDe(campo).includes('campo'));
});

test('las rondas alternan «tocar» y «elegir» empezando por «tocar»', () => {
  const r = rondasDetective({ oraciones: [campo, viaje, camion, campo] }, { barajar: false });
  assert.deepEqual(r.map((x) => x.modo), ['tocar', 'elegir', 'tocar', 'elegir']);
  assert.equal(r[0].partes[r[0].objetivo].t, 'canpo');
  assert.equal(r[1].opciones[r[1].correcta], 'viaje');
  assert.equal(r[3].opciones.length, 3);
});

test('ignora las oraciones mal formadas y tolera actividades vacías', () => {
  assert.equal(oracionesValidas({ oraciones: [campo, { frase: 'x' }, null] }).length, 1);
  assert.deepEqual(rondasDetective({}), []);
  assert.deepEqual(rondasDetective({ oraciones: [] }), []);
});

test('barajar no pierde ni inventa oraciones', () => {
  const r = rondasDetective({ oraciones: [campo, viaje, camion] });
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.bien).sort(), ['camión', 'campo', 'viaje']);
});
