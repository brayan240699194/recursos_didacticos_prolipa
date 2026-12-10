import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLANTA } from '../src/dominio/juegos/laminas/planta.js';
import { SOLAR } from '../src/dominio/juegos/laminas/solar.js';
import { ESQUELETO } from '../src/dominio/juegos/laminas/esqueleto.js';
import { CELULA } from '../src/dominio/juegos/laminas/celula.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LAMINAS = { PLANTA, SOLAR, ESQUELETO, CELULA };
const CANTIDADES = { PLANTA: [3, 4, 5], SOLAR: [5, 7, 9], ESQUELETO: [5, 7, 10], CELULA: [3, 5, 7] };

for (const [nombre, L] of Object.entries(LAMINAS)) {
  test(`${nombre}: datos completos, dibujo de cada parte y niveles`, () => {
    assert.equal(new Set(L.items.map((i) => i.id)).size, L.items.length);
    assert.equal(new Set(L.items.map((i) => i.dato)).size, L.items.length, 'dos partes con el mismo dato');
    for (const it of L.items) {
      assert.ok(it.nombre && it.dato);
      if (L.grupos) assert.ok(L.grupos[it.grupo], `grupo de ${it.id}`);
      const g = L.dibujo.partes[it.id];
      assert.ok(g?.principal.d.startsWith('M'), `falta el dibujo de ${it.id}`);
      assert.ok(Array.isArray(g.colores) && g.colores.length === 2);
      assert.ok(Number.isFinite(g.cx) && Number.isFinite(g.cy));
    }
    assert.deepEqual(Object.keys(L.NIVELES).map((n) => L.itemsDe(n).length), CANTIDADES[nombre]);
  });

  test(`${nombre}: las partidas generan rondas válidas en todos los modos y niveles`, () => {
    for (const modo of Object.keys(L.MODOS)) for (const nivel of Object.keys(L.NIVELES)) {
      const partida = L.generarPartida({ modo, nivel, rondas: 12 }, semilla(9));
      assert.equal(partida.length, 12);
      for (const ronda of partida) {
        assert.ok(L.itemsDe(nivel).some((i) => i.id === ronda.parte));
        assert.ok(L.explicacionRonda(ronda) && L.pistaRonda(ronda, ronda.parte));
        if (ronda.tipo === 'ubicar') { assert.ok(L.evaluarRespuesta(ronda, ronda.parte)); assert.ok(!L.evaluarRespuesta(ronda, 'nada')); }
        else {
          assert.ok(L.evaluarRespuesta(ronda, ronda.correcta));
          assert.equal(new Set(ronda.opciones).size, ronda.opciones.length);
          const it = L.porId(ronda.parte);
          assert.equal(ronda.opciones[ronda.correcta], ronda.tipo === 'grupo' ? it.grupo : it.dato);
        }
      }
    }
  });

  test(`${nombre}: configuración y validación`, () => {
    assert.equal(L.configDe({ modo: 'xx' }).modo, 'mixto');
    assert.deepEqual(L.problemas({ rondas: 8 }), []);
    assert.ok(L.problemas({ rondas: 99 }).length > 0);
  });
}

test('la concordancia en singular y plural', () => {
  const r = semilla(4);
  for (let i = 0; i < 30; i++) {
    const ronda = CELULA.generarRonda('dato', { nivel: 'dificil' }, r);
    const it = CELULA.porId(ronda.parte);
    assert.ok(ronda.pregunta.includes(it.plural ? 'sirven' : 'sirve'), ronda.pregunta);
  }
  assert.match(SOLAR.generarRonda('ubicar', { nivel: 'facil' }, () => 0).pregunta, /^¿Dónde está El Sol|^¿Dónde está el Sol/);
});
