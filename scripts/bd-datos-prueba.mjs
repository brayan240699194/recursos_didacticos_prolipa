// Llena la base remota «innovacion_prolipa» con DATOS DE PRUEBA:
//   1. Contenido real tomado de la base local de Laragon («local_prolipa»): como máximo un libro
//      por grado y asignatura (el de más preguntas jugables), con sus temas, preguntas y opciones.
//   2. Hasta 4 juegos por tipo de juego con grado reconocido, con sus elementos y opciones.
//   3. Personas ficticias: 2 instituciones de prueba, cursos, usuarios y un progreso de ejemplo.
//
// Uso:  node scripts/bd-datos-prueba.mjs
// Lee las credenciales de .env.local (BD_* = remoto, ORIGEN_* = Laragon). En el origen solo hace SELECT
// y nunca lee la tabla «usuario». Es idempotente: cada fila importada se identifica por su id_origen
// (INSERT … ON DUPLICATE KEY UPDATE), así que se puede ejecutar varias veces sin duplicar nada.
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import {
  clasificarPregunta, elegirJuegos, elegirLibros, estadoJuego, gradoDeTexto, limpiarOpcion,
  limpiarTexto, materiaDeArea, MATERIA_DE_AREA, serieDeNombre,
} from '../src/dominio/contenido/bancoProlipa.js';
import { hoy, progresoInicial } from '../src/dominio/progreso/gamificacion.js';

process.loadEnvFile('.env.local');
const env = process.env;
const faltan = ['BD_HOST', 'BD_USUARIO', 'BD_NOMBRE', 'ORIGEN_HOST', 'ORIGEN_USUARIO', 'ORIGEN_NOMBRE'].filter((k) => !env[k]);
if (faltan.length) {
  console.error(`Faltan variables en .env.local: ${faltan.join(', ')}`);
  process.exit(1);
}

const LOTE = 500;
const TIPOS_PREGUNTA = new Set([1, 2, 3, 5, 6]);
const TIPOS_JUEGO = [1, 2, 3, 4, 6];
const CLAVE_PRUEBA = 'Prueba2026';
const PERIODO = '2026-2027';
const NOTA = 'datos de prueba (scripts/bd-datos-prueba.mjs)';

// ---------- utilidades ----------

/** Recorta un texto al largo de la columna; '' → null si se pide. */
const cortar = (t, largo, vacioNulo = true) => {
  const s = t == null ? '' : String(t);
  if (!s) return vacioNulo ? null : '';
  return s.length > largo ? s.slice(0, largo) : s;
};
const trozos = (lista, n = LOTE) => {
  const r = [];
  for (let i = 0; i < lista.length; i += n) r.push(lista.slice(i, i + n));
  return r;
};
const ahora = () => new Date();

/**
 * Lee «Records: N  Duplicates: D» de la respuesta de MySQL/MariaDB. Con una sola fila no viene ese
 * texto: affectedRows es 1 si se insertó, 2 si se actualizó y 0 si ya estaba igual.
 */
function contarResultado(res, filas) {
  const m = /Duplicates:\s*(\d+)/.exec(res.info || '');
  const repetidas = m ? Number(m[1]) : filas === 1 && res.affectedRows !== 1 ? 1 : 0;
  return { nuevas: filas - repetidas, existentes: repetidas };
}

/** Contador por tabla para el registro de importaciones. */
const registro = new Map();
function anotar(tabla, { nuevas, existentes }) {
  const r = registro.get(tabla) || { inicio: ahora(), nuevas: 0, existentes: 0 };
  r.nuevas += nuevas;
  r.existentes += existentes;
  r.fin = ahora();
  registro.set(tabla, r);
}

/**
 * INSERT multi-fila por lotes. `actualizar` = columnas que se reescriben si la fila ya existe
 * (ON DUPLICATE KEY UPDATE); si está vacío se usa INSERT IGNORE.
 */
async function insertar(bd, tabla, columnas, filas, actualizar = []) {
  if (!filas.length) return;
  const cols = columnas.map((c) => `\`${c}\``).join(', ');
  for (const lote of trozos(filas)) {
    const sql = actualizar.length
      ? `INSERT INTO \`${tabla}\` (${cols}) VALUES ? ON DUPLICATE KEY UPDATE ${actualizar.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`
      : `INSERT IGNORE INTO \`${tabla}\` (${cols}) VALUES ?`;
    const [res] = await bd.query(sql, [lote]);
    anotar(tabla, actualizar.length ? contarResultado(res, lote.length) : { nuevas: res.affectedRows, existentes: lote.length - res.affectedRows });
  }
}

/** Mapa id_origen → id para las filas de `tabla` con esos id_origen. */
async function idsPorOrigen(bd, tabla, origenes) {
  const mapa = new Map();
  for (const lote of trozos([...new Set(origenes)], 5000)) {
    const [filas] = await bd.query(`SELECT id, id_origen FROM \`${tabla}\` WHERE id_origen IN (?)`, [lote]);
    for (const f of filas) mapa.set(f.id_origen, f.id);
  }
  return mapa;
}

/** SELECT en el origen con una lista grande de ids, por partes. */
async function leerPorIds(origen, sql, ids) {
  const todas = [];
  for (const lote of trozos(ids, 5000)) {
    const [filas] = await origen.query(sql, [lote]);
    todas.push(...filas);
  }
  return todas;
}

// ---------- conexión ----------

const origen = await mysql.createConnection({
  host: env.ORIGEN_HOST, port: Number(env.ORIGEN_PUERTO || 3306), user: env.ORIGEN_USUARIO,
  password: env.ORIGEN_CLAVE || '', database: env.ORIGEN_NOMBRE, charset: 'utf8mb4',
});
const bd = await mysql.createConnection({
  host: env.BD_HOST, port: Number(env.BD_PUERTO || 3306), user: env.BD_USUARIO,
  password: env.BD_CLAVE || '', database: env.BD_NOMBRE, charset: 'utf8mb4',
});

try {
  // ================= 1. Contenido =================
  console.log('Leyendo catálogos del destino…');
  const [grados] = await bd.query('SELECT id, id_nivel_origen FROM grados WHERE id_nivel_origen IS NOT NULL');
  const gradoDeNivel = new Map(grados.map((g) => [g.id_nivel_origen, g.id]));
  const areas = Object.keys(MATERIA_DE_AREA).map(Number);

  console.log('Eligiendo libros (uno por grado y asignatura)…');
  const [candidatos] = await origen.query(
    `SELECT a.idasignatura AS id, a.nombreasignatura AS nombre, a.area_idarea AS area, a.nivel_idnivel AS nivel,
            COUNT(p.id) AS jugables
       FROM asignatura a
       JOIN temas t ON t.id_asignatura = a.idasignatura AND t.estado = 1
       JOIN preguntas p ON p.id_tema = t.id AND p.estado = 1 AND p.id_tipo_pregunta IN (3, 5)
      WHERE a.estado = '1' AND a.area_idarea IN (?) AND a.nivel_idnivel IN (?)
      GROUP BY a.idasignatura`,
    [areas, [...gradoDeNivel.keys()]],
  );
  const libros = elegirLibros(candidatos.map((c) => ({
    ...c, jugables: Number(c.jugables), grado: gradoDeNivel.get(c.nivel) ?? null, materia: materiaDeArea(c.area),
  })));
  const idsLibros = libros.map((l) => l.id);
  console.log(`  ${libros.length} libros elegidos.`);

  // Series
  const nombresSerie = [...new Set(libros.map((l) => serieDeNombre(l.nombre)).filter(Boolean))];
  await insertar(bd, 'series', ['nombre'], nombresSerie.map((n) => [cortar(n, 100)]));
  const [series] = await bd.query('SELECT id, nombre FROM series');
  const idSerie = new Map(series.map((s) => [s.nombre.toLowerCase(), s.id]));

  // Libros
  await insertar(bd, 'libros', ['id_origen', 'nombre', 'serie_id', 'grado_id', 'materia_id', 'activo'],
    libros.map((l) => [l.id, cortar(limpiarTexto(l.nombre), 200, false), idSerie.get(serieDeNombre(l.nombre)?.toLowerCase()) ?? null, l.grado, l.materia, 1]),
    ['nombre', 'serie_id', 'grado_id', 'materia_id', 'activo']);
  const idLibro = await idsPorOrigen(bd, 'libros', idsLibros);

  // Temas
  console.log('Leyendo temas, preguntas y opciones del origen…');
  const temasOrigen = await leerPorIds(origen,
    'SELECT id, nombre_tema, id_asignatura, unidad FROM temas WHERE estado = 1 AND id_asignatura IN (?) ORDER BY id', idsLibros);
  await insertar(bd, 'temas', ['id_origen', 'libro_id', 'unidad', 'nombre'],
    temasOrigen.map((t) => [t.id, idLibro.get(t.id_asignatura), t.unidad >= -128 && t.unidad <= 127 ? t.unidad : null,
      cortar(limpiarTexto(t.nombre_tema) || 'Sin nombre', 350, false)]),
    ['libro_id', 'unidad', 'nombre']);
  const idTema = await idsPorOrigen(bd, 'temas', temasOrigen.map((t) => t.id));

  // Preguntas y opciones
  const preguntasOrigen = (await leerPorIds(origen,
    `SELECT p.id, p.id_tema, p.id_tipo_pregunta AS tipo, p.descripcion, p.img_pregunta
       FROM preguntas p JOIN temas t ON t.id = p.id_tema AND t.estado = 1
      WHERE p.estado = 1 AND t.id_asignatura IN (?) ORDER BY p.id`, idsLibros))
    .filter((p) => TIPOS_PREGUNTA.has(p.tipo));
  const opcionesOrigen = await leerPorIds(origen,
    `SELECT id_opcion_pregunta AS id, id_pregunta, opcion, img_opcion, tipo
       FROM opciones_preguntas WHERE id_pregunta IN (?) ORDER BY id_pregunta, id_opcion_pregunta`,
    preguntasOrigen.map((p) => p.id));
  const opcionesDe = new Map();
  for (const o of opcionesOrigen) {
    if (!opcionesDe.has(o.id_pregunta)) opcionesDe.set(o.id_pregunta, []);
    opcionesDe.get(o.id_pregunta).push(o);
  }
  console.log(`  ${temasOrigen.length} temas, ${preguntasOrigen.length} preguntas, ${opcionesOrigen.length} opciones.`);

  console.log('Escribiendo preguntas…');
  await insertar(bd, 'preguntas', ['id_origen', 'tema_id', 'tipo_id', 'enunciado', 'imagen', 'estado', 'observacion'],
    preguntasOrigen.map((p) => {
      const { estado, observacion } = clasificarPregunta({
        tipo: p.tipo, enunciado: p.descripcion, imagen: p.img_pregunta,
        opciones: (opcionesDe.get(p.id) || []).map((o) => ({ texto: o.opcion, imagen: o.img_opcion, correcta: o.tipo === 1 })),
      });
      return [p.id, idTema.get(p.id_tema), p.tipo, limpiarTexto(p.descripcion), cortar(p.img_pregunta?.trim(), 350), estado, cortar(observacion, 200)];
    }),
    ['tema_id', 'tipo_id', 'enunciado', 'imagen', 'estado', 'observacion']);
  const idPregunta = await idsPorOrigen(bd, 'preguntas', preguntasOrigen.map((p) => p.id));

  console.log('Escribiendo opciones…');
  const filasOpciones = [];
  for (const [idOrigen, lista] of opcionesDe) {
    lista.forEach((o, i) => filasOpciones.push([o.id, idPregunta.get(idOrigen), Math.min(i, 127),
      cortar(limpiarOpcion(o.opcion), 350, false), cortar(o.img_opcion?.trim(), 250), o.tipo === 1 ? 1 : 0]));
  }
  await insertar(bd, 'opciones', ['id_origen', 'pregunta_id', 'orden', 'texto', 'imagen', 'correcta'], filasOpciones,
    ['pregunta_id', 'orden', 'texto', 'imagen', 'correcta']);

  // ================= 2. Juegos =================
  console.log('Eligiendo juegos…');
  const [juegosCandidatos] = await origen.query(
    `SELECT j.id_juego AS id, j.id_tipo_juego AS tipo, j.grado AS gradoTexto,
            (SELECT COUNT(*) FROM j_contenido_juegos c WHERE c.id_juego = j.id_juego AND c.estado = 1) AS elementos
       FROM j_juegos j WHERE j.estado = 1 AND j.id_tipo_juego IN (?)`, [TIPOS_JUEGO]);
  const juegos = elegirJuegos(juegosCandidatos.map((j) => ({ ...j, elementos: Number(j.elementos), grado: gradoDeTexto(j.gradoTexto) })));
  const idsJuegos = juegos.map((j) => j.id);
  const gradoJuego = new Map(juegos.map((j) => [j.id, j.grado]));

  const juegosOrigen = await leerPorIds(origen,
    `SELECT id_juego, id_tipo_juego, nombre_juego, descripcion_juego, consigna, destrezas, imagen_juego
       FROM j_juegos WHERE id_juego IN (?)`, idsJuegos);
  const elementosOrigen = await leerPorIds(origen,
    `SELECT id_contenido_juego AS id, id_juego, imagen, pregunta, respuesta, descripcion
       FROM j_contenido_juegos WHERE estado = 1 AND id_juego IN (?) ORDER BY id_juego, id_contenido_juego`, idsJuegos);
  const opcionesJuego = elementosOrigen.length ? await leerPorIds(origen,
    `SELECT id_opcion_contenido AS id, id_contenido_juegos AS elemento, nombre_opcion, imagen_opcion, tipo_opcion
       FROM j_opciones_contenidos WHERE estado = 1 AND id_contenido_juegos IN (?) ORDER BY id_opcion_contenido`,
    elementosOrigen.map((e) => e.id)) : [];
  const temasJuego = await leerPorIds(origen, 'SELECT id_juego, id_tema FROM j_temas_por_juego WHERE id_juego IN (?)', idsJuegos);

  const elementosPorJuego = new Map();
  for (const e of elementosOrigen) elementosPorJuego.set(e.id_juego, (elementosPorJuego.get(e.id_juego) || 0) + 1);

  await insertar(bd, 'juegos', ['id_origen', 'tipo_id', 'grado_id', 'nombre', 'descripcion', 'consigna', 'destrezas', 'imagen', 'estado'],
    juegosOrigen.map((j) => [j.id_juego, j.id_tipo_juego, gradoJuego.get(j.id_juego),
      cortar(limpiarTexto(j.nombre_juego) || 'Juego sin nombre', 250, false), cortar(limpiarTexto(j.descripcion_juego), 450),
      cortar(limpiarTexto(j.consigna), 450), limpiarTexto(j.destrezas) || null, cortar(j.imagen_juego?.trim(), 300),
      estadoJuego(elementosPorJuego.get(j.id_juego) || 0)]),
    ['tipo_id', 'grado_id', 'nombre', 'descripcion', 'consigna', 'destrezas', 'imagen', 'estado']);
  const idJuego = await idsPorOrigen(bd, 'juegos', idsJuegos);

  const ordenEnJuego = new Map();
  await insertar(bd, 'juego_elementos', ['id_origen', 'juego_id', 'orden', 'pregunta', 'respuesta', 'descripcion', 'imagen'],
    elementosOrigen.map((e) => {
      const orden = ordenEnJuego.get(e.id_juego) || 0;
      ordenEnJuego.set(e.id_juego, orden + 1);
      return [e.id, idJuego.get(e.id_juego), orden, cortar(limpiarTexto(e.pregunta), 350), cortar(limpiarTexto(e.respuesta), 200),
        cortar(limpiarTexto(e.descripcion), 450), cortar(e.imagen?.trim(), 350)];
    }),
    ['juego_id', 'orden', 'pregunta', 'respuesta', 'descripcion', 'imagen']);
  const idElemento = await idsPorOrigen(bd, 'juego_elementos', elementosOrigen.map((e) => e.id));

  await insertar(bd, 'juego_opciones', ['id_origen', 'elemento_id', 'texto', 'imagen', 'correcta'],
    opcionesJuego.map((o) => [o.id, idElemento.get(o.elemento), cortar(limpiarOpcion(o.nombre_opcion), 350, false),
      cortar(o.imagen_opcion?.trim(), 300), o.tipo_opcion === 1 ? 1 : 0]),
    ['elemento_id', 'texto', 'imagen', 'correcta']);

  // Solo se enlazan los temas que ya se importaron con los libros.
  await insertar(bd, 'juego_temas', ['juego_id', 'tema_id'],
    temasJuego.filter((t) => idTema.has(t.id_tema)).map((t) => [idJuego.get(t.id_juego), idTema.get(t.id_tema)]));

  // ================= 3. Personas ficticias =================
  console.log('Creando instituciones, cursos y usuarios de prueba…');
  const LOS_ANDES = ['Unidad Educativa de Prueba Los Andes', 'Quito'];
  const COSTA_AZUL = ['Escuela de Prueba Costa Azul', 'Guayaquil'];
  await insertar(bd, 'instituciones', ['nombre', 'ciudad'], [LOS_ANDES, COSTA_AZUL], ['ciudad']);
  const [insts] = await bd.query('SELECT id, nombre FROM instituciones WHERE nombre IN (?)', [[LOS_ANDES[0], COSTA_AZUL[0]]]);
  const idInst = { andes: insts.find((i) => i.nombre === LOS_ANDES[0]).id, costa: insts.find((i) => i.nombre === COSTA_AZUL[0]).id };

  // usuario, nombres, apellidos, rol, institución, cursos (grados), avatar, emoji
  const PERSONAS = [
    ['admin.prueba', 'Administración', 'De Prueba', 3, 'andes', [], '#334155', null],
    ['docente.prueba', 'Lucía', 'Docente Prueba', 2, 'andes', ['g4', 'g8'], '#047857', '🍎'],
    ['docente2.prueba', 'Andrés', 'Docente Prueba', 2, 'costa', ['bgu1'], '#0e7490', '📚'],
    ['est.g1', 'Mateo', 'Estudiante Prueba', 1, 'andes', ['g1'], '#f59e0b', '🐣'],
    ['est.g4', 'Valentina', 'Estudiante Prueba', 1, 'andes', ['g4'], '#db2777', '🦄'],
    ['est.g7', 'Sebastián', 'Estudiante Prueba', 1, 'andes', ['g7'], '#2563eb', '🚀'],
    ['est.g8', 'Camila', 'Estudiante Prueba', 1, 'andes', ['g8'], '#7c3aed', '🎧'],
    ['est.g10', 'Joaquín', 'Estudiante Prueba', 1, 'andes', ['g10'], '#059669', '⚽'],
    ['est.bgu1', 'Isabella', 'Estudiante Prueba', 1, 'costa', ['bgu1'], '#dc2626', '🎨'],
    ['est.bgu3', 'Daniel', 'Estudiante Prueba', 1, 'costa', ['bgu3'], '#0f766e', null],
  ];

  const cursosNecesarios = [...new Set(PERSONAS.flatMap(([, , , , inst, cursos]) => cursos.map((g) => `${inst}|${g}`)))];
  await insertar(bd, 'cursos', ['institucion_id', 'grado_id', 'paralelo', 'periodo'],
    cursosNecesarios.map((c) => { const [inst, g] = c.split('|'); return [idInst[inst], g, 'A', PERIODO]; }));
  const [cursos] = await bd.query('SELECT id, institucion_id, grado_id FROM cursos WHERE institucion_id IN (?) AND paralelo = ? AND periodo = ?',
    [[idInst.andes, idInst.costa], 'A', PERIODO]);
  const idCurso = (inst, g) => cursos.find((c) => c.institucion_id === idInst[inst] && c.grado_id === g)?.id;

  const hash = await bcrypt.hash(CLAVE_PRUEBA, 10);
  await insertar(bd, 'usuarios', ['usuario', 'clave_hash', 'nombres', 'apellidos', 'email', 'rol_id', 'institucion_id', 'avatar', 'emoji', 'activo'],
    PERSONAS.map(([usuario, nombres, apellidos, rol, inst, , avatar, emoji]) =>
      [usuario, hash, nombres, apellidos, `${usuario}@prueba.prolipa.local`, rol, idInst[inst], avatar, emoji, 1]),
    ['clave_hash', 'nombres', 'apellidos', 'email', 'rol_id', 'institucion_id', 'avatar', 'emoji', 'activo']);
  const [usuarios] = await bd.query('SELECT id, usuario FROM usuarios WHERE usuario IN (?)', [PERSONAS.map((p) => p[0])]);
  const idUsuario = new Map(usuarios.map((u) => [u.usuario, u.id]));

  await insertar(bd, 'curso_usuarios', ['curso_id', 'usuario_id'],
    PERSONAS.flatMap(([usuario, , , , inst, grados]) => grados.map((g) => [idCurso(inst, g), idUsuario.get(usuario)])));

  // Progreso de ejemplo para est.g4 (misma forma que progresoInicial de la app).
  const dia = hoy();
  const progreso = {
    ...progresoInicial(),
    xp: 145,
    monedas: 52,
    racha: { actual: 3, mejor: 4, ultimoDia: dia },
    xpHoy: { dia, xp: 35 },
    lecciones: {
      'g4-u1-l1': { estrellas: 3, veces: 2, fecha: dia },
      'g4-u1-l3': { estrellas: 2, veces: 1, fecha: dia },
    },
    insignias: { 'primer-paso': dia, 'racha-3': dia },
  };
  await insertar(bd, 'progresos', ['usuario_id', 'datos', 'actualizado'],
    [[idUsuario.get('est.g4'), JSON.stringify(progreso), ahora()]], ['datos', 'actualizado']);

  // ================= 4. Registro y resumen =================
  await insertar(bd, 'importaciones', ['inicio', 'fin', 'tabla', 'filas', 'nota'],
    [...registro].map(([tabla, r]) => [r.inicio, r.fin, tabla, r.nuevas,
      cortar(`${NOTA}: ${r.nuevas + r.existentes} procesadas, ${r.nuevas} nuevas, ${r.existentes} ya existían`, 250)]));

  console.log('\n=== Resumen ===');
  const tablas = ['series', 'libros', 'temas', 'preguntas', 'opciones', 'juegos', 'juego_elementos', 'juego_opciones',
    'juego_temas', 'instituciones', 'cursos', 'usuarios', 'curso_usuarios', 'progresos', 'importaciones'];
  for (const t of tablas) {
    const [[{ n }]] = await bd.query(`SELECT COUNT(*) AS n FROM \`${t}\``);
    const r = registro.get(t);
    console.log(`${t.padEnd(16)} ${String(n).padStart(7)}${r ? `   (esta vez: ${r.nuevas} nuevas, ${r.existentes} ya existían)` : ''}`);
  }
  const [porEstado] = await bd.query('SELECT estado, COUNT(*) AS n FROM preguntas GROUP BY estado ORDER BY estado');
  console.log('\nPreguntas por estado:', porEstado.map((e) => `${e.estado}=${e.n}`).join(', '));
  const [motivos] = await bd.query(`SELECT observacion, COUNT(*) AS n FROM preguntas WHERE observacion IS NOT NULL GROUP BY observacion ORDER BY n DESC`);
  for (const m of motivos) console.log(`  · ${m.observacion}: ${m.n}`);
  const [porJuego] = await bd.query('SELECT tipo_id, estado, COUNT(*) AS n FROM juegos GROUP BY tipo_id, estado');
  console.log('\nJuegos por tipo:', porJuego.map((j) => `${j.tipo_id}/${j.estado}=${j.n}`).join(', '));
  const [porLibro] = await bd.query(
    `SELECT l.grado_id, l.materia_id, l.nombre, COUNT(p.id) AS preguntas, SUM(p.estado = 'apta') AS aptas
       FROM libros l JOIN grados g ON g.id = l.grado_id
       LEFT JOIN temas t ON t.libro_id = l.id LEFT JOIN preguntas p ON p.tema_id = t.id
      GROUP BY l.id ORDER BY g.numero, l.materia_id`);
  console.log('\nLibros por grado y asignatura:');
  for (const l of porLibro) console.log(`  ${l.grado_id.padEnd(5)} ${l.materia_id.padEnd(15)} ${l.nombre}  (${l.preguntas} preguntas, ${l.aptas ?? 0} aptas)`);
  console.log(`\nUsuarios de prueba (clave «${CLAVE_PRUEBA}»): ${PERSONAS.map((p) => p[0]).join(', ')}`);
} finally {
  await origen.end();
  await bd.end();
}
