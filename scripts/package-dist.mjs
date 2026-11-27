// Empaqueta la carpeta dist/ en release/aula-aventura-v<versión>.zip
// para copiarla a un servidor escolar, memoria USB o hosting estático.
import { readFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
if (!existsSync('dist')) { console.error('No existe dist/. Ejecuta primero npm run build'); process.exit(1); }
mkdirSync('release', { recursive: true });
const out = `release/aula-aventura-v${version}.zip`;
if (existsSync(out)) rmSync(out);

try {
  if (process.platform === 'win32') {
    execSync(`powershell -NoProfile -Command "Compress-Archive -Path 'dist/*' -DestinationPath '${out}' -Force"`, { stdio: 'inherit' });
  } else {
    execSync(`cd dist && zip -qr ../${out} .`, { stdio: 'inherit' });
  }
  console.log(`✔ Paquete listo: ${out}`);
} catch {
  console.error('No se pudo comprimir automáticamente. Copia la carpeta dist/ tal cual: es la app completa.');
  process.exit(1);
}
