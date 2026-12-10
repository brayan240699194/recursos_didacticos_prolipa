// Letras de imprenta para «Trazar letras» (sin React ni DOM).
//
// Cada carácter es una lista de TRAZOS EN ORDEN (como se escribe a mano); cada trazo es una lista de
// puntos [x, y] que se recorre de principio a fin. Un trazo de dos puntos casi iguales es un punto (la «i»).
// Sistema de coordenadas (y hacia abajo): mayúsculas y números de y = 0 a 70; minúsculas de 30 a 70
// (con palos hacia arriba hasta 0 y colas hacia abajo hasta 100). La base de la letra está en y = 70.

const r1 = (v) => Math.round(v * 10) / 10;

/** Arco de elipse: ángulos en grados, 0° = derecha y crecen en sentido horario (y hacia abajo). */
function arco(cx, cy, rx, ry, a0, a1) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 15));
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180;
    return [r1(cx + rx * Math.cos(a)), r1(cy + ry * Math.sin(a))];
  });
}

/** Curva suave (Catmull-Rom) que pasa por todos los puntos dados. */
function curva(pts, seg = 6) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    for (let s = 0; s < seg; s++) {
      const t = s / seg;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push(
        [0, 1].map((d) =>
          r1(0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)),
        ),
      );
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const punto = (x, y) => [[x, y], [x, r1(y + 0.2)]];
const acento = (cx, y) => [[cx - 4, y + 9], [cx + 4, y]];
const bola = () => arco(20, 50, 20, 20, -45, -405); // el círculo de la «a», «d», «g» y «q»
const bowl = () => arco(20, 50, 20, 20, 180, 540); // la panza de la «b» y la «p»
const panzaP = () => curva([[0, 0], [18, 0], [30, 6], [32, 18], [26, 30], [14, 36], [0, 36]]); // la panza de la «P» y la «R»

const MINUSCULAS = {
  a: [bola(), [[40, 30], [40, 70]]],
  b: [[[0, 0], [0, 70]], bowl()],
  c: [arco(20, 50, 20, 20, -40, -320)],
  d: [bola(), [[40, 0], [40, 70]]],
  e: [[[0, 50], ...arco(20, 50, 20, 20, 0, -320)]],
  f: [curva([[36, 6], [30, 1], [22, 0], [16, 5], [14, 14], [14, 70]]), [[2, 30], [30, 30]]],
  g: [bola(), curva([[40, 30], [40, 84], [36, 95], [26, 100], [14, 99], [5, 92]])],
  h: [[[0, 0], [0, 70]], curva([[0, 48], [6, 36], [16, 31], [27, 34], [33, 43], [34, 52], [34, 70]])],
  i: [[[20, 30], [20, 70]], punto(20, 13)],
  j: [curva([[20, 30], [20, 86], [16, 96], [8, 100], [1, 97]]), punto(20, 13)],
  k: [[[0, 0], [0, 70]], [[32, 30], [0, 56]], [[10, 48], [34, 70]]],
  l: [[[10, 0], [10, 70]]],
  m: [[[0, 30], [0, 70]], curva([[0, 44], [5, 34], [11, 30], [18, 32], [22, 40], [22, 70]]), curva([[22, 44], [27, 34], [33, 30], [40, 32], [44, 40], [44, 70]])],
  n: [[[0, 30], [0, 70]], curva([[0, 44], [6, 34], [14, 30], [24, 33], [30, 42], [30, 70]])],
  ñ: [[[0, 30], [0, 70]], curva([[0, 44], [6, 34], [14, 30], [24, 33], [30, 42], [30, 70]]), curva([[2, 12], [8, 6], [15, 8], [21, 13], [28, 8]])],
  o: [arco(20, 50, 20, 20, -90, -450)],
  p: [[[0, 30], [0, 100]], bowl()],
  q: [bola(), [[40, 30], [40, 100]]],
  r: [[[0, 30], [0, 70]], curva([[0, 46], [6, 35], [14, 30], [24, 31]])],
  s: [curva([[34, 36], [28, 31], [20, 30], [11, 32], [7, 38], [10, 45], [20, 50], [30, 55], [34, 62], [30, 68], [20, 70], [10, 69], [4, 64]])],
  t: [[[14, 8], [14, 70]], [[0, 30], [28, 30]]],
  u: [curva([[0, 30], [0, 56], [4, 66], [14, 70], [24, 66], [30, 56]]), [[30, 30], [30, 70]]],
  v: [[[0, 30], [16, 70], [32, 30]]],
  w: [[[0, 30], [10, 70], [20, 30], [30, 70], [40, 30]]],
  x: [[[0, 30], [30, 70]], [[30, 30], [0, 70]]],
  y: [[[2, 30], [17, 68]], curva([[32, 30], [14, 84], [8, 96], [2, 100]])],
  z: [[[0, 30], [30, 30], [0, 70], [30, 70]]],
};

const MAYUSCULAS = {
  A: [[[0, 70], [20, 0], [40, 70]], [[8, 46], [32, 46]]],
  B: [[[0, 0], [0, 70]], curva([[0, 0], [18, 0], [28, 6], [28, 17], [18, 33], [0, 34]]), curva([[0, 34], [22, 34], [33, 42], [33, 56], [23, 68], [0, 70]])],
  C: [arco(24, 35, 24, 35, -40, -320)],
  D: [[[0, 0], [0, 70]], curva([[0, 0], [16, 0], [32, 10], [38, 35], [32, 60], [16, 70], [0, 70]])],
  E: [[[0, 0], [0, 70]], [[0, 0], [32, 0]], [[0, 35], [26, 35]], [[0, 70], [32, 70]]],
  F: [[[0, 0], [0, 70]], [[0, 0], [32, 0]], [[0, 35], [26, 35]]],
  G: [arco(24, 35, 24, 35, -40, -360), [[48, 35], [28, 35]]],
  H: [[[0, 0], [0, 70]], [[36, 0], [36, 70]], [[0, 35], [36, 35]]],
  I: [[[8, 0], [8, 70]]],
  J: [curva([[24, 0], [24, 52], [20, 64], [12, 70], [4, 66], [0, 58]])],
  K: [[[0, 0], [0, 70]], [[32, 0], [0, 38]], [[10, 28], [34, 70]]],
  L: [[[0, 0], [0, 70]], [[0, 70], [30, 70]]],
  M: [[[0, 70], [0, 0], [22, 45], [44, 0], [44, 70]]],
  N: [[[0, 70], [0, 0], [34, 70], [34, 0]]],
  Ñ: [[[0, 70], [0, 0], [34, 70], [34, 0]], curva([[4, -14], [10, -20], [17, -17], [24, -13], [30, -19]])],
  O: [arco(24, 35, 24, 35, -90, -450)],
  P: [[[0, 0], [0, 70]], panzaP()],
  Q: [arco(24, 35, 24, 35, -90, -450), [[30, 52], [46, 72]]],
  R: [[[0, 0], [0, 70]], panzaP(), [[16, 36], [34, 70]]],
  S: [curva([[34, 10], [28, 3], [18, 0], [8, 3], [3, 12], [8, 22], [20, 32], [32, 42], [36, 52], [32, 64], [20, 70], [8, 67], [1, 58]])],
  T: [[[0, 0], [40, 0]], [[20, 0], [20, 70]]],
  U: [curva([[0, 0], [0, 50], [6, 64], [18, 70], [30, 64], [36, 50], [36, 0]])],
  V: [[[0, 0], [18, 70], [36, 0]]],
  W: [[[0, 0], [10, 70], [22, 10], [34, 70], [44, 0]]],
  X: [[[0, 0], [34, 70]], [[34, 0], [0, 70]]],
  Y: [[[0, 0], [18, 36]], [[36, 0], [18, 36], [18, 70]]],
  Z: [[[0, 0], [34, 0], [0, 70], [34, 70]]],
};

const NUMEROS = {
  0: [arco(20, 35, 20, 35, -90, -450)],
  1: [[[4, 14], [16, 0], [16, 70]]],
  2: [[...curva([[2, 18], [6, 6], [16, 0], [26, 4], [32, 14], [28, 28], [14, 48], [0, 70]]), [34, 70]]],
  3: [[...curva([[2, 10], [10, 2], [20, 0], [30, 6], [32, 16], [24, 28], [14, 34]]), ...curva([[14, 34], [26, 38], [34, 48], [32, 60], [22, 68], [10, 70], [0, 64]])]],
  4: [[[28, 0], [0, 50], [38, 50]], [[28, 20], [28, 70]]],
  5: [[[30, 0], [4, 0], [2, 32], ...curva([[2, 32], [14, 29], [28, 34], [34, 46], [30, 62], [18, 70], [6, 68], [0, 60]])]],
  6: [curva([[30, 8], [20, 0], [10, 6], [2, 22], [0, 45], [2, 60], [10, 69], [22, 69], [32, 60], [32, 44], [22, 34], [10, 38], [2, 48]])],
  7: [[[0, 0], [34, 0], [12, 70]]],
  8: [arco(18, 17, 16, 17, -90, -450), arco(18, 52, 18, 18, -90, 270)],
  9: [arco(18, 20, 18, 20, -90, -450), curva([[36, 20], [34, 48], [24, 66], [10, 70], [2, 64]])],
};

// Vocales con tilde: la letra y un acento encima.
const CON_TILDE = {
  á: [...MINUSCULAS.a, acento(20, 4)],
  é: [...MINUSCULAS.e, acento(20, 4)],
  í: [MINUSCULAS.i[0], acento(20, 4)],
  ó: [...MINUSCULAS.o, acento(20, 4)],
  ú: [...MINUSCULAS.u, acento(15, 4)],
  Á: [...MAYUSCULAS.A, acento(20, -16)],
  É: [...MAYUSCULAS.E, acento(16, -16)],
  Í: [...MAYUSCULAS.I, acento(8, -16)],
  Ó: [...MAYUSCULAS.O, acento(24, -16)],
  Ú: [...MAYUSCULAS.U, acento(18, -16)],
};

export const GLIFOS = Object.freeze({ ...MINUSCULAS, ...MAYUSCULAS, ...NUMEROS, ...CON_TILDE });

const ESPACIO = 18; // separación entre letras de una sílaba

/** ¿Todos los caracteres del texto tienen trazos definidos? */
export const soportada = (texto) => typeof texto === 'string' && texto.length > 0 && [...texto].every((c) => Object.hasOwn(GLIFOS, c));

/** Trazos en orden de un texto (letras una al lado de la otra), o [] si algún carácter no se sabe trazar. */
export function trazosDeTexto(texto) {
  if (!soportada(texto)) return [];
  const out = [];
  let x = 0;
  for (const c of texto) {
    const g = GLIFOS[c];
    const xs = g.flat().map((p) => p[0]);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    for (const trazo of g) out.push(trazo.map(([px, py]) => [r1(px - min + x), py]));
    x += Math.max(max - min, 10) + ESPACIO;
  }
  return out;
}
