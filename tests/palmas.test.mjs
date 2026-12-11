import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compararPatron, configPalmas, crearDetectorGolpes, frecuenciaDe, palabraPalmas, patronRitmo, problemasPalmas } from '../src/dominio/juegos/palmasLogica.js';

/** Generador repetible. */
function semilla(s = 7) {
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Pasa al detector una señal (función del tiempo en ms) cada 16 ms y devuelve los instantes con golpe. */
function golpesDe(det, senal, desde, hasta) {
  const out = [];
  for (let t = desde; t < hasta; t += 16) {
    const [rms, periodo, frecuencia] = [].concat(senal(t));
    const r = det.leer(rms, t, periodo, frecuencia);
    if (r.golpe) out.push(r.en);
  }
  return out;
}

const calibrado = (ambiente = 0.01) => {
  const det = crearDetectorGolpes();
  golpesDe(det, () => ambiente, 0, 600);
  return det;
};

test('palmas: palabras del docente con emoji o con guiones', () => {
  assert.deepEqual(palabraPalmas('🦋 mariposa'), { palabra: 'mariposa', silabas: ['ma', 'ri', 'po', 'sa'], emoji: '🦋' });
  assert.deepEqual(palabraPalmas('ca-sa').silabas, ['ca', 'sa']);
  assert.equal(palabraPalmas('ca-sa').emoji, '🏠'); // del banco
  assert.equal(palabraPalmas('dos palabras'), null);
  assert.equal(palabraPalmas(''), null);
  assert.deepEqual(problemasPalmas({ palabras: ['🦋 mariposa', ''] }), []);
  assert.equal(problemasPalmas({ palabras: ['123'] }).length, 1);
  assert.equal(problemasPalmas({ rondas: 40 }).length, 1);
});

test('palmas: rondas de sílabas (propias o del banco) y de ritmo', () => {
  const s = configPalmas({ modo: 'silabas', rondas: 4, palabras: ['ma-ri-po-sa', 'sol'] }, semilla());
  assert.equal(s.rondas.length, 4);
  for (const r of s.rondas) {
    assert.ok(['mariposa', 'sol'].includes(r.palabra));
    assert.equal(r.tiempos.length, r.silabas.length);
  }
  const banco = configPalmas({}, semilla());
  assert.equal(banco.modo, 'silabas');
  assert.equal(banco.rondas.length, 8);
  const ritmo = configPalmas({ modo: 'ritmo', nivel: 'medio', rondas: 6 }, semilla());
  assert.equal(ritmo.rondas.length, 6);
  for (let k = 1; k < 6; k++) assert.notEqual(ritmo.rondas[k].tiempos.join(), ritmo.rondas[k - 1].tiempos.join());
});

test('palmas: patrones de ritmo según el nivel', () => {
  const r = semilla(3);
  for (const [nivel, min, max] of [['facil', 3, 4], ['medio', 4, 5], ['dificil', 5, 6]]) {
    for (let k = 0; k < 30; k++) {
      const p = patronRitmo(nivel, r);
      assert.ok(p.length >= min && p.length <= max, `${nivel}: ${p}`);
      assert.equal(p[0], 0);
      const iv = p.slice(1).map((t, j) => t - p[j]);
      assert.ok(iv.every((d) => d === 0.5 || d === 1));
      if (nivel !== 'facil') assert.ok(iv.includes(0.5) && iv.includes(1), 'mezcla largos y cortos');
    }
  }
});

test('palmas: comparar la cantidad y el ritmo (a cualquier tempo)', () => {
  const objetivo = [0, 1, 1.5, 2.5];
  assert.equal(compararPatron(objetivo, [0, 500, 750]).motivo, 'pocos');
  assert.equal(compararPatron(objetivo, [0, 1, 2, 3, 4]).motivo, 'muchos');
  // Sílabas: solo cuenta la cantidad.
  assert.equal(compararPatron(objetivo, [0, 100, 900, 1000]).ok, true);
  // Ritmo: mismo patrón más lento o más rápido.
  assert.equal(compararPatron(objetivo, [0, 800, 1200, 2000], { ritmo: true }).ok, true);
  assert.equal(compararPatron(objetivo, [0, 500, 750, 1250], { ritmo: true }).ok, true);
  assert.equal(compararPatron(objetivo, [0, 540, 760, 1300], { ritmo: true }).ok, true); // pequeñas imprecisiones
  // Ritmo parejo (sin el golpe rápido) no vale.
  const parejo = compararPatron(objetivo, [0, 600, 1200, 1800], { ritmo: true });
  assert.equal(parejo.ok, false);
  assert.equal(parejo.motivo, 'ritmo');
});

test('detector: cada palma es un golpe; el ambiente no cuenta', () => {
  const det = calibrado();
  // Silencio con ruido leve: nada.
  assert.deepEqual(golpesDe(det, (t) => 0.01 + 0.004 * Math.sin(t), 600, 1500), []);
  // Cuatro palmas cortas (30 ms fuertes) separadas 400 ms.
  const palmas = [1600, 2000, 2400, 2800];
  const senal = (t) => (palmas.some((p) => t >= p && t < p + 32) ? 0.3 : 0.01);
  const g = golpesDe(det, senal, 1500, 3300);
  assert.equal(g.length, 4);
  g.forEach((t, k) => assert.ok(Math.abs(t - palmas[k]) <= 16));
});

test('detector: la voz o un ruido largo no suman muchos golpes', () => {
  const det = calibrado();
  // Una vocal sostenida 1,5 s (con un leve vaivén): como mucho su arranque.
  const voz = golpesDe(det, (t) => (t >= 1000 && t < 2500 ? 0.15 + 0.03 * Math.sin(t / 40) : 0.01), 600, 3000);
  assert.ok(voz.length <= 1, `voz: ${voz.length}`);
  // Ruido del aula que sube despacio: nada.
  const det2 = calibrado();
  const ruido = golpesDe(det2, (t) => 0.01 + Math.min(0.15, (t - 600) / 20000), 600, 4000);
  assert.equal(ruido.length, 0);
});

test('detector: hablar o gritar no cuenta; golpear la mesa sí', () => {
  const det = calibrado();
  // Sílabas habladas cortas («ta-ta-ta», 120 ms cada una) con tono de voz: nada.
  const silabas = [1000, 1400, 1800];
  const voz = (t) => (silabas.some((p) => t >= p && t < p + 120) ? [0.25, 0.85] : [0.01, 0]);
  assert.deepEqual(golpesDe(det, voz, 600, 2400), []);
  // Un grito o una frase larga sin tono claro (ruido sostenido 400 ms): nada.
  const grito = (t) => (t >= 2600 && t < 3000 ? 0.3 : 0.01);
  assert.deepEqual(golpesDe(det, grito, 2400, 3300), []);
  // Palma: sube y se apaga en ~60 ms, con timbre agudo (≈ 2,5 kHz): cuenta.
  const palma = (t) => (t >= 3400 && t < 3460 ? [0.2 * Math.exp(-(t - 3400) / 30) + 0.01, 0, 2500] : [0.01, 0, 0]);
  assert.equal(golpesDe(det, palma, 3300, 3800).length, 1);
  // Golpe en la mesa o «¡pa!» dicho en voz alta: igual de corto pero grave (≈ 400 Hz): no cuenta.
  const grave = (t) => (t >= 4000 && t < 4060 ? [0.2 * Math.exp(-(t - 4000) / 30) + 0.01, 0, 400] : [0.01, 0, 0]);
  assert.deepEqual(golpesDe(det, grave, 3900, 4400), []);
});

test('frecuenciaDe: distingue un sonido agudo de uno grave', () => {
  const fs = 48000;
  const tono = (f) => Float32Array.from({ length: 1024 }, (_, i) => Math.sin((2 * Math.PI * f * i) / fs));
  assert.ok(Math.abs(frecuenciaDe(tono(300), fs) - 300) < 20);
  assert.ok(Math.abs(frecuenciaDe(tono(2500), fs) - 2500) < 50);
  const ruido = Float32Array.from({ length: 1024 }, () => Math.random() * 2 - 1);
  assert.ok(frecuenciaDe(ruido, fs) > 4000, 'un chasquido (ruido ancho) es agudo');
});

test('detector: dos golpes casi juntos (eco) cuentan como uno', () => {
  const det = calibrado();
  const senal = (t) => ((t >= 1000 && t < 1032) || (t >= 1080 && t < 1110) ? 0.3 : 0.01);
  assert.equal(golpesDe(det, senal, 600, 1500).length, 1);
});
