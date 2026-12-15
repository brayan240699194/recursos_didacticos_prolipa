// Rutas de la API (salud, sesion, progreso, mi-curso, cursos, panel-firebase, banco…), independientes del framework:
//   manejar({ metodo, ruta, consulta, cuerpo, cabeceras }) → { estado, datos, cabeceras? }
// Las usan las funciones de Vercel (api/*.js) y el middleware de Vite (servidor/vite.js).
// `crearApi({ bd, ahora, aleatorio, firmarFirebase })` permite inyectar una base falsa en las pruebas.
import bcrypt from 'bcryptjs';
import { bdPorDefecto } from './bd.js';
import { crearToken, verificarToken, tokenDeCabecera } from './token.js';
import { crearTokenFirebase } from './firebase.js';
import { REGLAS, bloqueoRestante, clavesDeIntento, ipDe, mensajeBloqueo, trasFallo } from './limite.js';
import { LIMITE_FILAS, filaDeReporte, leerFiltros, validarIntento } from './reportes.js';
import {
  agruparOpciones, gradoValido, leerCantidad, materiaConFormato, mezclar, preguntaDeFilas,
} from './banco.js';
import { configVoz as configVozPorDefecto, huellaDe, sintetizarAzure } from './voz.js';
import { claveVoz, esHuellaVoz, inicioDeMes, partesDeClave } from '../src/dominio/voz/vozNatural.js';

export const MAX_PROGRESO_BYTES = 500 * 1024;
const MARGEN_FUTURO_MS = 24 * 60 * 60 * 1000; // un reloj adelantado más de un día no se acepta

export const MENSAJES = {
  bd: 'No se pudo conectar con la base de datos.',
  credenciales: 'Usuario o contraseña incorrectos.',
  faltanCredenciales: 'Escribe tu usuario y tu contraseña.',
  sesion: 'Tu sesión terminó. Vuelve a entrar.',
  metodo: 'Esta acción no está permitida.',
  noExiste: 'No encontramos lo que buscas.',
  interno: 'Ocurrió un error en el servidor. Intenta de nuevo.',
  configuracion: 'El servidor no está configurado todavía.',
  soloDocentes: 'Esta sección es solo para docentes.',
  vozSinConfigurar: 'La voz natural no está configurada.',
  vozTexto: 'Ese texto no se puede leer con la voz natural.',
  vozLimite: 'Se alcanzó el límite mensual de la voz natural.',
  vozServicio: 'El servicio de voz no respondió.',
  cursoAjeno: 'Ese curso no está entre los tuyos.',
  materiasCurso: 'La lista de asignaturas no es válida.',
};

export const MAX_MATERIAS_CURSO = 60;
const ROLES_DOCENTES = new Set(['docente', 'admin']);

// Hash bcrypt de una clave que nadie conoce: si el usuario no existe se compara igual contra él,
// así la respuesta tarda lo mismo y no revela qué usuarios existen.
const HASH_FICTICIO = '$2b$10$UzWsDIP5wbtwc83d1dbrV.8uRjPhXdqG0b0pavveiWP1h8R6Kq7r2';

const SIN_CACHE = { 'Cache-Control': 'no-store' };
const respuesta = (estado, datos, cabeceras) => ({ estado, datos, ...(cabeceras ? { cabeceras } : {}) });
const error = (estado, mensaje, cabeceras) => respuesta(estado, { error: mensaje }, cabeceras);
const metodoNoPermitido = (permitidos) =>
  error(405, MENSAJES.metodo, { Allow: permitidos.join(', '), ...SIN_CACHE });

const CODIGOS_CONEXION = new Set([
  'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EHOSTUNREACH', 'ECONNRESET', 'EAI_AGAIN',
  'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'ER_CON_COUNT_ERROR',
  'POOL_CLOSED', 'PROTOCOL_SEQUENCE_TIMEOUT',
]);
export const esErrorDeConexion = (e) => Boolean(e && (CODIGOS_CONEXION.has(e.code) || e.fatal === true));

const esObjetoPlano = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const aISO = (v) => (v ? new Date(v).toISOString() : null);

/** Lee `{ datos, actualizado }` del cuerpo del PUT. Devuelve `{ error }` o `{ datos, fecha }`. */
export function validarProgreso(cuerpo, ahora = Date.now()) {
  if (!esObjetoPlano(cuerpo) || !esObjetoPlano(cuerpo.datos)) {
    return { error: 'El progreso no tiene el formato esperado.' };
  }
  const texto = JSON.stringify(cuerpo.datos);
  if (Buffer.byteLength(texto, 'utf8') >= MAX_PROGRESO_BYTES) {
    return { error: 'El progreso es demasiado grande para guardarlo.' };
  }
  const fecha = typeof cuerpo.actualizado === 'string' ? new Date(cuerpo.actualizado) : null;
  if (!fecha || Number.isNaN(fecha.getTime()) || fecha.getTime() > ahora + MARGEN_FUTURO_MS) {
    return { error: 'La fecha del progreso no es válida.' };
  }
  return { datos: cuerpo.datos, texto, fecha };
}

/** Lee `{ curso, materias }` del cuerpo del PUT /cursos. Devuelve `{ error }` o `{ curso, materias }`. */
export function validarMateriasCurso(cuerpo) {
  const curso = Number(cuerpo?.curso);
  if (!Number.isInteger(curso) || curso <= 0) return { error: MENSAJES.cursoAjeno };
  const lista = cuerpo?.materias;
  if (!Array.isArray(lista) || lista.length > MAX_MATERIAS_CURSO || !lista.every(materiaConFormato)) {
    return { error: MENSAJES.materiasCurso };
  }
  return { curso, materias: [...new Set(lista)].sort() };
}

const textoCampo = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function crearApi({
  bd = bdPorDefecto, ahora = () => Date.now(), aleatorio = Math.random, firmarFirebase = crearTokenFirebase,
  configVoz = configVozPorDefecto, sintetizar = sintetizarAzure,
} = {}) {
  const { consultar, transaccion } = bd;

  /** Usuario de la sesión o null. */
  function sesionDe(cabeceras) {
    const token = tokenDeCabecera(cabeceras?.authorization);
    return token ? verificarToken(token, { ahora: ahora() }) : null;
  }

  /**
   * Curso más reciente del usuario: `{ grado, materias }`. `materias` es la lista que asignó el
   * docente, o null si no asignó ninguna (el curso ve todas las asignaturas del grado).
   */
  async function cursoDe(uid) {
    const [curso] = await consultar(
      `SELECT c.id, c.grado_id FROM curso_usuarios cu JOIN cursos c ON c.id = cu.curso_id
        WHERE cu.usuario_id = ? ORDER BY c.periodo DESC, c.id DESC LIMIT 1`,
      [uid],
    );
    if (!curso) return { grado: null, materias: null };
    const filas = await consultar('SELECT materia_id FROM curso_materias WHERE curso_id = ? ORDER BY materia_id', [curso.id]);
    return { grado: curso.grado_id || null, materias: filas.length ? filas.map((f) => f.materia_id) : null };
  }

  /** Usuario activo de la sesión con su rol (leído de la base, no del token) o `{ respuesta }` de error. */
  async function usuarioDeSesion(cabeceras) {
    const yo = sesionDe(cabeceras);
    if (!yo) return { respuesta: error(401, MENSAJES.sesion, SIN_CACHE) };
    const [u] = await consultar(
      `SELECT u.activo, u.institucion_id, r.codigo AS rol
         FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = ? LIMIT 1`,
      [yo.uid],
    );
    if (!u || Number(u.activo) !== 1) return { respuesta: error(401, MENSAJES.sesion, SIN_CACHE) };
    return { uid: yo.uid, rol: u.rol, institucion: u.institucion_id ?? null };
  }

  /**
   * Condición SQL con los cursos que administra la persona: el docente, los suyos
   * (curso_usuarios); el administrador, todos los de su institución.
   */
  function cursosQueAdministra({ uid, rol, institucion }) {
    if (rol === 'admin') return institucion == null ? { sql: '1 = 1', p: [] } : { sql: 'c.institucion_id = ?', p: [institucion] };
    return { sql: 'c.id IN (SELECT curso_id FROM curso_usuarios WHERE usuario_id = ?)', p: [uid] };
  }

  async function salud(metodo) {
    if (metodo !== 'GET') return metodoNoPermitido(['GET']);
    try {
      await consultar('SELECT 1 AS ok');
      return respuesta(200, { ok: true, bd: true }, SIN_CACHE);
    } catch (e) {
      console.error('[api] salud:', e.code || e.message);
      return respuesta(503, { ok: false, error: MENSAJES.bd }, SIN_CACHE);
    }
  }

  /** Lee los contadores de fallos de las claves del intento: { usuario?: fila, ip?: fila }. */
  async function leerIntentos(claves) {
    const filas = await consultar(
      'SELECT clave, fallos, primer_fallo, bloqueado_hasta FROM intentos_acceso WHERE clave IN (?)',
      [Object.values(claves)],
    );
    return Object.fromEntries(Object.entries(claves).map(([tipo, clave]) => [tipo, filas.find((f) => f.clave === clave)]));
  }

  async function registrarFallo(claves, filas) {
    for (const [tipo, clave] of Object.entries(claves)) {
      const nuevo = trasFallo(filas[tipo], ahora(), REGLAS[tipo]);
      await consultar(
        `INSERT INTO intentos_acceso (clave, fallos, primer_fallo, bloqueado_hasta) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE fallos = VALUES(fallos), primer_fallo = VALUES(primer_fallo),
                                 bloqueado_hasta = VALUES(bloqueado_hasta)`,
        [clave, nuevo.fallos, nuevo.primer_fallo, nuevo.bloqueado_hasta],
      );
    }
  }

  async function sesion(metodo, cuerpo, cabeceras, ipSocket) {
    if (metodo !== 'POST') return metodoNoPermitido(['POST']);
    const usuario = textoCampo(cuerpo?.usuario, 40);
    const clave = typeof cuerpo?.clave === 'string' ? cuerpo.clave.slice(0, 200) : '';
    if (!usuario || !clave) return error(400, MENSAJES.faltanCredenciales, SIN_CACHE);

    // Límite de intentos: si el usuario o la IP están bloqueados, ni se revisa la contraseña.
    const claves = clavesDeIntento(usuario, ipDe(cabeceras, ipSocket));
    const intentos = await leerIntentos(claves);
    const restante = Math.max(...Object.values(intentos).map((f) => bloqueoRestante(f, ahora())), 0);
    if (restante > 0) {
      return error(429, mensajeBloqueo(restante), { ...SIN_CACHE, 'Retry-After': String(Math.ceil(restante / 1000)) });
    }

    const [fila] = await consultar(
      `SELECT u.id, u.usuario, u.clave_hash, u.nombres, u.apellidos, u.avatar, u.emoji, u.activo,
              r.codigo AS rol
         FROM usuarios u JOIN roles r ON r.id = u.rol_id
        WHERE u.usuario = ? LIMIT 1`,
      [usuario],
    );
    const coincide = await bcrypt.compare(clave, fila?.clave_hash || HASH_FICTICIO);
    if (!fila || !coincide || Number(fila.activo) !== 1) {
      await registrarFallo(claves, intentos);
      return error(401, MENSAJES.credenciales, SIN_CACHE);
    }
    // Acierto: se perdonan los fallos de ese usuario (los de la IP siguen contando).
    if (intentos.usuario) await consultar('DELETE FROM intentos_acceso WHERE clave = ?', [claves.usuario]);
    const curso = await cursoDe(fila.id);
    await consultar('UPDATE usuarios SET ultimo_ingreso = NOW() WHERE id = ?', [fila.id]);
    const token = crearToken({ uid: fila.id, rol: fila.rol }, { ahora: ahora() });
    return respuesta(200, {
      token,
      usuario: {
        id: fila.id,
        usuario: fila.usuario,
        nombres: fila.nombres,
        apellidos: fila.apellidos,
        rol: fila.rol,
        grado: curso.grado,
        materias: curso.materias,
        avatar: fila.avatar || null,
        emoji: fila.emoji || null,
      },
    }, SIN_CACHE);
  }

  async function progreso(metodo, cuerpo, cabeceras) {
    if (metodo !== 'GET' && metodo !== 'PUT') return metodoNoPermitido(['GET', 'PUT']);
    const yo = sesionDe(cabeceras);
    if (!yo) return error(401, MENSAJES.sesion, SIN_CACHE);

    if (metodo === 'GET') {
      const [fila] = await consultar(
        `SELECT u.activo, p.datos, p.actualizado
           FROM usuarios u LEFT JOIN progresos p ON p.usuario_id = u.id
          WHERE u.id = ? LIMIT 1`,
        [yo.uid],
      );
      if (!fila || Number(fila.activo) !== 1) return error(401, MENSAJES.sesion, SIN_CACHE);
      return respuesta(200, { datos: leerDatos(fila.datos), actualizado: aISO(fila.actualizado) }, SIN_CACHE);
    }

    const valido = validarProgreso(cuerpo, ahora());
    if (valido.error) return error(400, valido.error, SIN_CACHE);
    return transaccion(async (q) => {
      const [usuario] = await q('SELECT activo FROM usuarios WHERE id = ? LIMIT 1', [yo.uid]);
      if (!usuario || Number(usuario.activo) !== 1) return error(401, MENSAJES.sesion, SIN_CACHE);
      const [actual] = await q(
        'SELECT datos, actualizado FROM progresos WHERE usuario_id = ? FOR UPDATE', [yo.uid],
      );
      if (actual && new Date(actual.actualizado).getTime() > valido.fecha.getTime()) {
        return respuesta(409, { datos: leerDatos(actual.datos), actualizado: aISO(actual.actualizado) }, SIN_CACHE);
      }
      await q(
        `INSERT INTO progresos (usuario_id, datos, actualizado) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE datos = VALUES(datos), actualizado = VALUES(actualizado)`,
        [yo.uid, valido.texto, valido.fecha],
      );
      return respuesta(200, { guardado: true, actualizado: valido.fecha.toISOString() }, SIN_CACHE);
    });
  }

  async function miCurso(metodo, cabeceras) {
    if (metodo !== 'GET') return metodoNoPermitido(['GET']);
    const yo = await usuarioDeSesion(cabeceras);
    if (yo.respuesta) return yo.respuesta;
    return respuesta(200, await cursoDe(yo.uid), SIN_CACHE);
  }

  /**
   * POST: token personalizado de Firebase para que el docente (o admin de institución) use el panel
   * completo. uid `prolipa-<id>` y reclamo `prolipa` = rol, que firestore.rules acepta como administrador.
   */
  async function panelFirebase(metodo, cabeceras) {
    if (metodo !== 'POST') return metodoNoPermitido(['POST']);
    const yo = await usuarioDeSesion(cabeceras);
    if (yo.respuesta) return yo.respuesta;
    if (!ROLES_DOCENTES.has(yo.rol)) return error(403, MENSAJES.soloDocentes, SIN_CACHE);
    const token = firmarFirebase(`prolipa-${yo.uid}`, { prolipa: yo.rol }, { ahora: ahora() });
    return respuesta(200, { token }, SIN_CACHE);
  }

  /** GET: cursos del docente con sus asignaturas · PUT { curso, materias }: reemplaza las asignaturas. */
  async function cursos(metodo, cuerpo, cabeceras) {
    if (metodo !== 'GET' && metodo !== 'PUT') return metodoNoPermitido(['GET', 'PUT']);
    const yo = await usuarioDeSesion(cabeceras);
    if (yo.respuesta) return yo.respuesta;
    if (!ROLES_DOCENTES.has(yo.rol)) return error(403, MENSAJES.soloDocentes, SIN_CACHE);
    const alcance = cursosQueAdministra(yo);

    if (metodo === 'GET') {
      const filas = await consultar(
        `SELECT c.id, c.grado_id, g.nombre AS grado_nombre, c.paralelo, c.periodo, i.nombre AS institucion,
                (SELECT COUNT(*) FROM curso_usuarios cu
                   JOIN usuarios u ON u.id = cu.usuario_id AND u.activo = 1
                   JOIN roles r ON r.id = u.rol_id AND r.codigo = 'estudiante'
                  WHERE cu.curso_id = c.id) AS estudiantes
           FROM cursos c
           JOIN grados g ON g.id = c.grado_id
           JOIN instituciones i ON i.id = c.institucion_id
          WHERE ${alcance.sql}
          ORDER BY c.periodo DESC, g.numero, c.paralelo
          LIMIT 200`,
        alcance.p,
      );
      const asignadas = new Map(filas.map((f) => [f.id, []]));
      if (filas.length) {
        const materias = await consultar(
          'SELECT curso_id, materia_id FROM curso_materias WHERE curso_id IN (?) ORDER BY materia_id',
          [filas.map((f) => f.id)],
        );
        for (const m of materias) asignadas.get(m.curso_id)?.push(m.materia_id);
      }
      return respuesta(200, {
        rol: yo.rol,
        cursos: filas.map((f) => ({
          id: f.id,
          grado: f.grado_id,
          gradoNombre: f.grado_nombre,
          paralelo: f.paralelo,
          periodo: f.periodo,
          institucion: f.institucion,
          estudiantes: Number(f.estudiantes) || 0,
          materias: asignadas.get(f.id) || [],
        })),
      }, SIN_CACHE);
    }

    const valido = validarMateriasCurso(cuerpo);
    if (valido.error) return error(400, valido.error, SIN_CACHE);
    return transaccion(async (q) => {
      const [curso] = await q(`SELECT c.id FROM cursos c WHERE c.id = ? AND ${alcance.sql} LIMIT 1`, [valido.curso, ...alcance.p]);
      if (!curso) return error(404, MENSAJES.cursoAjeno, SIN_CACHE);
      await q('DELETE FROM curso_materias WHERE curso_id = ?', [valido.curso]);
      if (valido.materias.length) {
        await q(
          'INSERT INTO curso_materias (curso_id, materia_id, asignado_por) VALUES ?',
          [valido.materias.map((m) => [valido.curso, m, yo.uid])],
        );
      }
      return respuesta(200, { curso: valido.curso, materias: valido.materias }, SIN_CACHE);
    });
  }

  /**
   * POST (estudiante): guarda el resultado de un juego terminado; repetir el mismo `idCliente` no duplica.
   * GET (docente o admin): resultados de los cursos que administra, con filtros curso, materia, desde y hasta.
   */
  async function reportes(metodo, cuerpo, cabeceras, consulta) {
    if (metodo !== 'GET' && metodo !== 'POST') return metodoNoPermitido(['GET', 'POST']);
    const yo = await usuarioDeSesion(cabeceras);
    if (yo.respuesta) return yo.respuesta;

    if (metodo === 'POST') {
      const valido = validarIntento(cuerpo, ahora());
      if (valido.error) return error(400, valido.error, SIN_CACHE);
      const f = valido.fila;
      const [curso] = await consultar(
        `SELECT c.id, c.grado_id FROM curso_usuarios cu JOIN cursos c ON c.id = cu.curso_id
          WHERE cu.usuario_id = ? ORDER BY c.periodo DESC, c.id DESC LIMIT 1`,
        [yo.uid],
      );
      await consultar(
        `INSERT INTO reportes_juego
           (usuario_id, curso_id, id_cliente, leccion_id, leccion_titulo, actividad_indice, actividad_tipo, actividad_titulo,
            materia_id, materia_nombre, grado_id, inicio, fin, segundos, aciertos, total, puntaje_max, puntaje, practica)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE id = id`,
        [yo.uid, curso?.id ?? null, f.idCliente, f.leccionId, f.leccionTitulo, f.actividadIndice, f.actividadTipo, f.actividadTitulo,
          f.materiaId, f.materiaNombre, f.gradoId || curso?.grado_id || '', f.inicio, f.fin, f.segundos, f.aciertos, f.total,
          f.puntajeMax, f.puntaje, f.practica],
      );
      return respuesta(200, { guardado: true }, SIN_CACHE);
    }

    if (!ROLES_DOCENTES.has(yo.rol)) return error(403, MENSAJES.soloDocentes, SIN_CACHE);
    const alcance = cursosQueAdministra(yo);
    const filtros = leerFiltros(consulta);
    const condiciones = [alcance.sql];
    const params = [...alcance.p];
    if (filtros.institucion) { condiciones.push('c.institucion_id = ?'); params.push(filtros.institucion); }
    if (filtros.grado) { condiciones.push('c.grado_id = ?'); params.push(filtros.grado); }
    if (filtros.estudiante) { condiciones.push('r.usuario_id = ?'); params.push(filtros.estudiante); }
    if (filtros.curso) { condiciones.push('c.id = ?'); params.push(filtros.curso); }
    if (filtros.materia) { condiciones.push('r.materia_id = ?'); params.push(filtros.materia); }
    if (filtros.desde) { condiciones.push('r.fin >= ?'); params.push(`${filtros.desde} 00:00:00`); }
    if (filtros.hasta) { condiciones.push('r.fin < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(`${filtros.hasta} 00:00:00`); }
    const filas = await consultar(
      `SELECT r.id, r.usuario_id, u.usuario, u.nombres, u.apellidos, c.id AS curso_id, c.paralelo, g.nombre AS grado_nombre,
              i.nombre AS institucion, r.materia_id, r.materia_nombre, r.leccion_titulo, r.actividad_tipo, r.actividad_titulo,
              r.inicio, r.fin, r.segundos, r.aciertos, r.total, r.puntaje_max, r.puntaje, r.practica
         FROM reportes_juego r
         JOIN usuarios u ON u.id = r.usuario_id
         JOIN cursos c ON c.id = r.curso_id
         JOIN grados g ON g.id = c.grado_id
         JOIN instituciones i ON i.id = c.institucion_id
        WHERE ${condiciones.join(' AND ')}
        ORDER BY r.fin DESC
        LIMIT ${LIMITE_FILAS}`,
      params,
    );
    // Opciones de los filtros: los cursos y estudiantes que esta persona puede ver (el administrador ve todos los de su institución).
    const cursosVisibles = await consultar(
      `SELECT c.id, c.institucion_id, i.nombre AS institucion, c.grado_id, g.nombre AS grado_nombre, c.paralelo
         FROM cursos c
         JOIN grados g ON g.id = c.grado_id
         JOIN instituciones i ON i.id = c.institucion_id
        WHERE ${alcance.sql}
        ORDER BY i.nombre, g.numero, c.paralelo
        LIMIT 500`,
      alcance.p,
    );
    const estudiantes = await consultar(
      `SELECT u.id, u.usuario, u.nombres, u.apellidos, cu.curso_id
         FROM curso_usuarios cu
         JOIN cursos c ON c.id = cu.curso_id
         JOIN usuarios u ON u.id = cu.usuario_id AND u.activo = 1
         JOIN roles ro ON ro.id = u.rol_id AND ro.codigo = 'estudiante'
        WHERE ${alcance.sql}
        ORDER BY u.apellidos, u.nombres
        LIMIT 3000`,
      alcance.p,
    );
    return respuesta(200, {
      rol: yo.rol,
      filas: filas.map(filaDeReporte),
      limite: LIMITE_FILAS,
      catalogo: {
        cursos: cursosVisibles.map((c) => ({ id: c.id, institucionId: c.institucion_id, institucion: c.institucion, gradoId: c.grado_id, grado: c.grado_nombre, paralelo: c.paralelo })),
        estudiantes: estudiantes.map((e) => ({ id: e.id, usuario: e.usuario, nombre: [e.nombres, e.apellidos].filter(Boolean).join(' ') || e.usuario, cursoId: e.curso_id })),
      },
    }, SIN_CACHE);
  }

  async function materiaExiste(id) {
    const [fila] = await consultar('SELECT 1 AS ok FROM materias WHERE id = ? LIMIT 1', [id]);
    return Boolean(fila);
  }

  // Condiciones comunes: preguntas aptas, jugables, de libros activos del grado.
  const DESDE_PREGUNTAS = `
      FROM preguntas p
      JOIN tipos_pregunta tp ON tp.id = p.tipo_id AND tp.para_juego = 1
      JOIN temas t ON t.id = p.tema_id
      JOIN libros l ON l.id = t.libro_id AND l.activo = 1
     WHERE p.estado = 'apta' AND l.grado_id = ?`;

  async function banco(metodo, consulta) {
    if (metodo !== 'GET') return metodoNoPermitido(['GET']);
    const { grado, materia } = consulta;
    const cantidad = leerCantidad(consulta.cantidad);
    if (!gradoValido(grado)) return error(400, 'Ese grado no existe.');
    if (!materiaConFormato(materia)) return error(400, 'Esa asignatura no existe.');
    if (cantidad === null) return error(400, 'La cantidad debe ser un número entre 1 y 30.');
    if (!(await materiaExiste(materia))) return error(400, 'Esa asignatura no existe.');

    const [{ total = 0 } = {}] = await consultar(
      `SELECT COUNT(*) AS total ${DESDE_PREGUNTAS} AND l.materia_id = ?`, [grado, materia],
    );
    // Se piden algunas de más por si alguna resulta mal formada al convertirla.
    const filas = await consultar(
      `SELECT p.id, p.enunciado, p.explicacion, tp.codigo AS tipo, t.nombre AS tema, l.nombre AS libro
         ${DESDE_PREGUNTAS} AND l.materia_id = ?
        ORDER BY RAND() LIMIT ?`,
      [grado, materia, Math.min(cantidad * 2, 60)],
    );
    let preguntas = [];
    if (filas.length) {
      const opciones = agruparOpciones(await consultar(
        `SELECT pregunta_id, orden, texto, correcta FROM opciones
          WHERE pregunta_id IN (?) ORDER BY pregunta_id, orden, id`,
        [filas.map((f) => f.id)],
      ));
      preguntas = mezclar(filas, aleatorio)
        .map((f) => preguntaDeFilas(f, opciones.get(f.id) || [], aleatorio))
        .filter(Boolean)
        .slice(0, cantidad);
    }
    return respuesta(200, { preguntas, total: Number(total) }, SIN_CACHE);
  }

  async function bancoMaterias(metodo, consulta) {
    if (metodo !== 'GET') return metodoNoPermitido(['GET']);
    if (!gradoValido(consulta.grado)) return error(400, 'Ese grado no existe.');
    const filas = await consultar(
      `SELECT m.id, m.nombre, COUNT(*) AS preguntas
         FROM preguntas p
         JOIN tipos_pregunta tp ON tp.id = p.tipo_id AND tp.para_juego = 1
         JOIN temas t ON t.id = p.tema_id
         JOIN libros l ON l.id = t.libro_id AND l.activo = 1
         JOIN materias m ON m.id = l.materia_id
        WHERE p.estado = 'apta' AND l.grado_id = ?
        GROUP BY m.id, m.nombre
        ORDER BY m.nombre`,
      [consulta.grado],
    );
    return respuesta(200, {
      materias: filas.map((f) => ({ id: f.id, nombre: f.nombre, preguntas: Number(f.preguntas) })),
    }, { 'Cache-Control': 'public, max-age=300' });
  }

  /** Respuesta con el audio MP3 (el nombre es la huella del texto: nunca cambia, se guarda para siempre). */
  const audioMp3 = (audio, huella) => respuesta(200, audio, {
    'Content-Type': 'audio/mpeg',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Voz-Huella': huella,
  });

  /**
   * /voz — voz natural (ver dominio/voz/vozNatural.js).
   *   GET  ?h=<huella>              → el audio guardado (sin sesión) o 404.
   *   POST { texto, lang, tono }    → con sesión: lo genera una sola vez con Azure, lo guarda y lo devuelve.
   * Sin configuración, sobre el límite del mes o si Azure falla: 503 y la app usa la voz del navegador.
   */
  async function voz(metodo, consulta, cuerpo, cabeceras) {
    if (metodo === 'GET') {
      const h = String(consulta.h || '');
      if (!esHuellaVoz(h)) return error(404, MENSAJES.noExiste, SIN_CACHE);
      const [fila] = await consultar('SELECT audio FROM voz_audios WHERE huella = ? LIMIT 1', [h]);
      return fila ? audioMp3(Buffer.from(fila.audio), h) : error(404, MENSAJES.noExiste, SIN_CACHE);
    }
    if (metodo !== 'POST') return metodoNoPermitido(['GET', 'POST']);
    if (!sesionDe(cabeceras)) return error(401, MENSAJES.sesion, SIN_CACHE);
    const clave = claveVoz(cuerpo?.texto, String(cuerpo?.lang || 'es-EC'), String(cuerpo?.tono || 'normal'));
    if (!clave) return error(400, MENSAJES.vozTexto, SIN_CACHE);
    const h = huellaDe(clave);
    const [existe] = await consultar('SELECT audio FROM voz_audios WHERE huella = ? LIMIT 1', [h]);
    if (existe) return audioMp3(Buffer.from(existe.audio), h);
    const cfg = configVoz();
    if (!cfg) return error(503, MENSAJES.vozSinConfigurar, SIN_CACHE);
    const { voz: nombreVoz, texto } = partesDeClave(clave);
    const [uso] = await consultar('SELECT COALESCE(SUM(caracteres), 0) AS total FROM voz_audios WHERE creado >= ?', [inicioDeMes(ahora())]);
    if (Number(uso?.total || 0) + texto.length > cfg.limiteMes) return error(503, MENSAJES.vozLimite, SIN_CACHE);
    let audio;
    try {
      audio = await sintetizar(cfg, clave);
    } catch (e) {
      console.error('[api] voz:', e?.estado || e?.message);
      return error(503, MENSAJES.vozServicio, SIN_CACHE);
    }
    await consultar('INSERT IGNORE INTO voz_audios (huella, voz, caracteres, audio) VALUES (?, ?, ?, ?)', [h, nombreVoz, texto.length, audio]);
    return audioMp3(audio, h);
  }

  const RUTAS = {
    '/salud': ({ metodo }) => salud(metodo),
    '/sesion': ({ metodo, cuerpo, cabeceras, ip }) => sesion(metodo, cuerpo, cabeceras, ip),
    '/progreso': ({ metodo, cuerpo, cabeceras }) => progreso(metodo, cuerpo, cabeceras),
    '/mi-curso': ({ metodo, cabeceras }) => miCurso(metodo, cabeceras),
    '/cursos': ({ metodo, cuerpo, cabeceras }) => cursos(metodo, cuerpo, cabeceras),
    '/panel-firebase': ({ metodo, cabeceras }) => panelFirebase(metodo, cabeceras),
    '/reportes': ({ metodo, cuerpo, cabeceras, consulta }) => reportes(metodo, cuerpo, cabeceras, consulta),
    '/banco': ({ metodo, consulta }) => banco(metodo, consulta),
    '/voz': ({ metodo, consulta, cuerpo, cabeceras }) => voz(metodo, consulta, cuerpo, cabeceras),
    '/banco-materias': ({ metodo, consulta }) => bancoMaterias(metodo, consulta),
  };

  return async function manejar({ metodo = 'GET', ruta = '/', consulta = {}, cuerpo = null, cabeceras = {}, ip = null }) {
    const limpia = `/${String(ruta).replace(/^\/+|\/+$/g, '')}`;
    const fn = RUTAS[limpia];
    if (!fn) return error(404, MENSAJES.noExiste);
    try {
      return await fn({ metodo: String(metodo).toUpperCase(), consulta: consulta || {}, cuerpo, cabeceras: cabeceras || {}, ip });
    } catch (e) {
      if (e?.code === 'SIN_CONFIGURACION') {
        console.error('[api] configuración:', e.message);
        return error(503, MENSAJES.configuracion, SIN_CACHE);
      }
      if (esErrorDeConexion(e)) {
        console.error('[api] base de datos:', e.code || e.message);
        return error(503, MENSAJES.bd, SIN_CACHE);
      }
      console.error('[api] error:', e);
      return error(500, MENSAJES.interno, SIN_CACHE);
    }
  };
}

function leerDatos(valor) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'object' && !Buffer.isBuffer(valor)) return valor;
  try {
    return JSON.parse(String(valor));
  } catch {
    return null;
  }
}

export const manejar = crearApi();
