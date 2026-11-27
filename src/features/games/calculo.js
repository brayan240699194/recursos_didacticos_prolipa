// Generador de ejercicios de cálculo mental (puro → tests/juegos.test.mjs).
// Los ejercicios se crean al momento: nunca se acaban y no hay que escribirlos en el JSON.
//
// modos: suma | resta | multiplicacion | division | mixto | potencias | raices | ecuaciones | porcentajes | enteros

const entre = (a, b, r) => a + Math.floor(r() * (b - a + 1));

export const MODOS = {
  suma: 'Sumas',
  resta: 'Restas',
  multiplicacion: 'Tablas de multiplicar',
  division: 'Divisiones exactas',
  mixto: 'Operaciones mixtas',
  potencias: 'Potencias',
  raices: 'Raíces cuadradas',
  ecuaciones: 'Ecuaciones de primer grado',
  porcentajes: 'Porcentajes',
  enteros: 'Números enteros (+ y −)',
};

/** @returns {{ texto: string, respuesta: number }} */
export function generarEjercicio(modo = 'mixto', { min = 1, max = 10 } = {}, r = Math.random) {
  switch (modo) {
    case 'suma': {
      const a = entre(min, max, r);
      const b = entre(min, max, r);
      return { texto: `${a} + ${b}`, respuesta: a + b };
    }
    case 'resta': {
      const a = entre(min, max, r);
      const b = entre(min, a, r);
      return { texto: `${a} − ${b}`, respuesta: a - b };
    }
    case 'multiplicacion': {
      const a = entre(min, max, r);
      const b = entre(2, 10, r);
      return { texto: `${a} × ${b}`, respuesta: a * b };
    }
    case 'division': {
      const b = entre(2, 10, r);
      const q = entre(min, max, r);
      return { texto: `${b * q} ÷ ${b}`, respuesta: q };
    }
    case 'potencias': {
      const base = entre(2, Math.min(max, 12), r);
      const exp = base <= 5 ? entre(2, 3, r) : 2;
      return { texto: `${base}${exp === 2 ? '²' : '³'}`, respuesta: base ** exp };
    }
    case 'raices': {
      const n = entre(2, Math.min(max, 15), r);
      return { texto: `√${n * n}`, respuesta: n };
    }
    case 'ecuaciones': {
      // a·x + b = c, con solución entera
      const x = entre(-Math.min(max, 9), Math.min(max, 12), r) || 3;
      const a = entre(2, 6, r);
      const b = entre(-12, 12, r) || 5;
      const signo = b < 0 ? '−' : '+';
      const c = a * x + b;
      return { texto: `${a}x ${signo} ${Math.abs(b)} = ${c < 0 ? `−${-c}` : c}  →  x = ?`, respuesta: x };
    }
    case 'porcentajes': {
      const p = [10, 20, 25, 50, 75][entre(0, 4, r)];
      const base = entre(1, Math.max(2, Math.floor(max / 4)), r) * 4 * (p === 25 || p === 75 ? 1 : 5);
      return { texto: `${p}% de ${base}`, respuesta: (p * base) / 100 };
    }
    case 'enteros': {
      const a = entre(-max, max, r);
      const b = entre(-max, max, r);
      const op = r() < 0.5 ? '+' : '−';
      const fmt = (n) => (n < 0 ? `(${n})` : `${n}`);
      return { texto: `${fmt(a)} ${op} ${fmt(b)}`, respuesta: op === '+' ? a + b : a - b };
    }
    case 'mixto':
    default: {
      const modos = ['suma', 'resta', 'multiplicacion', 'division'];
      return generarEjercicio(modos[entre(0, 3, r)], { min, max }, r);
    }
  }
}

/** Generador con semilla (para pruebas reproducibles). */
export function aleatorioConSemilla(semilla = 1) {
  let s = semilla >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
