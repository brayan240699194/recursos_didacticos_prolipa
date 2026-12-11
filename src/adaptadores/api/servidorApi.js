// Adaptador de cuentas (puertos/cuentas.js) sobre la API propia: /api/... junto a la app.
// La URL se arma con document.baseURI, así funciona en la raíz del sitio. En hosting estático sin
// API las llamadas fallan y la app muestra un aviso amable.

const ESPERA_MS = 8000;
const SIN_CONEXION = 'No hay conexión con el servidor.';

const urlApi = (ruta) => new URL(`api/${ruta}`, typeof document !== 'undefined' ? document.baseURI : 'http://localhost/').toString();

function errorCon(mensaje, estado) {
  const e = new Error(mensaje);
  e.estado = estado;
  return e;
}

/** fetch con tiempo máximo. Devuelve { estado, cuerpo }; lanza con el mensaje de la API si no es 2xx (salvo `aceptar`). */
async function pedir(ruta, { metodo = 'GET', token, cuerpo, aceptar = [] } = {}) {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), ESPERA_MS);
  let r;
  try {
    r = await fetch(urlApi(ruta), {
      method: metodo,
      headers: {
        Accept: 'application/json',
        ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
      signal: control.signal,
      cache: 'no-store',
    });
  } catch {
    throw errorCon(SIN_CONEXION, 0);
  } finally {
    clearTimeout(reloj);
  }
  let datos = null;
  try {
    datos = await r.json();
  } catch {
    // Sin JSON (p. ej. el index.html de un hosting sin API): se trata como servidor no disponible.
    if (r.ok) throw errorCon(SIN_CONEXION, 0);
  }
  if (!r.ok && !aceptar.includes(r.status)) {
    const mensaje = typeof datos?.error === 'string' && datos.error ? datos.error : r.status >= 500 || r.status === 404 ? SIN_CONEXION : 'No se pudo completar la solicitud.';
    throw errorCon(mensaje, r.status);
  }
  return { estado: r.status, cuerpo: datos || {} };
}

export async function salud() {
  return (await pedir('salud')).cuerpo;
}

export async function iniciarSesion(usuario, clave) {
  const { cuerpo } = await pedir('sesion', { metodo: 'POST', cuerpo: { usuario, clave } });
  if (!cuerpo.token || !cuerpo.usuario) throw errorCon(SIN_CONEXION, 0);
  return cuerpo;
}

export async function leerProgreso(token) {
  const { cuerpo } = await pedir('progreso', { token });
  return { datos: cuerpo.datos ?? null, actualizado: cuerpo.actualizado ?? null };
}

export async function guardarProgreso(token, datos, actualizado) {
  const { estado, cuerpo } = await pedir('progreso', { metodo: 'PUT', token, cuerpo: { datos, actualizado }, aceptar: [409] });
  if (estado === 409) return { conflicto: true, datos: cuerpo.datos ?? null, actualizado: cuerpo.actualizado ?? null };
  return { guardado: true, actualizado: cuerpo.actualizado ?? actualizado };
}

export async function miCurso(token) {
  const { cuerpo } = await pedir('mi-curso', { token });
  return { grado: cuerpo.grado ?? null, materias: Array.isArray(cuerpo.materias) ? cuerpo.materias : null };
}

export async function cursosDocente(token) {
  const { cuerpo } = await pedir('cursos', { token });
  return { rol: cuerpo.rol || 'docente', cursos: Array.isArray(cuerpo.cursos) ? cuerpo.cursos : [] };
}

export async function tokenPanelFirebase(token) {
  const { cuerpo } = await pedir('panel-firebase', { metodo: 'POST', token });
  if (typeof cuerpo.token !== 'string' || !cuerpo.token) throw new Error('El servidor no devolvió el acceso al panel.');
  return cuerpo.token;
}

export async function guardarMateriasCurso(token, curso, materias) {
  const { cuerpo } = await pedir('cursos', { metodo: 'PUT', token, cuerpo: { curso, materias } });
  return { curso: cuerpo.curso ?? curso, materias: Array.isArray(cuerpo.materias) ? cuerpo.materias : materias };
}

export async function enviarResultado(token, intento) {
  const { cuerpo } = await pedir('reportes', { metodo: 'POST', token, cuerpo: intento });
  return { guardado: cuerpo.guardado === true };
}

export async function reporteDocente(token, filtros = {}) {
  const q = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  const { cuerpo } = await pedir(`reportes${q.size ? `?${q}` : ''}`, { token });
  const cat = cuerpo.catalogo || {};
  return {
    rol: cuerpo.rol || 'docente',
    filas: Array.isArray(cuerpo.filas) ? cuerpo.filas : [],
    limite: cuerpo.limite ?? 0,
    catalogo: { cursos: Array.isArray(cat.cursos) ? cat.cursos : [], estudiantes: Array.isArray(cat.estudiantes) ? cat.estudiantes : [] },
  };
}

export async function preguntasBanco({ grado, materia, cantidad = 10 }) {
  const q = new URLSearchParams({ grado, materia, cantidad: String(cantidad) });
  const { cuerpo } = await pedir(`banco?${q}`);
  return { preguntas: Array.isArray(cuerpo.preguntas) ? cuerpo.preguntas : [], total: cuerpo.total ?? 0 };
}

export async function materiasBanco(grado) {
  const { cuerpo } = await pedir(`banco-materias?${new URLSearchParams({ grado })}`);
  return { materias: Array.isArray(cuerpo.materias) ? cuerpo.materias : [] };
}
