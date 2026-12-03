import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROSOR_POSTE, MAPAS, TABLERO, VEL_MAX, golEn, postesDeArcos, puntosGol, crearDetectorSacudida, esSacudida, inclinacionAEntrada, suavizarLectura, paso, zonaTocada, zonasRespuesta } from '../src/features/games/fisica.js';

const quieto = (x, y) => ({ pos: { x, y }, vel: { x: 0, y: 0 } });

test('la esfera acelera en la dirección de la entrada', () => {
  const r = paso(quieto(180, 300), { ax: 1, ay: 0 }, 0.016);
  assert.ok(r.vel.x > 0 && r.pos.x > 180);
  assert.equal(r.vel.y, 0);
});

test('sin entrada, la fricción frena la esfera', () => {
  let s = { pos: { x: 180, y: 300 }, vel: { x: 200, y: 0 } };
  for (let i = 0; i < 120; i++) s = paso(s, { ax: 0, ay: 0 }, 0.016);
  assert.ok(Math.abs(s.vel.x) < 30);
});

test('la velocidad nunca supera el máximo', () => {
  let s = quieto(180, 300);
  for (let i = 0; i < 200; i++) s = paso(s, { ax: 1, ay: 1 }, 0.016);
  assert.ok(Math.hypot(s.vel.x, s.vel.y) <= VEL_MAX + 1e-6);
});

test('rebota en los bordes del tablero y reporta el impacto', () => {
  const r = paso({ pos: { x: TABLERO.radio + 1, y: 300 }, vel: { x: -400, y: 0 } }, { ax: 0, ay: 0 }, 0.016);
  assert.equal(r.pos.x, TABLERO.radio);
  assert.ok(r.vel.x > 0, 'la velocidad se invierte');
  assert.ok(r.impacto > 300);
});

test('no atraviesa una pared interna', () => {
  const pared = { x: 100, y: 200, w: 160, h: 16 };
  let s = { pos: { x: 180, y: 260 }, vel: { x: 0, y: -500 } };
  for (let i = 0; i < 60; i++) s = paso(s, { ax: 0, ay: -1 }, 0.016, [pared]);
  assert.ok(s.pos.y >= pared.y + pared.h + TABLERO.radio - 0.01, `quedó en y=${s.pos.y}`);
});

test('detecta la zona de respuesta tocada', () => {
  const zonas = zonasRespuesta(3);
  assert.equal(zonas.length, 3);
  const z = zonas[1];
  assert.equal(zonaTocada({ x: z.x + z.w / 2, y: z.y + z.h / 2 }, zonas), 1);
  assert.equal(zonaTocada({ x: 180, y: 400 }, zonas), -1);
  // las zonas no se solapan y caben en el tablero
  assert.ok(zonas[0].x + zonas[0].w < zonas[1].x);
  assert.ok(zonas[2].x + zonas[2].w <= TABLERO.ancho);
});

test('la inclinación se convierte en entrada calibrada y limitada', () => {
  const base = { beta: 40, gamma: 0 };
  assert.deepEqual(inclinacionAEntrada({ beta: 40, gamma: 0 }, base), { ax: 0, ay: 0 });
  const e = inclinacionAEntrada({ beta: 90, gamma: -90 }, base);
  assert.equal(e.ax, -1);
  assert.equal(e.ay, 1);
  // en horizontal (90°) los ejes se rotan
  const h = inclinacionAEntrada({ beta: 0, gamma: 40 }, { beta: 0, gamma: 0 }, 90);
  assert.equal(h.ay, -1);
});

test('la inclinación ignora el temblor y responde de forma progresiva', () => {
  const base = { beta: 30, gamma: 0 };
  // temblor de 2°: la esfera no se mueve
  assert.deepEqual(inclinacionAEntrada({ beta: 32, gamma: -2 }, base), { ax: 0, ay: 0 });
  // inclinación leve = movimiento suave; fuerte = rápido
  const leve = inclinacionAEntrada({ beta: 30, gamma: 10 }, base).ax;
  const fuerte = inclinacionAEntrada({ beta: 30, gamma: 25 }, base).ax;
  assert.ok(leve > 0 && leve < 0.2, `leve=${leve}`);
  assert.ok(fuerte > leve * 3, `fuerte=${fuerte}`);
  // cruzar ±180 en beta no produce un salto
  assert.ok(Math.abs(inclinacionAEntrada({ beta: -178, gamma: 0 }, { beta: 178, gamma: 0 }).ay) < 0.05);
});

test('el filtro suaviza lecturas bruscas', () => {
  const s1 = suavizarLectura({ beta: 0, gamma: 0 }, { beta: 0, gamma: 40 });
  assert.ok(s1.gamma > 0 && s1.gamma < 15);
  assert.deepEqual(suavizarLectura(null, { beta: 5, gamma: 6 }), { beta: 5, gamma: 6 });
});

test('reconoce una sacudida solo por encima del umbral', () => {
  assert.equal(esSacudida({ x: 1, y: 2, z: 1 }), false);
  assert.equal(esSacudida({ x: 15, y: 6, z: 2 }), true);
  assert.equal(esSacudida(null), false);
  assert.equal(esSacudida({ x: null, y: null, z: null }), false);
});

test('detector de sacudidas: usa la gravedad si el equipo no da acceleration', () => {
  const det = crearDetectorSacudida();
  const quieto = { acceleration: { x: null, y: null, z: null }, accelerationIncludingGravity: { x: 0, y: 9.8, z: 0.5 } };
  assert.equal(det(quieto), false);
  assert.equal(det(quieto), false);
  // Movimiento leve: no mezcla
  assert.equal(det({ acceleration: null, accelerationIncludingGravity: { x: 3, y: 9, z: 1 } }), false);
  // Sacudida: cambio brusco entre lecturas
  assert.equal(det({ acceleration: null, accelerationIncludingGravity: { x: 14, y: 2, z: 3 } }), true);
  // Con acceleration disponible basta un pico
  assert.equal(crearDetectorSacudida()({ acceleration: { x: 9, y: 5, z: 1 } }), true);
});

test('los mapas dejan libre la salida y la franja de respuestas', () => {
  const salida = { x: TABLERO.ancho / 2, y: TABLERO.alto - 34 };
  for (const mapa of MAPAS) {
    for (const p of mapa) {
      assert.ok(p.y > 14 + 78, 'la pared invade las respuestas');
      const dentro = salida.x >= p.x - TABLERO.radio && salida.x <= p.x + p.w + TABLERO.radio && salida.y >= p.y - TABLERO.radio && salida.y <= p.y + p.h + TABLERO.radio;
      assert.ok(!dentro, 'la pared tapa la salida');
    }
  }
});

test('los postes obligan a entrar al arco de frente', () => {
  const zonas = zonasRespuesta(2);
  const postes = postesDeArcos(zonas);
  assert.equal(postes.length, 4);
  // el balón no atraviesa los postes de lado (no pasa de un arco al otro)
  let s = { pos: { x: zonas[0].x + zonas[0].w / 2, y: 50 }, vel: { x: 500, y: 0 } };
  for (let i = 0; i < 60; i++) s = paso(s, { ax: 1, ay: 0 }, 0.016, postes);
  assert.equal(golEn(s.pos, zonas), 0);
  assert.ok(s.pos.x <= zonas[0].x + zonas[0].w - GROSOR_POSTE - TABLERO.radio + 0.01);
  // de frente sí entra
  const z = zonas[1];
  s = { pos: { x: z.x + z.w / 2, y: 200 }, vel: { x: 0, y: -300 } };
  for (let i = 0; i < 60; i++) s = paso(s, { ax: 0, ay: -1 }, 0.016, postes);
  assert.equal(golEn(s.pos, zonas), 1);
  // la boca del arco deja pasar el balón aun con 4 respuestas
  const z4 = zonasRespuesta(4)[0];
  assert.ok(z4.w - 2 * GROSOR_POSTE > TABLERO.radio * 2 + 8);
});

test('los puntos premian precisión, rapidez y racha', () => {
  const base = puntosGol({ toques: 5, segundos: 20, racha: 1 });
  assert.equal(base, 100);
  assert.ok(puntosGol({ toques: 0, segundos: 3, racha: 1 }) > base + 60);
  assert.equal(puntosGol({ toques: 5, segundos: 20, racha: 3 }), 200);
  assert.equal(puntosGol({ toques: 5, segundos: 20, racha: 10 }), 300); // tope ×3
});
