import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLUMNAS, FILAS, NIVELES, PROVINCIAS, REGIONES, configDe, evaluarRespuesta, explicacionRonda, generarPartida, generarRonda, pistaRonda, porId, problemasMapa, provinciasDe } from '../src/dominio/juegos/mapaLogica.js';

function semilla(s) {
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('el Ecuador tiene 24 provincias, con regiones correctas', () => {
  assert.equal(PROVINCIAS.length, 24);
  const cuenta = (r) => PROVINCIAS.filter((p) => p.region === r).length;
  assert.deepEqual([cuenta('costa'), cuenta('sierra'), cuenta('oriente'), cuenta('insular')], [7, 10, 6, 1]);
  assert.equal(new Set(PROVINCIAS.map((p) => p.id)).size, 24);
  assert.equal(new Set(PROVINCIAS.map((p) => p.nombre)).size, 24);
  assert.ok(PROVINCIAS.every((p) => REGIONES[p.region] && p.capital));
  const dato = (id, capital, region) => { assert.equal(porId(id).capital, capital); assert.equal(porId(id).region, region); };
  dato('pichincha', 'Quito', 'sierra'); dato('guayas', 'Guayaquil', 'costa'); dato('azuay', 'Cuenca', 'sierra'); dato('galapagos', 'Puerto Baquerizo Moreno', 'insular');
  dato('sucumbios', 'Nueva Loja', 'oriente'); dato('orellana', 'Coca', 'oriente'); dato('manabi', 'Portoviejo', 'costa'); dato('eloro', 'Machala', 'costa'); dato('loja', 'Loja', 'sierra');
});

test('el mapa: cada provincia en su propia casilla, dentro de la cuadrícula, y vecinas cerca', () => {
  const pos = PROVINCIAS.map((p) => `${p.col},${p.fila}`);
  assert.equal(new Set(pos).size, 24, 'dos provincias en la misma casilla');
  assert.ok(PROVINCIAS.every((p) => p.col >= 0 && p.col < COLUMNAS && p.fila >= 0 && p.fila < FILAS));
  const dist = (a, b) => Math.abs(porId(a).col - porId(b).col) + Math.abs(porId(a).fila - porId(b).fila);
  // limítrofes reales deben quedar pegadas en el mapa
  for (const [a, b] of [['pichincha', 'imbabura'], ['pichincha', 'cotopaxi'], ['guayas', 'eloro'], ['azuay', 'canar'], ['azuay', 'loja'], ['tungurahua', 'chimborazo'], ['carchi', 'imbabura'], ['napo', 'pichincha'], ['losrios', 'guayas'], ['bolivar', 'chimborazo']]) assert.ok(dist(a, b) <= 2, `${a}-${b}`);
  assert.equal(dist('pichincha', 'imbabura'), 1);
});

test('niveles: cantidad de provincias', () => {
  assert.equal(provinciasDe('facil').length, 10);
  assert.equal(provinciasDe('medio').length, 18);
  assert.equal(provinciasDe('dificil').length, 24);
  assert.ok(provinciasDe('facil').every((p) => provinciasDe('medio').includes(p)));
  assert.deepEqual(configDe({}), { modo: 'mixto', nivel: 'facil', rondas: 8 });
  assert.deepEqual(problemasMapa({}), []);
  assert.ok(problemasMapa({ rondas: 99 })[0].includes('entre 3 y 15'));
});

test('ubicar, región y capital: la respuesta correcta es verdad', () => {
  for (let s = 1; s <= 300; s++) for (const nivel of Object.keys(NIVELES)) {
    const permitidas = provinciasDe(nivel).map((p) => p.id);
    const u = generarRonda('ubicar', configDe({ nivel }), semilla(s));
    assert.ok(permitidas.includes(u.prov));
    assert.equal(evaluarRespuesta(u, u.prov), true);
    assert.equal(evaluarRespuesta(u, permitidas.find((x) => x !== u.prov)), false);
    const g = generarRonda('region', configDe({ nivel }), semilla(s));
    assert.equal(g.opciones[g.correcta], porId(g.prov).region);
    assert.equal(g.opciones.length, 4);
    const c = generarRonda('capital', configDe({ nivel }), semilla(s));
    assert.equal(c.opciones[c.correcta], porId(c.prov).capital);
    assert.equal(new Set(c.opciones).size, c.opciones.length);
    assert.ok(c.opciones.length >= 3);
    assert.ok(explicacionRonda(c).includes(porId(c.prov).capital));
  }
  assert.match(pistaRonda({ tipo: 'ubicar', prov: 'loja' }, 'guayas'), /Esa es Guayas \(Costa\)\. Loja está en la Sierra\./);
});

test('partida alterna los tres modos', () => {
  const p = generarPartida(configDe({ rondas: 6 }), semilla(2));
  assert.deepEqual(p.slice(0, 3).map((r) => r.tipo), ['ubicar', 'region', 'capital']);
});

test('cada provincia tiene su silueta en el mapa', async () => {
  const { GEOMETRIA } = await import('../src/dominio/juegos/mapaGeometria.js');
  for (const p of PROVINCIAS) {
    assert.ok(GEOMETRIA[p.id]?.d.startsWith('M'), `falta la silueta de ${p.id}`);
    assert.ok(Number.isFinite(GEOMETRIA[p.id].cx) && Number.isFinite(GEOMETRIA[p.id].cy));
  }
});
