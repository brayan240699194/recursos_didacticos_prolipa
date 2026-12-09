// Reglas puras de las cuentas Prolipa y adaptador de la API (con fetch simulado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  actividadDesdeBanco, datosCuenta, elegirProgreso, marcarActualizado, materiaConBanco, perfilDeCuenta,
  gradoAlEntrar, gradoEditable, perfilDesdeCuenta, preguntasValidas, progresoDesdeRemoto,
} from '../src/dominio/cuentas/cuentas.js';
import * as api from '../src/adaptadores/api/servidorApi.js';

const USUARIO = { id: 7, usuario: 'est.g4', nombres: 'Ana María', apellidos: 'Paz', rol: 'estudiante', grado: 'g4', avatar: '#0ea5e9', emoji: '🦊' };

test('perfilDesdeCuenta usa el primer nombre, el grado válido y guarda solo datos de la cuenta', () => {
  const p = perfilDesdeCuenta(USUARIO, { gradosValidos: ['g1', 'g4'], id: 'pX', ahora: new Date('2026-01-02T00:00:00Z') });
  assert.deepEqual(p, {
    id: 'pX', nombre: 'Ana', avatar: '#0ea5e9', grado: 'g4', emoji: '🦊', creado: '2026-01-02T00:00:00.000Z',
    cuenta: { id: 7, usuario: 'est.g4', rol: 'estudiante' },
  });
  assert.equal('token' in p.cuenta, false);
});

test('el grado de un estudiante con cuenta lo asigna su curso', () => {
  const estudiante = { grado: 'g4', cuenta: { id: 7, usuario: 'est.g4', rol: 'estudiante' } };
  assert.equal(gradoEditable(estudiante), false);
  assert.equal(gradoEditable({ grado: 'g4', cuenta: { id: 1, usuario: 'docente', rol: 'docente' } }), true);
  assert.equal(gradoEditable({ grado: 'g4' }), true);
  // Al volver a entrar se toma el grado del curso (cambia cada año); si no viene uno válido, se conserva.
  assert.equal(gradoAlEntrar(estudiante, { grado: 'g5' }, ['g4', 'g5']), 'g5');
  assert.equal(gradoAlEntrar(estudiante, { grado: null }, ['g4', 'g5']), 'g4');
  assert.equal(gradoAlEntrar(estudiante, { grado: 'g99' }, ['g4', 'g5']), 'g4');
});

test('perfilDesdeCuenta deja el grado en null si no existe y usa el color por defecto', () => {
  const p = perfilDesdeCuenta({ ...USUARIO, grado: null, avatar: 'zorro', emoji: '', nombres: '' }, { gradosValidos: ['g1'], id: 'p1', colorDefecto: '#111111' });
  assert.equal(p.grado, null);
  assert.equal(p.avatar, '#111111');
  assert.equal(p.nombre, 'est.g4');
  assert.equal('emoji' in p, false);
  assert.equal(perfilDesdeCuenta({ ...USUARIO, grado: 'g99' }, { gradosValidos: ['g4'] }).grado, null);
});

test('perfilDeCuenta encuentra el perfil enlazado (id como texto o número)', () => {
  const perfiles = [{ id: 'a' }, { id: 'b', cuenta: datosCuenta({ ...USUARIO, id: '7' }) }];
  assert.equal(perfilDeCuenta(perfiles, USUARIO).id, 'b');
  assert.equal(perfilDeCuenta(perfiles, { id: 8 }), null);
});

test('elegirProgreso: gana el más reciente; un perfil nuevo adopta el de la nube', () => {
  const viejo = '2026-01-01T00:00:00.000Z';
  const nuevo = '2026-02-01T00:00:00.000Z';
  assert.equal(elegirProgreso({ xp: 0 }, { datos: { xp: 50 }, actualizado: viejo }), 'remoto');
  assert.equal(elegirProgreso({ actualizado: viejo }, { datos: { xp: 50 }, actualizado: nuevo }), 'remoto');
  assert.equal(elegirProgreso({ actualizado: nuevo }, { datos: { xp: 50 }, actualizado: viejo }), 'local');
  assert.equal(elegirProgreso({ actualizado: nuevo }, { datos: { xp: 50 }, actualizado: nuevo }), 'igual');
  assert.equal(elegirProgreso({ actualizado: nuevo }, { datos: null, actualizado: null }), 'local');
  assert.equal(elegirProgreso({ xp: 0 }, { datos: null, actualizado: null }), 'igual');
});

test('progresoDesdeRemoto completa campos y marcarActualizado pone la fecha', () => {
  const p = progresoDesdeRemoto({ xp: 0, monedas: 20, ajustes: {} }, { datos: { xp: 9 }, actualizado: '2026-03-01T00:00:00.000Z' });
  assert.deepEqual(p, { xp: 9, monedas: 20, ajustes: {}, actualizado: '2026-03-01T00:00:00.000Z' });
  assert.equal(marcarActualizado({ xp: 1 }, new Date('2026-04-01T00:00:00Z')).actualizado, '2026-04-01T00:00:00.000Z');
  assert.equal(marcarActualizado(null), null);
});

test('actividadDesdeBanco arma una «opcion-multiple» y descarta preguntas mal formadas', () => {
  const a = actividadDesdeBanco(
    [
      { pregunta: ' ¿2 + 2? ', opciones: ['3', '4'], correcta: 1, explicacion: 'Suma.', tema: 'Sumas', libro: 'Mate 4' },
      { pregunta: '', opciones: ['a', 'b'], correcta: 0 },
      { pregunta: 'x', opciones: ['a'], correcta: 0 },
      { pregunta: 'x', opciones: ['a', 'b'], correcta: 2 },
      { pregunta: 'x', opciones: ['a', ''], correcta: 0 },
      { pregunta: '¿Color del cielo?', opciones: ['Azul', 'Verde', 'Rojo'], correcta: 0 },
    ],
    'Matemática',
  );
  assert.equal(a.tipo, 'opcion-multiple');
  assert.match(a.instruccion, /Matemática/);
  assert.deepEqual(a.preguntas, [
    { pregunta: '¿2 + 2?', opciones: ['3', '4'], correcta: 1, explicacion: 'Suma.' },
    { pregunta: '¿Color del cielo?', opciones: ['Azul', 'Verde', 'Rojo'], correcta: 0 },
  ]);
  assert.deepEqual(preguntasValidas(null), []);
});

test('materiaConBanco solo es true si la materia tiene preguntas', () => {
  const lista = [{ id: 'matematica', preguntas: 12 }, { id: 'lengua', preguntas: 0 }];
  assert.equal(materiaConBanco(lista, 'matematica'), true);
  assert.equal(materiaConBanco(lista, 'lengua'), false);
  assert.equal(materiaConBanco(null, 'matematica'), false);
});

// ---------- Adaptador con fetch simulado ----------
async function conFetch(respuesta, fn) {
  const original = globalThis.fetch;
  const llamadas = [];
  globalThis.fetch = async (url, opciones) => {
    llamadas.push({ url, opciones });
    if (respuesta instanceof Error) throw respuesta;
    return { ok: respuesta.status < 300, status: respuesta.status, json: async () => respuesta.cuerpo };
  };
  try {
    return await fn(llamadas);
  } finally {
    globalThis.fetch = original;
  }
}

test('servidorApi: iniciar sesión envía JSON y usa el mensaje de error de la API', async () => {
  await conFetch({ status: 200, cuerpo: { token: 't', usuario: USUARIO } }, async (llamadas) => {
    assert.equal((await api.iniciarSesion('est.g4', 'x')).token, 't');
    assert.match(llamadas[0].url, /\/api\/sesion$/);
    assert.equal(llamadas[0].opciones.method, 'POST');
    assert.deepEqual(JSON.parse(llamadas[0].opciones.body), { usuario: 'est.g4', clave: 'x' });
  });
  await conFetch({ status: 401, cuerpo: { error: 'Usuario o contraseña incorrectos.' } }, async () => {
    await assert.rejects(api.iniciarSesion('a', 'b'), (e) => e.message === 'Usuario o contraseña incorrectos.' && e.estado === 401);
  });
});

test('servidorApi: sin red lanza «No hay conexión con el servidor.»', async () => {
  await conFetch(new TypeError('Failed to fetch'), async () => {
    await assert.rejects(api.salud(), (e) => e.message === 'No hay conexión con el servidor.' && e.estado === 0);
  });
});

test('servidorApi: guardarProgreso con 409 devuelve el conflicto y manda el token', async () => {
  const cuerpo = { datos: { xp: 99 }, actualizado: '2026-05-01T00:00:00.000Z' };
  await conFetch({ status: 409, cuerpo }, async (llamadas) => {
    assert.deepEqual(await api.guardarProgreso('tok', { xp: 1 }, '2026-01-01T00:00:00.000Z'), { conflicto: true, ...cuerpo });
    assert.equal(llamadas[0].opciones.headers.Authorization, 'Bearer tok');
    assert.equal(llamadas[0].opciones.method, 'PUT');
  });
  await conFetch({ status: 200, cuerpo: { guardado: true, actualizado: 'x' } }, async () => {
    assert.deepEqual(await api.guardarProgreso('tok', {}, 'x'), { guardado: true, actualizado: 'x' });
  });
});

test('servidorApi: banco y materias arman la consulta', async () => {
  await conFetch({ status: 200, cuerpo: { preguntas: [{ pregunta: 'a' }], total: 1 } }, async (llamadas) => {
    assert.equal((await api.preguntasBanco({ grado: 'g4', materia: 'matematica', cantidad: 10 })).total, 1);
    assert.match(llamadas[0].url, /\/api\/banco\?grado=g4&materia=matematica&cantidad=10$/);
  });
  await conFetch({ status: 200, cuerpo: { materias: [{ id: 'm', nombre: 'M', preguntas: 3 }] } }, async (llamadas) => {
    assert.equal((await api.materiasBanco('g4')).materias.length, 1);
    assert.match(llamadas[0].url, /\/api\/banco-materias\?grado=g4$/);
  });
});
