// Reglas puras de las cuentas Prolipa: perfil local a partir de la cuenta, qué progreso gana
// (local o en la nube) y conversión del banco de preguntas en una actividad «opcion-multiple».

const COLOR_HEX = /^#[0-9a-f]{6}$/i;
const fecha = (iso) => {
  const t = Date.parse(iso || '');
  return Number.isNaN(t) ? 0 : t;
};

/**
 * Perfil local para una cuenta. `grado` queda en null si la cuenta no trae uno que exista en el
 * currículo (la pantalla pide elegirlo).
 */
export function perfilDesdeCuenta(usuario, { gradosValidos = [], id, ahora = new Date(), colorDefecto = '#6366f1' } = {}) {
  const nombre = (String(usuario?.nombres || '').trim().split(/\s+/)[0] || String(usuario?.usuario || 'Estudiante')).slice(0, 20);
  const emoji = typeof usuario?.emoji === 'string' && usuario.emoji.trim() ? usuario.emoji.trim() : '';
  return {
    id,
    nombre,
    avatar: COLOR_HEX.test(usuario?.avatar || '') ? usuario.avatar : colorDefecto,
    grado: gradosValidos.includes(usuario?.grado) ? usuario.grado : null,
    ...(emoji ? { emoji } : {}),
    creado: ahora.toISOString(),
    cuenta: datosCuenta(usuario),
  };
}

/** Lo que el perfil local guarda de la cuenta (nunca el token). */
export const datosCuenta = (usuario) => ({ id: usuario.id, usuario: usuario.usuario, rol: usuario.rol || 'estudiante' });

/**
 * ¿Puede el perfil cambiar su grado a mano? Los estudiantes con cuenta no: su grado lo asigna su
 * curso. Docentes y administradores sí (para revisar otros grados).
 */
export const gradoEditable = (perfil) => !perfil?.cuenta || perfil.cuenta.rol !== 'estudiante';

/** Grado del perfil al volver a entrar: el del curso si es válido (cambia cada año); si no, el que tenía. */
export const gradoAlEntrar = (perfil, usuario, gradosValidos = []) =>
  gradosValidos.includes(usuario?.grado) ? usuario.grado : perfil?.grado;

/** Busca el perfil local enlazado a una cuenta. */
export const perfilDeCuenta = (perfiles, usuario) => perfiles.find((p) => p.cuenta && String(p.cuenta.id) === String(usuario?.id)) || null;

/**
 * Decide qué progreso conservar.
 *  - 'remoto': adoptar el de la nube (más reciente, o el local nunca cambió).
 *  - 'local':  el local es más reciente: hay que subirlo.
 *  - 'igual':  no hay nada que hacer.
 */
export function elegirProgreso(local, remoto) {
  const tLocal = fecha(local?.actualizado);
  const tRemoto = remoto?.datos ? fecha(remoto.actualizado) : 0;
  if (!remoto?.datos) return tLocal ? 'local' : 'igual';
  if (!tLocal) return 'remoto';
  if (tRemoto > tLocal) return 'remoto';
  if (tLocal > tRemoto) return 'local';
  return 'igual';
}

/** Progreso local a partir del de la nube (completa los campos que falten con `base`). */
export const progresoDesdeRemoto = (base, remoto) => ({ ...base, ...remoto.datos, actualizado: remoto.actualizado || remoto.datos?.actualizado || null });

/** Marca el progreso como cambiado ahora (para saber cuál es más reciente). */
export const marcarActualizado = (progreso, ahora = new Date()) => (progreso ? { ...progreso, actualizado: ahora.toISOString() } : progreso);

/** Preguntas válidas del banco, en el formato de «opcion-multiple» (las opciones no se mezclan). */
export function preguntasValidas(lista) {
  const ok = [];
  for (const p of Array.isArray(lista) ? lista : []) {
    const pregunta = String(p?.pregunta ?? '').trim();
    const opciones = Array.isArray(p?.opciones) ? p.opciones.map((o) => String(o ?? '').trim()) : [];
    if (!pregunta || opciones.length < 2 || opciones.length > 6 || opciones.some((o) => !o)) continue;
    if (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= opciones.length) continue;
    const explicacion = String(p.explicacion ?? '').trim();
    ok.push({ pregunta, opciones, correcta: p.correcta, ...(explicacion ? { explicacion } : {}) });
  }
  return ok;
}

/** Actividad lista para ActivityRenderer con las preguntas del banco. */
export function actividadDesdeBanco(lista, nombreMateria = '') {
  return {
    tipo: 'opcion-multiple',
    titulo: 'Preguntas de tus libros Prolipa',
    instruccion: `Responde preguntas de ${nombreMateria ? `tus libros de ${nombreMateria}` : 'tus libros'}. ¡Rápido y en racha ganas más puntos!`,
    preguntas: preguntasValidas(lista),
  };
}

/** ¿La materia tiene preguntas en el banco? (respuesta de materiasBanco) */
export const materiaConBanco = (materias, materiaId) => (Array.isArray(materias) ? materias : []).some((m) => m?.id === materiaId && Number(m.preguntas) > 0);
