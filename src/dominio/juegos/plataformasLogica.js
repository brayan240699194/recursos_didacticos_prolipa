// Lógica pura de «Salta y responde» (sin React ni DOM): se prueba con node:test.
//
// El niño recorre un nivel de plataformas, toma la ficha con la respuesta correcta (las demás le quitan una
// vida) y llega a la puerta antes de que se acabe el tiempo. Sirve para cualquier materia y grado: usa el
// formato de `rondas` (pregunta, opciones, correcta).
//
// Mundo: 16 × 12 unidades (12 × 16 en celulares verticales), con y hacia abajo. Las plataformas son «de un solo sentido»: se atraviesan
// subiendo y se pisan al caer. La plataforma 0 es siempre el suelo.

import { limitar, mezclar } from '../comun/utilidades.js';

export const VIDAS_PLATAFORMAS = 3;
export const SEGUNDOS_DEFECTO = 40;
export const SEGUNDOS_MIN = 15;
export const SEGUNDOS_MAX = 90;
export const RONDAS_MIN_PLATAFORMAS = 3;

export const MUNDO = { ancho: 16, alto: 12 };
/** Mundo alto para celulares en vertical (el escenario llena la pantalla en lugar de quedar ancho y bajo). */
export const MUNDO_VERTICAL = { ancho: 12, alto: 16 };
export const JUGADOR = { ancho: 0.7, alto: 0.8 };
export const FISICA = { gravedad: 40, salto: 17, velocidad: 6, coyote: 0.08, buffer: 0.1, caidaMax: 25 };
/** Tamaño de la ficha de respuesta y de la puerta (en unidades). La ficha flota un poco sobre la plataforma. */
export const FICHA = { lado: 1.3, flota: 0.15 };
export const PUERTA = { ancho: 1.1, alto: 1.7 };
/** Mayor subida (en unidades) que pide un nivel entre dos plataformas: deja margen al salto real. */
export const SUBIDA_MAX = 2.8;

// ---------------------------------------------------------------- datos

/** Rondas de la actividad (acepta `preguntas` como alias) y descarta las mal formadas. */
export function rondasDe(actividad = {}) {
  const lista = actividad.rondas || actividad.preguntas || [];
  return lista.filter(
    (r) =>
      r &&
      typeof r.pregunta === 'string' &&
      r.pregunta.trim() &&
      Array.isArray(r.opciones) &&
      r.opciones.length >= 2 &&
      r.opciones.length <= 4 &&
      r.opciones.every((o) => String(o ?? '').trim()) &&
      Number.isInteger(r.correcta) &&
      r.correcta >= 0 &&
      r.correcta < r.opciones.length,
  );
}

/** Segundos por ronda, dentro de límites (con valor por defecto si falta o no es número). */
export function segundosDe(actividad = {}) {
  const n = Number(actividad.segundos);
  return Number.isFinite(n) && actividad.segundos !== '' && actividad.segundos != null ? limitar(Math.round(n), SEGUNDOS_MIN, SEGUNDOS_MAX) : SEGUNDOS_DEFECTO;
}

/** Problemas de los datos del docente (lista vacía = OK). */
export function problemasPlataformas(actividad = {}) {
  const problemas = [];
  const total = (actividad.rondas || actividad.preguntas || []).length;
  const buenas = rondasDe(actividad).length;
  if (buenas < RONDAS_MIN_PLATAFORMAS) problemas.push(`escribe al menos ${RONDAS_MIN_PLATAFORMAS} preguntas completas (2 a 4 respuestas y una correcta)`);
  else if (buenas < total) problemas.push(`hay ${total - buenas} pregunta(s) incompletas: se ignorarán`);
  const s = actividad.segundos;
  if (s !== undefined && s !== '' && s !== null && (!Number.isFinite(Number(s)) || Number(s) < SEGUNDOS_MIN || Number(s) > SEGUNDOS_MAX))
    problemas.push(`los segundos por ronda deben estar entre ${SEGUNDOS_MIN} y ${SEGUNDOS_MAX}`);
  return problemas;
}

// ---------------------------------------------------------------- física

/** Altura máxima de un salto completo (unidades). */
export const alturaSalto = () => (FISICA.salto * FISICA.salto) / (2 * FISICA.gravedad);

/**
 * Distancia horizontal que se puede cubrir saltando hasta una plataforma `subida` unidades más alta
 * (negativa = más baja), con un 20 % de margen. -1 si esa altura no se alcanza.
 */
export function alcanceHorizontal(subida) {
  const disc = FISICA.salto * FISICA.salto - 2 * FISICA.gravedad * subida;
  if (disc < 0) return -1;
  const tAire = (FISICA.salto + Math.sqrt(disc)) / FISICA.gravedad; // instante en que vuelve a esa altura
  return 0.8 * FISICA.velocidad * tAire;
}

/** ¿Se puede pasar de la plataforma `a` a la `b` con un salto? */
export function sePuedeSaltar(a, b) {
  const subida = a.y - b.y;
  if (subida > SUBIDA_MAX) return false;
  const hueco = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
  return hueco <= alcanceHorizontal(subida);
}

export function crearJugador(x, y) {
  return { x, y, vx: 0, vy: 0, suelo: true, coyote: 0, buffer: 0, saltoPrev: false, dir: 1 };
}

/** Rectángulo del cuerpo del jugador (x = centro, y = pies). */
export const cuerpo = (e) => ({ x: e.x - JUGADOR.ancho / 2, y: e.y - JUGADOR.alto, w: JUGADOR.ancho, h: JUGADOR.alto });

export const solapa = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * Avanza `dt` segundos. `entrada`: { izq, der, salto } (teclas o botones sostenidos). Cambia `e` en el sitio y
 * lo devuelve. Con «coyote» (un instante para saltar tras salir del borde) y «buffer» (un salto pedido justo
 * antes de tocar el suelo se recuerda): perdonan los toques imprecisos del celular.
 */
export function paso(e, entrada, dt, plataformas, mundo = MUNDO) {
  const d = Math.min(Math.max(dt, 0), 1 / 30);
  const dir = (entrada.der ? 1 : 0) - (entrada.izq ? 1 : 0);
  e.vx = dir * FISICA.velocidad;
  if (dir) e.dir = dir;
  e.x = limitar(e.x + e.vx * d, JUGADOR.ancho / 2, mundo.ancho - JUGADOR.ancho / 2);

  if (entrada.salto && !e.saltoPrev) e.buffer = FISICA.buffer;
  e.saltoPrev = !!entrada.salto;
  e.coyote = e.suelo ? FISICA.coyote : Math.max(0, e.coyote - d);
  if (e.buffer > 0 && e.coyote > 0) {
    e.vy = -FISICA.salto;
    e.suelo = false;
    e.coyote = 0;
    e.buffer = 0;
  }
  e.buffer = Math.max(0, e.buffer - d);

  const yAntes = e.y;
  e.vy = Math.min(e.vy + FISICA.gravedad * d, FISICA.caidaMax);
  e.y += e.vy * d;
  e.suelo = false;
  if (e.vy >= 0) {
    let apoyo = null;
    for (const p of plataformas) {
      const encima = e.x + JUGADOR.ancho / 2 > p.x && e.x - JUGADOR.ancho / 2 < p.x + p.w;
      if (encima && yAntes <= p.y + 1e-6 && e.y >= p.y && (!apoyo || p.y < apoyo.y)) apoyo = p;
    }
    if (apoyo) {
      e.y = apoyo.y;
      e.vy = 0;
      e.suelo = true;
    }
  }
  if (e.y > mundo.alto) {
    e.y = plataformas[0].y; // por seguridad: nunca queda fuera del mundo
    e.vy = 0;
    e.suelo = true;
  }
  return e;
}

/** Tecla → acción (`izq`, `der`, `salto`) o null. */
export function teclaAAccion(tecla = '') {
  const t = String(tecla).toLowerCase();
  if (t === 'a' || t === 'arrowleft') return 'izq';
  if (t === 'd' || t === 'arrowright') return 'der';
  if (t === 'w' || t === 'arrowup' || t === ' ' || t === 'spacebar') return 'salto';
  return null;
}

// ---------------------------------------------------------------- niveles

const SUELO = { x: 0, y: 11, w: 16 };

/**
 * Plantillas de nivel. `plataformas[0]` es el suelo. `fichas`: lugares posibles para las respuestas
 * (se usan 2 a 4); `puerta`: dónde está la salida. Todas se pueden recorrer saltando (lo comprueban las pruebas).
 */
export const PLANTILLAS = [
  {
    id: 'escalera',
    plataformas: [SUELO, { x: 1.5, y: 8.6, w: 3.5 }, { x: 6, y: 6.4, w: 3.5 }, { x: 10.5, y: 4.2, w: 4 }, { x: 11.5, y: 8.5, w: 3.5 }],
    fichas: [{ plat: 1, x: 3.25 }, { plat: 2, x: 7.75 }, { plat: 4, x: 13.25 }, { plat: 0, x: 8.5 }],
    puerta: { plat: 3, x: 13.6 },
  },
  {
    id: 'zigzag',
    plataformas: [SUELO, { x: 0.5, y: 8.5, w: 3 }, { x: 5, y: 6.5, w: 3 }, { x: 1, y: 4.3, w: 3.5 }, { x: 6.5, y: 2.8, w: 3.5 }, { x: 11.5, y: 8.5, w: 4 }, { x: 10.5, y: 6, w: 3.5 }],
    fichas: [{ plat: 1, x: 2 }, { plat: 2, x: 6.5 }, { plat: 5, x: 13.5 }, { plat: 6, x: 12.25 }, { plat: 3, x: 2.75 }],
    puerta: { plat: 4, x: 8.25 },
  },
  {
    id: 'puente',
    plataformas: [SUELO, { x: 0, y: 8.4, w: 3.2 }, { x: 4.8, y: 6.2, w: 2.8 }, { x: 8.8, y: 8.4, w: 3 }, { x: 13, y: 6.2, w: 3 }, { x: 6.5, y: 3.6, w: 3.2 }],
    fichas: [{ plat: 1, x: 1.6 }, { plat: 2, x: 6.2 }, { plat: 3, x: 10.3 }, { plat: 5, x: 8.1 }, { plat: 0, x: 14 }],
    puerta: { plat: 4, x: 14.5 },
  },
];

const SUELO_V = { x: 0, y: 15, w: 12 };

/** Plantillas para celulares en vertical (mundo 12 × 16). Mismas reglas que `PLANTILLAS`. */
export const PLANTILLAS_VERTICALES = [
  {
    id: 'torre',
    plataformas: [SUELO_V, { x: 0.5, y: 12.4, w: 3.5 }, { x: 5, y: 10, w: 3.5 }, { x: 8.2, y: 12.6, w: 3.5 }, { x: 1, y: 7.6, w: 3.5 }, { x: 5.5, y: 5.2, w: 3.5 }, { x: 8, y: 2.8, w: 3.5 }],
    fichas: [{ plat: 1, x: 2.25 }, { plat: 2, x: 6.75 }, { plat: 3, x: 9.95 }, { plat: 4, x: 2.75 }, { plat: 5, x: 7.25 }],
    puerta: { plat: 6, x: 10.2 },
  },
  {
    id: 'zigzag-alto',
    plataformas: [SUELO_V, { x: 6.5, y: 12.4, w: 4 }, { x: 1, y: 10, w: 4 }, { x: 6, y: 7.6, w: 4.5 }, { x: 0.5, y: 5.2, w: 4 }, { x: 5.5, y: 2.8, w: 4 }],
    fichas: [{ plat: 1, x: 8.5 }, { plat: 2, x: 3 }, { plat: 3, x: 8.2 }, { plat: 4, x: 2.5 }, { plat: 0, x: 3 }],
    puerta: { plat: 5, x: 8.4 },
  },
  {
    id: 'dos-columnas',
    plataformas: [SUELO_V, { x: 0, y: 12.5, w: 3 }, { x: 4.5, y: 10.2, w: 3 }, { x: 9, y: 12.5, w: 3 }, { x: 8.6, y: 7.8, w: 3.4 }, { x: 3.5, y: 5.4, w: 3.5 }, { x: 0, y: 3, w: 3.5 }],
    fichas: [{ plat: 1, x: 1.5 }, { plat: 2, x: 6 }, { plat: 3, x: 10.5 }, { plat: 4, x: 10.3 }, { plat: 5, x: 5.25 }],
    puerta: { plat: 6, x: 1.8 },
  },
];

/** Índices de las plataformas a las que se llega saltando desde la 0 (el suelo). */
export function plataformasAlcanzables(plataformas) {
  const vistas = new Set([0]);
  const cola = [0];
  for (let k = 0; k < cola.length; k++)
    plataformas.forEach((p, j) => {
      if (!vistas.has(j) && sePuedeSaltar(plataformas[cola[k]], p)) {
        vistas.add(j);
        cola.push(j);
      }
    });
  return vistas;
}

/**
 * Nivel para una pregunta con `opciones` respuestas: plantilla al azar (distinta de `evitar`), espejada a
 * veces, con cada respuesta en un lugar distinto. Devuelve plataformas, inicio, puerta y fichas
 * `{ opcion, x, y }` (x = centro, y = la superficie donde se apoya).
 */
export function generarNivel(opciones, aleatorio = Math.random, evitar = null, vertical = false) {
  const mundo = vertical ? MUNDO_VERTICAL : MUNDO;
  const candidatas = (vertical ? PLANTILLAS_VERTICALES : PLANTILLAS).filter((p) => p.id !== evitar);
  const plantilla = candidatas[Math.floor(aleatorio() * candidatas.length)];
  const espejo = aleatorio() < 0.5;
  const fx = (x, w = 0) => (espejo ? mundo.ancho - x - w : x);
  const plataformas = plantilla.plataformas.map((p) => ({ x: fx(p.x, p.w), y: p.y, w: p.w }));
  const lugares = mezclar(plantilla.fichas, aleatorio).slice(0, opciones);
  const orden = mezclar(Array.from({ length: opciones }, (_, k) => k), aleatorio);
  return {
    id: plantilla.id,
    mundo,
    plataformas,
    inicio: { x: fx(1.2), y: plantilla.plataformas[0].y },
    puerta: { x: fx(plantilla.puerta.x), y: plantilla.plataformas[plantilla.puerta.plat].y },
    fichas: lugares.map((l, k) => ({ opcion: orden[k], x: fx(l.x), y: plantilla.plataformas[l.plat].y })),
  };
}

/**
 * Elegir una ficha es una acción deliberada: no basta rozarla ni saltar cerca. El niño debe estar PARADO (en el suelo) sobre
 * la misma plataforma que la ficha, cerca de su centro, y quedarse `DWELL_ELEGIR` segundos. Si se mueve, salta o se va, el
 * avance se borra (margen de gracia: nunca pierde una vida por pasar de largo).
 */
export const FOCO = { alcance: 0.55 };
export const DWELL_ELEGIR = 0.5;

/** Ficha sobre la que está parado el niño (sin tomar), o null. */
export function fichaEnFoco(e, fichas) {
  if (!e.suelo) return null;
  let mejor = null;
  for (const f of fichas) {
    const dx = Math.abs(e.x - f.x);
    if (Math.abs(e.y - f.y) < 0.01 && dx <= FOCO.alcance && (!mejor || dx < mejor.dx)) mejor = { f, dx };
  }
  return mejor ? mejor.f : null;
}

/** Avance de la elección: `prev` = { opcion, t } o null; `ficha` = la del foco actual. Devuelve el nuevo avance o null. */
export function avanzarFoco(prev, ficha, dt) {
  if (!ficha) return null;
  if (prev && prev.opcion === ficha.opcion) return { opcion: ficha.opcion, t: prev.t + Math.max(dt, 0) };
  return { opcion: ficha.opcion, t: 0 };
}

export const cajaFicha = (f) => ({ x: f.x - FICHA.lado / 2, y: f.y - FICHA.flota - FICHA.lado, w: FICHA.lado, h: FICHA.lado });
export const cajaPuerta = (p) => ({ x: p.x - PUERTA.ancho / 2, y: p.y - PUERTA.alto, w: PUERTA.ancho, h: PUERTA.alto });

/** Letras con que se nombran las respuestas (lista para lectores de pantalla). */
export const LETRAS = ['A', 'B', 'C', 'D'];

/**
 * Parte el texto de una respuesta en líneas de hasta `max` caracteres para el letrero de la ficha. Se lee completo:
 * solo se corta con «…» una palabra más larga que una línea o lo que pase de `maxLineas` líneas.
 */
export function lineasLetrero(texto, max, maxLineas = 3) {
  const palabras = String(texto ?? '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  const corta = (w) => (w.length > max ? `${w.slice(0, max - 1)}…` : w);
  const lineas = [];
  let actual = '';
  for (const w of palabras.map(corta)) {
    if (!actual) actual = w;
    else if (`${actual} ${w}`.length <= max) actual += ` ${w}`;
    else {
      lineas.push(actual);
      actual = w;
    }
  }
  if (actual) lineas.push(actual);
  if (lineas.length > maxLineas) {
    const sobran = lineas.slice(0, maxLineas);
    const ultima = sobran[maxLineas - 1];
    sobran[maxLineas - 1] = ultima.length >= max ? `${ultima.slice(0, max - 1)}…` : `${ultima}…`;
    return sobran;
  }
  return lineas;
}

/** Lugar `{ x, y }` del letrero (de `lw` × `lh`) sobre la caja `c` de la ficha: centrado, o pegado a un lado, el que menos choque con las plataformas. */
export function ubicarLetrero(c, lw, lh, plataformas, ancho) {
  const y = Math.max(c.y - lh - 0.1, 0.08);
  const limita = (x) => Math.min(Math.max(x, 0.08), ancho - lw - 0.08);
  const candidatos = [limita(c.x + c.w / 2 - lw / 2), limita(c.x), limita(c.x + c.w - lw)];
  let mejor = null;
  for (const x of candidatos) {
    let choque = 0;
    for (const p of plataformas.slice(1)) {
      const ox = Math.min(x + lw, p.x + p.w) - Math.max(x, p.x);
      const oy = Math.min(y + lh, p.y + 0.55) - Math.max(y, p.y);
      if (ox > 0 && oy > 0) choque += ox * oy;
    }
    if (!mejor || choque < mejor.choque - 1e-6) mejor = { x, choque };
    if (choque === 0) break;
  }
  return { x: mejor.x, y };
}
