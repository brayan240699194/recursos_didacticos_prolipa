import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANCLA,
  ANG_MAX,
  ANG_MIN,
  ESCENA,
  FUERZA_MIN,
  HOLGURA_MAX,
  HOLGURA_PASO,
  RADIO_PIEDRA,
  TIRON_MAX,
  alturasTorres,
  avanzar,
  circuloCirculo,
  circuloRect,
  construirObjetivos,
  guia,
  holguraPorFallos,
  impacto,
  mundoResortera,
  pasoProyectil,
  posicionTensada,
  simularTiro,
  trayectoria,
  tiroDesdeArrastre,
  velocidadDeTiro,
} from '../src/dominio/juegos/resortera.js';

test('la gravedad curva la trayectoria hacia abajo', () => {
  let s = { pos: { x: 0, y: 0 }, vel: { x: 100, y: -200 } };
  for (let k = 0; k < 60; k++) s = pasoProyectil(s, 1 / 60);
  assert.ok(s.vel.y > -200 + 500, 'la velocidad vertical aumenta hacia abajo');
  assert.ok(Math.abs(s.pos.x - 100) < 1e-9, 'la horizontal es constante');
});

test('velocidadDeTiro: 0° va a la derecha y 90° hacia arriba', () => {
  const h = velocidadDeTiro({ angulo: 0, fuerza: 1 });
  assert.ok(h.x > 0 && Math.abs(h.y) < 1e-9);
  const v = velocidadDeTiro({ angulo: 90, fuerza: 0.5 });
  assert.ok(Math.abs(v.x) < 1e-9 && v.y < 0);
});

test('estirar atrás y abajo lanza adelante y arriba', () => {
  // Arrastre desde (100,100) hasta (40,160): dx = 60, dy = -60 → 45°
  const t = tiroDesdeArrastre(60, -60);
  assert.equal(t.angulo, 45);
  assert.ok(Math.abs(t.fuerza - Math.min(1, Math.hypot(60, 60) / TIRON_MAX)) < 1e-9);
});

test('el ángulo y la fuerza quedan acotados', () => {
  assert.equal(tiroDesdeArrastre(-50, -10).angulo, ANG_MAX); // estirando hacia adelante
  assert.equal(tiroDesdeArrastre(50, 30).angulo, ANG_MIN); // hacia abajo
  assert.equal(tiroDesdeArrastre(500, -500).fuerza, 1);
});

test('la piedra tensada queda detrás del ancla, al lado opuesto del tiro', () => {
  const p = posicionTensada({ angulo: 45, fuerza: 1 });
  assert.ok(p.x < ANCLA.x && p.y > ANCLA.y);
  assert.ok(Math.abs(Math.hypot(p.x - ANCLA.x, p.y - ANCLA.y) - TIRON_MAX) < 1e-9);
});

test('la guía es corta y empieza junto a la resortera', () => {
  const pts = guia({ angulo: 45, fuerza: 1 });
  assert.equal(pts.length, 6);
  assert.ok(pts[pts.length - 1].x - ANCLA.x < 200, 'no muestra el tiro completo');
  assert.ok(pts.every((p, k) => k === 0 || p.x > pts[k - 1].x));
});

test('colisiones círculo-rectángulo y círculo-círculo', () => {
  const rect = { x: 10, y: 10, w: 20, h: 20 };
  assert.ok(circuloRect({ x: 5, y: 20 }, 6, rect));
  assert.ok(!circuloRect({ x: 0, y: 0 }, 5, rect));
  assert.ok(circuloRect({ x: 20, y: 20 }, 1, rect), 'centro dentro');
  assert.ok(circuloCirculo({ x: 0, y: 0 }, 5, { x: 9, y: 0 }, 5));
  assert.ok(!circuloCirculo({ x: 0, y: 0 }, 5, { x: 11, y: 0 }, 5));
});

test('los objetivos no se superponen y quedan dentro de la escena', () => {
  for (const n of [2, 3, 4]) {
    const obj = construirObjetivos(n, [4, 1, 3, 2]);
    assert.equal(obj.length, n);
    for (let k = 1; k < n; k++) assert.ok(obj[k].cartel.x > obj[k - 1].cartel.x + obj[k - 1].cartel.w, 'carteles separados');
    for (const o of obj) {
      assert.ok(o.cartel.x >= 0 && o.cartel.x + o.cartel.w <= ESCENA.ancho);
      assert.ok(o.diana.y - o.diana.r > 0);
      assert.equal(o.torre.y + o.torre.h, ESCENA.suelo);
      assert.ok(o.cartel.w >= 50, 'cartel con espacio para el texto');
    }
  }
});

test('impacto detecta diana, cartel y torre', () => {
  const [o] = construirObjetivos(1, [2]);
  assert.equal(impacto({ x: o.diana.x, y: o.diana.y }, RADIO_PIEDRA, [o]), 0);
  assert.equal(impacto({ x: o.x, y: o.cartel.y + 5 }, RADIO_PIEDRA, [o]), 0);
  assert.equal(impacto({ x: o.x, y: o.torre.y + 5 }, RADIO_PIEDRA, [o]), 0);
  assert.equal(impacto({ x: 20, y: 20 }, RADIO_PIEDRA, [o]), -1);
});

test('un tiro flojo cae al suelo sin tocar objetivos', () => {
  const obj = construirObjetivos(3, [1, 2, 3]);
  const r = simularTiro({ angulo: 20, fuerza: FUERZA_MIN }, obj);
  assert.equal(r.tipo, 'suelo');
});

test('un tiro fuerte y alto puede salir de la escena sin castigo', () => {
  const r = simularTiro({ angulo: 30, fuerza: 1 }, []);
  assert.ok(r.tipo === 'fuera' || r.tipo === 'suelo');
});

test('los sub-pasos impiden atravesar un objetivo a gran velocidad', () => {
  const [o] = construirObjetivos(1, [3]);
  const s = { pos: { x: o.torre.x - 30, y: o.torre.y + 10 }, vel: { x: 2000, y: 0 } };
  const r = avanzar(s, 1 / 30, [o]);
  assert.deepEqual(r.fin, { tipo: 'objetivo', indice: 0 });
});

test('con la potencia máxima se puede alcanzar CADA objetivo (sin atravesar a otros)', () => {
  const alturasPosibles = [
    [1, 2, 3, 4],
    [4, 3, 2, 1],
    [2, 4, 1, 3],
    [3, 1, 4, 2],
  ];
  for (const n of [2, 3, 4]) {
    for (const alturas of alturasPosibles) {
      const obj = construirObjetivos(n, alturas);
      for (let meta = 0; meta < n; meta++) {
        let tiros = 0;
        for (let ang = ANG_MIN; ang <= ANG_MAX; ang += 1) {
          for (let f = FUERZA_MIN; f <= 1.0001; f += 0.02) {
            const r = simularTiro({ angulo: ang, fuerza: f }, obj);
            if (r.tipo === 'objetivo' && r.indice === meta) tiros += 1;
          }
        }
        assert.ok(tiros >= 8, `n=${n} alturas=${alturas} objetivo ${meta}: solo ${tiros} tiros lo alcanzan`);
      }
    }
  }
});

test('alturasTorres: distintas, de 1 a 4 bloques y crecientes', () => {
  let s = 5;
  const rng = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < 100; k++) {
    for (const n of [2, 3, 4]) {
      const a = alturasTorres(n, rng);
      assert.equal(a.length, n);
      assert.equal(new Set(a).size, n);
      assert.ok(a.every((h, j) => h >= 1 && h <= 4 && (j === 0 || h > a[j - 1])));
    }
  }
});

test('con torres crecientes, cada objetivo se alcanza con al menos un 5 % de los tiros posibles', () => {
  const casos = [[1, 2], [3, 4], [1, 2, 3], [2, 3, 4], [1, 3, 4], [1, 2, 3, 4]];
  for (const alturas of casos) {
    const obj = construirObjetivos(alturas.length, alturas);
    const cuenta = Array(alturas.length).fill(0);
    let total = 0;
    for (let ang = ANG_MIN; ang <= ANG_MAX; ang += 1) {
      for (let f = FUERZA_MIN; f <= 1.0001; f += 0.02) {
        total += 1;
        const r = simularTiro({ angulo: ang, fuerza: f }, obj);
        if (r.tipo === 'objetivo') cuenta[r.indice] += 1;
      }
    }
    cuenta.forEach((c, k) => assert.ok(c / total >= 0.05, `alturas=${alturas} objetivo ${k}: ${((c / total) * 100).toFixed(1)} %`));
  }
});

test('mundoResortera: proporción de pantalla → escena acotada que conserva alto y suelo', () => {
  assert.equal(mundoResortera(0.5).ancho, ESCENA.ancho);
  assert.equal(mundoResortera(10).ancho, 560);
  assert.equal(mundoResortera(NaN).ancho, ESCENA.ancho);
  const m = mundoResortera(1.5);
  assert.equal(m.alto, ESCENA.alto);
  assert.equal(m.suelo, ESCENA.suelo);
  assert.ok(m.ancho > ESCENA.ancho && m.ancho <= 560);
});

test('en escenas más anchas cada objetivo sigue al alcance de la potencia máxima', () => {
  for (const ancho of [480, 520, 560]) {
    const escena = { ...ESCENA, ancho };
    for (const n of [2, 3, 4]) {
      const obj = construirObjetivos(n, [1, 2, 3, 4].slice(0, n), escena);
      for (const o of obj) assert.ok(o.cartel.x >= 0 && o.cartel.x + o.cartel.w <= ancho);
      for (let meta = 0; meta < n; meta++) {
        let tiros = 0;
        for (let ang = ANG_MIN; ang <= ANG_MAX; ang += 1) {
          for (let f = FUERZA_MIN; f <= 1.0001; f += 0.02) {
            const r = simularTiro({ angulo: ang, fuerza: f }, obj, escena);
            if (r.tipo === 'objetivo' && r.indice === meta) tiros += 1;
          }
        }
        assert.ok(tiros >= 8, `ancho=${ancho} n=${n} objetivo ${meta}: solo ${tiros} tiros`);
      }
    }
  }
});

test('holguraPorFallos: crece un poco cada 2 tiros sin tocar torre y tiene tope', () => {
  assert.equal(holguraPorFallos(0), 0);
  assert.equal(holguraPorFallos(1), 0);
  assert.equal(holguraPorFallos(2), HOLGURA_PASO);
  assert.equal(holguraPorFallos(3), HOLGURA_PASO);
  assert.equal(holguraPorFallos(99), HOLGURA_MAX);
  assert.equal(holguraPorFallos(NaN), 0);
});

test('con holgura, un tiro que pasa rozando la torre sí la toca', () => {
  const obj = construirObjetivos(2, [1, 2]);
  const o = obj[0];
  const pos = { x: o.cartel.x + o.cartel.w + RADIO_PIEDRA + 4, y: o.cartel.y + o.cartel.h / 2 };
  assert.equal(impacto(pos, RADIO_PIEDRA, obj), -1);
  assert.equal(impacto(pos, RADIO_PIEDRA, obj, 6), 0);
});

test('trayectoria: empieza en la resortera, termina donde choca y respeta el máximo de puntos', () => {
  const obj = construirObjetivos(3, [1, 2, 3]);
  const tiro = { angulo: 45, fuerza: 0.7 };
  const pts = trayectoria(tiro, obj);
  assert.deepEqual(pts[0], ANCLA);
  assert.ok(pts.length > 3 && pts.length <= 70);
  const fin = simularTiro(tiro, obj);
  const ultimo = pts[pts.length - 1];
  assert.ok(Math.hypot(ultimo.x - fin.pos.x, ultimo.y - fin.pos.y) < 12, 'termina donde acaba el vuelo real');
  assert.ok(trayectoria(tiro, obj, ESCENA, { max: 5 }).length <= 5);
});
