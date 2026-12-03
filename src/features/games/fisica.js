// Física mínima de una esfera en un laberinto 2D (funciones puras, sin DOM → fáciles de probar).
// Unidades: píxeles lógicos del tablero y segundos.

export const TABLERO = { ancho: 360, alto: 460, radio: 14 };
export const ACELERACION = 1100; // px/s² con la entrada al máximo
export const VEL_MAX = 520; // px/s
const FRICCION = 2.2; // amortiguación por segundo
const REBOTE = 0.45; // energía que conserva al chocar

const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

/**
 * Avanza la simulación `dt` segundos.
 * entrada = { ax, ay } en el rango -1..1 (inclinación, teclas o arrastre).
 * Devuelve { pos, vel, impacto } donde impacto es la rapidez del choque más fuerte (0 si no chocó).
 */
export function paso({ pos, vel }, entrada, dt, paredes = [], tablero = TABLERO) {
  const r = tablero.radio;
  let vx = vel.x + limitar(entrada.ax, -1, 1) * ACELERACION * dt;
  let vy = vel.y + limitar(entrada.ay, -1, 1) * ACELERACION * dt;
  const amort = Math.exp(-FRICCION * dt);
  vx *= amort;
  vy *= amort;
  const rapidez = Math.hypot(vx, vy);
  if (rapidez > VEL_MAX) {
    vx = (vx / rapidez) * VEL_MAX;
    vy = (vy / rapidez) * VEL_MAX;
  }
  let x = pos.x + vx * dt;
  let y = pos.y + vy * dt;
  let impacto = 0;

  // Bordes del tablero
  if (x < r) {
    impacto = Math.max(impacto, Math.abs(vx));
    x = r;
    vx = Math.abs(vx) * REBOTE;
  } else if (x > tablero.ancho - r) {
    impacto = Math.max(impacto, Math.abs(vx));
    x = tablero.ancho - r;
    vx = -Math.abs(vx) * REBOTE;
  }
  if (y < r) {
    impacto = Math.max(impacto, Math.abs(vy));
    y = r;
    vy = Math.abs(vy) * REBOTE;
  } else if (y > tablero.alto - r) {
    impacto = Math.max(impacto, Math.abs(vy));
    y = tablero.alto - r;
    vy = -Math.abs(vy) * REBOTE;
  }

  // Paredes internas (rectángulos): se empuja la esfera fuera y se refleja la velocidad normal.
  for (const p of paredes) {
    const cx = limitar(x, p.x, p.x + p.w);
    const cy = limitar(y, p.y, p.y + p.h);
    let dx = x - cx;
    let dy = y - cy;
    let d = Math.hypot(dx, dy);
    if (d >= r) continue;
    if (d === 0) {
      // El centro quedó dentro del rectángulo: salir por el lado más cercano.
      const lados = [
        [x - p.x, -1, 0],
        [p.x + p.w - x, 1, 0],
        [y - p.y, 0, -1],
        [p.y + p.h - y, 0, 1],
      ].sort((a, b) => a[0] - b[0]);
      [, dx, dy] = lados[0];
      d = 0;
      x = dx ? (dx < 0 ? p.x - r : p.x + p.w + r) : x;
      y = dy ? (dy < 0 ? p.y - r : p.y + p.h + r) : y;
    } else {
      dx /= d;
      dy /= d;
      x = cx + dx * r;
      y = cy + dy * r;
    }
    const vn = vx * dx + vy * dy; // componente normal (negativa = hacia la pared)
    if (vn < 0) {
      impacto = Math.max(impacto, -vn);
      vx -= (1 + REBOTE) * vn * dx;
      vy -= (1 + REBOTE) * vn * dy;
    }
  }
  return { pos: { x, y }, vel: { x: vx, y: vy }, impacto };
}

/** Índice de la zona (rectángulo) que contiene el centro de la esfera, o -1. */
export function zonaTocada(pos, zonas) {
  return zonas.findIndex((z) => pos.x >= z.x && pos.x <= z.x + z.w && pos.y >= z.y && pos.y <= z.y + z.h);
}

/**
 * Convierte la inclinación del dispositivo en entrada -1..1.
 * gamma: izquierda/derecha · beta: adelante/atrás (respecto a la posición de calibración).
 * anguloPantalla: 0, 90, 180 o 270 (screen.orientation.angle) para que "abajo" sea siempre abajo.
 */
export function inclinacionAEntrada({ beta, gamma }, base = { beta: 0, gamma: 0 }, anguloPantalla = 0, sensibilidad = 25) {
  const ax0 = limitar((gamma - base.gamma) / sensibilidad, -1, 1);
  const ay0 = limitar((beta - base.beta) / sensibilidad, -1, 1);
  switch (((anguloPantalla % 360) + 360) % 360) {
    case 90:
      return { ax: ay0, ay: -ax0 };
    case 180:
      return { ax: -ax0, ay: -ay0 };
    case 270:
      return { ax: -ay0, ay: ax0 };
    default:
      return { ax: ax0, ay: ay0 };
  }
}

/** ¿La lectura del acelerómetro es una sacudida? (aceleración sin gravedad en m/s²) */
export function esSacudida(a, umbral = 10) {
  if (!a || a.x == null) return false;
  return Math.hypot(a.x || 0, a.y || 0, a.z || 0) > umbral;
}

/**
 * Detector de sacudidas para eventos devicemotion. Funciona aunque el equipo no entregue
 * `acceleration` (muchos Android la envían en null o en ceros): en ese caso usa el cambio brusco
 * de `accelerationIncludingGravity` entre dos lecturas seguidas.
 * Devuelve (evento) => boolean.
 */
export function crearDetectorSacudida({ umbral = 10, umbralCambio = 13 } = {}) {
  let previo = null;
  return ({ acceleration: a, accelerationIncludingGravity: g } = {}) => {
    if (esSacudida(a, umbral)) return true;
    if (!g || g.x == null) return false;
    const actual = { x: g.x || 0, y: g.y || 0, z: g.z || 0 };
    const cambio = previo ? Math.hypot(actual.x - previo.x, actual.y - previo.y, actual.z - previo.z) : 0;
    previo = actual;
    return cambio > umbralCambio;
  };
}

/** Zonas de respuesta repartidas en la franja superior del tablero. */
export function zonasRespuesta(n, tablero = TABLERO) {
  const margen = 10;
  const sep = 10;
  const w = (tablero.ancho - margen * 2 - sep * (n - 1)) / n;
  return Array.from({ length: n }, (_, i) => ({ x: margen + i * (w + sep), y: 14, w, h: 78 }));
}

/** Laberintos predefinidos (las paredes empiezan debajo de la franja de respuestas). */
export const MAPAS = [
  [
    { x: 0, y: 190, w: 130, h: 16 },
    { x: 230, y: 190, w: 130, h: 16 },
    { x: 110, y: 300, w: 140, h: 16 },
  ],
  [
    { x: 0, y: 220, w: 220, h: 16 },
    { x: 150, y: 320, w: 210, h: 16 },
  ],
  [
    { x: 70, y: 180, w: 16, h: 130 },
    { x: 274, y: 180, w: 16, h: 130 },
    { x: 130, y: 250, w: 100, h: 16 },
  ],
];
