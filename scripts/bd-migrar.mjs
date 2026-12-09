// Aplica a la base remota «innovacion_prolipa» los cambios de basedatos/migraciones/*.sql, en orden.
// Cada migración debe ser idempotente (CREATE TABLE IF NOT EXISTS, ALTER … IF NOT EXISTS…), así que
// se puede ejecutar varias veces sin perder datos. A diferencia de basedatos/esquema.sql, NO borra nada.
//
// Uso:  node scripts/bd-migrar.mjs      (lee BD_* de .env.local)
import { readdir, readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';

process.loadEnvFile('.env.local');
const env = process.env;
const faltan = ['BD_HOST', 'BD_USUARIO', 'BD_NOMBRE'].filter((k) => !env[k]);
if (faltan.length) {
  console.error(`Faltan variables en .env.local: ${faltan.join(', ')}`);
  process.exit(1);
}

const carpeta = new URL('../basedatos/migraciones/', import.meta.url);
const archivos = (await readdir(carpeta)).filter((f) => f.endsWith('.sql')).sort();
const bd = await mysql.createConnection({
  host: env.BD_HOST, port: Number(env.BD_PUERTO || 3306), user: env.BD_USUARIO,
  password: env.BD_CLAVE || '', database: env.BD_NOMBRE, charset: 'utf8mb4', multipleStatements: true,
});
try {
  for (const f of archivos) {
    await bd.query(await readFile(new URL(f, carpeta), 'utf8'));
    console.log(`✔ ${f}`);
  }
} finally {
  await bd.end();
}
