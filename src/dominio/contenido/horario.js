// Programación de actividades: el docente decide desde cuándo (`desde`) y hasta cuándo (`hasta`) se
// puede jugar una actividad. Son fechas y horas locales del equipo, tal como las da
// <input type="datetime-local"> ("2026-12-10T08:00"). Sin fechas, la actividad está siempre abierta.

const enMs = (v) => {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
};

export const tieneHorario = (a) => Boolean(a?.desde || a?.hasta);

/** 'pronto' (aún no se abre) | 'abierta' | 'cerrada' (ya pasó la hora de cierre). */
export function estadoHorario(a, ahora) {
  const desde = enMs(a?.desde);
  const hasta = enMs(a?.hasta);
  if (desde != null && ahora < desde) return 'pronto';
  if (hasta != null && ahora >= hasta) return 'cerrada';
  return 'abierta';
}

export const actividadAbierta = (a, ahora) => estadoHorario(a, ahora) === 'abierta';

/**
 * Deja en la lección solo las actividades abiertas a esta hora. Devuelve la misma lección si no
 * cambia nada (así los juegos en curso no se reinician), o null si todas sus actividades están cerradas.
 */
export function leccionEnHorario(leccion, ahora) {
  const acts = leccion?.actividades;
  if (!Array.isArray(acts) || !acts.some(tieneHorario)) return leccion;
  const abiertas = acts.filter((a) => actividadAbierta(a, ahora));
  if (abiertas.length === acts.length) return leccion;
  return abiertas.length ? { ...leccion, actividades: abiertas } : null;
}

/** Recorre todas las actividades programadas del currículo. */
function* programadas(data) {
  for (const g of data?.grados || [])
    for (const u of g.unidades || [])
      for (const l of u.lecciones || []) for (const a of l.actividades || []) if (tieneHorario(a)) yield a;
}

/** Momento (ms) del próximo cambio de horario después de `ahora`, o null si no hay ninguno. */
export function proximoCambioHorario(data, ahora) {
  let proximo = null;
  for (const a of programadas(data))
    for (const t of [enMs(a.desde), enMs(a.hasta)]) if (t != null && t > ahora && (proximo == null || t < proximo)) proximo = t;
  return proximo;
}

/** Firma del estado de todos los horarios: cambia solo cuando algo se abre o se cierra. */
export function firmaHorarios(data, ahora) {
  let firma = '';
  for (const a of programadas(data)) firma += estadoHorario(a, ahora)[0];
  return firma;
}

/** Problemas de la programación de una actividad (lista vacía = bien). */
export function problemasHorario(a) {
  const p = [];
  const desde = enMs(a?.desde);
  const hasta = enMs(a?.hasta);
  if (a?.desde && desde == null) p.push('la fecha de apertura no es válida');
  if (a?.hasta && hasta == null) p.push('la fecha de cierre no es válida');
  if (desde != null && hasta != null && hasta <= desde) p.push('la fecha de cierre debe ser después de la de apertura');
  return p;
}
