// Reglas de gamificación (funciones puras, sin React → fáciles de probar y ajustar).

export const META_DIARIA_XP = 30;

/** Fecha local en formato YYYY-MM-DD (la racha depende del día del niño, no de UTC). */
export function hoy(fecha = new Date()) {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diasEntre(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** Registra actividad en el día `dia` y devuelve la nueva racha. */
export function actualizarRacha(racha = {}, dia = hoy()) {
  if (!racha.ultimoDia) return { actual: 1, mejor: Math.max(1, racha.mejor || 0), ultimoDia: dia };
  const d = diasEntre(racha.ultimoDia, dia);
  if (d <= 0) return racha;
  const actual = d === 1 ? racha.actual + 1 : 1;
  return { actual, mejor: Math.max(racha.mejor || 0, actual), ultimoDia: dia };
}

/** Racha que se debe mostrar hoy (si ayer no jugó, la racha se rompió). */
export function rachaVigente(racha = {}, dia = hoy()) {
  if (!racha.ultimoDia) return 0;
  return diasEntre(racha.ultimoDia, dia) <= 1 ? racha.actual : 0;
}

/** True si tiene una racha activa que se pierde si hoy no completa nada (jugó ayer, pero hoy aún no). */
export function rachaEnRiesgo(racha = {}, dia = hoy()) {
  return Boolean(racha.ultimoDia) && racha.actual > 0 && diasEntre(racha.ultimoDia, dia) === 1;
}

/** XP ganados en el día `dia` (0 si el último registro es de otro día). */
export function xpDelDia(progreso = {}, dia = hoy()) {
  return progreso.xpHoy?.dia === dia ? progreso.xpHoy.xp : 0;
}

/** Nivel n requiere 50·n·(n-1) XP acumulados: 0, 100, 300, 600, 1000… */
export function nivelDesdeXp(xp = 0) {
  let nivel = 1;
  while (50 * (nivel + 1) * nivel <= xp) nivel++;
  const base = 50 * nivel * (nivel - 1);
  const siguiente = 50 * (nivel + 1) * nivel;
  return { nivel, xpEnNivel: xp - base, xpParaSubir: siguiente - base, progreso: (xp - base) / (siguiente - base) };
}

export function estrellasDesdePuntaje(ratio) {
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.6) return 2;
  return 1;
}

/**
 * Recompensa al terminar una lección.
 * - Primera vez: XP y monedas completas.
 * - Repetición: 50 % de XP; monedas solo por cada estrella nueva conseguida.
 */
export function calcularRecompensa(leccion, previo, estrellas) {
  const xpBase = leccion.xp ?? 20;
  const monedasBase = leccion.monedas ?? 5;
  if (!previo) return { xp: xpBase + (estrellas === 3 ? 5 : 0), monedas: monedasBase };
  const nuevas = Math.max(0, estrellas - previo.estrellas);
  return { xp: Math.round(xpBase / 2), monedas: nuevas * Math.ceil(monedasBase / 3) };
}

/**
 * Evalúa qué insignias se ganaron. Criterios soportados en curriculo-data.json:
 *  { "tipo": "lecciones", "valor": 5 }
 *  { "tipo": "racha", "valor": 3 }
 *  { "tipo": "xp", "valor": 500 }
 *  { "tipo": "perfectas", "valor": 3 }                 (lecciones con 3 estrellas)
 *  { "tipo": "modulo", "modulo": "robotica", "valor": 2 }
 * @param modulosPorLeccion Map leccionId -> modulo
 */
export function evaluarInsignias(catalogo = [], progreso, modulosPorLeccion = new Map()) {
  const completadas = Object.entries(progreso.lecciones || {});
  const ganadas = progreso.insignias || {};
  const cumple = ({ criterio: c }) => {
    switch (c?.tipo) {
      case 'lecciones':
        return completadas.length >= c.valor;
      case 'racha':
        return (progreso.racha?.mejor || 0) >= c.valor;
      case 'xp':
        return (progreso.xp || 0) >= c.valor;
      case 'perfectas':
        return completadas.filter(([, v]) => v.estrellas === 3).length >= c.valor;
      case 'modulo':
        return completadas.filter(([id]) => modulosPorLeccion.get(id) === c.modulo).length >= c.valor;
      default:
        return false;
    }
  };
  return catalogo.filter((ins) => !ganadas[ins.id] && cumple(ins)).map((ins) => ins.id);
}

export function progresoInicial() {
  return {
    xp: 0,
    monedas: 20,
    racha: { actual: 0, mejor: 0, ultimoDia: null },
    xpHoy: { dia: hoy(), xp: 0 },
    lecciones: {},
    insignias: {},
    inventario: [],
    ajustes: { sonido: true, vozLenta: false, letraGrande: false },
  };
}

/** Suma XP actualizando la meta diaria y la racha. */
export function sumarXp(progreso, xp, dia = hoy()) {
  const xpHoy = progreso.xpHoy?.dia === dia ? progreso.xpHoy.xp + xp : xp;
  return {
    ...progreso,
    xp: progreso.xp + xp,
    xpHoy: { dia, xp: xpHoy },
    racha: actualizarRacha(progreso.racha, dia),
  };
}
