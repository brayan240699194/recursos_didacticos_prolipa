// Conexión a la base remota MariaDB «innovacion_prolipa».
// El pool se crea la primera vez que se usa y se reutiliza entre invocaciones (en Vercel, mientras
// la función siga «caliente»). Las credenciales salen SOLO de variables de entorno.
import mysql from 'mysql2/promise';

const CLAVE_GLOBAL = Symbol.for('prolipa.poolBd');

/** Devuelve el pool (perezoso). Lanza un error con `code: 'SIN_CONFIGURACION'` si faltan variables. */
export function pool() {
  if (globalThis[CLAVE_GLOBAL]) return globalThis[CLAVE_GLOBAL];
  const { BD_HOST, BD_PUERTO, BD_USUARIO, BD_CLAVE, BD_NOMBRE } = process.env;
  if (!BD_HOST || !BD_USUARIO || !BD_NOMBRE) {
    const error = new Error('Faltan las variables BD_HOST, BD_USUARIO o BD_NOMBRE.');
    error.code = 'SIN_CONFIGURACION';
    throw error;
  }
  globalThis[CLAVE_GLOBAL] = mysql.createPool({
    host: BD_HOST,
    port: Number(BD_PUERTO) || 3306,
    user: BD_USUARIO,
    password: BD_CLAVE || '',
    database: BD_NOMBRE,
    charset: 'utf8mb4',
    timezone: 'Z', // DATETIME se guarda y se lee en UTC
    connectionLimit: 3,
    maxIdle: 3,
    idleTimeout: 60_000,
    connectTimeout: 8_000,
    enableKeepAlive: true,
    waitForConnections: true,
    queueLimit: 20,
  });
  return globalThis[CLAVE_GLOBAL];
}

/** Consulta parametrizada (los `?` se escapan en el cliente; admite `IN (?)` y `LIMIT ?`). */
export async function consultar(sql, parametros = []) {
  const [filas] = await pool().query(sql, parametros);
  return filas;
}

/** Ejecuta `fn(consultar)` dentro de una transacción; deshace si algo falla. */
export async function transaccion(fn) {
  const conexion = await pool().getConnection();
  try {
    await conexion.beginTransaction();
    const resultado = await fn(async (sql, parametros = []) => (await conexion.query(sql, parametros))[0]);
    await conexion.commit();
    return resultado;
  } catch (error) {
    try { await conexion.rollback(); } catch { /* la conexión pudo haberse perdido */ }
    throw error;
  } finally {
    conexion.release();
  }
}

export const bdPorDefecto = { consultar, transaccion };
