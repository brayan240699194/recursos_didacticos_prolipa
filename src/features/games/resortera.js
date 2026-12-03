// Física pura del juego «Lanza y acierta» (resortera). Sin DOM → se prueba con node:test.
// Unidades: píxeles lógicos de la escena (viewBox) y segundos. El eje y crece hacia abajo.

export const ESCENA = { ancho: 420, alto: 340, suelo: 306 };
/** Punto de reposo de la piedra entre las dos puntas de la resortera. */
export const ANCLA = { x: 64, y: 232 };
export const GRAVEDAD = 620; // px/s²
export const VEL_MAX = 600; // px/s con la resortera estirada al máximo
export const FUERZA_MIN = 0.2; // por debajo no se lanza (evita tiros accidentales)
export const TIRON_MAX = 78; // px que se puede estirar la liga
export const RADIO_PIEDRA = 9;
export const ANG_MIN = 5;
export const ANG_MAX = 80;
export const ALTO_BLOQUE = 20;
export const ANCHO_TORRE = 34;

const limitar = (v, min, max) => Math.max(min, Math.min(max, v));
const rad = (g) => (g * Math.PI) / 180;

/** Velocidad inicial (px/s) para un tiro { angulo (grados sobre la horizontal), fuerza 0..1 }. */
export function velocidadDeTiro({ angulo, fuerza }) {
  const v = limitar(fuerza, 0, 1) * VEL_MAX;
  return { x: Math.cos(rad(angulo)) * v, y: -Math.sin(rad(angulo)) * v };
}

/**
 * Convierte un estirón en un tiro. (dx, dy) = punto donde empezó el arrastre − punto actual,
 * es decir, hacia dónde saldrá disparada la piedra (al estirar atrás y abajo, sale adelante y arriba).
 */
export function tiroDesdeArrastre(dx, dy) {
  const largo = Math.hypot(dx, dy);
  let angulo = (Math.atan2(-dy, dx) * 180) / Math.PI; // -180..180
  if (angulo > 90 || angulo < -90) angulo = angulo > 0 ? ANG_MAX : ANG_MIN; // estirando hacia adelante
  return { angulo: Math.round(limitar(angulo, ANG_MIN, ANG_MAX)), fuerza: limitar(largo / TIRON_MAX, 0, 1) };
}

/** Dónde se dibuja la piedra mientras se estira la liga (detrás del ancla, opuesta al tiro). */
export function posicionTensada({ angulo, fuerza }) {
  const d = limitar(fuerza, 0, 1) * TIRON_MAX;
  return { x: ANCLA.x - Math.cos(rad(angulo)) * d, y: ANCLA.y + Math.sin(rad(angulo)) * d };
}

/** Avance balístico (Euler semi-implícito: estable y suficiente con pasos pequeños). */
export function pasoProyectil({ pos, vel }, dt, g = GRAVEDAD) {
  const vy = vel.y + g * dt;
  return { pos: { x: pos.x + vel.x * dt, y: pos.y + vy * dt }, vel: { x: vel.x, y: vy } };
}

/** Primeros puntos de la trayectoria (guía punteada corta: ayuda sin regalar el tiro). */
export function guia(tiro, puntos = 6, intervalo = 0.055) {
  const v = velocidadDeTiro(tiro);
  return Array.from({ length: puntos }, (_, k) => {
    const t = (k + 1) * intervalo;
    return { x: ANCLA.x + v.x * t, y: ANCLA.y + v.y * t + 0.5 * GRAVEDAD * t * t };
  });
}

/** ¿El círculo (c, r) toca el rectángulo {x, y, w, h}? */
export function circuloRect(c, r, rect) {
  const cx = limitar(c.x, rect.x, rect.x + rect.w);
  const cy = limitar(c.y, rect.y, rect.y + rect.h);
  return (c.x - cx) ** 2 + (c.y - cy) ** 2 <= r * r;
}

/** ¿Se tocan dos círculos? */
export function circuloCirculo(a, ra, b, rb) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= (ra + rb) ** 2;
}

/**
 * Coloca `n` objetivos a la derecha: cada uno es una torre de bloques de madera con un cartel
 * (la opción) y una diana encima. `alturas` = bloques por torre (1..4).
 */
export function construirObjetivos(n, alturas = [], escena = ESCENA) {
  const desde = 172;
  const tope = escena.ancho - 40;
  const anchoCartel = Math.min(84, n > 1 ? (tope - desde) / (n - 1) - 8 : 84);
  const hasta = Math.min(tope, escena.ancho - 14 - anchoCartel / 2); // el último cartel no se sale ni roza el borde redondeado
  const sep = n > 1 ? (hasta - desde) / (n - 1) : 0;
  return Array.from({ length: n }, (_, k) => {
    const cx = n > 1 ? desde + sep * k : (desde + hasta) / 2;
    const cuantos = limitar(alturas[k] ?? 2, 1, 5);
    const alto = cuantos * ALTO_BLOQUE;
    const torre = { x: cx - ANCHO_TORRE / 2, y: escena.suelo - alto, w: ANCHO_TORRE, h: alto };
    const bloques = Array.from({ length: cuantos }, (_, b) => ({ x: torre.x, y: escena.suelo - (b + 1) * ALTO_BLOQUE, w: ANCHO_TORRE, h: ALTO_BLOQUE }));
    const cartel = { x: cx - anchoCartel / 2, y: torre.y - 42, w: anchoCartel, h: 42 };
    const diana = { x: cx, y: cartel.y - 17, r: 15 };
    return { x: cx, torre, bloques, cartel, diana };
  });
}

/** Índice del objetivo que toca la piedra (diana, cartel o torre: cualquiera vale), o -1. */
export function impacto(pos, r, objetivos) {
  return objetivos.findIndex((o) => circuloCirculo(pos, r, o.diana, o.diana.r) || circuloRect(pos, r, o.cartel) || circuloRect(pos, r, o.torre));
}

/**
 * Avanza el vuelo `dt` segundos en sub-pasos (para no atravesar objetivos delgados).
 * Devuelve { pos, vel, fin } con fin = null | { tipo: 'objetivo', indice } | { tipo: 'suelo' } | { tipo: 'fuera' }.
 */
export function avanzar(estado, dt, objetivos, escena = ESCENA, r = RADIO_PIEDRA) {
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  let s = estado;
  for (let k = 0; k < sub; k++) {
    s = pasoProyectil(s, dt / sub);
    const indice = impacto(s.pos, r, objetivos);
    if (indice >= 0) return { ...s, fin: { tipo: 'objetivo', indice } };
    if (s.pos.y + r >= escena.suelo) return { ...s, pos: { x: s.pos.x, y: escena.suelo - r }, fin: { tipo: 'suelo' } };
    if (s.pos.x - r > escena.ancho || s.pos.x + r < 0) return { ...s, fin: { tipo: 'fuera' } };
  }
  return { ...s, fin: null };
}

/** Simula un tiro completo (útil para pruebas y para comprobar que todo objetivo es alcanzable). */
export function simularTiro(tiro, objetivos, escena = ESCENA, { dt = 1 / 60, tMax = 6 } = {}) {
  let s = { pos: { ...ANCLA }, vel: velocidadDeTiro(tiro) };
  for (let t = 0; t < tMax; t += dt) {
    s = avanzar(s, dt, objetivos, escena);
    if (s.fin) return { ...s.fin, pos: s.pos, t };
  }
  return { tipo: 'fuera', pos: s.pos, t: tMax };
}

/** Puntos por acertar: base + bonus si fue al primer intento, multiplicado por la racha. */
export function puntosTiro({ intentos = 1, racha = 1 } = {}) {
  const bonus = intentos <= 1 ? 50 : intentos === 2 ? 20 : 0;
  const multi = Math.min(3, 1 + (Math.max(1, racha) - 1) * 0.5);
  return Math.round((100 + bonus) * multi);
}

/**
 * Alturas (bloques) de las torres: distintas entre sí y crecientes hacia la derecha, para que
 * ninguna torre alta tape a las de atrás (dificultad amable: todo objetivo queda a la vista).
 */
export function alturasTorres(n, rng = Math.random) {
  const disponibles = [1, 2, 3, 4];
  const elegidas = [];
  while (elegidas.length < Math.min(n, 4)) {
    const k = Math.min(disponibles.length - 1, Math.floor(rng() * disponibles.length));
    elegidas.push(disponibles.splice(k, 1)[0]);
  }
  return elegidas.sort((a, b) => a - b);
}
