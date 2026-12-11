// «Dibuja y colorea» — lógica pura (sin DOM): figuras, rondas y reconocimiento geométrico de trazos a mano alzada.
//
// Coordenadas del lienzo: 0..100 en x y en y (y hacia abajo). Un trazo = [{ x, y }, …]; un dibujo = [trazo, …].
// Reconocedor (sin IA, tolerante con trazos de niños):
//   1. Une los trazos en un solo camino (el siguiente trazo empieza por el extremo más cercano).
//   2. ¿Abierto o cerrado? Abierto y recto = línea. Si se pasó del inicio, se recorta la cola.
//   3. Cerrado: se remuestrea, se suaviza y se buscan las esquinas (picos del ángulo de giro).
//   4. Esquinas + isoperimetría (perímetro² / 4π·área; 1 = círculo) + lados y ángulos → figura.

import { limitar, mezclar } from '../comun/utilidades.js';
import { INTENTOS_RONDA, opcionDe, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA };

/** Figuras disponibles. `articulo` se usa en las consignas («Dibuja un triángulo»). */
export const FIGURAS = {
  circulo: { nombre: 'Círculo', articulo: 'un círculo', emoji: '⚪', propiedad: 'es una línea curva cerrada: todos sus puntos están a la misma distancia del centro' },
  triangulo: { nombre: 'Triángulo', articulo: 'un triángulo', emoji: '🔺', propiedad: 'tiene 3 lados y 3 vértices' },
  cuadrado: { nombre: 'Cuadrado', articulo: 'un cuadrado', emoji: '🟥', propiedad: 'tiene 4 lados iguales y 4 ángulos rectos' },
  rectangulo: { nombre: 'Rectángulo', articulo: 'un rectángulo', emoji: '▭', propiedad: 'tiene 4 ángulos rectos y sus lados opuestos miden lo mismo' },
  rombo: { nombre: 'Rombo', articulo: 'un rombo', emoji: '🔶', propiedad: 'tiene 4 lados iguales, pero sus ángulos no son rectos' },
  estrella: { nombre: 'Estrella', articulo: 'una estrella', emoji: '⭐', propiedad: 'tiene 5 puntas' },
  linea: { nombre: 'Línea recta', articulo: 'una línea recta', emoji: '📏', propiedad: 'no se dobla: es el camino más corto entre dos puntos' },
};
export const FIGURAS_BASICAS = ['circulo', 'triangulo', 'cuadrado', 'rectangulo'];

export const MODOS = { mixto: 'Dibujar y completar', dibujar: 'Dibujar la figura', completar: 'Completar la parte que falta', libre: 'Dibujo libre' };
export const MAX_CONSIGNAS = 15;
export const CONSIGNA_LIBRE = 'Dibuja lo que más te guste y coloréalo';

// Una figura también cuenta como otra más general (matemáticamente): el cuadrado es rectángulo y rombo.
const TAMBIEN_ES = { cuadrado: ['rectangulo', 'rombo'] };

/** Lo que se dice de algo reconocido que no es una de las FIGURAS. */
const OTRAS = { cuadrilatero: 'un cuadrilátero', poligono: 'un polígono' };

// ---------------------------------------------------------------------------
//  Figuras de referencia (en el cuadro 0..100) para «completar» y para mostrar cómo era
// ---------------------------------------------------------------------------

function verticesEstrella(cx = 50, cy = 53, R = 40, r = 16) {
  return Array.from({ length: 10 }, (_, k) => {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const radio = k % 2 ? r : R;
    return { x: cx + radio * Math.cos(a), y: cy + radio * Math.sin(a) };
  });
}

/** Figura modelo: { tipo: 'poligono', vertices } | { tipo: 'circulo', centro, radio } | { tipo: 'linea', vertices }. */
export function plantilla(id) {
  switch (id) {
    case 'circulo':
      return { tipo: 'circulo', centro: { x: 50, y: 50 }, radio: 32 };
    case 'triangulo':
      return { tipo: 'poligono', vertices: [{ x: 50, y: 16 }, { x: 84, y: 80 }, { x: 16, y: 80 }] };
    case 'cuadrado':
      return { tipo: 'poligono', vertices: [{ x: 20, y: 20 }, { x: 80, y: 20 }, { x: 80, y: 80 }, { x: 20, y: 80 }] };
    case 'rectangulo':
      return { tipo: 'poligono', vertices: [{ x: 12, y: 28 }, { x: 88, y: 28 }, { x: 88, y: 72 }, { x: 12, y: 72 }] };
    case 'rombo':
      return { tipo: 'poligono', vertices: [{ x: 50, y: 8 }, { x: 74, y: 50 }, { x: 50, y: 92 }, { x: 26, y: 50 }] };
    case 'estrella':
      return { tipo: 'poligono', vertices: verticesEstrella() };
    case 'linea':
      return { tipo: 'linea', vertices: [{ x: 15, y: 72 }, { x: 85, y: 28 }] };
    default:
      return null;
  }
}

/**
 * Figura a la que le falta una parte: un lado (polígonos) o un cuarto del borde (círculo). La línea no se completa.
 * @returns {{ figura, tipo: 'recta'|'arco', visible: {x,y}[], extremos: [{x,y},{x,y}], centro?, radio?, falta: {x,y}[] } | null}
 *   visible = camino que se dibuja; falta = camino de lo que falta (para mostrarlo al revelar).
 */
export function figuraIncompleta(id, aleatorio = Math.random) {
  const p = plantilla(id);
  if (!p || p.tipo === 'linea') return null;
  if (p.tipo === 'circulo') {
    const { centro, radio } = p;
    const inicio = Math.floor(aleatorio() * 8) * (Math.PI / 4);
    const punto = (a) => ({ x: centro.x + radio * Math.cos(a), y: centro.y + radio * Math.sin(a) });
    const arco = (desde, hasta, n) => Array.from({ length: n + 1 }, (_, k) => punto(desde + ((hasta - desde) * k) / n));
    const fin = inicio + Math.PI / 2;
    return {
      figura: id,
      tipo: 'arco',
      centro,
      radio,
      visible: arco(fin, inicio + 2 * Math.PI, 48),
      falta: arco(inicio, fin, 16),
      extremos: [punto(inicio), punto(fin)],
    };
  }
  const v = p.vertices;
  const k = Math.floor(aleatorio() * v.length);
  const a = v[k];
  const b = v[(k + 1) % v.length];
  const visible = Array.from({ length: v.length }, (_, j) => v[(k + 1 + j) % v.length]);
  return { figura: id, tipo: 'recta', visible, falta: [a, b], extremos: [a, b] };
}

// ---------------------------------------------------------------------------
//  Geometría
// ---------------------------------------------------------------------------

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function largo(puntos) {
  let l = 0;
  for (let i = 1; i < puntos.length; i++) l += dist(puntos[i - 1], puntos[i]);
  return l;
}

function caja(puntos) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of puntos) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x0, y0, x1, y1, ancho: x1 - x0, alto: y1 - y0 };
}

/** Remuestrea un camino en `n` puntos equidistantes. Con `cerrado`, recorre también el tramo final → inicial. */
export function remuestrear(puntos, n, cerrado = false) {
  const camino = cerrado ? [...puntos, puntos[0]] : puntos;
  const total = largo(camino);
  if (camino.length < 2 || total === 0) return Array.from({ length: n }, () => ({ ...camino[0] }));
  const paso = total / (cerrado ? n : n - 1);
  const out = [{ ...camino[0] }];
  let acumulado = 0;
  let previo = camino[0];
  for (let i = 1; i < camino.length && out.length < n; i++) {
    let actual = camino[i];
    let d = dist(previo, actual);
    while (acumulado + d >= paso && out.length < n) {
      const t = (paso - acumulado) / d;
      const q = { x: previo.x + t * (actual.x - previo.x), y: previo.y + t * (actual.y - previo.y) };
      out.push(q);
      previo = q;
      d = dist(previo, actual);
      acumulado = 0;
    }
    acumulado += d;
    previo = actual;
  }
  while (out.length < n) out.push({ ...camino[camino.length - 1] });
  return out;
}

/** Limpia la entrada: trazos con al menos 2 puntos numéricos. */
function limpiar(trazos) {
  return (Array.isArray(trazos) ? trazos : [])
    .map((t) => (Array.isArray(t) ? t.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)) : []))
    .filter((t) => t.length >= 2);
}

/** Une los trazos en un camino: cada trazo sigue al que tenga un extremo más cerca del final actual. */
export function unirTrazos(trazos) {
  const resto = limpiar(trazos);
  if (!resto.length) return [];
  const camino = [...resto.shift()];
  while (resto.length) {
    const fin = camino[camino.length - 1];
    let mejor = 0;
    let invertir = false;
    let menor = Infinity;
    resto.forEach((t, k) => {
      const a = dist(fin, t[0]);
      const b = dist(fin, t[t.length - 1]);
      if (a < menor) [menor, mejor, invertir] = [a, k, false];
      if (b < menor) [menor, mejor, invertir] = [b, k, true];
    });
    const t = resto.splice(mejor, 1)[0];
    camino.push(...(invertir ? [...t].reverse() : t));
  }
  return camino;
}

/** Ángulo interior (grados) en el vértice `v` entre los vecinos `a` y `b`. */
function anguloEn(a, v, b) {
  const ux = a.x - v.x;
  const uy = a.y - v.y;
  const wx = b.x - v.x;
  const wy = b.y - v.y;
  const c = (ux * wx + uy * wy) / (Math.hypot(ux, uy) * Math.hypot(wx, wy) || 1);
  return (Math.acos(limitar(c, -1, 1)) * 180) / Math.PI;
}

const N_CERRADO = 64;

/** Suavizado de un camino cerrado (quita el temblor de la mano; las esquinas se recuperan al ajustar el polígono). */
function suavizar(p, pasadas = 3) {
  let q = p;
  for (let k = 0; k < pasadas; k++) {
    const n = q.length;
    const prev = q;
    q = prev.map((r, i) => {
      const a = prev[(i - 1 + n) % n];
      const b = prev[(i + 1) % n];
      return { x: (a.x + 2 * r.x + b.x) / 4, y: (a.y + 2 * r.y + b.y) / 4 };
    });
  }
  return q;
}

function distRecta(p, a, b) {
  const l = dist(a, b);
  if (l === 0) return dist(p, a);
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / l;
}

/** Douglas–Peucker sobre q[i0..i1]: agrega a `out` (en orden) los índices de los vértices intermedios. */
function dp(q, i0, i1, eps, out) {
  let max = 0;
  let k = -1;
  for (let i = i0 + 1; i < i1; i++) {
    const d = distRecta(q[i], q[i0], q[i1]);
    if (d > max) [max, k] = [d, i];
  }
  if (k < 0 || max <= eps) return;
  dp(q, i0, k, eps, out);
  out.push(k);
  dp(q, k, i1, eps, out);
}

/** Ajusta un polígono al camino cerrado `q` (n puntos). Devuelve los índices de sus vértices, en orden. */
function ajustarPoligono(q, eps) {
  const n = q.length;
  const lineal = [...q, q[0]];
  let lejos = 0;
  let j = 0;
  for (let i = 1; i < n; i++) {
    const d = dist(q[0], q[i]);
    if (d > lejos) [lejos, j] = [d, i];
  }
  const idx = [0];
  dp(lineal, 0, j, eps, idx);
  idx.push(j);
  dp(lineal, j, n, eps, idx);
  return idx;
}

/** Puntos del camino entre dos vértices (índices de q, avanzando y dando la vuelta). */
function tramo(q, i, j) {
  const n = q.length;
  const out = [q[i]];
  for (let k = (i + 1) % n; k !== j; k = (k + 1) % n) out.push(q[k]);
  out.push(q[j]);
  return out;
}

function interseccion(a, b, c, d) {
  const den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / den;
  return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
}

/**
 * Simplifica los vértices: quita los casi rectos (ángulo > 155°) y junta los de lados muy cortos
 * (esquinas redondeadas que el ajuste partió en dos) en el cruce de los lados vecinos.
 * vs: [{ x, y, i }] (i = índice en q, para medir después cuán curvo es cada lado).
 */
function simplificar(vs, perimetro, tam) {
  let v = vs.map((p) => ({ ...p }));
  for (let vuelta = 0; vuelta < 20 && v.length > 3; vuelta++) {
    const n = v.length;
    const recto = v.findIndex((p, k) => anguloEn(v[(k - 1 + n) % n], p, v[(k + 1) % n]) > 155);
    if (recto >= 0) {
      v.splice(recto, 1);
      continue;
    }
    let corto = -1;
    let menor = Infinity;
    v.forEach((p, k) => {
      const l = dist(p, v[(k + 1) % n]);
      if (l < menor) [menor, corto] = [l, k];
    });
    if (menor >= perimetro * 0.14) break;
    const a = v[corto];
    const b = v[(corto + 1) % n];
    const antes = v[(corto - 1 + n) % n];
    const despues = v[(corto + 2) % n];
    const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const cruce = interseccion(antes, a, b, despues);
    const nuevo = cruce && dist(cruce, medio) < tam * 0.15 ? cruce : medio;
    const unido = { ...nuevo, i: a.i };
    if (corto === n - 1) v = [unido, ...v.slice(1, n - 1)];
    else v.splice(corto, 2, unido);
  }
  return v;
}

/** Cuán curvos son los lados: separación máxima del camino respecto de cada lado / largo del lado (promedio ponderado). */
function curvatura(q, v) {
  let suma = 0;
  let peso = 0;
  v.forEach((p, k) => {
    const s = v[(k + 1) % v.length];
    const l = dist(p, s);
    if (l === 0) return;
    suma += Math.max(...tramo(q, p.i, s.i).map((r) => distRecta(r, p, s)));
    peso += l;
  });
  return peso ? suma / peso : 0;
}

function areaConSigno(puntos) {
  let a = 0;
  for (let i = 0; i < puntos.length; i++) {
    const p = puntos[i];
    const q = puntos[(i + 1) % puntos.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

/** Cuántos vértices apuntan hacia dentro (cóncavos) en un polígono cerrado. */
function concavos(v) {
  const sentido = Math.sign(areaConSigno(v)) || 1;
  return v.filter((p, k) => {
    const a = v[(k - 1 + v.length) % v.length];
    const b = v[(k + 1) % v.length];
    const cruz = (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x);
    return Math.sign(cruz) === -sentido;
  }).length;
}

function clasificarCuadrilatero(v) {
  const lados = v.map((p, k) => dist(p, v[(k + 1) % 4]));
  const angulos = v.map((p, k) => anguloEn(v[(k + 3) % 4], p, v[(k + 1) % 4]));
  const rectos = angulos.every((a) => Math.abs(a - 90) <= 20);
  const ladosIguales = Math.max(...lados) / Math.max(1e-6, Math.min(...lados)) < 1.4;
  if (rectos) {
    const a = (lados[0] + lados[2]) / 2;
    const b = (lados[1] + lados[3]) / 2;
    return Math.max(a, b) / Math.max(1e-6, Math.min(a, b)) < 1.3 ? 'cuadrado' : 'rectangulo';
  }
  return ladosIguales ? 'rombo' : 'cuadrilatero';
}

/**
 * Reconoce la figura dibujada.
 * @returns {{ id: string|null, confianza: number, motivo?: 'vacio'|'pequena'|'abierta'|'desconocida', lados?: number,
 *   vertices?: {x,y}[], centro?: {x,y}, radio?: number }}
 *   id: una clave de FIGURAS, o 'cuadrilatero' / 'poligono', o null (con `motivo`).
 */
export function reconocerFigura(trazos) {
  const camino = unirTrazos(trazos);
  if (camino.length < 2) return { id: null, confianza: 0, motivo: 'vacio' };
  const c = caja(camino);
  const tam = Math.max(c.ancho, c.alto);
  const total = largo(camino);
  if (tam < 10 || total < 15) return { id: null, confianza: 0, motivo: 'pequena' };

  const ini = camino[0];
  const fin = camino[camino.length - 1];
  const rectitud = dist(ini, fin) / total;

  // Línea: abierta y casi recta
  if (rectitud >= 0.9) return { id: 'linea', confianza: limitar((rectitud - 0.9) * 10, 0.3, 1), vertices: [ini, fin] };

  // ¿Cerrada? Si se pasó del inicio, se corta la cola en el punto más cercano al inicio.
  let cerrado = camino;
  let hueco = dist(ini, fin);
  let corte = -1;
  for (let i = Math.floor(camino.length * 0.6); i < camino.length; i++) {
    const d = dist(ini, camino[i]);
    if (d < hueco) [hueco, corte] = [d, i];
  }
  if (corte > 0) cerrado = camino.slice(0, corte + 1);
  if (hueco > tam * 0.3) return { id: null, confianza: 0, motivo: 'abierta' };

  const q = suavizar(remuestrear(cerrado, N_CERRADO, true));
  const perimetro = largo([...q, q[0]]);
  const area = Math.abs(areaConSigno(q));
  const iso = area > 0 ? (perimetro * perimetro) / (4 * Math.PI * area) : Infinity;
  const comoCirculo = () => {
    const centro = { x: q.reduce((s, r) => s + r.x, 0) / q.length, y: q.reduce((s, r) => s + r.y, 0) / q.length };
    const radio = q.reduce((s, r) => s + dist(r, centro), 0) / q.length;
    return { centro, radio };
  };

  const crudos = ajustarPoligono(q, perimetro * 0.035).map((i) => ({ ...q[i], i }));
  // Estrella de contorno: ~10 vértices que alternan puntas y entradas (antes de simplificar: sus lados son cortos)
  const entradas = concavos(crudos);
  if (crudos.length >= 8 && crudos.length <= 13 && entradas >= 3 && entradas <= 6) {
    return { id: 'estrella', confianza: 0.75, vertices: crudos.map(({ x, y }) => ({ x, y })), lados: crudos.length };
  }
  const v = simplificar(crudos, perimetro, tam);
  const n = v.length;
  const curvo = curvatura(q, v);
  // Lados curvos y forma «redonda» (isoperimetría cerca de 1) = círculo u óvalo. Si los lados son curvos pero la
  // forma no es redonda (cuadrado con esquinas muy redondeadas), se sigue con los vértices.
  if (curvo > 0.11 && iso < 1.18) return { id: 'circulo', confianza: limitar(curvo * 4, 0.3, 1), ...comoCirculo() };
  if (curvo > 0.11 && (n < 3 || n > 4)) return { id: null, confianza: 0, motivo: 'desconocida' };
  const vertices = v.map(({ x, y }) => ({ x, y }));
  const angulos = v.map((p, k) => anguloEn(v[(k - 1 + n) % n], p, v[(k + 1) % n]));
  // Estrella de un trazo (pentagrama): 5 puntas muy agudas
  if (n === 5 && angulos.reduce((s, a) => s + a, 0) / 5 < 60) return { id: 'estrella', confianza: 0.8, vertices, lados: 5 };
  if (concavos(v) > 0) return { id: null, confianza: 0, motivo: 'desconocida' };
  if (n === 3) return { id: 'triangulo', confianza: 0.9, vertices, lados: 3 };
  if (n === 4) {
    const id = clasificarCuadrilatero(vertices);
    return { id, confianza: id === 'cuadrilatero' ? 0.5 : 0.85, vertices, lados: 4 };
  }
  if (n <= 8) return { id: 'poligono', confianza: 0.6, vertices, lados: n };
  return { id: null, confianza: 0, motivo: 'desconocida' };
}

/** Nombre con artículo de lo reconocido, para los mensajes («un círculo», «un polígono de 5 lados»). */
export function nombreReconocido(r) {
  if (!r?.id) return '';
  if (r.id === 'poligono') return `un polígono de ${r.lados} lados`;
  return FIGURAS[r.id]?.articulo || OTRAS[r.id] || '';
}

/** ¿Lo reconocido cuenta como la figura pedida? (el cuadrado también es rectángulo y rombo) */
export function cuentaComo(reconocida, pedida) {
  return reconocida === pedida || (TAMBIEN_ES[reconocida] || []).includes(pedida);
}

// ---------------------------------------------------------------------------
//  Completar la parte que falta
// ---------------------------------------------------------------------------

const TOLERANCIA_EXTREMO = 14; // unidades del lienzo (de 100)

/**
 * ¿El trazo completa la figura? Debe unir (cerca) los dos extremos abiertos y tener la forma de lo que falta.
 * @returns {{ ok: boolean, motivo?: 'vacio'|'lejos'|'curva'|'recta'|'corto' }}
 */
export function validarCompletar(incompleta, trazos) {
  const camino = unirTrazos(trazos);
  if (!incompleta || camino.length < 2) return { ok: false, motivo: 'vacio' };
  const [a, b] = incompleta.extremos;
  const ini = camino[0];
  const fin = camino[camino.length - 1];
  const directo = Math.max(dist(ini, a), dist(fin, b));
  const cruzado = Math.max(dist(ini, b), dist(fin, a));
  const separacion = Math.min(directo, cruzado);
  const total = largo(camino);
  if (total < dist(a, b) * 0.5) return { ok: false, motivo: 'corto' };
  if (separacion > TOLERANCIA_EXTREMO) return { ok: false, motivo: 'lejos' };
  if (incompleta.tipo === 'recta') {
    // Recta: casi tan corta como la distancia entre los extremos y sin alejarse del segmento
    const rectitud = dist(ini, fin) / total;
    const ab = dist(a, b) || 1;
    const desvio = Math.max(...camino.map((p) => Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / ab));
    return rectitud >= 0.82 && desvio <= 12 ? { ok: true } : { ok: false, motivo: 'recta' };
  }
  // Arco: la mayoría de los puntos cerca del borde del círculo y del lado que falta (no por dentro, en recta)
  const { centro, radio } = incompleta;
  const medio = incompleta.falta[Math.floor(incompleta.falta.length / 2)];
  const enBorde = camino.filter((p) => Math.abs(dist(p, centro) - radio) <= radio * 0.22).length / camino.length;
  const rectitud = dist(ini, fin) / total;
  const pasaPorFuera = camino.some((p) => dist(p, medio) <= radio * 0.3);
  return enBorde >= 0.7 && rectitud < 0.97 && pasaPorFuera ? { ok: true } : { ok: false, motivo: 'curva' };
}

// ---------------------------------------------------------------------------
//  Partida
// ---------------------------------------------------------------------------

/** Configuración desde la actividad del docente. */
export function configDibujo(actividad = {}) {
  const elegidas = [...new Set((Array.isArray(actividad.figuras) ? actividad.figuras : []).filter((f) => Object.hasOwn(FIGURAS, f)))];
  return {
    figuras: elegidas.length ? elegidas : FIGURAS_BASICAS,
    modo: opcionDe(actividad.modo, MODOS, 'mixto'),
    rondas: rondasDe(actividad),
    consignas: consignasDe(actividad),
  };
}

/** Consignas del dibujo libre escritas por el docente (sin vacías; como mínimo una genérica). */
export function consignasDe(actividad = {}) {
  const lista = (Array.isArray(actividad.consignas) ? actividad.consignas : [])
    .map((t) => String(t ?? '').trim())
    .filter(Boolean)
    .slice(0, MAX_CONSIGNAS);
  return lista.length ? lista : [CONSIGNA_LIBRE];
}

/**
 * Rondas: { tipo: 'dibujar'|'completar', figura, pregunta, incompleta? }. Las figuras se reparten sin
 * repetir dos seguidas; en «mixto» se alterna dibujar y completar. La línea siempre se dibuja.
 */
export function generarRondas(cfg, aleatorio = Math.random) {
  if (cfg.modo === 'libre') return cfg.consignas.map((pregunta) => ({ tipo: 'libre', pregunta }));
  const rondas = [];
  let bolsa = [];
  for (let k = 0; k < cfg.rondas; k++) {
    if (!bolsa.length) {
      bolsa = mezclar(cfg.figuras, aleatorio);
      if (bolsa.length > 1 && bolsa[0] === rondas[rondas.length - 1]?.figura) bolsa.push(bolsa.shift());
    }
    const figura = bolsa.shift();
    const quiere = cfg.modo === 'mixto' ? (k % 2 ? 'completar' : 'dibujar') : cfg.modo;
    const incompleta = quiere === 'completar' ? figuraIncompleta(figura, aleatorio) : null;
    const f = FIGURAS[figura];
    rondas.push(
      incompleta
        ? { tipo: 'completar', figura, incompleta, pregunta: `Completa ${f.articulo}: dibuja lo que le falta` }
        : { tipo: 'dibujar', figura, pregunta: `Dibuja ${f.articulo}` },
    );
  }
  return rondas;
}

/** Evalúa el dibujo de una ronda: { ok, reconocida? (de reconocerFigura), completar? (de validarCompletar) }. */
export function evaluarDibujo(ronda, trazos) {
  if (ronda.tipo === 'libre') return { ok: true };
  if (ronda.tipo === 'completar') {
    const completar = validarCompletar(ronda.incompleta, trazos);
    return { ok: completar.ok, completar };
  }
  const reconocida = reconocerFigura(trazos);
  return { ok: cuentaComo(reconocida.id, ronda.figura), reconocida };
}

/** Mensaje cuando no salió (se muestra antes del segundo intento). */
export function pistaDibujo(ronda, trazos) {
  const r = evaluarDibujo(ronda, trazos);
  if (ronda.tipo === 'completar') {
    const m = r.completar?.motivo;
    if (m === 'vacio' || m === 'corto') return 'Dibuja la parte que falta, de un punto naranja al otro.';
    if (m === 'lejos') return 'Empieza en un punto naranja y termina en el otro.';
    if (m === 'recta') return 'Ese lado debe ser recto: ve directo de un punto al otro.';
    return 'Sigue la curva del círculo, de un punto naranja al otro.';
  }
  const rec = r.reconocida;
  const pedida = FIGURAS[ronda.figura];
  if (rec.motivo === 'vacio') return `Dibuja ${pedida.articulo} en el recuadro.`;
  if (rec.motivo === 'pequena') return 'Dibújala más grande.';
  if (rec.motivo === 'abierta') return 'Tu figura quedó abierta: une el final con el inicio.';
  if (ronda.figura === 'cuadrado' && rec.id === 'rectangulo') return 'Eso parece un rectángulo: en un cuadrado los 4 lados miden lo mismo.';
  if (ronda.figura === 'rombo' && rec.id === 'cuadrilatero') return 'Casi: en un rombo los 4 lados miden lo mismo.';
  if (rec.id) return `Eso parece ${nombreReconocido(rec)}. ¡Inténtalo otra vez!`;
  return 'No reconocí la figura. Dibújala con calma, con las esquinas bien marcadas.';
}

/** Explicación al terminar la ronda («El triángulo tiene 3 lados y 3 vértices.»). */
export function explicacionDibujo(ronda) {
  if (ronda.tipo === 'libre') return 'Puedes seguir coloreando y guardar tu dibujo.';
  const f = FIGURAS[ronda.figura];
  const extra = ronda.figura === 'rectangulo' || ronda.figura === 'rombo' ? ' (el cuadrado también cuenta)' : '';
  return `El ${f.nombre.toLowerCase()} ${f.propiedad}${extra}.`.replace('El línea recta', 'La línea recta').replace('El estrella', 'La estrella');
}

/** Problemas de los datos (lista vacía = bien). */
export function problemasDibujo(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const raras = (Array.isArray(actividad.figuras) ? actividad.figuras : []).filter((f) => !Object.hasOwn(FIGURAS, f));
  if (raras.length) out.push(`figuras desconocidas: ${raras.join(', ')}`);
  if (actividad.modo != null && !Object.hasOwn(MODOS, actividad.modo)) out.push('el modo debe ser dibujar, completar, mixto o libre');
  return out;
}

// ---------------------------------------------------------------------------
//  Bote de pintura (relleno de una zona cerrada) sobre los píxeles RGBA de un lienzo
// ---------------------------------------------------------------------------

/**
 * Rellena con `color` ([r, g, b]) la zona conectada que contiene (x, y). Modifica `datos` (RGBA, ancho × alto).
 * `tolerancia`: diferencia máxima (suma de |Δr|+|Δg|+|Δb|) con el color del punto inicial para seguir pintando.
 * Luego agranda el relleno 1 px para tapar el borde suavizado (antialias) que deja cada línea.
 * @returns cantidad de píxeles pintados (0 si ya tenía ese color o el punto está fuera)
 */
export function rellenar(datos, ancho, alto, x, y, color, tolerancia = 90) {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= ancho || y >= alto) return 0;
  const inicio = (y * ancho + x) * 4;
  const base = [datos[inicio], datos[inicio + 1], datos[inicio + 2]];
  const [r, g, b] = color;
  if (Math.abs(base[0] - r) + Math.abs(base[1] - g) + Math.abs(base[2] - b) < 8) return 0;
  const parecido = (k) => Math.abs(datos[k] - base[0]) + Math.abs(datos[k + 1] - base[1]) + Math.abs(datos[k + 2] - base[2]) <= tolerancia;
  const marcado = new Uint8Array(ancho * alto);
  const pila = [x, y];
  let pintados = 0;
  while (pila.length) {
    const py = pila.pop();
    let px = pila.pop();
    let fila = py * ancho;
    while (px >= 0 && !marcado[fila + px] && parecido((fila + px) * 4)) px--;
    px++;
    let arriba = false;
    let abajo = false;
    while (px < ancho && !marcado[fila + px] && parecido((fila + px) * 4)) {
      marcado[fila + px] = 1;
      pintados++;
      if (py > 0) {
        const k = fila - ancho + px;
        const ok = !marcado[k] && parecido(k * 4);
        if (ok && !arriba) pila.push(px, py - 1);
        arriba = ok;
      }
      if (py < alto - 1) {
        const k = fila + ancho + px;
        const ok = !marcado[k] && parecido(k * 4);
        if (ok && !abajo) pila.push(px, py + 1);
        abajo = ok;
      }
      px++;
    }
  }
  // Pinta lo marcado y 1 px alrededor (el borde suavizado de las líneas)
  for (let yy = 0; yy < alto; yy++) {
    for (let xx = 0; xx < ancho; xx++) {
      const i = yy * ancho + xx;
      const borde =
        marcado[i] ||
        (xx > 0 && marcado[i - 1]) ||
        (xx < ancho - 1 && marcado[i + 1]) ||
        (yy > 0 && marcado[i - ancho]) ||
        (yy < alto - 1 && marcado[i + ancho]);
      if (!borde) continue;
      const k = i * 4;
      datos[k] = r;
      datos[k + 1] = g;
      datos[k + 2] = b;
      datos[k + 3] = 255;
    }
  }
  return pintados;
}
