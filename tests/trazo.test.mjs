import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GLIFOS, soportada, trazosDeTexto } from '../src/dominio/juegos/trazoGlifos.js';
import {
  LADO,
  MALLA,
  ajustarTrazos,
  engrosar,
  estadoDemo,
  estrellasTrazo,
  evaluarTrazo,
  formaDe,
  grosorGuia,
  letrasDe,
  longitudTrazo,
  mallaVacia,
  parametrosDeTrazos,
  planDemo,
  puntosTrazo,
  rasterizarTrazos,
  recortarTrazo,
  sellar,
  sellarSegmento,
} from '../src/dominio/juegos/trazoLogica.js';

const N = MALLA;
const cuenta = (m) => m.reduce((a, b) => a + b, 0);
const k = N / LADO;

/** Tinta de alguien que sigue los trazos (con un desvío fijo en unidades). */
function tinta(params, trazos, desvio = 0) {
  const t = mallaVacia(N);
  for (const tr of trazos) {
    if (tr.length === 1) sellar(t, (tr[0][0] + desvio) * k, tr[0][1] * k, params.radioPluma, N);
    for (let i = 1; i < tr.length; i++) sellarSegmento(t, (tr[i - 1][0] + desvio) * k, (tr[i - 1][1] + desvio) * k, (tr[i][0] + desvio) * k, (tr[i][1] + desvio) * k, params.radioPluma, N);
  }
  return t;
}

test('letrasDe: solo caracteres que se saben trazar, de 1 a 3, sin repetir, máximo 12', () => {
  assert.deepEqual(letrasDe({ letras: ['a', ' e ', 'a', '', 'ma', 'abcd', 'a b', 5, null, 'Ñ', 'á', '7', '¿', 'ü', '@'] }), ['a', 'e', 'ma', 'Ñ', 'á', '7']);
  assert.deepEqual(letrasDe({ letras: ['a', 'A'] }), ['a', 'A'], 'mayúscula y minúscula son distintas');
  assert.equal(letrasDe({ letras: 'abcdefghijklmnopqrstuvwxyz'.split('') }).length, 12);
  assert.deepEqual(letrasDe({}), []);
  assert.deepEqual(letrasDe({ letras: 'abc' }), []);
});

test('hay trazos para todo el abecedario, las vocales con tilde, la ñ y los números', () => {
  const esperados = [...'abcdefghijklmnñopqrstuvwxyz', ...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ', ...'0123456789', ...'áéíóúÁÉÍÓÚ'];
  for (const c of esperados) assert.ok(soportada(c), `falta «${c}»`);
  assert.equal(Object.keys(GLIFOS).length, esperados.length);
  assert.equal(soportada(''), false);
  assert.equal(soportada('a1'), true);
  assert.equal(soportada('a_'), false);
});

test('los trazos de cada carácter están bien formados', () => {
  for (const [c, trazos] of Object.entries(GLIFOS)) {
    assert.ok(trazos.length >= 1 && trazos.length <= 5, `«${c}»: de 1 a 5 trazos`);
    for (const t of trazos) {
      assert.ok(t.length >= 2, `«${c}»: un trazo con menos de 2 puntos`);
      for (const [x, y] of t) assert.ok(Number.isFinite(x) && Number.isFinite(y) && x >= -2 && x <= 52 && y >= -25 && y <= 102, `«${c}»: punto fuera de rango (${x}, ${y})`);
    }
  }
});

test('el orden de los trazos sigue la escritura: la «a» empieza por el círculo y la «E» por el palo', () => {
  const a = GLIFOS.a;
  assert.ok(longitudTrazo(a[0]) > longitudTrazo(a[1]) * 2, 'primero el círculo, luego el palito');
  assert.deepEqual(GLIFOS.E[0], [[0, 0], [0, 70]]);
  assert.equal(GLIFOS.i.length, 2, 'el punto de la i va al final');
  assert.ok(longitudTrazo(GLIFOS.i[1]) < 1);
  assert.equal(GLIFOS.á.length, GLIFOS.a.length + 1, 'el acento va después');
});

test('trazosDeTexto junta las letras de una sílaba, una al lado de la otra', () => {
  const ma = trazosDeTexto('ma');
  assert.equal(ma.length, GLIFOS.m.length + GLIFOS.a.length);
  const xs = (ts) => ts.flat().map((p) => p[0]);
  assert.ok(Math.min(...xs(ma)) >= 0);
  const mMax = Math.max(...xs(ma.slice(0, GLIFOS.m.length)));
  const aMin = Math.min(...xs(ma.slice(GLIFOS.m.length)));
  assert.ok(aMin > mMax, 'la «a» empieza después de la «m»');
  assert.deepEqual(trazosDeTexto('a_'), []);
});

test('ajustarTrazos centra y escala dentro del rectángulo, con margen', () => {
  for (const txt of ['a', 'l', 'm', 'ma', 'Ñ', 'g', '8', 'dos']) {
    const { trazos, alto } = formaDe(txt);
    const pts = trazos.flat();
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    assert.ok(Math.min(...xs) >= 7.9 && Math.max(...xs) <= LADO - 7.9, `«${txt}» cabe a lo ancho`);
    assert.ok(Math.min(...ys) >= 7.9 && Math.max(...ys) <= alto - 7.9, `«${txt}» cabe a lo alto`);
    assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - LADO / 2) < 0.5, `«${txt}» centrada en x`);
    assert.ok(Math.abs((Math.min(...ys) + Math.max(...ys)) / 2 - alto / 2) < 0.5, `«${txt}» centrada en y`);
  }
  assert.deepEqual(ajustarTrazos([]), []);
  const una = ajustarTrazos([[[0, 0], [10, 0]]], { ancho: 100, alto: 50, margen: 10 });
  assert.deepEqual(una, [[[10, 25], [90, 25]]], 'una línea horizontal llena el ancho y queda al centro');
  assert.ok(grosorGuia(1) > grosorGuia(2) && grosorGuia(2) > grosorGuia(3));
});

test('el área de dibujo se adapta a la forma: palabras anchas y bajas, letras casi cuadradas', () => {
  const dos = formaDe('dos');
  const a = formaDe('a');
  const l = formaDe('l');
  assert.equal(dos.ancho, LADO);
  assert.ok(dos.alto < 70, `«dos» es baja (${dos.alto})`);
  assert.ok(a.alto >= 95, `«a» es casi cuadrada (${a.alto})`);
  assert.equal(l.alto, LADO, 'una letra alta usa todo el alto');
  for (const c of Object.keys(GLIFOS)) {
    const f = formaDe(c);
    assert.ok(f.alto >= 44 && f.alto <= LADO, `«${c}»: alto ${f.alto}`);
  }
  assert.deepEqual(formaDe('_'), { trazos: [], grosor: grosorGuia(1), ancho: LADO, alto: LADO });
});

test('rasterizarTrazos pinta la línea con su grosor y engrosar la ensancha', () => {
  const linea = rasterizarTrazos([[[10, 50], [90, 50]]], 10, N);
  assert.equal(linea[Math.round(50 * k) * N + Math.round(50 * k)], 1);
  assert.equal(linea[Math.round(20 * k) * N + Math.round(50 * k)], 0, 'lejos de la línea no hay nada');
  assert.ok(cuenta(engrosar(linea, 2, N)) > cuenta(linea));
  const punto = rasterizarTrazos([[[50, 50], [50, 50.2]]], 10, N);
  assert.ok(cuenta(punto) > 10, 'un punto también se pinta');
  assert.equal(cuenta(rasterizarTrazos([], 10, N)), 0);
});

test('seguir los trazos de CADA letra, número y tilde pasa con estrellas', () => {
  for (const c of Object.keys(GLIFOS)) {
    const { trazos, grosor } = formaDe(c);
    const params = parametrosDeTrazos(trazos, grosor, N);
    const r = evaluarTrazo(params, tinta(params, trazos), N);
    assert.ok(r.ok, `«${c}» no pasa: ${JSON.stringify(r)}`);
    assert.ok(r.cobertura >= 0.9 && r.exceso <= 0.12, `«${c}» debería dar 3 estrellas: ${JSON.stringify(r)}`);
    assert.equal(estrellasTrazo(r), 3);
  }
});

test('las sílabas también se pueden trazar', () => {
  for (const s of ['ma', 'pa', 'sol', 'Ana']) {
    const { trazos, grosor } = formaDe(s);
    const params = parametrosDeTrazos(trazos, grosor, N);
    const r = evaluarTrazo(params, tinta(params, trazos), N);
    assert.ok(r.ok && r.cobertura >= 0.9, `«${s}»: ${JSON.stringify(r)}`);
  }
});

test('un pequeño temblor del dedo no hace fallar', () => {
  for (const c of ['a', 'e', 'm', 'S', 'g', '5', 'Ñ']) {
    const { trazos, grosor } = formaDe(c);
    const params = parametrosDeTrazos(trazos, grosor, N);
    const r = evaluarTrazo(params, tinta(params, trazos, 1.5), N);
    assert.ok(r.ok, `«${c}» con desvío: ${JSON.stringify(r)}`);
  }
});

test('trazar otra letra, o dejar a medias, no pasa', () => {
  const a = formaDe('a');
  const pa = parametrosDeTrazos(a.trazos, a.grosor, N);
  const l = formaDe('l');
  assert.equal(evaluarTrazo(pa, tinta(pa, l.trazos), N).ok, false, 'una «l» no es una «a»');
  const mitad = a.trazos.map((t, i) => (i === 0 ? t.slice(0, Math.floor(t.length / 3)) : []).filter(Boolean)).filter((t) => t.length > 1);
  const r = evaluarTrazo(pa, tinta(pa, mitad), N);
  assert.equal(r.ok, false);
  assert.ok(r.cobertura < 0.7);
  assert.ok(['arriba', 'abajo', 'izquierda', 'derecha', 'centro'].includes(r.falta));
  assert.equal(evaluarTrazo(pa, mallaVacia(N), N).ok, false);
});

test('dejar sin trazar el palito de la «a» dice que falta a la derecha', () => {
  const a = formaDe('a');
  const pa = parametrosDeTrazos(a.trazos, a.grosor, N);
  const r = evaluarTrazo(pa, tinta(pa, [a.trazos[0]]), N);
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.equal(r.falta, 'derecha');
});

test('salirse de la letra con garabatos no pasa', () => {
  const l = formaDe('l');
  const pl = parametrosDeTrazos(l.trazos, l.grosor, N);
  const t = tinta(pl, l.trazos);
  for (let x = 6; x < 36; x += 3) sellarSegmento(t, x * k, 10 * k, x * k, 90 * k, pl.radioPluma, N);
  const r = evaluarTrazo(pl, t, N);
  assert.ok(r.cobertura >= 0.9, 'recorrió toda la letra');
  assert.ok(r.exceso > 0.35, `pero se salió mucho: ${r.exceso}`);
  assert.equal(r.ok, false);
});

test('un toque marca un disco y el segmento no deja huecos', () => {
  const t = mallaVacia(N);
  sellar(t, 10, 10, 2, N);
  assert.equal(t[10 * N + 10], 1);
  assert.equal(t[10 * N + 14], 0);
  const s = mallaVacia(N);
  sellarSegmento(s, 5, 30, 55, 30, 1.5, N);
  for (let x = 5; x <= 55; x++) assert.equal(s[30 * N + x], 1, `hueco en x=${x}`);
});

test('estrellas y puntos', () => {
  assert.equal(estrellasTrazo({ cobertura: 0.95, exceso: 0.05, ok: true }), 3);
  assert.equal(estrellasTrazo({ cobertura: 0.82, exceso: 0.2, ok: true }), 2);
  assert.equal(estrellasTrazo({ cobertura: 0.72, exceso: 0.3, ok: true }), 1);
  assert.equal(estrellasTrazo({ cobertura: 0.99, exceso: 0, ok: false }), 0);
  assert.deepEqual(puntosTrazo({ estrellas: 3, intento: 1, racha: 1 }), { base: 120, intento: 20, racha: 0, total: 140 });
  assert.equal(puntosTrazo({ estrellas: 1, intento: 3, racha: 99 }).total, 40 + 0 + 50);
  assert.equal(puntosTrazo({ estrellas: 0, intento: 1, racha: 4 }).total, 0);
});

test('recortarTrazo devuelve la parte inicial del trazo', () => {
  const t = [[0, 0], [10, 0], [10, 10]]; // largo 20
  assert.equal(longitudTrazo(t), 20);
  assert.deepEqual(recortarTrazo(t, 0), []);
  assert.deepEqual(recortarTrazo(t, 0.25), [[0, 0], [5, 0]]);
  assert.deepEqual(recortarTrazo(t, 0.75), [[0, 0], [10, 0], [10, 5]]);
  assert.deepEqual(recortarTrazo(t, 1), t);
  assert.deepEqual(recortarTrazo([[3, 3], [3, 3.2]], 0.5).length, 2, 'un punto no se rompe');
});

test('la demostración dibuja los trazos uno tras otro, en orden', () => {
  const trazos = ajustarTrazos(trazosDeTexto('a'));
  const plan = planDemo(trazos);
  assert.equal(plan.tramos.length, 2);
  assert.ok(plan.tramos[1].inicio > plan.tramos[0].inicio + plan.tramos[0].duracion, 'el segundo empieza cuando termina el primero');
  assert.ok(plan.total > plan.tramos[1].inicio + plan.tramos[1].duracion);

  const antes = estadoDemo(plan, trazos, 0);
  assert.equal(antes.punta, null);
  assert.equal(antes.terminado, false);
  assert.deepEqual(antes.trazos, [[], []]);

  const t1 = plan.tramos[0].inicio + plan.tramos[0].duracion / 2;
  const medio = estadoDemo(plan, trazos, t1);
  assert.ok(medio.trazos[0].length > 1 && medio.trazos[1].length === 0, 'solo va el primer trazo');
  assert.deepEqual(medio.punta, medio.trazos[0].at(-1), 'la manita va en la punta del trazo');

  const t2 = plan.tramos[1].inicio + plan.tramos[1].duracion / 2;
  const segundo = estadoDemo(plan, trazos, t2);
  assert.deepEqual(segundo.trazos[0], trazos[0], 'el primero ya quedó completo');
  assert.ok(segundo.trazos[1].length > 1);

  const fin = estadoDemo(plan, trazos, plan.total + 0.1);
  assert.equal(fin.terminado, true);
  assert.deepEqual(fin.trazos, trazos);
  assert.ok(plan.total < 12, 'dura pocos segundos');
});
