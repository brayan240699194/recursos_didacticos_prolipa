// Voz natural: reglas puras (dominio/voz/vozNatural.js) y ruta /api/voz con base y Azure falsos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  claveVoz, esHuellaVoz, inicioDeMes, limpiarTextoVoz, marcasDePalabras, MAX_CARACTERES_VOZ, palabraEnFraccion,
  partesDeClave, ssmlDeClave, vozNaturalPara,
} from '../src/dominio/voz/vozNatural.js';

process.env.SESION_SECRETO = 'secreto-de-prueba-0123456789';
const { crearToken } = await import('../servidor/token.js');
const { crearApi, MENSAJES } = await import('../servidor/rutas.js');
const { configVoz, huellaDe, sintetizarAzure, LIMITE_MES_POR_DEFECTO } = await import('../servidor/voz.js');
const { atenderNode } = await import('../servidor/nodo.js');

test('voz: idioma, limpieza y clave', () => {
  assert.equal(vozNaturalPara('es-EC'), 'es-EC-AndreaNeural');
  assert.equal(vozNaturalPara('es'), 'es-EC-AndreaNeural');
  assert.equal(vozNaturalPara('en-US'), 'en-US-JennyNeural');
  assert.equal(vozNaturalPara('fr-FR'), null);
  assert.equal(limpiarTextoVoz('  ¡Muy   bien! 🎉🦊 '), '¡Muy bien!');
  assert.equal(claveVoz('  Hola   niños ', 'es-EC'), 'es-EC-AndreaNeural|normal|Hola niños');
  assert.equal(claveVoz('Hola', 'es-EC', 'aguda'), 'es-EC-AndreaNeural|aguda|Hola');
  assert.equal(claveVoz('Hola', 'es-EC', 'rara'), 'es-EC-AndreaNeural|normal|Hola', 'tono desconocido → normal');
  assert.equal(claveVoz('🎉', 'es-EC'), null);
  assert.equal(claveVoz('...', 'es-EC'), null, 'sin letras');
  assert.equal(claveVoz('Bonjour', 'fr-FR'), null);
  assert.equal(claveVoz('a'.repeat(MAX_CARACTERES_VOZ + 1)), null);
  assert.deepEqual(partesDeClave('v|normal|a | b'), { voz: 'v', tono: 'normal', texto: 'a | b' });
});

test('voz: SSML escapado y con tono', () => {
  const s = ssmlDeClave(claveVoz('5 < 7 & "sí"', 'es-EC', 'grave'));
  assert.match(s, /xml:lang="es-EC"/);
  assert.match(s, /<voice name="es-EC-AndreaNeural">/);
  assert.match(s, /<prosody pitch="-18%">5 &lt; 7 &amp; &quot;sí&quot;<\/prosody>/);
  assert.doesNotMatch(ssmlDeClave(claveVoz('Hola')), /prosody/);
});

test('voz: marcas de palabras para resaltar mientras suena', () => {
  const texto = 'Había una vez, un gato.';
  const m = marcasDePalabras(texto);
  assert.deepEqual(m.map((x) => x.inicio), [0, 6, 10, 15, 18]);
  assert.equal(m[0].desde, 0);
  assert.ok(m.every((x, i) => i === 0 || x.desde > m[i - 1].desde));
  assert.equal(palabraEnFraccion(m, 0), 0);
  assert.equal(palabraEnFraccion(m, 0.999), 18);
  assert.equal(palabraEnFraccion([], 0.5), -1);
  assert.deepEqual(marcasDePalabras('   '), []);
  assert.equal(inicioDeMes(Date.UTC(2026, 11, 14, 15)).toISOString(), '2026-12-01T00:00:00.000Z');
});

test('voz: configuración y llamada a Azure', async () => {
  assert.equal(configVoz({}), null);
  assert.equal(configVoz({ AZURE_VOZ_CLAVE: 'k', AZURE_VOZ_REGION: 'east us' }), null, 'región inválida');
  assert.deepEqual(configVoz({ AZURE_VOZ_CLAVE: ' k ', AZURE_VOZ_REGION: 'eastus' }), { clave: 'k', region: 'eastus', limiteMes: LIMITE_MES_POR_DEFECTO });
  assert.equal(configVoz({ AZURE_VOZ_CLAVE: 'k', AZURE_VOZ_REGION: 'eastus', VOZ_LIMITE_MES: '1000' }).limiteMes, 1000);
  let pedido;
  const audio = await sintetizarAzure({ clave: 'k', region: 'eastus' }, claveVoz('Hola'), async (url, op) => {
    pedido = { url, op };
    return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  });
  assert.deepEqual([...audio], [1, 2, 3]);
  assert.equal(pedido.url, 'https://eastus.tts.speech.microsoft.com/cognitiveservices/v1');
  assert.equal(pedido.op.headers['Ocp-Apim-Subscription-Key'], 'k');
  assert.match(pedido.op.body, /Hola/);
  await assert.rejects(sintetizarAzure({ clave: 'k', region: 'eastus' }, claveVoz('Hola'), async () => new Response('x', { status: 401 })), /401/);
});

/** Base falsa con la tabla voz_audios. */
function baseVoz() {
  const filas = new Map();
  const consultas = [];
  const bd = {
    consultar: async (sql, p = []) => {
      consultas.push(sql);
      if (/^SELECT audio FROM voz_audios/.test(sql)) return filas.has(p[0]) ? [{ audio: filas.get(p[0]).audio }] : [];
      if (/^SELECT COALESCE\(SUM\(caracteres\)/.test(sql)) return [{ total: [...filas.values()].reduce((t, f) => t + f.caracteres, 0) }];
      if (/^INSERT IGNORE INTO voz_audios/.test(sql)) {
        if (!filas.has(p[0])) filas.set(p[0], { voz: p[1], caracteres: p[2], audio: p[3] });
        return { affectedRows: 1 };
      }
      throw new Error(`consulta inesperada: ${sql}`);
    },
  };
  return { bd, filas, consultas };
}

test('rutas: /voz genera una sola vez, guarda y sirve el audio', async () => {
  const { bd, filas } = baseVoz();
  let llamadas = 0;
  const api = crearApi({
    bd,
    configVoz: () => ({ clave: 'k', region: 'eastus', limiteMes: 100 }),
    sintetizar: async (cfg, clave) => (llamadas++, Buffer.from(`mp3:${clave}`)),
  });
  const token = crearToken({ uid: 1, rol: 'estudiante' });
  const auth = { authorization: `Bearer ${token}` };

  assert.equal((await api({ metodo: 'POST', ruta: '/voz', cuerpo: { texto: 'Hola' } })).estado, 401, 'sin sesión no genera');
  const r = await api({ metodo: 'POST', ruta: '/voz', cuerpo: { texto: ' Hola  niños ', lang: 'es-EC' }, cabeceras: auth });
  assert.equal(r.estado, 200);
  assert.ok(Buffer.isBuffer(r.datos));
  assert.equal(r.cabeceras['Content-Type'], 'audio/mpeg');
  const h = huellaDe('es-EC-AndreaNeural|normal|Hola niños');
  assert.equal(r.cabeceras['X-Voz-Huella'], h);
  assert.equal(filas.get(h).caracteres, 10);

  const otra = await api({ metodo: 'POST', ruta: '/voz', cuerpo: { texto: 'Hola niños' }, cabeceras: auth });
  assert.equal(otra.estado, 200);
  assert.equal(llamadas, 1, 'el mismo texto no se vuelve a generar');

  const leer = await api({ metodo: 'GET', ruta: '/voz', consulta: { h } });
  assert.equal(leer.estado, 200);
  assert.equal(leer.datos.toString(), 'mp3:es-EC-AndreaNeural|normal|Hola niños');
  assert.match(leer.cabeceras['Cache-Control'], /immutable/);
  assert.equal((await api({ metodo: 'GET', ruta: '/voz', consulta: { h: 'f'.repeat(64) } })).estado, 404);
  assert.equal((await api({ metodo: 'GET', ruta: '/voz', consulta: { h: '../x' } })).estado, 404);
  assert.equal((await api({ metodo: 'POST', ruta: '/voz', cuerpo: { texto: '🎉' }, cabeceras: auth })).estado, 400);
  assert.equal((await api({ metodo: 'PUT', ruta: '/voz', cabeceras: auth })).estado, 405);

  // Límite del mes: 100 caracteres; ya se usaron 10.
  const largo = await api({ metodo: 'POST', ruta: '/voz', cuerpo: { texto: 'x'.repeat(95) }, cabeceras: auth });
  assert.equal(largo.estado, 503);
  assert.deepEqual(largo.datos, { error: MENSAJES.vozLimite });
});

test('rutas: /voz sin configurar o con Azure caído responde 503 (la app usa la voz del navegador)', async () => {
  const token = crearToken({ uid: 1, rol: 'estudiante' });
  const auth = { authorization: `Bearer ${token}` };
  const sinConfig = crearApi({ bd: baseVoz().bd, configVoz: () => null });
  const r = await sinConfig({ metodo: 'POST', ruta: '/voz', cuerpo: { texto: 'Hola' }, cabeceras: auth });
  assert.equal(r.estado, 503);
  assert.deepEqual(r.datos, { error: MENSAJES.vozSinConfigurar });

  const { bd, filas } = baseVoz();
  const caido = crearApi({ bd, configVoz: () => ({ clave: 'k', region: 'eastus', limiteMes: 1000 }), sintetizar: async () => { throw new Error('caído'); } });
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal((await caido({ metodo: 'POST', ruta: '/voz', cuerpo: { texto: 'Hola' }, cabeceras: auth })).estado, 503);
  } finally {
    console.error = original;
  }
  assert.equal(filas.size, 0, 'no guarda nada si falla');
});

test('nodo: envía las respuestas binarias tal cual', async () => {
  const cabeceras = {};
  let cuerpo;
  const res = {
    headersSent: false, statusCode: 0,
    setHeader: (k, v) => { cabeceras[k] = v; },
    end: (b) => { cuerpo = b; },
  };
  const req = Object.assign(async function* () {}(), { method: 'GET', url: '/api/voz?h=x', headers: {} });
  await atenderNode(req, res, '/voz', async () => ({ estado: 200, datos: Buffer.from([9, 8]), cabeceras: { 'Content-Type': 'audio/mpeg' } }));
  assert.equal(res.statusCode, 200);
  assert.equal(cabeceras['Content-Type'], 'audio/mpeg');
  assert.equal(cabeceras['Content-Length'], 2);
  assert.deepEqual([...cuerpo], [9, 8]);
});
