// Lógica pura de «Trazar letras» (sin React ni DOM): se prueba con node:test.
//
// Cada letra es una lista de trazos en orden (trazoGlifos.js). Con ellos se hace todo:
//  - la guía y la demostración (la manita que dibuja la letra paso a paso),
//  - la comprobación: los trazos se «rasterizan» en una MÁSCARA (arreglo plano n×n de 0/1) y se
//    compara con la máscara de la tinta que dejó el estudiante.
// Las figuras viven en un cuadrado de 0 a 100 («unidades»); las máscaras en n×n «celdas».

import { soportada, trazosDeTexto } from './trazoGlifos.js';

export const MALLA = 64; // celdas por lado de las máscaras
export const LADO = 100; // unidades por lado del cuadrado donde se dibuja la letra
export const MAX_LETRAS = 12;
export const MAX_CARACTERES = 3; // una letra, o una sílaba corta como «ma»
export const INTENTOS_LETRA = 3;
export const COBERTURA_MINIMA = 0.7; // parte del «esqueleto» de la letra que hay que recorrer
export const EXCESO_MAXIMO = 0.35; // parte de la tinta que puede quedar fuera de la letra
export const TOLERANCIA = 2; // celdas de holgura al comprobar que se recorrió el esqueleto
const MARGEN_LETRA = 1; // celdas de holgura alrededor de la letra antes de contar tinta «fuera»
const GROSOR_NUCLEO = 3; // unidades: grosor de la línea central que hay que recorrer

/** Letras de la actividad: de 1 a 3 caracteres que se saben trazar (a-z, A-Z, ñ, tildes, 0-9), sin repetir (máx. 12). */
export function letrasDe(actividad = {}) {
  const vistos = new Set();
  const out = [];
  for (const x of Array.isArray(actividad.letras) ? actividad.letras : []) {
    if (typeof x !== 'string') continue;
    const t = x.trim();
    if ([...t].length > MAX_CARACTERES || !soportada(t) || vistos.has(t)) continue;
    vistos.add(t);
    out.push(t);
    if (out.length >= MAX_LETRAS) break;
  }
  return out;
}

/**
 * Problemas de una actividad de trazar letras, en lenguaje sencillo para el docente (lista vacía = OK).
 * Las casillas en blanco se ignoran; lo demás que `letrasDe` descartaría se avisa.
 */
export function problemasLetras(actividad = {}) {
  const textos = (Array.isArray(actividad.letras) ? actividad.letras : []).map((x) => (typeof x === 'string' ? x.trim() : '')).filter(Boolean);
  if (!textos.length) return ['escribe al menos una letra para trazar'];
  const out = [];
  const vistos = new Set();
  for (const t of textos) {
    if ([...t].length > MAX_CARACTERES) out.push(`«${t}» tiene más de ${MAX_CARACTERES} caracteres (usa una letra o una sílaba corta)`);
    else if (!soportada(t)) out.push(`«${t}» tiene algo que no se puede trazar (usa letras, ñ, vocales con tilde o números, sin espacios)`);
    else if (vistos.has(t)) out.push(`«${t}» está repetida`);
    vistos.add(t);
  }
  if (textos.length > MAX_LETRAS) out.push(`hay ${textos.length} letras y el máximo es ${MAX_LETRAS}`);
  return out;
}

const MARGEN = 8; // unidades de margen alrededor de la letra
const ALTO_MIN = 44; // el área de dibujo nunca es más baja que esto (el ancho siempre es LADO)

const cajaDe = (trazos) => {
  const pts = trazos.flat();
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

/** Factor para que `trazos` quepan en `ancho`×`alto` unidades dejando `margen` por cada lado. */
function escalaDe(trazos, ancho, alto, margen) {
  const { x0, x1, y0, y1 } = cajaDe(trazos);
  const s = Math.min(x1 > x0 ? (ancho - 2 * margen) / (x1 - x0) : Infinity, y1 > y0 ? (alto - 2 * margen) / (y1 - y0) : Infinity);
  return Number.isFinite(s) ? s : 1;
}

/** Escala y centra los trazos dentro de un rectángulo de `ancho`×`alto` unidades (con margen). */
export function ajustarTrazos(trazos, { ancho = LADO, alto = LADO, margen = MARGEN } = {}) {
  if (!trazos.flat().length) return [];
  const { x0, x1, y0, y1 } = cajaDe(trazos);
  const s = escalaDe(trazos, ancho, alto, margen);
  const r = (v) => Math.round(v * 100) / 100;
  return trazos.map((t) => t.map(([x, y]) => [r((x - (x0 + x1) / 2) * s + ancho / 2), r((y - (y0 + y1) / 2) * s + alto / 2)]));
}

/** Grosor (en unidades) de la letra guía: más fino cuanto más caracteres, para que no se amontonen. */
export const grosorGuia = (caracteres = 1) => (caracteres <= 1 ? 13 : caracteres === 2 ? 10 : 8);

/**
 * Lo que se dibuja para un texto: los trazos ajustados, el grosor de su guía y el tamaño del área
 * (ancho = LADO; el alto se adapta a la forma: una palabra es ancha y baja, una «a» casi cuadrada).
 */
export function formaDe(texto) {
  const crudo = trazosDeTexto(texto);
  if (!crudo.flat().length) return { trazos: [], grosor: grosorGuia(1), ancho: LADO, alto: LADO };
  const { y0, y1 } = cajaDe(crudo);
  const s = escalaDe(crudo, LADO, LADO, MARGEN);
  const alto = Math.min(LADO, Math.max(ALTO_MIN, Math.round((y1 - y0) * s + 2 * MARGEN)));
  return { trazos: ajustarTrazos(crudo, { ancho: LADO, alto }), grosor: grosorGuia([...texto].length), ancho: LADO, alto };
}

// ---------------------------------------------------------------- máscaras

export const mallaVacia = (n = MALLA) => new Uint8Array(n * n);
const cuenta = (m) => {
  let c = 0;
  for (let k = 0; k < m.length; k++) if (m[k]) c++;
  return c;
};

/** Dilata la máscara: cada celda con 1 se extiende `r` celdas a la redonda. */
export function engrosar(m, r, n = MALLA) {
  if (r <= 0) return Uint8Array.from(m);
  const out = new Uint8Array(m.length);
  const R = Math.ceil(r);
  const r2 = r * r;
  const desp = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= r2) desp.push([dx, dy]);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!m[y * n + x]) continue;
      for (const [dx, dy] of desp) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && xx < n && yy >= 0 && yy < n) out[yy * n + xx] = 1;
      }
    }
  return out;
}

/** Marca en la máscara un disco de radio `r` centrado en (cx, cy), en celdas. */
export function sellar(malla, cx, cy, r, n = MALLA) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(n - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(n - 1, Math.ceil(cy + r));
  const r2 = r * r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) malla[y * n + x] = 1;
}

/** Une dos puntos con discos seguidos (los eventos del dedo se saltan celdas si se mueve rápido). */
export function sellarSegmento(malla, x0, y0, x1, y1, r, n = MALLA) {
  const pasos = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(0.5, r / 2)));
  for (let s = 0; s <= pasos; s++) {
    const t = s / pasos;
    sellar(malla, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, n);
  }
}

/** Máscara de los trazos dibujados con un grosor en unidades. */
export function rasterizarTrazos(trazos, grosor, n = MALLA, lado = LADO) {
  const m = mallaVacia(n);
  const k = n / lado;
  const r = (grosor / 2) * k;
  for (const t of trazos)
    for (let i = 0; i < t.length; i++) {
      const sig = t[Math.min(i + 1, t.length - 1)]; // el último punto se sella solo
      sellarSegmento(m, t[i][0] * k, t[i][1] * k, sig[0] * k, sig[1] * k, r, n);
    }
  return m;
}

/**
 * Parámetros para comprobar una letra: su máscara gruesa (`letra`), la línea central que hay que
 * recorrer (`nucleo`) y el radio de la pluma en celdas, según el grosor de la guía.
 */
export function parametrosDeTrazos(trazos, grosor, n = MALLA, lado = LADO) {
  const k = n / lado;
  return {
    letra: rasterizarTrazos(trazos, grosor, n, lado),
    nucleo: rasterizarTrazos(trazos, GROSOR_NUCLEO, n, lado),
    nucleos: trazos.map((t) => rasterizarTrazos([t], GROSOR_NUCLEO, n, lado)), // uno por trazo
    radioPluma: Math.min(3, Math.max(1.5, grosor * k * 0.22)),
  };
}

// ---------------------------------------------------------------- comprobación

/**
 * Compara el trazo con la letra. `params` sale de `parametrosDeTrazos`.
 * @returns {{ cobertura: number, exceso: number, tinta: number, ok: boolean, falta: string|null }}
 *   cobertura: 0–1 de la línea central recorrida (la del trazo peor recorrido) · exceso: 0–1 de la tinta fuera de la letra ·
 *   falta: hacia dónde quedó lo que no se recorrió ('arriba' | 'abajo' | 'izquierda' | 'derecha' | 'centro'), o null si bastó.
 */
export function evaluarTrazo(params, trazo, n = MALLA) {
  const { letra, nucleo } = params;
  const tinta = cuenta(trazo);
  if (!tinta) return { cobertura: 0, exceso: 0, tinta: 0, ok: false, falta: 'centro' };

  const alcance = engrosar(trazo, TOLERANCIA, n);
  let total = 0;
  let cubiertas = 0;
  let sx = 0;
  let sy = 0;
  let fx = 0;
  let fy = 0;
  let faltan = 0;
  for (let k = 0; k < nucleo.length; k++) {
    if (!nucleo[k]) continue;
    const x = k % n;
    const y = (k - x) / n;
    total++;
    sx += x;
    sy += y;
    if (alcance[k]) cubiertas++;
    else {
      faltan++;
      fx += x;
      fy += y;
    }
  }
  // Cada trazo cuenta por separado: no se puede omitir uno corto (el palito de la «a», el punto de la «i»)
  // porque el resto de la letra sea largo. La cobertura es la del trazo peor recorrido.
  let cobertura = total ? cubiertas / total : 0;
  if (params.nucleos?.length) {
    cobertura = 1;
    for (const m of params.nucleos) {
      let t = 0;
      let c = 0;
      for (let k = 0; k < m.length; k++) {
        if (!m[k]) continue;
        t++;
        if (alcance[k]) c++;
      }
      if (t) cobertura = Math.min(cobertura, c / t);
    }
  }

  const limite = engrosar(letra, MARGEN_LETRA, n);
  let fuera = 0;
  for (let k = 0; k < trazo.length; k++) if (trazo[k] && !limite[k]) fuera++;
  const exceso = fuera / tinta;

  let falta = null;
  if (cobertura < COBERTURA_MINIMA && faltan) {
    const dx = fx / faltan - sx / total;
    const dy = fy / faltan - sy / total;
    if (Math.hypot(dx, dy) < 1.5) falta = 'centro';
    else if (Math.abs(dy) > Math.abs(dx)) falta = dy < 0 ? 'arriba' : 'abajo';
    else falta = dx < 0 ? 'izquierda' : 'derecha';
  }
  return { cobertura, exceso, tinta, ok: cobertura >= COBERTURA_MINIMA && exceso <= EXCESO_MAXIMO, falta };
}

/** 0 estrellas si no pasó; 1 a 3 según lo parejo que fue el trazo. */
export function estrellasTrazo({ cobertura = 0, exceso = 1, ok = false }) {
  if (!ok) return 0;
  if (cobertura >= 0.9 && exceso <= 0.12) return 3;
  if (cobertura >= 0.8 && exceso <= 0.22) return 2;
  return 1;
}

/** Puntos de una letra superada: estrellas + bonus por pocos intentos + racha de letras seguidas. */
export function puntosTrazo({ estrellas = 0, intento = 1, racha = 1 }) {
  if (estrellas <= 0) return { base: 0, intento: 0, racha: 0, total: 0 };
  const base = estrellas * 40;
  const porIntento = intento <= 1 ? 20 : intento === 2 ? 10 : 0;
  const bonoRacha = Math.min(Math.max(racha - 1, 0), 5) * 10;
  return { base, intento: porIntento, racha: bonoRacha, total: base + porIntento + bonoRacha };
}

// ---------------------------------------------------------------- demostración

/** Largo de un trazo (suma de sus tramos). */
export function longitudTrazo(puntos) {
  let l = 0;
  for (let i = 1; i < puntos.length; i++) l += Math.hypot(puntos[i][0] - puntos[i - 1][0], puntos[i][1] - puntos[i - 1][1]);
  return l;
}

/** La parte inicial de un trazo: `fraccion` (0–1) de su largo, con el último punto interpolado. */
export function recortarTrazo(puntos, fraccion) {
  if (!puntos.length || fraccion <= 0) return [];
  if (fraccion >= 1) return puntos.map((p) => [...p]);
  const meta = longitudTrazo(puntos) * fraccion;
  const out = [[...puntos[0]]];
  let recorrido = 0;
  for (let i = 1; i < puntos.length; i++) {
    const tramo = Math.hypot(puntos[i][0] - puntos[i - 1][0], puntos[i][1] - puntos[i - 1][1]);
    if (recorrido + tramo >= meta) {
      const f = tramo ? (meta - recorrido) / tramo : 0;
      out.push([puntos[i - 1][0] + (puntos[i][0] - puntos[i - 1][0]) * f, puntos[i - 1][1] + (puntos[i][1] - puntos[i - 1][1]) * f]);
      return out;
    }
    out.push([...puntos[i]]);
    recorrido += tramo;
  }
  return out;
}

/** Línea de tiempo de la demostración: cuándo empieza y cuánto dura cada trazo (en segundos). */
export function planDemo(trazos, { velocidad = 55, pausa = 0.5, inicio = 0.4, final = 0.7 } = {}) {
  let t = inicio;
  const tramos = trazos.map((tr) => {
    const longitud = longitudTrazo(tr);
    const duracion = Math.max(0.35, longitud / velocidad);
    const tramo = { inicio: t, duracion, longitud };
    t += duracion + pausa;
    return tramo;
  });
  return { tramos, total: t - pausa + final };
}

/**
 * Qué se ve en el instante `t` de la demostración.
 * @returns {{ trazos: number[][][], punta: number[]|null, terminado: boolean }}
 *   trazos: lo ya dibujado de cada trazo · punta: dónde va la manita (null antes de empezar).
 */
export function estadoDemo(plan, trazos, t) {
  let punta = null;
  const dibujados = trazos.map((tr, k) => {
    const { inicio, duracion } = plan.tramos[k];
    if (t < inicio) return [];
    const parte = recortarTrazo(tr, Math.min(1, (t - inicio) / duracion));
    punta = parte[parte.length - 1] || punta;
    return parte;
  });
  return { trazos: dibujados, punta, terminado: t >= plan.total };
}
