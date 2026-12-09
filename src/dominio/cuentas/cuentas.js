// Reglas puras de las cuentas Prolipa: perfil local a partir de la cuenta, qué progreso gana
// (local o en la nube) y grado del perfil.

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
    ...(materiasDeCurso(usuario?.materias) ? { materiasCurso: materiasDeCurso(usuario.materias) } : {}),
  };
}

/** Lista limpia de asignaturas del curso, o null si el docente no asignó ninguna (ve todas). */
export function materiasDeCurso(lista) {
  if (!Array.isArray(lista)) return null;
  const limpia = [...new Set(lista.filter((m) => typeof m === 'string' && m))];
  return limpia.length ? limpia : null;
}

/** Asignaturas a las que se limita el perfil (null = todas). Solo aplica a estudiantes. */
export const filtroDeCurso = (perfil) => (perfil?.cuenta?.rol === 'estudiante' ? materiasDeCurso(perfil.materiasCurso) : null);

/** Perfil con las asignaturas de su curso. Devuelve el mismo objeto si no cambiaron. */
export function conMateriasCurso(perfil, lista) {
  const nueva = materiasDeCurso(lista);
  const actual = materiasDeCurso(perfil?.materiasCurso);
  if (JSON.stringify(nueva) === JSON.stringify(actual)) return perfil;
  if (nueva) return { ...perfil, materiasCurso: nueva };
  const { materiasCurso: _, ...sin } = perfil;
  return sin;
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
