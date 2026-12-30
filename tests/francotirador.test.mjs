import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALTO_DIANA,
  ANCHO_DIANA,
  FALLOS_PARA_AYUDA,
  MUNDO,
  alturasRieles,
  mundoFranco,
  dianaBajo,
  fuerzaVaiven,
  impacto,
  moverMira,
  planDianas,
  posicionDiana,
  problemasFrancotirador,
  resaltarCorrecta,
  rondasFrancotirador,
  vaivenMira,
} from '../src/dominio/juegos/francotiradorLogica.js';

/** Generador repetible. */
function semilla(s = 11) {
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

test('francotirador: rondas con una sola correcta y opciones mezcladas', () => {
  const act = { rondas: [{ pregunta: '2 + 2', opciones: ['3', '4', '5'], correcta: 1 }, { pregunta: 'mala', opciones: ['x'] }] };
  const r = rondasFrancotirador(act, semilla());
  assert.equal(r.length, 1);
  assert.equal(r[0].opciones.length, 3);
  assert.equal(r[0].opciones.filter((o) => o.correcta).length, 1);
  assert.equal(r[0].opciones.find((o) => o.correcta).texto, '4');
  assert.deepEqual(problemasFrancotirador(act), []);
  assert.equal(problemasFrancotirador({ rondas: [] }).length, 1);
});

test('francotirador: los rieles no dejan que los carteles se toquen', () => {
  for (const mundo of [MUNDO, mundoFranco(0.5), mundoFranco(0.9), mundoFranco(1.25), mundoFranco(2.4)]) {
    for (const n of [2, 3, 4]) {
      const ys = alturasRieles(n, mundo);
      assert.equal(ys.length, n);
      for (let k = 1; k < n; k++) assert.ok(ys[k] - ys[k - 1] > ALTO_DIANA + 4, `${n} rieles en ${mundo.alto}`);
      assert.ok(ys[0] - ALTO_DIANA / 2 > 0 && ys.at(-1) + ALTO_DIANA / 2 < mundo.alto);
    }
  }
});

test('francotirador: las dianas se mueven sin salir de la escena', () => {
  const r = semilla(5);
  for (let k = 0; k < 20; k++) {
    const plan = planDianas(4, { aleatorio: r, nivel: k % 4 });
    assert.ok(plan.filter((d) => d.tipo === 'asoma').length <= 1);
    // La que asoma va en el riel de más abajo: su caja (en el suelo) no tapa a ninguna otra.
    const asoma = plan.find((d) => d.tipo === 'asoma');
    if (asoma) assert.equal(asoma.y, Math.max(...plan.map((d) => d.y)));
    for (const d of plan) {
      for (let t = 0; t < 20; t += 0.37) {
        const p = posicionDiana(d, t);
        assert.ok(p.x - ANCHO_DIANA / 2 >= 0 && p.x + ANCHO_DIANA / 2 <= MUNDO.ancho, `x=${p.x}`);
        assert.ok(p.visible >= 0 && p.visible <= 1);
      }
    }
  }
  // Una diana en riel de verdad se desplaza.
  const riel = { tipo: 'riel', y: 100, x: 200, amplitud: 120, velocidad: 1, fase: 0 };
  assert.notEqual(Math.round(posicionDiana(riel, 0).x), Math.round(posicionDiana(riel, 1).x));
  // Tumbada: cae.
  assert.ok(posicionDiana(riel, 1.5, 1).y > posicionDiana(riel, 1.5).y + 40);
});

test('francotirador: qué diana está bajo la mira', () => {
  const dianas = [
    { tipo: 'riel', y: 80, x: 200, amplitud: 0, velocidad: 0, fase: 0 },
    { tipo: 'riel', y: 180, x: 120, amplitud: 0, velocidad: 0, fase: 0 },
  ];
  assert.equal(dianaBajo(200, 80, dianas, 0), 0);
  assert.equal(dianaBajo(120 + ANCHO_DIANA / 2 - 2, 190, dianas, 0), 1);
  assert.equal(dianaBajo(380, 280, dianas, 0), -1, 'al aire');
  assert.equal(dianaBajo(200, 80, dianas, 0, new Set([0])), -1, 'la tumbada no cuenta');
  // La que asoma solo se puede acertar cuando se ve.
  const asoma = { tipo: 'asoma', y: 120, x: 200, periodo: 4, fase: 0 };
  const arriba = 1; // sin(π/2): toda a la vista
  const abajo = 3; // sin(3π/2): escondida
  assert.equal(dianaBajo(200, 120, [asoma], arriba), 0);
  assert.equal(dianaBajo(200, 120, [asoma], abajo), -1);
});

test('francotirador: impacto, vaivén y mira suave', () => {
  const ronda = { opciones: [{ texto: 'a', correcta: false }, { texto: 'b', correcta: true }] };
  assert.equal(impacto(ronda, 1), 'acierto');
  assert.equal(impacto(ronda, 0), 'error');
  assert.equal(impacto(ronda, -1), 'aire');
  for (let t = 0; t < 10; t += 0.3) {
    const v = vaivenMira(t);
    assert.ok(Math.abs(v.dx) <= 4 && Math.abs(v.dy) <= 3);
  }
  const m = moverMira({ x: 0, y: 0 }, { x: 100, y: 50 }, 0.03);
  assert.ok(m.x > 0 && m.x < 100 && m.y > 0 && m.y < 50, 'se acerca sin saltar');
  const lejos = moverMira({ x: 0, y: 0 }, { x: 900, y: -40 }, 1);
  assert.deepEqual(lejos, { x: MUNDO.ancho, y: 0 }, 'no sale del mundo');
});

test('francotirador: mundoFranco se adapta a la proporción del área libre', () => {
  assert.deepEqual(mundoFranco(NaN), MUNDO);
  const alto = mundoFranco(0.5);
  assert.equal(alto.ancho, 400);
  assert.ok(alto.alto > MUNDO.alto && alto.alto <= 600);
  const ancho = mundoFranco(2.4);
  assert.equal(ancho.alto, MUNDO.alto);
  assert.ok(ancho.ancho > MUNDO.ancho && ancho.ancho <= 700);
  // en un mundo ancho las dianas recorren todo el ancho sin salirse
  const plan = planDianas(4, { mundo: ancho, aleatorio: semilla(3) });
  for (const d of plan) {
    for (let t = 0; t < 20; t += 0.5) {
      const p = posicionDiana(d, t);
      assert.ok(p.x - ANCHO_DIANA / 2 >= 0 && p.x + ANCHO_DIANA / 2 <= ancho.ancho);
    }
  }
});

test('fuerzaVaiven: baja sobre un cartel y baja más tras dos fallos', () => {
  assert.equal(fuerzaVaiven(), 1);
  const sobre = fuerzaVaiven({ sobreCartel: true });
  assert.ok(sobre > 0 && sobre < 0.5, 'sobre un cartel el vaivén baja mucho');
  const dosFallos = fuerzaVaiven({ fallos: FALLOS_PARA_AYUDA });
  assert.ok(dosFallos < 1 && dosFallos > sobre, 'tras 2 fallos baja, aunque no esté sobre un cartel');
  assert.ok(fuerzaVaiven({ fallos: FALLOS_PARA_AYUDA, sobreCartel: true }) < sobre, 'sobre un cartel y con fallos es lo más bajo');
  assert.equal(fuerzaVaiven({ fallos: 1 }), 1, 'un solo fallo no cambia nada');
  assert.ok(fuerzaVaiven({ quieto: true }) <= 0.3, 'con reducir movimiento nunca pasa de 0,3');
});

test('resaltarCorrecta: solo desde el segundo fallo', () => {
  assert.equal(resaltarCorrecta(0), false);
  assert.equal(resaltarCorrecta(1), false);
  assert.equal(resaltarCorrecta(2), true);
  assert.equal(resaltarCorrecta(3), true);
});
