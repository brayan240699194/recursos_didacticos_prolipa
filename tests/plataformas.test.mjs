import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FICHA, FISICA, JUGADOR, MUNDO, MUNDO_VERTICAL, PLANTILLAS, PLANTILLAS_VERTICALES, SEGUNDOS_DEFECTO, SEGUNDOS_MAX, SEGUNDOS_MIN, SUBIDA_MAX,
  DWELL_ELEGIR, avanzarFoco, fichaEnFoco, alcanceHorizontal, alturaSalto, cajaFicha, cajaPuerta, crearJugador, cuerpo, generarNivel, paso, plataformasAlcanzables,
  problemasPlataformas, rondasDe, sePuedeSaltar, segundosDe, solapa, teclaAAccion, lineasLetrero, ubicarLetrero,
} from '../src/dominio/juegos/plataformasLogica.js';

const ok = { pregunta: '¿2+2?', opciones: ['3', '4'], correcta: 1 };

test('rondasDe acepta el alias preguntas y descarta rondas mal formadas', () => {
  assert.equal(rondasDe({ rondas: [ok] }).length, 1);
  assert.equal(rondasDe({ preguntas: [ok] }).length, 1);
  assert.equal(rondasDe({ rondas: [{ pregunta: 'x', opciones: ['a'], correcta: 0 }] }).length, 0);
  assert.equal(rondasDe({ rondas: [{ pregunta: 'x', opciones: ['a', ''], correcta: 0 }] }).length, 0);
  assert.equal(rondasDe({ rondas: [{ pregunta: 'x', opciones: ['a', 'b'], correcta: 2 }] }).length, 0);
  assert.equal(rondasDe({ rondas: [{ pregunta: ' ', opciones: ['a', 'b'], correcta: 0 }] }).length, 0);
  assert.deepEqual(rondasDe({}), []);
});

test('segundosDe y problemasPlataformas', () => {
  assert.equal(segundosDe({}), SEGUNDOS_DEFECTO);
  assert.equal(segundosDe({ segundos: '' }), SEGUNDOS_DEFECTO);
  assert.equal(segundosDe({ segundos: 5 }), SEGUNDOS_MIN);
  assert.equal(segundosDe({ segundos: 500 }), SEGUNDOS_MAX);
  assert.equal(segundosDe({ segundos: 30 }), 30);
  assert.deepEqual(problemasPlataformas({ rondas: [ok, ok, ok] }), []);
  assert.equal(problemasPlataformas({ rondas: [ok] }).length, 1);
  assert.equal(problemasPlataformas({ rondas: [ok, ok, ok, { pregunta: '' }] }).length, 1);
  assert.equal(problemasPlataformas({ rondas: [ok, ok, ok], segundos: 3 }).length, 1);
});

test('el salto completo supera la subida máxima de los niveles', () => {
  assert.ok(alturaSalto() >= SUBIDA_MAX + 0.5);
  assert.equal(alcanceHorizontal(alturaSalto() + 1), -1);
  assert.ok(alcanceHorizontal(0) > alcanceHorizontal(SUBIDA_MAX));
});

test('todas las plantillas (horizontales y verticales) se pueden recorrer, también espejadas', () => {
  for (const p of [...PLANTILLAS, ...PLANTILLAS_VERTICALES]) {
    const alcanzables = plataformasAlcanzables(p.plataformas);
    assert.equal(alcanzables.size, p.plataformas.length, `${p.id}: plataformas inalcanzables`);
    assert.ok(p.fichas.length >= 4, `${p.id}: necesita 4 lugares para fichas`);
    for (const f of p.fichas) assert.ok(alcanzables.has(f.plat));
    assert.ok(alcanzables.has(p.puerta.plat));
    for (const f of p.fichas) {
      const pl = p.plataformas[f.plat];
      assert.ok(f.x - FICHA.lado / 2 >= pl.x - 0.01 && f.x + FICHA.lado / 2 <= pl.x + pl.w + 0.01, `${p.id}: la ficha se sale de su plataforma`);
    }
  }
  for (const r of [0.1, 0.9])
    for (const v of [false, true]) {
      const n = generarNivel(4, () => r, null, v);
      assert.equal(plataformasAlcanzables(n.plataformas).size, n.plataformas.length);
    }
});

test('generarNivel: una ficha por opción, todas distintas y dentro del mundo', () => {
  for (const cant of [2, 3, 4])
    for (let k = 0; k < 30; k++) {
      const n = generarNivel(cant);
      assert.equal(n.fichas.length, cant);
      assert.deepEqual(n.fichas.map((f) => f.opcion).sort(), Array.from({ length: cant }, (_, i) => i));
      assert.equal(new Set(n.fichas.map((f) => `${f.x}|${f.y}`)).size, cant);
      for (const f of n.fichas) assert.ok(f.x > 0 && f.x < MUNDO.ancho);
      assert.ok(n.puerta.x > 0 && n.puerta.x < MUNDO.ancho);
      assert.ok(!n.fichas.some((f) => solapa(cajaFicha(f), cajaPuerta(n.puerta))), 'ficha encima de la puerta');
    }
  assert.notEqual(generarNivel(3, () => 0.5, 'puente').id, 'puente');
});

test('el niño cae al suelo, camina y salta con la altura esperada', () => {
  const plat = [{ x: 0, y: 11, w: 16 }];
  const e = crearJugador(2, 5);
  e.suelo = false;
  for (let i = 0; i < 60; i++) paso(e, {}, 1 / 60, plat);
  assert.equal(e.y, 11);
  assert.equal(e.suelo, true);
  const x0 = e.x;
  for (let i = 0; i < 60; i++) paso(e, { der: true }, 1 / 60, plat);
  assert.ok(Math.abs(e.x - x0 - FISICA.velocidad) < 0.2);
  let minY = e.y;
  paso(e, { salto: true }, 1 / 60, plat);
  for (let i = 0; i < 90; i++) { paso(e, { salto: true }, 1 / 60, plat); minY = Math.min(minY, e.y); }
  assert.ok(11 - minY > alturaSalto() - 0.3 && 11 - minY <= alturaSalto() + 0.05, `altura ${11 - minY}`);
  assert.equal(e.suelo, true);
});

test('mantener el salto apretado no encadena saltos; soltar y apretar sí', () => {
  const plat = [{ x: 0, y: 11, w: 16 }];
  const e = crearJugador(2, 11);
  paso(e, { salto: true }, 1 / 60, plat);
  assert.ok(e.vy < 0);
  for (let i = 0; i < 200; i++) paso(e, { salto: true }, 1 / 60, plat);
  assert.equal(e.suelo, true);
  assert.equal(e.vy >= 0, true);
  paso(e, { salto: false }, 1 / 60, plat);
  paso(e, { salto: true }, 1 / 60, plat);
  assert.ok(e.vy < 0);
});

test('plataforma de un solo sentido: se atraviesa subiendo y se pisa al caer', () => {
  const plat = [{ x: 0, y: 11, w: 16 }, { x: 4, y: 8.5, w: 4 }];
  const e = crearJugador(6, 11);
  let aterrizo = false;
  paso(e, { salto: true }, 1 / 60, plat);
  for (let i = 0; i < 120; i++) { paso(e, {}, 1 / 60, plat); if (e.suelo && e.y === 8.5) aterrizo = true; }
  assert.equal(aterrizo, true, 'debía poder subir a la plataforma por debajo');
  assert.equal(e.y, 8.5);
});

test('el niño no sale del mundo por los lados', () => {
  const plat = [{ x: 0, y: 11, w: 16 }];
  const e = crearJugador(1, 11);
  for (let i = 0; i < 200; i++) paso(e, { izq: true }, 1 / 60, plat);
  assert.ok(e.x >= JUGADOR.ancho / 2);
  for (let i = 0; i < 400; i++) paso(e, { der: true }, 1 / 60, plat);
  assert.ok(e.x <= MUNDO.ancho - JUGADOR.ancho / 2);
});

test('un cuadro muy largo (pestaña dormida) no atraviesa el suelo', () => {
  const plat = [{ x: 0, y: 11, w: 16 }];
  const e = crearJugador(3, 2);
  e.suelo = false;
  paso(e, {}, 5, plat);
  for (let i = 0; i < 100; i++) paso(e, {}, 1 / 60, plat);
  assert.equal(e.y, 11);
});

test('un salto completo desde el suelo llega a la plataforma más alta alcanzable', () => {
  for (const p of PLANTILLAS) {
    const baja = p.plataformas.filter((q, i) => i > 0 && sePuedeSaltar(p.plataformas[0], q));
    assert.ok(baja.length > 0, `${p.id}: nada se alcanza desde el suelo`);
  }
});

test('teclas', () => {
  assert.equal(teclaAAccion('ArrowLeft'), 'izq');
  assert.equal(teclaAAccion('D'), 'der');
  assert.equal(teclaAAccion(' '), 'salto');
  assert.equal(teclaAAccion('w'), 'salto');
  assert.equal(teclaAAccion('x'), null);
});

test('cuerpo y solapa', () => {
  const e = crearJugador(5, 11);
  const c = cuerpo(e);
  assert.equal(c.y, 11 - JUGADOR.alto);
  assert.equal(solapa(c, { x: 4.8, y: 10, w: 1, h: 1 }), true);
  assert.equal(solapa(c, { x: 8, y: 10, w: 1, h: 1 }), false);
});

test('generarNivel vertical: mundo alto, todo dentro y sin fichas sobre la puerta', () => {
  for (let k = 0; k < 40; k++) {
    const n = generarNivel(2 + (k % 3), Math.random, null, true);
    assert.deepEqual(n.mundo, MUNDO_VERTICAL);
    assert.equal(n.inicio.y, MUNDO_VERTICAL.alto - 1);
    for (const f of n.fichas) assert.ok(f.x > 0 && f.x < MUNDO_VERTICAL.ancho && f.y < MUNDO_VERTICAL.alto);
    assert.ok(n.puerta.x > 0.5 && n.puerta.x < MUNDO_VERTICAL.ancho - 0.5);
    assert.ok(!n.fichas.some((f) => solapa(cajaFicha(f), cajaPuerta(n.puerta))));
  }
  assert.notEqual(generarNivel(3, () => 0.5, 'torre', true).id, 'torre');
});

test('en el mundo vertical el niño cae al suelo alto y no sale por los lados', () => {
  const n = generarNivel(3, () => 0.2, null, true);
  const e = crearJugador(n.inicio.x, 3);
  e.suelo = false;
  for (let i = 0; i < 200; i++) paso(e, { der: true }, 1 / 60, n.plataformas, n.mundo);
  assert.ok(e.x <= MUNDO_VERTICAL.ancho - JUGADOR.ancho / 2);
  assert.ok(e.y <= MUNDO_VERTICAL.alto - 1 + 1e-9);
});

test('el letrero de la ficha se lee completo en hasta 3 líneas y solo corta lo que no cabe', () => {
  assert.deepEqual(lineasLetrero('Quito', 12), ['Quito']);
  assert.deepEqual(lineasLetrero('Un patito amarillo', 10), ['Un patito', 'amarillo']);
  assert.deepEqual(lineasLetrero('  La   capital  de Ecuador ', 10), ['La capital', 'de Ecuador']);
  assert.equal(lineasLetrero('uno dos tres cuatro cinco seis', 5).length, 3);
  assert.ok(lineasLetrero('uno dos tres cuatro cinco seis', 5)[2].endsWith('…'));
  assert.equal(lineasLetrero('Electroencefalograma', 8)[0], 'Electro…');
  assert.deepEqual(lineasLetrero('', 8), []);
});

test('el letrero se ubica dentro del mundo, sobre la ficha y esquivando plataformas', () => {
  const ancho = 16;
  const suelo = { x: 0, y: 11, w: 16 };
  const c = { x: 0.1, y: 8, w: 1.3, h: 1.3 };
  const a = ubicarLetrero(c, 3, 1, [suelo], ancho);
  assert.ok(a.x >= 0 && a.x + 3 <= ancho);
  assert.ok(a.y + 1 <= c.y);
  const derecha = ubicarLetrero({ x: 14.6, y: 8, w: 1.3, h: 1.3 }, 3, 1, [suelo], ancho);
  assert.ok(derecha.x + 3 <= ancho);
  const estorbo = { x: 8, y: 6.5, w: 4 };
  const libre = ubicarLetrero({ x: 6.2, y: 7.6, w: 1.3, h: 1.3 }, 3, 1, [suelo, estorbo], ancho);
  assert.ok(Math.abs(libre.x - 4.5) < 1e-9, 'se corre a un lado para no tapar la plataforma');
});

test('elegir una ficha exige estar parado sobre ella y quedarse un momento (rozar o saltar cerca no cuenta)', () => {
  const ficha = { opcion: 1, x: 5, y: 8 };
  const parado = { ...crearJugador(5.2, 8), suelo: true };
  assert.equal(fichaEnFoco(parado, [ficha]), ficha);
  assert.equal(fichaEnFoco({ ...parado, suelo: false }, [ficha]), null, 'en el aire no elige');
  assert.equal(fichaEnFoco({ ...parado, x: 6.5 }, [ficha]), null, 'lejos del centro no elige');
  assert.equal(fichaEnFoco({ ...parado, y: 11 }, [ficha]), null, 'en otra plataforma no elige');
  let av = null;
  av = avanzarFoco(av, ficha, 0.2);
  av = avanzarFoco(av, ficha, 0.2);
  assert.ok(av.t < DWELL_ELEGIR);
  av = avanzarFoco(av, ficha, 0.2);
  av = avanzarFoco(av, ficha, 0.2);
  assert.ok(av.t >= DWELL_ELEGIR);
  assert.equal(avanzarFoco(av, null, 0.1), null, 'al irse se borra el avance');
  assert.equal(avanzarFoco(av, { opcion: 2, x: 5, y: 8 }, 0.1).t, 0, 'otra ficha empieza de cero');
});
