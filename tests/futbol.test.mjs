import test from 'node:test';
import assert from 'node:assert/strict';
import { ALCANCE_ARCO, ARCO, YDEFENSAS, arcoDestacado, cajaPortero, mapasFutbol, porteroDe, salidaDelBalon, tableroFutbol, xPortero, zonasArcos } from '../src/dominio/juegos/futbolLogica.js';
import { GROSOR_POSTE, postesDeArcos } from '../src/dominio/juegos/fisica.js';

const TAMANOS = [
  [390, 640], // celular vertical
  [360, 520],
  [740, 250], // celular horizontal
  [1000, 540], // PC
  [1366, 520], // PC ancho
  [900, 900],
];

test('el tablero se adapta a la forma de la escena', () => {
  const v = tableroFutbol(390, 640);
  assert.equal(v.ancho, 360);
  assert.ok(v.alto > v.ancho, 'en vertical es más alto que ancho');
  const h = tableroFutbol(1000, 540);
  assert.ok(h.ancho > h.alto, 'en horizontal es más ancho que alto');
  const ancha = tableroFutbol(1366, 520);
  assert.ok(Math.abs(ancha.ancho / ancha.alto - 1366 / 520) < 0.01, 'sin bandas vacías a los lados');
  const sinMedida = tableroFutbol(0, 0);
  assert.ok(sinMedida.ancho > 0 && sinMedida.alto > 0);
});

test('los arcos caben, no se tocan y quedan centrados', () => {
  for (const [cw, ch] of TAMANOS) {
    const tab = tableroFutbol(cw, ch);
    for (const n of [2, 3, 4]) {
      const zonas = zonasArcos(n, tab);
      assert.equal(zonas.length, n);
      assert.ok(zonas[0].x >= 0 && zonas[n - 1].x + zonas[n - 1].w <= tab.ancho);
      for (let i = 1; i < n; i++) assert.ok(zonas[i].x >= zonas[i - 1].x + zonas[i - 1].w);
      const izq = zonas[0].x;
      const der = tab.ancho - (zonas[n - 1].x + zonas[n - 1].w);
      assert.ok(Math.abs(izq - der) < 0.01);
    }
  }
});

test('el portero patrulla entre los postes sin salirse', () => {
  const tab = tableroFutbol(390, 640);
  for (const n of [2, 3, 4]) {
    zonasArcos(n, tab).forEach((z, k) => {
      const p = porteroDe(z, k);
      for (let t = 0; t < 12; t += 0.05) {
        const c = cajaPortero(p, t);
        assert.ok(c.x >= z.x + GROSOR_POSTE - 0.01, 'no pisa el poste izquierdo');
        assert.ok(c.x + c.w <= z.x + z.w - GROSOR_POSTE + 0.01, 'no pisa el poste derecho');
        assert.equal(c.y, p.y);
      }
      const xs = Array.from({ length: 80 }, (_, i) => xPortero(p, i * 0.1));
      assert.ok(Math.max(...xs) - Math.min(...xs) > p.amp, 'recorre el arco');
    });
  }
});

test('el portero deja pasar el balón durante buena parte del recorrido (no cierra el arco)', () => {
  for (const [cw, ch] of TAMANOS) {
    const tab = tableroFutbol(cw, ch);
    for (const n of [2, 3, 4]) {
      zonasArcos(n, tab).forEach((z, k) => {
        const p = porteroDe(z, k);
        const libreMin = z.x + GROSOR_POSTE + tab.radio;
        const libreMax = z.x + z.w - GROSOR_POSTE - tab.radio;
        let abiertos = 0;
        const pasos = 400;
        for (let i = 0; i < pasos; i++) {
          const c = cajaPortero(p, (i / pasos) * p.periodo);
          const izq = c.x - tab.radio - libreMin;
          const der = libreMax - (c.x + c.w + tab.radio);
          if (izq >= 0 || der >= 0) abiertos++;
        }
        assert.ok(abiertos / pasos >= 0.3, `${cw}×${ch}, arco ${k} de ${n}: abierto el ${Math.round((100 * abiertos) / pasos)} % del tiempo`);
      });
    }
  }
});

// Rejilla de pasos: ¿se puede ir de la salida a cada arco sin que el balón choque con defensas ni postes?
function alcanzables(tab, paredes, zonas, paso = 6) {
  const solidos = [...paredes, ...postesDeArcos(zonas)];
  const r = tab.radio;
  const libre = (x, y) => {
    if (x < r || x > tab.ancho - r || y < r || y > tab.alto - r) return false;
    return solidos.every((s) => {
      const cx = Math.max(s.x, Math.min(x, s.x + s.w));
      const cy = Math.max(s.y, Math.min(y, s.y + s.h));
      return Math.hypot(x - cx, y - cy) >= r;
    });
  };
  const sal = salidaDelBalon(tab);
  const cols = Math.ceil(tab.ancho / paso);
  const filas = Math.ceil(tab.alto / paso);
  const vistos = new Set();
  const cola = [[Math.round(sal.x / paso), Math.round(sal.y / paso)]];
  vistos.add(cola[0].join(','));
  while (cola.length) {
    const [i, j] = cola.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a > cols || b > filas) continue;
      const k = `${a},${b}`;
      if (vistos.has(k) || !libre(a * paso, b * paso)) continue;
      vistos.add(k);
      cola.push([a, b]);
    }
  }
  return zonas.map((z) => {
    const y = z.y + z.h - 10;
    for (let x = z.x + GROSOR_POSTE + r; x <= z.x + z.w - GROSOR_POSTE - r; x += paso) {
      if (vistos.has(`${Math.round(x / paso)},${Math.round(y / paso)}`)) return true;
    }
    return false;
  });
}

test('cada mapa deja llegar a todos los arcos, en cualquier tamaño de pantalla', () => {
  for (const [cw, ch] of TAMANOS) {
    const tab = tableroFutbol(cw, ch);
    mapasFutbol(tab).forEach((mapa, m) => {
      for (const n of [2, 3, 4]) {
        const ok = alcanzables(tab, mapa, zonasArcos(n, tab));
        assert.ok(ok.every(Boolean), `mapa ${m}, ${n} arcos, ${cw}×${ch}: ${ok.join(',')}`);
      }
    });
  }
});

test('las defensas empiezan debajo de los porteros y dentro del tablero', () => {
  for (const [cw, ch] of TAMANOS) {
    const tab = tableroFutbol(cw, ch);
    for (const mapa of mapasFutbol(tab)) {
      for (const p of mapa) {
        assert.ok(p.y >= YDEFENSAS - 0.01 && p.y + p.h <= tab.alto - 40, `dentro de la zona jugable ${cw}×${ch}`);
        assert.ok(p.x >= 0 && p.x + p.w <= tab.ancho + 0.01);
      }
    }
  }
  assert.ok(YDEFENSAS > ARCO.y + ARCO.alto);
});

test('se destaca el arco hacia el que se acerca el balón, y ninguno si está lejos', () => {
  for (const [cw, ch] of TAMANOS) {
    const tab = tableroFutbol(cw, ch);
    const zonas = zonasArcos(3, tab);
    const linea = zonas[0].y + zonas[0].h;
    zonas.forEach((z, n) => {
      assert.equal(arcoDestacado({ x: z.x + z.w / 2, y: linea + 20 }, zonas, tab.radio), n, 'frente al arco');
      assert.equal(arcoDestacado({ x: z.x + z.w / 2, y: linea + ALCANCE_ARCO + 40 }, zonas, tab.radio), -1, 'lejos del arco');
    });
    assert.equal(arcoDestacado({ x: 2, y: linea + 20 }, [], tab.radio), -1);
  }
});
