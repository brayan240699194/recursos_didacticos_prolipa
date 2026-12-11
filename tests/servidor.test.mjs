// Pruebas de la API (servidor/) sin base de datos: reglas puras y rutas con una base falsa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import bcrypt from 'bcryptjs';

process.env.SESION_SECRETO = 'secreto-de-prueba-0123456789';

const { crearToken, verificarToken, tokenDeCabecera, VIGENCIA_SEGUNDOS } = await import('../servidor/token.js');
const { preguntaDeFilas, leerCantidad, valorVerdadero, limpiarTexto, gradoValido, materiaConFormato, mezclar } =
  await import('../servidor/banco.js');
const { crearApi, validarProgreso, validarMateriasCurso, MENSAJES, MAX_PROGRESO_BYTES, MAX_MATERIAS_CURSO } = await import('../servidor/rutas.js');
const { REGLAS, bloqueoRestante, clavesDeIntento, ipDe, mensajeBloqueo, trasFallo } = await import('../servidor/limite.js');
const { leerCuerpo, atenderNode } = await import('../servidor/nodo.js');

// Generador repetible (LCG) para las pruebas.
const semilla = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('token: firma, vigencia de 30 días y rechazo de alteraciones', () => {
  const ahora = Date.UTC(2026, 0, 1);
  const t = crearToken({ uid: 7, rol: 'estudiante' }, { ahora });
  assert.deepEqual(verificarToken(t, { ahora }), { uid: 7, rol: 'estudiante', exp: ahora / 1000 + VIGENCIA_SEGUNDOS });
  assert.equal(verificarToken(t, { ahora: ahora + VIGENCIA_SEGUNDOS * 1000 }), null, 'vencido');
  const [cuerpo, firma] = t.split('.');
  const falso = Buffer.from(JSON.stringify({ uid: 1, rol: 'admin', exp: 9e9 })).toString('base64url');
  assert.equal(verificarToken(`${falso}.${firma}`, { ahora }), null, 'payload cambiado');
  assert.equal(verificarToken(`${cuerpo}.x${firma.slice(1)}`, { ahora }), null);
  assert.equal(verificarToken(t, { ahora, clave: 'otro-secreto-0123456789' }), null);
  assert.equal(verificarToken('basura', { ahora }), null);
  assert.equal(verificarToken(undefined), null);
  assert.equal(tokenDeCabecera('Bearer abc.def'), 'abc.def');
  assert.equal(tokenDeCabecera('Basic abc'), null);
  assert.throws(() => crearToken({ uid: 1 }, { clave: 'corto' }), /SESION_SECRETO/);
});

test('banco: parámetros', () => {
  assert.equal(leerCantidad(undefined), 10);
  assert.equal(leerCantidad(''), 10);
  assert.equal(leerCantidad('50'), 30);
  assert.equal(leerCantidad('0'), 1);
  assert.equal(leerCantidad('7.9'), 7);
  assert.equal(leerCantidad('abc'), null);
  assert.ok(gradoValido('g4') && gradoValido('bgu3'));
  assert.ok(!gradoValido('g11') && !gradoValido(undefined));
  assert.ok(materiaConFormato('matematica'));
  assert.ok(!materiaConFormato("x' OR 1=1") && !materiaConFormato(''));
});

test('banco: limpiarTexto y valorVerdadero', () => {
  assert.equal(limpiarTexto('<p>Hola&nbsp; <b>mundo</b></p>'), 'Hola mundo');
  assert.equal(limpiarTexto(null), '');
  assert.equal(valorVerdadero('Verdadero'), 0);
  assert.equal(valorVerdadero('V'), 0);
  assert.equal(valorVerdadero('a) Falso.'), 1);
  assert.equal(valorVerdadero('Cierto'), 0);
  assert.equal(valorVerdadero('Tal vez'), null);
});

test('banco: selección simple mezcla, conserva la correcta y deja máximo 4 opciones', () => {
  const fila = { enunciado: '¿2 + 2?', explicacion: ' Suma básica ', tipo: 'simple', tema: 'Sumas', libro: 'Mate 4' };
  const opciones = ['1', '2', '3', '4', '5', '6'].map((texto, i) => ({ texto, correcta: texto === '4' ? 1 : 0, orden: i }));
  for (let s = 1; s < 30; s++) {
    const p = preguntaDeFilas(fila, opciones, semilla(s));
    assert.equal(p.opciones.length, 4);
    assert.equal(p.opciones[p.correcta], '4');
    assert.equal(new Set(p.opciones).size, 4);
    assert.equal(p.explicacion, 'Suma básica');
    assert.equal(p.tema, 'Sumas');
    assert.equal(p.libro, 'Mate 4');
  }
  // La correcta no siempre queda en el mismo lugar.
  const lugares = new Set(Array.from({ length: 30 }, (_, s) => preguntaDeFilas(fila, opciones, semilla(s + 1)).correcta));
  assert.ok(lugares.size > 1);
});

test('banco: descarta preguntas mal formadas', () => {
  const base = { enunciado: '¿?', tipo: 'simple', tema: 't', libro: 'l' };
  assert.equal(preguntaDeFilas(base, [{ texto: 'a', correcta: 0 }, { texto: 'b', correcta: 0 }]), null, 'sin correcta');
  assert.equal(preguntaDeFilas(base, [{ texto: 'a', correcta: 1 }, { texto: 'b', correcta: 1 }]), null, 'dos correctas');
  assert.equal(preguntaDeFilas(base, [{ texto: 'a', correcta: 1 }]), null, 'una sola opción');
  assert.equal(preguntaDeFilas(base, [{ texto: 'a', correcta: 1 }, { texto: 'A', correcta: 0 }]), null, 'opciones repetidas');
  assert.equal(preguntaDeFilas({ ...base, enunciado: '  ' }, [{ texto: 'a', correcta: 1 }, { texto: 'b', correcta: 0 }]), null);
  assert.equal(preguntaDeFilas({ ...base, tipo: 'abierta' }, [{ texto: 'a', correcta: 1 }, { texto: 'b', correcta: 0 }]), null);
  const sinExpl = preguntaDeFilas(base, [{ texto: 'a', correcta: 1 }, { texto: 'b', correcta: 0 }], semilla());
  assert.equal('explicacion' in sinExpl, false);
});

test('banco: verdadero o falso usa la opción marcada', () => {
  const fila = { enunciado: 'El sol es una estrella', tipo: 'vf', tema: 't', libro: 'l' };
  const v = preguntaDeFilas(fila, [{ texto: 'Verdadero', correcta: 1 }, { texto: 'Falso', correcta: 0 }]);
  assert.deepEqual({ o: v.opciones, c: v.correcta }, { o: ['Verdadero', 'Falso'], c: 0 });
  const f = preguntaDeFilas(fila, [{ texto: 'Verdadero', correcta: 0 }, { texto: 'Falso', correcta: 1 }]);
  assert.equal(f.correcta, 1);
  assert.equal(preguntaDeFilas(fila, [{ texto: 'Quizás', correcta: 1 }]), null);
});

test('mezclar no modifica el original', () => {
  const l = [1, 2, 3, 4];
  const m = mezclar(l, semilla(3));
  assert.deepEqual(l, [1, 2, 3, 4]);
  assert.deepEqual([...m].sort(), [1, 2, 3, 4]);
});

test('validarProgreso', () => {
  const ahora = Date.UTC(2026, 5, 1);
  assert.ok(validarProgreso({ datos: { xp: 1 }, actualizado: new Date(ahora).toISOString() }, ahora).fecha);
  assert.ok(validarProgreso({ datos: [1], actualizado: '2026-01-01T00:00:00Z' }, ahora).error);
  assert.ok(validarProgreso({ datos: null, actualizado: '2026-01-01T00:00:00Z' }, ahora).error);
  assert.ok(validarProgreso({ datos: {}, actualizado: 'ayer' }, ahora).error);
  assert.ok(validarProgreso({ datos: {}, actualizado: '2027-01-01T00:00:00Z' }, ahora).error, 'fecha del futuro');
  assert.ok(validarProgreso({ datos: { x: 'a'.repeat(MAX_PROGRESO_BYTES) }, actualizado: '2026-01-01T00:00:00Z' }, ahora).error);
});

// ---------- Rutas con una base falsa ----------

const HASH = bcrypt.hashSync('Prueba2026', 4);

function baseFalsa() {
  const estado = {
    usuarios: [
      { id: 1, usuario: 'est.g4', clave_hash: HASH, nombres: 'Ana', apellidos: 'Paz', avatar: '#ff0000', emoji: '🦊', activo: 1, rol: 'estudiante', grado: 'g4' },
      { id: 2, usuario: 'inactivo', clave_hash: HASH, nombres: 'X', apellidos: 'Y', avatar: null, emoji: null, activo: 0, rol: 'docente', grado: null },
      { id: 3, usuario: 'docente', clave_hash: HASH, nombres: 'Lucía', apellidos: 'Ríos', avatar: null, emoji: null, activo: 1, rol: 'docente', institucion_id: 1 },
      { id: 4, usuario: 'admin', clave_hash: HASH, nombres: 'Ad', apellidos: 'Min', avatar: null, emoji: null, activo: 1, rol: 'admin', institucion_id: 1 },
    ],
    // Cursos: 10 = 4.º A (institución 1, de la docente 3 y la estudiante 1) · 11 = 8.º A (inst. 1, sin docente) · 12 = inst. 2
    cursos: [
      { id: 10, grado_id: 'g4', grado_nombre: '4.º de Básica', paralelo: 'A', periodo: '2026-2027', institucion_id: 1, institucion: 'Los Andes' },
      { id: 11, grado_id: 'g8', grado_nombre: '8.º de Básica', paralelo: 'A', periodo: '2026-2027', institucion_id: 1, institucion: 'Los Andes' },
      { id: 12, grado_id: 'bgu1', grado_nombre: '1.º de Bachillerato', paralelo: 'A', periodo: '2026-2027', institucion_id: 2, institucion: 'Costa' },
    ],
    cursoUsuarios: [[10, 1], [10, 3]],
    cursoMaterias: [],
    progresos: new Map(),
    ingresos: [],
    intentos: new Map(),
  };
  const consultar = async (sql, p = []) => {
    if (/SELECT 1 AS ok$/.test(sql.trim())) return [{ ok: 1 }];
    if (sql.includes('FROM intentos_acceso WHERE clave IN')) return p[0].filter((c) => estado.intentos.has(c)).map((c) => ({ clave: c, ...estado.intentos.get(c) }));
    if (sql.includes('INSERT INTO intentos_acceso')) {
      estado.intentos.set(p[0], { fallos: p[1], primer_fallo: p[2], bloqueado_hasta: p[3] });
      return { affectedRows: 1 };
    }
    if (sql.startsWith('DELETE FROM intentos_acceso')) { estado.intentos.delete(p[0]); return { affectedRows: 1 }; }
    if (sql.includes('WHERE u.usuario = ?')) return estado.usuarios.filter((u) => u.usuario === p[0]);
    // Curso más reciente del usuario (sesión y mi-curso)
    if (sql.includes('FROM curso_usuarios cu JOIN cursos c')) {
      const ids = estado.cursoUsuarios.filter(([, u]) => u === p[0]).map(([c]) => c);
      return estado.cursos.filter((c) => ids.includes(c.id)).map((c) => ({ id: c.id, grado_id: c.grado_id }));
    }
    if (sql.startsWith('SELECT materia_id FROM curso_materias')) {
      return estado.cursoMaterias.filter(([c]) => c === p[0]).map(([, m]) => ({ materia_id: m })).sort((a, b) => a.materia_id.localeCompare(b.materia_id));
    }
    if (sql.includes('FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ?')) {
      return estado.usuarios.filter((u) => u.id === p[0]).map((u) => ({ activo: u.activo, institucion_id: u.institucion_id ?? null, rol: u.rol }));
    }
    // Cursos que administra (lista y comprobación antes de guardar)
    const enAlcance = (c, sqlTexto, params) => {
      if (sqlTexto.includes('usuario_id = ?')) return estado.cursoUsuarios.some(([cid, u]) => cid === c.id && u === params.at(-1));
      if (sqlTexto.includes('c.institucion_id = ?')) return c.institucion_id === params.at(-1);
      return true;
    };
    if (sql.includes('FROM cursos c') && sql.includes('AS estudiantes')) {
      return estado.cursos.filter((c) => enAlcance(c, sql, p)).map((c) => ({
        ...c,
        estudiantes: estado.cursoUsuarios.filter(([cid, u]) => cid === c.id && estado.usuarios.find((x) => x.id === u)?.rol === 'estudiante').length,
      }));
    }
    if (sql.startsWith('SELECT c.id FROM cursos c WHERE c.id = ?')) {
      return estado.cursos.filter((c) => c.id === p[0] && enAlcance(c, sql, p)).map((c) => ({ id: c.id }));
    }
    if (sql.startsWith('SELECT curso_id, materia_id FROM curso_materias')) {
      return estado.cursoMaterias.filter(([c]) => p[0].includes(c)).map(([curso_id, materia_id]) => ({ curso_id, materia_id }));
    }
    if (sql.startsWith('DELETE FROM curso_materias')) {
      estado.cursoMaterias = estado.cursoMaterias.filter(([c]) => c !== p[0]);
      return { affectedRows: 1 };
    }
    if (sql.startsWith('INSERT INTO curso_materias')) {
      for (const [c, m, por] of p[0]) estado.cursoMaterias.push([c, m, por]);
      return { affectedRows: p[0].length };
    }
    if (sql.startsWith('UPDATE usuarios')) { estado.ingresos.push(p[0]); return { affectedRows: 1 }; }
    if (sql.includes('LEFT JOIN progresos')) {
      const u = estado.usuarios.find((x) => x.id === p[0]);
      if (!u) return [];
      const pr = estado.progresos.get(u.id);
      return [{ activo: u.activo, datos: pr?.datos ?? null, actualizado: pr?.actualizado ?? null }];
    }
    if (sql.startsWith('SELECT activo FROM usuarios')) return estado.usuarios.filter((u) => u.id === p[0]);
    if (sql.includes('FROM progresos WHERE')) {
      const pr = estado.progresos.get(p[0]);
      return pr ? [pr] : [];
    }
    if (sql.startsWith('INSERT INTO progresos')) {
      estado.progresos.set(p[0], { datos: p[1], actualizado: p[2] });
      return { affectedRows: 1 };
    }
    throw new Error(`Consulta no prevista: ${sql}`);
  };
  return { estado, bd: { consultar, transaccion: (fn) => fn(consultar) } };
}

test('rutas: salud, 404 y 405', async () => {
  const { bd } = baseFalsa();
  const api = crearApi({ bd });
  assert.deepEqual((await api({ metodo: 'GET', ruta: '/salud' })).datos, { ok: true, bd: true });
  assert.equal((await api({ metodo: 'POST', ruta: '/salud' })).estado, 405);
  assert.equal((await api({ metodo: 'GET', ruta: '/sesion' })).estado, 405);
  assert.equal((await api({ metodo: 'DELETE', ruta: '/progreso' })).estado, 405);
  assert.equal((await api({ metodo: 'GET', ruta: '/nada' })).estado, 404);
  const caida = crearApi({ bd: { consultar: async () => { throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' }); } } });
  const r = await caida({ metodo: 'GET', ruta: '/salud' });
  assert.equal(r.estado, 503);
  assert.deepEqual(r.datos, { ok: false, error: MENSAJES.bd });
  assert.equal((await caida({ metodo: 'GET', ruta: '/banco-materias', consulta: { grado: 'g4' } })).estado, 503);
});

test('rutas: sesión', async () => {
  const { bd, estado } = baseFalsa();
  const api = crearApi({ bd });
  const ok = await api({ metodo: 'POST', ruta: '/sesion', cuerpo: { usuario: ' est.g4 ', clave: 'Prueba2026' } });
  assert.equal(ok.estado, 200);
  assert.deepEqual(ok.datos.usuario, { id: 1, usuario: 'est.g4', nombres: 'Ana', apellidos: 'Paz', rol: 'estudiante', grado: 'g4', materias: null, avatar: '#ff0000', emoji: '🦊' });
  assert.equal(verificarToken(ok.datos.token).uid, 1);
  assert.equal(ok.cabeceras['Cache-Control'], 'no-store');
  assert.deepEqual(estado.ingresos, [1]);
  assert.equal(JSON.stringify(ok.datos).includes('clave_hash'), false);

  for (const cuerpo of [{ usuario: 'est.g4', clave: 'mala' }, { usuario: 'nadie', clave: 'Prueba2026' }, { usuario: 'inactivo', clave: 'Prueba2026' }]) {
    const r = await api({ metodo: 'POST', ruta: '/sesion', cuerpo });
    assert.equal(r.estado, 401);
    assert.deepEqual(r.datos, { error: MENSAJES.credenciales });
  }
  assert.equal((await api({ metodo: 'POST', ruta: '/sesion', cuerpo: { usuario: 'est.g4' } })).estado, 400);
  assert.equal((await api({ metodo: 'POST', ruta: '/sesion', cuerpo: null })).estado, 400);
});

test('límite de intentos: lógica pura', () => {
  const regla = REGLAS.usuario;
  const t0 = Date.parse('2026-12-09T10:00:00Z');
  let fila;
  for (let i = 1; i < regla.maxFallos; i++) {
    fila = trasFallo(fila, t0 + i * 1000, regla);
    assert.equal(fila.fallos, i);
    assert.equal(fila.bloqueado_hasta, null);
  }
  fila = trasFallo(fila, t0 + 10_000, regla);
  assert.equal(fila.fallos, regla.maxFallos);
  assert.equal(bloqueoRestante(fila, t0 + 10_000), regla.bloqueoMs);
  assert.equal(bloqueoRestante(fila, t0 + 10_000 + regla.bloqueoMs), 0);
  // Pasado el bloqueo, o fuera de la ventana, la cuenta vuelve a empezar.
  assert.equal(trasFallo(fila, t0 + 10_000 + regla.bloqueoMs, regla).fallos, 1);
  assert.equal(trasFallo({ fallos: 3, primer_fallo: new Date(t0), bloqueado_hasta: null }, t0 + regla.ventanaMs + 1, regla).fallos, 1);
  assert.equal(mensajeBloqueo(61_000), 'Demasiados intentos. Espera 2 minutos e intenta de nuevo.');
  assert.equal(mensajeBloqueo(10_000), 'Demasiados intentos. Espera 1 minuto e intenta de nuevo.');
  assert.equal(ipDe({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }, '::1'), '1.2.3.4');
  assert.equal(ipDe({}, '::1'), '::1');
  assert.deepEqual(clavesDeIntento('Est.G4', null), { usuario: 'u:est.g4' });
});

test('rutas: sesión bloqueada tras varios fallos', async () => {
  const { bd, estado } = baseFalsa();
  let reloj = Date.parse('2026-12-09T10:00:00Z');
  const api = crearApi({ bd, ahora: () => reloj });
  const entrar = (clave, ip = '9.9.9.9') => api({ metodo: 'POST', ruta: '/sesion', cuerpo: { usuario: 'est.g4', clave }, ip });

  // Un fallo y luego un acierto: se perdonan los fallos del usuario.
  assert.equal((await entrar('mala')).estado, 401);
  assert.equal((await entrar('Prueba2026')).estado, 200);
  assert.equal(estado.intentos.has('u:est.g4'), false);

  for (let i = 0; i < REGLAS.usuario.maxFallos; i++) assert.equal((await entrar('mala')).estado, 401);
  const bloqueada = await entrar('Prueba2026');
  assert.equal(bloqueada.estado, 429);
  assert.match(bloqueada.datos.error, /Demasiados intentos/);
  assert.equal(bloqueada.cabeceras['Retry-After'], String(REGLAS.usuario.bloqueoMs / 1000));

  reloj += REGLAS.usuario.bloqueoMs;
  assert.equal((await entrar('Prueba2026')).estado, 200);

  // Por IP: muchos fallos contra usuarios distintos bloquean la IP.
  for (let i = 0; i < REGLAS.ip.maxFallos; i++) {
    await api({ metodo: 'POST', ruta: '/sesion', cuerpo: { usuario: `nadie${i}`, clave: 'x' }, ip: '7.7.7.7' });
  }
  assert.equal((await entrar('Prueba2026', '7.7.7.7')).estado, 429);
  assert.equal((await entrar('Prueba2026', '8.8.8.8')).estado, 200);
});

test('rutas: progreso con conflicto por fecha', async () => {
  const { bd } = baseFalsa();
  const api = crearApi({ bd });
  const token = crearToken({ uid: 1, rol: 'estudiante' });
  const cab = { authorization: `Bearer ${token}` };
  assert.equal((await api({ metodo: 'GET', ruta: '/progreso' })).estado, 401);
  assert.deepEqual((await api({ metodo: 'GET', ruta: '/progreso', cabeceras: { authorization: 'Bearer x.y' } })).datos, { error: MENSAJES.sesion });

  assert.deepEqual((await api({ metodo: 'GET', ruta: '/progreso', cabeceras: cab })).datos, { datos: null, actualizado: null });
  const t1 = '2026-03-01T10:00:00.000Z';
  const put = await api({ metodo: 'PUT', ruta: '/progreso', cabeceras: cab, cuerpo: { datos: { xp: 10 }, actualizado: t1 } });
  assert.deepEqual(put.datos, { guardado: true, actualizado: t1 });
  assert.deepEqual((await api({ metodo: 'GET', ruta: '/progreso', cabeceras: cab })).datos, { datos: { xp: 10 }, actualizado: t1 });

  const viejo = await api({ metodo: 'PUT', ruta: '/progreso', cabeceras: cab, cuerpo: { datos: { xp: 1 }, actualizado: '2026-02-01T00:00:00Z' } });
  assert.equal(viejo.estado, 409);
  assert.deepEqual(viejo.datos, { datos: { xp: 10 }, actualizado: t1 });

  const igual = await api({ metodo: 'PUT', ruta: '/progreso', cabeceras: cab, cuerpo: { datos: { xp: 11 }, actualizado: t1 } });
  assert.equal(igual.estado, 200, 'la misma fecha también se guarda');
  assert.equal((await api({ metodo: 'PUT', ruta: '/progreso', cabeceras: cab, cuerpo: { datos: 'x', actualizado: t1 } })).estado, 400);

  const inactivo = { authorization: `Bearer ${crearToken({ uid: 2, rol: 'docente' })}` };
  assert.equal((await api({ metodo: 'GET', ruta: '/progreso', cabeceras: inactivo })).estado, 401);
});

test('rutas: banco valida grado, asignatura y cantidad antes de consultar', async () => {
  const api = crearApi({ bd: { consultar: async () => { throw new Error('no debería consultar'); } } });
  assert.equal((await api({ metodo: 'GET', ruta: '/banco', consulta: { grado: 'g99', materia: 'matematica' } })).estado, 400);
  assert.equal((await api({ metodo: 'GET', ruta: '/banco', consulta: { grado: 'g4', materia: 'a b' } })).estado, 400);
  assert.equal((await api({ metodo: 'GET', ruta: '/banco', consulta: { grado: 'g4', materia: 'matematica', cantidad: 'x' } })).estado, 400);
  assert.equal((await api({ metodo: 'GET', ruta: '/banco-materias', consulta: {} })).estado, 400);
});

test('nodo: cuerpo con límite y JSON inválido', async () => {
  assert.deepEqual(await leerCuerpo(Readable.from([Buffer.from('{"a":1}')])), { a: 1 });
  assert.equal(await leerCuerpo(Readable.from([])), null);
  await assert.rejects(leerCuerpo(Readable.from([Buffer.from('{malo')])), (e) => e.estado === 400);
  await assert.rejects(leerCuerpo(Readable.from([Buffer.alloc(20)]), 10), (e) => e.estado === 413);

  const req = Object.assign(Readable.from([Buffer.from('{no json')]), { method: 'POST', url: '/api/sesion', headers: {} });
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(c) { this.cuerpo = c; } };
  await atenderNode(req, res, '/sesion');
  assert.equal(res.statusCode, 400);
  assert.match(res.headers['Content-Type'], /application\/json/);
  assert.ok(JSON.parse(res.cuerpo).error);
});

test('validarMateriasCurso', () => {
  assert.deepEqual(validarMateriasCurso({ curso: 10, materias: ['matematica', 'arte', 'matematica'] }), { curso: 10, materias: ['arte', 'matematica'] });
  assert.deepEqual(validarMateriasCurso({ curso: '10', materias: [] }), { curso: 10, materias: [] });
  assert.ok(validarMateriasCurso({ curso: 0, materias: [] }).error);
  assert.ok(validarMateriasCurso({ curso: 'x', materias: [] }).error);
  assert.ok(validarMateriasCurso({ curso: 10 }).error);
  assert.ok(validarMateriasCurso({ curso: 10, materias: ["x' OR 1=1"] }).error);
  assert.ok(validarMateriasCurso({ curso: 10, materias: Array.from({ length: MAX_MATERIAS_CURSO + 1 }, (_, i) => `m${i}`) }).error);
  assert.ok(validarMateriasCurso(null).error);
});

test('rutas: cursos del docente y asignaturas por curso', async () => {
  const { bd, estado } = baseFalsa();
  const api = crearApi({ bd });
  const cab = (uid, rol) => ({ authorization: `Bearer ${crearToken({ uid, rol })}` });

  assert.equal((await api({ metodo: 'GET', ruta: '/cursos' })).estado, 401);
  assert.equal((await api({ metodo: 'DELETE', ruta: '/cursos', cabeceras: cab(3, 'docente') })).estado, 405);
  // El rol se lee de la base: un token de estudiante que dice «admin» no sirve.
  const est = await api({ metodo: 'GET', ruta: '/cursos', cabeceras: cab(1, 'admin') });
  assert.equal(est.estado, 403);
  assert.deepEqual(est.datos, { error: MENSAJES.soloDocentes });
  assert.equal((await api({ metodo: 'GET', ruta: '/cursos', cabeceras: cab(2, 'docente') })).estado, 401, 'inactivo');

  // La docente solo ve sus cursos; sin asignaturas asignadas todavía.
  const lista = await api({ metodo: 'GET', ruta: '/cursos', cabeceras: cab(3, 'docente') });
  assert.equal(lista.estado, 200);
  assert.equal(lista.datos.rol, 'docente');
  assert.deepEqual(lista.datos.cursos, [{ id: 10, grado: 'g4', gradoNombre: '4.º de Básica', paralelo: 'A', periodo: '2026-2027', institucion: 'Los Andes', estudiantes: 1, materias: [] }]);

  // El administrador ve los cursos de su institución.
  const deAdmin = await api({ metodo: 'GET', ruta: '/cursos', cabeceras: cab(4, 'admin') });
  assert.deepEqual(deAdmin.datos.cursos.map((c) => c.id), [10, 11]);

  // Guardar: valida el cuerpo, el alcance y reemplaza la lista.
  const put = (uid, rol, cuerpo) => api({ metodo: 'PUT', ruta: '/cursos', cabeceras: cab(uid, rol), cuerpo });
  assert.equal((await put(3, 'docente', { curso: 10, materias: 'matematica' })).estado, 400);
  const ajeno = await put(3, 'docente', { curso: 11, materias: ['matematica'] });
  assert.equal(ajeno.estado, 404, 'curso de otro docente');
  assert.deepEqual(ajeno.datos, { error: MENSAJES.cursoAjeno });
  assert.equal((await put(4, 'admin', { curso: 12, materias: ['arte'] })).estado, 404, 'curso de otra institución');

  const ok = await put(3, 'docente', { curso: 10, materias: ['matematica', 'comunicacion'] });
  assert.deepEqual(ok.datos, { curso: 10, materias: ['comunicacion', 'matematica'] });
  assert.deepEqual(estado.cursoMaterias, [[10, 'comunicacion', 3], [10, 'matematica', 3]]);
  assert.deepEqual((await api({ metodo: 'GET', ruta: '/cursos', cabeceras: cab(3, 'docente') })).datos.cursos[0].materias, ['comunicacion', 'matematica']);

  // La estudiante de ese curso recibe sus asignaturas al entrar y en /mi-curso.
  const sesion = await api({ metodo: 'POST', ruta: '/sesion', cuerpo: { usuario: 'est.g4', clave: 'Prueba2026' } });
  assert.deepEqual(sesion.datos.usuario.materias, ['comunicacion', 'matematica']);
  assert.deepEqual((await api({ metodo: 'GET', ruta: '/mi-curso', cabeceras: cab(1, 'estudiante') })).datos, { grado: 'g4', materias: ['comunicacion', 'matematica'] });
  assert.equal((await api({ metodo: 'GET', ruta: '/mi-curso' })).estado, 401);
  assert.equal((await api({ metodo: 'PUT', ruta: '/mi-curso', cabeceras: cab(1, 'estudiante') })).estado, 405);

  // Lista vacía = el curso vuelve a ver todas las asignaturas.
  assert.deepEqual((await put(4, 'admin', { curso: 10, materias: [] })).datos, { curso: 10, materias: [] });
  assert.deepEqual(estado.cursoMaterias, []);
  assert.deepEqual((await api({ metodo: 'GET', ruta: '/mi-curso', cabeceras: cab(1, 'estudiante') })).datos, { grado: 'g4', materias: null });
  assert.deepEqual((await api({ metodo: 'GET', ruta: '/mi-curso', cabeceras: cab(4, 'admin') })).datos, { grado: null, materias: null });
});

test('firebase: token personalizado firmado con la cuenta de servicio', async () => {
  const { generateKeyPairSync, createVerify } = await import('node:crypto');
  const { crearTokenFirebase, leerCuentaServicio, VIGENCIA_TOKEN_FIREBASE } = await import('../servidor/firebase.js');
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const json = JSON.stringify({ client_email: 'svc@prueba.iam.gserviceaccount.com', private_key: pem.replace(/\n/g, '\n') });

  // Acepta el JSON tal cual o en base64; rechaza lo incompleto con SIN_CONFIGURACION.
  assert.equal(leerCuentaServicio(json).email, 'svc@prueba.iam.gserviceaccount.com');
  assert.equal(leerCuentaServicio(Buffer.from(json).toString('base64')).clave, pem);
  for (const malo of ['', '{x', '{"client_email":"a"}'])
    assert.throws(() => leerCuentaServicio(malo), (e) => e.code === 'SIN_CONFIGURACION');

  const ahora = Date.UTC(2026, 11, 10);
  const token = crearTokenFirebase('prolipa-3', { prolipa: 'docente' }, { ahora, cuenta: leerCuentaServicio(json) });
  const [cab, cuerpo, firma] = token.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(cab, 'base64url')), { alg: 'RS256', typ: 'JWT' });
  const datos = JSON.parse(Buffer.from(cuerpo, 'base64url'));
  assert.equal(datos.uid, 'prolipa-3');
  assert.deepEqual(datos.claims, { prolipa: 'docente' });
  assert.equal(datos.iss, 'svc@prueba.iam.gserviceaccount.com');
  assert.equal(datos.exp - datos.iat, VIGENCIA_TOKEN_FIREBASE);
  assert.ok(createVerify('RSA-SHA256').update(`${cab}.${cuerpo}`).verify(publicKey, firma, 'base64url'));
});

test('rutas: panel-firebase solo para docentes y administradores', async () => {
  const { bd } = baseFalsa();
  const firmados = [];
  const api = crearApi({ bd, firmarFirebase: (uid, claims) => (firmados.push([uid, claims]), `tok-${uid}`) });
  const cab = (uid, rol) => ({ authorization: `Bearer ${crearToken({ uid, rol })}` });

  assert.equal((await api({ metodo: 'POST', ruta: '/panel-firebase' })).estado, 401);
  assert.equal((await api({ metodo: 'GET', ruta: '/panel-firebase', cabeceras: cab(3, 'docente') })).estado, 405);
  // El rol se lee de la base: un token de estudiante que diga «admin» no sirve.
  assert.equal((await api({ metodo: 'POST', ruta: '/panel-firebase', cabeceras: cab(1, 'admin') })).estado, 403);
  const r = await api({ metodo: 'POST', ruta: '/panel-firebase', cabeceras: cab(3, 'docente') });
  assert.equal(r.estado, 200);
  assert.deepEqual(r.datos, { token: 'tok-prolipa-3' });
  assert.equal((await api({ metodo: 'POST', ruta: '/panel-firebase', cabeceras: cab(4, 'admin') })).estado, 200);
  assert.deepEqual(firmados, [['prolipa-3', { prolipa: 'docente' }], ['prolipa-4', { prolipa: 'admin' }]]);

  // Sin cuenta de servicio configurada: 503 con un mensaje claro.
  const sinConfig = crearApi({ bd, firmarFirebase: () => { throw Object.assign(new Error('x'), { code: 'SIN_CONFIGURACION' }); } });
  const e = await sinConfig({ metodo: 'POST', ruta: '/panel-firebase', cabeceras: cab(3, 'docente') });
  assert.equal(e.estado, 503);
  assert.equal(e.datos.error, MENSAJES.configuracion);
});

test('reportes: validarIntento y leerFiltros', async () => {
  const { validarIntento, leerFiltros } = await import('../servidor/reportes.js');
  const ahora = Date.UTC(2026, 11, 11, 16, 0, 0);
  const base = { idCliente: 'i123abc', leccionId: 'l1', inicio: '2026-12-11T15:00:00.000Z', fin: '2026-12-11T15:02:00.000Z', aciertos: 3, total: 4, puntajeMax: 8, puntaje: 6 };
  const ok = validarIntento(base, ahora);
  assert.equal(ok.fila.segundos, 120);
  assert.equal(ok.fila.puntaje, 6);
  // El puntaje nunca supera el máximo ni 10, aunque el cliente mienta.
  assert.equal(validarIntento({ ...base, puntaje: 99 }, ahora).fila.puntaje, 8);
  assert.equal(validarIntento({ ...base, puntajeMax: 50, puntaje: 50 }, ahora).fila.puntaje, 10);
  assert.equal(validarIntento({ ...base, aciertos: 40 }, ahora).fila.aciertos, 4);
  assert.ok(validarIntento({ ...base, idCliente: '' }, ahora).error);
  assert.ok(validarIntento({ ...base, fin: base.inicio.replace('15:00', '14:00') }, ahora).error, 'fin antes del inicio');
  assert.ok(validarIntento({ ...base, fin: '2027-01-01T00:00:00Z' }, ahora).error, 'del futuro');
  assert.ok(validarIntento({ ...base, inicio: '2026-11-01T00:00:00Z', fin: '2026-11-01T00:01:00Z' }, ahora).error, 'muy antiguo');
  assert.ok(validarIntento(null, ahora).error);
  const vacio = { institucion: null, grado: null, estudiante: null, curso: null, materia: null, desde: null, hasta: null };
  assert.deepEqual(leerFiltros({ curso: '10', materia: 'mat', desde: '2026-12-01', hasta: 'x' }), { ...vacio, curso: 10, materia: 'mat', desde: '2026-12-01' });
  assert.deepEqual(leerFiltros({ institucion: '2', grado: 'g4', estudiante: '7' }), { ...vacio, institucion: 2, grado: 'g4', estudiante: 7 });
  assert.deepEqual(leerFiltros({ curso: "1' OR 1", materia: "a' OR 1=1", grado: "g' OR 1", estudiante: 'x', institucion: '1.5' }), vacio);
});

test('rutas: reportes (el estudiante envía, el docente solo ve los de sus cursos)', async () => {
  const guardados = [];
  const filas = [
    { id: 1, usuario_id: 1, usuario: 'est.g4', nombres: 'Ana', apellidos: 'Paz', curso_id: 10, paralelo: 'A', grado_nombre: '4.º de Básica', institucion: 'Los Andes', materia_id: 'mat', materia_nombre: 'Matemática', leccion_titulo: 'Sumas', actividad_tipo: 'rondas', actividad_titulo: 'Suma', inicio: '2026-12-11T15:00:00Z', fin: '2026-12-11T15:02:00Z', segundos: 120, aciertos: 3, total: 4, puntaje_max: '8.0', puntaje: '6.0', practica: 0 },
  ];
  let ultimoSql = '';
  let ultimosParams = [];
  const consultar = async (sql, p = []) => {
    if (sql.includes('FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ?')) {
      const u = { 1: { rol: 'estudiante', i: 1 }, 3: { rol: 'docente', i: 1 } }[p[0]];
      return u ? [{ activo: 1, institucion_id: u.i, rol: u.rol }] : [];
    }
    if (sql.includes('FROM curso_usuarios cu JOIN cursos c')) return [{ id: 10, grado_id: 'g4' }];
    if (sql.startsWith('INSERT INTO reportes_juego')) { guardados.push(p); return { affectedRows: 1 }; }
    if (sql.includes('FROM reportes_juego r')) { ultimoSql = sql; ultimosParams = p; return filas; }
    if (sql.includes('FROM cursos c') && sql.includes('i.nombre AS institucion')) return [{ id: 10, institucion_id: 1, institucion: 'Los Andes', grado_id: 'g4', grado_nombre: '4.º de Básica', paralelo: 'A' }];
    if (sql.includes('FROM curso_usuarios cu') && sql.includes("ro.codigo = 'estudiante'")) return [{ id: 1, usuario: 'est.g4', nombres: 'Ana', apellidos: 'Paz', curso_id: 10 }];
    throw new Error(`Consulta no prevista: ${sql}`);
  };
  const ahora = Date.UTC(2026, 11, 11, 16, 0, 0);
  const api = crearApi({ bd: { consultar, transaccion: (fn) => fn(consultar) }, ahora: () => ahora });
  const cab = (uid, rol) => ({ authorization: `Bearer ${crearToken({ uid, rol }, { ahora })}` });
  const cuerpo = { idCliente: 'i123abc', leccionId: 'l1', leccionTitulo: 'Sumas', materiaId: 'mat', materiaNombre: 'Matemática', inicio: '2026-12-11T15:00:00.000Z', fin: '2026-12-11T15:02:00.000Z', aciertos: 3, total: 4, puntajeMax: 8, puntaje: 6 };

  assert.equal((await api({ metodo: 'POST', ruta: '/reportes', cuerpo })).estado, 401);
  assert.equal((await api({ metodo: 'DELETE', ruta: '/reportes', cabeceras: cab(1, 'estudiante') })).estado, 405);
  assert.equal((await api({ metodo: 'POST', ruta: '/reportes', cuerpo: { ...cuerpo, idCliente: '' }, cabeceras: cab(1, 'estudiante') })).estado, 400);
  const env = await api({ metodo: 'POST', ruta: '/reportes', cuerpo, cabeceras: cab(1, 'estudiante') });
  assert.equal(env.estado, 200);
  assert.equal(guardados.length, 1);
  assert.equal(guardados[0][0], 1, 'usuario de la sesión, no del cuerpo');
  assert.equal(guardados[0][1], 10, 'curso del estudiante');

  assert.equal((await api({ metodo: 'GET', ruta: '/reportes', cabeceras: cab(1, 'docente') })).estado, 403, 'un estudiante no ve reportes');
  const lista = await api({ metodo: 'GET', ruta: '/reportes', consulta: { materia: 'mat', desde: '2026-12-01', curso: "10' OR 1=1" }, cabeceras: cab(3, 'docente') });
  assert.equal(lista.estado, 200);
  assert.equal(lista.datos.filas[0].estudiante, 'Ana Paz');
  assert.equal(lista.datos.filas[0].puntajeMax, 8);
  assert.equal(lista.datos.filas[0].grado, '4.º de Básica');
  assert.ok(ultimoSql.includes('usuario_id = ?') && ultimoSql.includes('r.materia_id = ?') && ultimoSql.includes('r.fin >= ?'));
  assert.ok(!ultimoSql.includes('OR 1=1'), 'los filtros van como parámetros');
  assert.deepEqual(ultimosParams, [3, 'mat', '2026-12-01 00:00:00']);
  assert.equal(lista.datos.rol, 'docente');
  assert.deepEqual(lista.datos.catalogo.estudiantes, [{ id: 1, usuario: 'est.g4', nombre: 'Ana Paz', cursoId: 10 }]);
  assert.equal(lista.datos.catalogo.cursos[0].institucion, 'Los Andes');
  // Filtros nuevos: institución, grado y estudiante van como parámetros.
  await api({ metodo: 'GET', ruta: '/reportes', consulta: { institucion: '1', grado: 'g4', estudiante: '1' }, cabeceras: cab(3, 'docente') });
  assert.ok(ultimoSql.includes('c.institucion_id = ?') && ultimoSql.includes('c.grado_id = ?') && ultimoSql.includes('r.usuario_id = ?'));
  assert.deepEqual(ultimosParams, [3, 1, 'g4', 1]);
});
