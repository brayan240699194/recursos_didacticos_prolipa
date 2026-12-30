import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BARCO, RIO, avanzarAtraque, bytesAMuestras, crearDetectorSoplido, muelleCercano, pasoBarco, periodicidad, posicionesMuelles, rmsDe, velocidadRegreso } from '../src/dominio/juegos/soplido.js';

/** Alimenta el detector con un nivel constante (o función del tiempo) durante `ms` (cuadros de 16 ms). */
function alimentar(det, nivel, desde, ms) {
  let r;
  for (let t = desde; t < desde + ms; t += 16) r = det.leer(typeof nivel === 'function' ? nivel(t) : nivel, t);
  return r;
}

test('rmsDe calcula la energía de las muestras', () => {
  assert.equal(rmsDe([]), 0);
  assert.equal(rmsDe(new Float32Array([0.5, -0.5, 0.5, -0.5])), 0.5);
  const m = bytesAMuestras(new Uint8Array([128, 192, 64]));
  assert.deepEqual([...m], [0, 0.5, -0.5]);
});

test('el detector calibra el ambiente antes de reaccionar', () => {
  const det = crearDetectorSoplido({ calibracion: 600 });
  const r = det.leer(0.5, 0);
  assert.equal(r.calibrando, true);
  assert.equal(r.fuerza, 0);
  alimentar(det, 0.01, 16, 700);
  assert.ok(Math.abs(det.ambiente - 0.01) < 0.002);
});

test('el ruido ambiente no cuenta como soplido; soplar sí', () => {
  const det = crearDetectorSoplido();
  alimentar(det, () => 0.01 + Math.random() * 0.004, 0, 700);
  const quieto = alimentar(det, () => 0.01 + Math.random() * 0.004, 700, 1000);
  assert.equal(quieto.soplando, false);
  const sopla = alimentar(det, 0.2, 1700, 300);
  assert.equal(sopla.soplando, true);
  assert.ok(sopla.fuerza > 0.5);
  const suave = alimentar(det, 0.05, 2000, 400);
  assert.ok(suave.fuerza > 0 && suave.fuerza < sopla.fuerza, 'soplido suave = menos fuerza');
});

test('el umbral es relativo: en un aula ruidosa hace falta soplar más', () => {
  const silencio = crearDetectorSoplido();
  const ruidosa = crearDetectorSoplido();
  alimentar(silencio, 0.005, 0, 700);
  alimentar(ruidosa, 0.04, 0, 700);
  assert.ok(ruidosa.umbral > silencio.umbral * 2);
  assert.equal(alimentar(ruidosa, 0.06, 700, 300).soplando, false);
  assert.equal(alimentar(silencio, 0.06, 700, 300).soplando, true);
});

test('la señal se suaviza: al dejar de soplar baja gradualmente', () => {
  const det = crearDetectorSoplido();
  alimentar(det, 0.01, 0, 700);
  const a = alimentar(det, 0.08, 700, 300).fuerza; // sin saturar
  const b = det.leer(0.01, 1016).fuerza;
  assert.ok(b > 0 && b < a, 'no cae a cero de golpe');
  assert.equal(alimentar(det, 0.01, 1032, 800).fuerza, 0);
});

test('si el niño sopla durante la calibración, el piso se adapta al callarse', () => {
  const det = crearDetectorSoplido();
  alimentar(det, 0.3, 0, 700); // sopló: el ambiente queda en el techo
  assert.ok(det.ambiente <= 0.06 + 1e-9);
  alimentar(det, 0.008, 700, 2000);
  assert.ok(det.ambiente < 0.015);
  assert.equal(alimentar(det, 0.15, 2700, 300).soplando, true);
});

test('recalibrar vuelve a medir el ambiente', () => {
  const det = crearDetectorSoplido();
  alimentar(det, 0.01, 0, 700);
  det.recalibrar();
  assert.equal(det.ambiente, null);
  assert.equal(det.leer(0.02, 1000).calibrando, true);
});

test('soplar acelera el barco y nunca supera la velocidad máxima', () => {
  let s = { x: RIO.inicio, v: 0 };
  s = pasoBarco(s, 1, 0.016);
  assert.ok(s.v > 0 && s.x > RIO.inicio);
  for (let i = 0; i < 300; i++) s = pasoBarco({ x: 100, v: s.v }, 1, 0.016);
  assert.ok(s.v <= BARCO.velMax);
});

test('sin soplar, la fricción detiene el barco por completo (sin teletransportes)', () => {
  let s = { x: 100, v: 100 };
  let maxSalto = 0;
  for (let i = 0; i < 300; i++) {
    const n = pasoBarco(s, 0, 0.016);
    maxSalto = Math.max(maxSalto, Math.abs(n.x - s.x));
    s = n;
  }
  assert.equal(s.v, 0);
  assert.ok(s.x > 100 && s.x < 170, `se desliza un poco y se detiene (x=${s.x})`);
  assert.ok(maxSalto < 3);
});

test('el barco no pasa del inicio ni del final del río', () => {
  const atras = pasoBarco({ x: RIO.inicio, v: -50 }, 0, 0.016);
  assert.equal(atras.x, RIO.inicio);
  const fin = pasoBarco({ x: RIO.fin - 1, v: 120 }, 1, 0.016);
  assert.equal(fin.x, RIO.fin);
  assert.equal(fin.alFinal, true);
  assert.equal(fin.v, 0);
});

test('los muelles quedan repartidos dentro del río y en orden', () => {
  for (const n of [2, 3, 4]) {
    const m = posicionesMuelles(n);
    assert.equal(m.length, n);
    assert.ok(m[0] > RIO.inicio + 40 && m[n - 1] < RIO.fin - 20);
    for (let i = 1; i < n; i++) assert.ok(m[i] - m[i - 1] > 60);
  }
});

test('muelleCercano detecta el muelle frente al barco', () => {
  const m = [100, 200, 300];
  assert.equal(muelleCercano(105, m, 20), 0);
  assert.equal(muelleCercano(190, m, 20), 1);
  assert.equal(muelleCercano(150, m, 20), -1);
});

test('el atraque tarda ~1 s quieto y se pierde al alejarse', () => {
  let p = 0;
  for (let i = 0; i < 30; i++) p = avanzarAtraque(p, true, 1 / 60);
  assert.ok(p > 0.45 && p < 0.55);
  for (let i = 0; i < 31; i++) p = avanzarAtraque(p, true, 1 / 60);
  assert.equal(p, 1);
  p = avanzarAtraque(0.5, false, 0.1);
  assert.ok(p < 0.5);
});

test('el regreso al inicio es suave y siempre avanza', () => {
  assert.ok(velocidadRegreso(RIO.inicio) >= 30);
  assert.ok(velocidadRegreso(RIO.fin) > velocidadRegreso(100));
  assert.ok(velocidadRegreso(RIO.fin) <= 190);
});

// Voz sintética (tono con armónicos) y soplido (ruido de aire, con y sin retumbo grave), a 48 kHz.
const FS = 48000;
const vozSint = (f0) => Float32Array.from({ length: 2048 }, (_, i) => {
  let s = 0;
  for (let h = 1; h <= 10; h++) s += Math.sin((2 * Math.PI * f0 * h * i) / FS + h) / h;
  return 0.3 * s + 0.1 * (Math.random() * 2 - 1);
});
const soplidoSint = (grave) => {
  let y = 0;
  return Float32Array.from({ length: 2048 }, () => (grave ? (y = 0.98 * y + 0.1 * (Math.random() * 2 - 1)) : Math.random() * 2 - 1));
};

test('periodicidad: la voz es periódica, el soplido no', () => {
  for (const f0 of [110, 200, 320]) assert.ok(periodicidad(vozSint(f0), FS) > 0.6, `voz ${f0} Hz`);
  for (let k = 0; k < 10; k++) {
    assert.ok(periodicidad(soplidoSint(false), FS) < 0.4, 'soplido');
    assert.ok(periodicidad(soplidoSint(true), FS) < 0.4, 'soplido con retumbo');
  }
  assert.equal(periodicidad(new Float32Array(10), FS), 0);
});

test('hablar no mueve el barco; soplar sí', () => {
  const det = crearDetectorSoplido();
  alimentar(det, 0.01, 0, 700);
  let r;
  for (let t = 700; t < 1000; t += 16) r = det.leer(0.2, t, 0.85); // voz fuerte
  assert.equal(r.voz, true);
  assert.equal(r.fuerza, 0);
  r = det.leer(0.2, 1010, 0.1); // consonante justo después: aún cuenta como voz
  assert.equal(r.fuerza, 0);
  for (let t = 1500; t < 1800; t += 16) r = det.leer(0.2, t, 0.15); // soplido
  assert.equal(r.voz, false);
  assert.ok(r.fuerza > 0.5);
});

test('tableroRio: el río llena la pantalla vertical u horizontal y los muelles caben en él', async () => {
  const { tableroRio, puntoRio, posicionesMuelles } = await import('../src/dominio/juegos/soplido.js');
  for (const [cw, ch] of [[390, 640], [360, 520], [740, 250], [1000, 540], [1366, 520], [900, 900]]) {
    const t = tableroRio(cw, ch);
    assert.equal(t.vertical, cw / ch < 0.95);
    assert.ok(Math.abs(t.ancho / t.alto - cw / ch) < 0.01 || t.largo === 400, `${cw}×${ch}: forma del dibujo`);
    assert.ok(t.largo >= 400 && t.k >= 1, 'el río nunca se encoge (los carteles no se montan)');
    assert.ok(t.orilla >= 20, 'hay orilla para los carteles');
    for (const u of [RIO.inicio, RIO.fin, ...posicionesMuelles(4)]) {
      const p = puntoRio(t, u, t.cruce / 2);
      assert.ok(p.x >= 0 && p.x <= t.ancho && p.y >= 0 && p.y <= t.alto, 'el punto cae dentro del dibujo');
    }
  }
  // en vertical, la salida queda abajo y la meta arriba
  const v = tableroRio(390, 640);
  assert.ok(puntoRio(v, RIO.inicio, 100).y > puntoRio(v, RIO.fin, 100).y);
});

test('un soplido breve da un empuje y el barco sigue deslizándose hasta detenerse', () => {
  let s = { x: RIO.inicio, v: 0 };
  for (let i = 0; i < 18; i++) s = pasoBarco(s, 0.72, 0.016); // ~0,3 s de soplido (un toque breve en el botón)
  const alSoltar = s.x;
  assert.ok(s.v > 20, 'sale con velocidad');
  for (let i = 0; i < 400; i++) s = pasoBarco(s, 0, 0.016);
  assert.equal(s.v, 0);
  assert.ok(s.x - alSoltar > 15, `sigue deslizándose tras soltar (${(s.x - alSoltar).toFixed(1)})`);
  assert.ok(s.x < RIO.fin - 60, 'un toque breve no cruza todo el río');
});
