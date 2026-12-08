// Lógica pura de «Linterna en la oscuridad» (sin DOM ni React: se prueba con node:test).
// Escena en unidades del viewBox SVG: 360 × 440. Los objetos escondidos ocupan casillas de una
// rejilla 2 × 3 con un pequeño desplazamiento al azar, así nunca se tapan entre sí.

import { mezclar } from '../comun/utilidades.js';

export const ESCENA_LINTERNA = { ancho: 360, alto: 440 };
/** Caja que ocupa cada objeto (dibujo + etiqueta), centrada en su posición. */
export const OBJETO = { w: 140, h: 112 };
/** Radio del haz de luz (en unidades del viewBox) sin sensor de luz. */
export const RADIO_LUZ = 72;
/** Margen para que el centro del haz no salga de la escena. */
export const MARGEN_LUZ = 18;

// Batería: ~20 s por ronda; en 1.º de Básica dura un 40 % más (los niños leen y exploran despacio).
// Para ajustar la dificultad basta con cambiar estos dos valores (o pasar `actividad.segundosBateria`).
export const SEGUNDOS_BATERIA_BASE = 20;
export const FACTOR_PRIMERO = 1.4;
export const SEGUNDOS_BATERIA = Math.round(SEGUNDOS_BATERIA_BASE * FACTOR_PRIMERO); // 28 s

// Revelado: segundos de luz quieta sobre un objeto para elegirlo, y segundos que tarda en perderse.
export const TIEMPO_REVELAR = 1.2;
export const TIEMPO_OLVIDO = 0.8;

export const TIPOS_OBJETO = ['cofre', 'caja', 'libro', 'osito'];

const COLUMNAS = [90, 270];
const FILAS = [100, 222, 344];
const JITTER_X = 10;
const JITTER_Y = 4;

/** Duración de la pila (s) para una actividad: admite `segundosBateria` (8-120 s) o usa el valor por defecto. */
export function duracionBateria(actividad) {
  const s = Number(actividad?.segundosBateria);
  return Number.isFinite(s) && s >= 8 && s <= 120 ? s : SEGUNDOS_BATERIA;
}

/**
 * Reparte `n` objetos (2-4) en casillas distintas de la rejilla, con tipo de objeto distinto cada uno.
 * Con 2 objetos se ponen en columnas y filas distintas para que haya que buscar por la habitación.
 * Devuelve [{ x, y, tipo }] (centro de la caja de cada objeto).
 */
export function posicionesObjetos(n, aleatorio = Math.random) {
  const cuantos = Math.max(1, Math.min(4, n | 0));
  const casillas = [];
  for (let f = 0; f < FILAS.length; f++) for (let c = 0; c < COLUMNAS.length; c++) casillas.push({ c, f });
  let elegidas = mezclar(casillas, aleatorio).slice(0, cuantos);
  if (cuantos === 2 && (elegidas[0].c === elegidas[1].c || elegidas[0].f === elegidas[1].f)) {
    const otra = casillas.filter((k) => k.c !== elegidas[0].c && k.f !== elegidas[0].f);
    elegidas = [elegidas[0], otra[Math.floor(aleatorio() * otra.length) % otra.length]];
  }
  const tipos = mezclar(TIPOS_OBJETO, aleatorio);
  return elegidas.map((k, idx) => ({
    x: COLUMNAS[k.c] + (aleatorio() * 2 - 1) * JITTER_X,
    y: FILAS[k.f] + (aleatorio() * 2 - 1) * JITTER_Y,
    tipo: tipos[idx % tipos.length],
  }));
}

/** ¿Se solapan las cajas de dos objetos? */
export function seSolapan(a, b, caja = OBJETO) {
  return Math.abs(a.x - b.x) < caja.w && Math.abs(a.y - b.y) < caja.h;
}

/** Mantiene el centro del haz dentro de la escena. */
export function limitarLuz(p, escena = ESCENA_LINTERNA, margen = MARGEN_LUZ) {
  return {
    x: Math.min(escena.ancho - margen, Math.max(margen, p.x)),
    y: Math.min(escena.alto - margen, Math.max(margen, p.y)),
  };
}

/** Mueve el haz con el teclado: `dir` = { x: -1..1, y: -1..1 }, `vel` en unidades por segundo. */
export function moverLuz(p, dir, dt, vel = 230) {
  const largo = Math.hypot(dir.x, dir.y) || 1;
  return limitarLuz({ x: p.x + (dir.x / largo) * vel * dt, y: p.y + (dir.y / largo) * vel * dt });
}

/**
 * Índice del objeto que ilumina el haz (su centro cae dentro de la caja del objeto), o -1.
 * Si toca dos cajas, gana la de centro más cercano. Los descartados no cuentan.
 */
export function objetoBajoLuz(luz, objetos, descartados = [], caja = OBJETO) {
  let mejor = -1;
  let dist = Infinity;
  objetos.forEach((o, k) => {
    if (descartados.includes(k)) return;
    const dx = Math.abs(luz.x - o.x);
    const dy = Math.abs(luz.y - o.y);
    if (dx > caja.w / 2 || dy > caja.h / 2) return;
    const d = Math.hypot(dx, dy);
    if (d < dist) {
      dist = d;
      mejor = k;
    }
  });
  return mejor;
}

/**
 * Avanza el progreso de revelado de cada objeto (0..1): el iluminado sube, los demás bajan suavemente.
 * Devuelve { progresos, completo } con `completo` = índice que llegó a 1 (o -1).
 */
export function avanzarRevelado(progresos, iluminado, dt, { tiempo = TIEMPO_REVELAR, olvido = TIEMPO_OLVIDO } = {}) {
  let completo = -1;
  const nuevos = progresos.map((p, k) => {
    if (k === iluminado) {
      const v = Math.min(1, p + dt / tiempo);
      if (v >= 1) completo = k;
      return v;
    }
    return Math.max(0, p - dt / olvido);
  });
  return { progresos: nuevos, completo };
}

/** Gasta la pila (1 = llena, 0 = vacía) según el tiempo transcurrido. */
export function gastarBateria(bateria, dt, segundos = SEGUNDOS_BATERIA) {
  return Math.max(0, bateria - dt / segundos);
}

/** Multiplicador por racha de aciertos seguidos: ×1, ×1,5, ×2, … hasta ×3. */
export function multiplicadorRacha(racha) {
  return Math.min(3, 1 + Math.max(0, racha - 1) * 0.5);
}

/** Puntos por acierto: 100 base + hasta 100 por batería restante, multiplicado por la racha. */
export function puntosLinterna({ bateria = 0, racha = 1 } = {}) {
  const b = Math.max(0, Math.min(1, bateria));
  return Math.round((100 + 100 * b) * multiplicadorRacha(racha));
}

/**
 * Sensor de luz ambiente: cuanto más oscura la habitación, más grande el haz.
 * ≤ 5 lux → ×1,35 · ≥ 300 lux → ×1 · entre medias, interpolación logarítmica. Sin lectura → ×1.
 */
export function factorLuzAmbiente(lux) {
  if (lux == null || !Number.isFinite(lux)) return 1;
  const OSCURO = 5;
  const CLARO = 300;
  if (lux <= OSCURO) return 1.35;
  if (lux >= CLARO) return 1;
  const t = (Math.log(lux) - Math.log(OSCURO)) / (Math.log(CLARO) - Math.log(OSCURO));
  return 1.35 - 0.35 * t;
}

/** Recorrido de la mano del tutorial (un ocho tumbado alrededor del centro), `t` en segundos. */
export function caminoTutorial(t, escena = ESCENA_LINTERNA) {
  return { x: escena.ancho / 2 + Math.sin(t * 1.3) * 110, y: escena.alto / 2 + Math.sin(t * 2.6) * 60 };
}
