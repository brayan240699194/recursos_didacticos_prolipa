// Reglas de la arquitectura (puertos y adaptadores) y contratos de los adaptadores.
//   dominio/      reglas puras: solo importa dominio/
//   puertos/      contratos: no importa nada
//   adaptadores/  Firebase, navegador, Gemini: importa dominio/, puertos/ y adaptadores/
//   aplicacion/   casos de uso: único lugar (junto a adaptadores/) que conoce los adaptadores
//   app/, ui/, features/: pantallas y arranque; usan aplicacion/, dominio/ y ui/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { METODOS_CONTENIDO } from '../src/puertos/contenido.js';
import { FUNCIONES_SALAS } from '../src/puertos/salas.js';
import { FUNCION_IA } from '../src/puertos/ia.js';
import { FUNCIONES_CUENTAS } from '../src/puertos/cuentas.js';
import { FUNCIONES_VOZ } from '../src/puertos/voz.js';
import { contenidoFirestore } from '../src/adaptadores/firebase/contenidoFirestore.js';
import { contenidoLocal } from '../src/adaptadores/local/contenidoLocal.js';
import * as salas from '../src/adaptadores/firebase/salas.js';
import * as gemini from '../src/adaptadores/ia/gemini.js';
import * as servidorApi from '../src/adaptadores/api/servidorApi.js';
import * as vozApi from '../src/adaptadores/api/vozApi.js';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const archivos = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.(m?js|jsx)$/.test(n) ? [p] : [];
  });
const capa = (abs) => path.relative(SRC, abs).split(path.sep)[0];
const RE = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g;

/** [{ archivo, capa, destino (capa importada o paquete) }] */
const imports = archivos(SRC).flatMap((f) =>
  [...readFileSync(f, 'utf8').matchAll(RE)].map(([, spec]) => ({
    archivo: path.relative(SRC, f).split(path.sep).join('/'),
    capa: capa(f),
    destino: spec.startsWith('.') ? capa(path.resolve(path.dirname(f), spec)) : `paquete:${spec}`,
  })),
);
const violaciones = (filtro) => imports.filter(filtro).map((i) => `${i.archivo} → ${i.destino}`);

test('dominio/ es puro: no importa otras capas, React, Firebase ni el navegador', () => {
  assert.ok(imports.length > 300, 'el análisis encontró los imports del proyecto');
  assert.ok(imports.some((i) => i.capa === 'features' && i.destino === 'aplicacion'));
  assert.deepEqual(violaciones((i) => i.capa === 'dominio' && i.destino !== 'dominio'), []);
  for (const f of archivos(path.join(SRC, 'dominio'))) {
    const txt = readFileSync(f, 'utf8');
    assert.ok(!/\b(window|document|localStorage|navigator|indexedDB)\.|fetch\(/.test(txt), `${path.relative(SRC, f)} usa APIs del navegador`);
  }
});

test('puertos/ solo describen contratos (no importan nada)', () => {
  assert.deepEqual(violaciones((i) => i.capa === 'puertos'), []);
});

test('adaptadores/ no dependen de casos de uso ni de pantallas', () => {
  const permitidas = new Set(['dominio', 'puertos', 'adaptadores']);
  assert.deepEqual(violaciones((i) => i.capa === 'adaptadores' && !i.destino.startsWith('paquete:') && !permitidas.has(i.destino)), []);
});

test('aplicacion/ no depende de pantallas', () => {
  assert.deepEqual(violaciones((i) => i.capa === 'aplicacion' && ['app', 'ui', 'features'].includes(i.destino)), []);
});

test('las pantallas no usan adaptadores ni Firebase directamente (pasan por aplicacion/)', () => {
  const pantallas = new Set(['app', 'ui', 'features']);
  assert.deepEqual(violaciones((i) => pantallas.has(i.capa) && (i.destino === 'adaptadores' || i.destino.startsWith('paquete:firebase'))), []);
});

test('los adaptadores de contenido cumplen el puerto', () => {
  for (const [nombre, repo] of Object.entries({ contenidoFirestore, contenidoLocal })) {
    assert.equal(typeof repo.remoto, 'boolean', nombre);
    for (const m of METODOS_CONTENIDO) assert.equal(typeof repo[m], 'function', `${nombre}.${m}`);
  }
  assert.equal(contenidoFirestore.remoto, true);
  assert.equal(contenidoLocal.remoto, false);
});

test('el adaptador de salas y el de IA cumplen sus puertos', () => {
  for (const f of FUNCIONES_SALAS) assert.equal(typeof salas[f], 'function', `salas.${f}`);
  assert.equal(typeof gemini[FUNCION_IA], 'function');
});

test('el adaptador de voz natural cumple su puerto', () => {
  for (const f of FUNCIONES_VOZ) assert.equal(typeof vozApi[f], 'function', `vozApi.${f}`);
});

test('el adaptador de cuentas (API propia) cumple su puerto', () => {
  assert.ok(FUNCIONES_CUENTAS.length >= 6);
  for (const f of FUNCIONES_CUENTAS) assert.equal(typeof servidorApi[f], 'function', `servidorApi.${f}`);
});

test('contenidoLocal guarda lo publicado y conserva solo los 2 últimos respaldos', async () => {
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try {
    assert.equal(await contenidoLocal.leerPublicado(), null);
    await contenidoLocal.respaldar(); // sin nada publicado: no hace nada
    assert.deepEqual(await contenidoLocal.listarRespaldos(), []);
    for (const v of [1, 2, 3]) {
      await contenidoLocal.respaldar();
      await contenidoLocal.publicar({ v });
    }
    assert.deepEqual(await contenidoLocal.leerPublicado(), { v: 3 });
    const lista = await contenidoLocal.listarRespaldos();
    assert.equal(lista.length, 2);
    assert.deepEqual(Object.keys(lista[0]).sort(), ['autor', 'fecha', 'id']);
    assert.deepEqual(await contenidoLocal.leerRespaldo(lista[0].id), { v: 2 });
  } finally {
    delete globalThis.localStorage;
  }
});
