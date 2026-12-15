// Plugin de Vite: monta la API (/api/*) dentro de `npm run dev` y `npm run preview`, con el mismo
// código que usan las funciones de Vercel (api/*.js). Las variables BD_*, SESION_SECRETO, FIREBASE_CUENTA_SERVICIO y AZURE_VOZ_* se leen
// de .env.local solo en el servidor (no llevan prefijo VITE_, así que nunca llegan al navegador).
import { loadEnv } from 'vite';

const PREFIJOS = ['BD_', 'SESION_', 'FIREBASE_CUENTA_', 'AZURE_VOZ_', 'VOZ_'];

function cargarVariables(modo, carpeta) {
  const env = loadEnv(modo, carpeta, PREFIJOS);
  for (const [clave, valor] of Object.entries(env)) {
    if (process.env[clave] === undefined) process.env[clave] = valor;
  }
}

async function middleware(req, res, siguiente) {
  try {
    const { atenderNode } = await import('./nodo.js'); // perezoso: el build no carga mysql2
    // connect ya quitó «/api» de req.url (montado con prefijo).
    await atenderNode(req, res, new URL(req.url || '/', 'http://localhost').pathname);
  } catch (e) {
    siguiente(e);
  }
}

export function apiProlipa() {
  const montar = (servidor) => {
    cargarVariables(servidor.config.mode, servidor.config.envDir || servidor.config.root);
    servidor.middlewares.use('/api', middleware);
  };
  return {
    name: 'prolipa-api',
    configureServer: montar,
    configurePreviewServer: montar,
  };
}
