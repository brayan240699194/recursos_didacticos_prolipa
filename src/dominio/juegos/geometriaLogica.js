// Lógica pura de «Figuras y simetría».
//   - figura:  una figura → ¿cómo se llama? o ¿cuántos lados tiene?
//   - angulo:  un ángulo dibujado → agudo, recto u obtuso
//   - simetria: una mitad pintada en una cuadrícula → pintar la otra mitad como en un espejo

import { elegir, entre, opcionDe, partidaAlternada, problemasRondas, rondasDe, conDistractores } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Figuras, ángulos y simetría', figura: 'Reconocer figuras', angulo: 'Clasificar ángulos', simetria: 'Completar la simetría' };
export const NIVELES = { facil: 'Fácil', medio: 'Medio', dificil: 'Difícil' };

/** Figuras: nombre (con artículo), lados y en qué nivel aparecen. */
export const FIGURAS = {
  circulo: { nombre: 'el círculo', corto: 'círculo', lados: 0, nivel: 0 },
  triangulo: { nombre: 'el triángulo', corto: 'triángulo', lados: 3, nivel: 0 },
  cuadrado: { nombre: 'el cuadrado', corto: 'cuadrado', lados: 4, nivel: 0 },
  rectangulo: { nombre: 'el rectángulo', corto: 'rectángulo', lados: 4, nivel: 0 },
  rombo: { nombre: 'el rombo', corto: 'rombo', lados: 4, nivel: 1 },
  pentagono: { nombre: 'el pentágono', corto: 'pentágono', lados: 5, nivel: 1 },
  hexagono: { nombre: 'el hexágono', corto: 'hexágono', lados: 6, nivel: 1 },
  trapecio: { nombre: 'el trapecio', corto: 'trapecio', lados: 4, nivel: 2 },
  octagono: { nombre: 'el octágono', corto: 'octágono', lados: 8, nivel: 2 },
};
const NIVEL_N = { facil: 0, medio: 1, dificil: 2 };
export const figurasDe = (nivel) => Object.keys(FIGURAS).filter((id) => FIGURAS[id].nivel <= NIVEL_N[nivel]);

/** Polígono regular (puntos en un cuadro de 100 × 100). */
export const poligonoRegular = (n, radio = 40, cx = 50, cy = 50, rot = -90) =>
  Array.from({ length: n }, (_, k) => {
    const a = ((rot + (360 * k) / n) * Math.PI) / 180;
    return [Number((cx + radio * Math.cos(a)).toFixed(2)), Number((cy + radio * Math.sin(a)).toFixed(2))];
  });

/** Puntos de cada figura (el círculo no tiene: se dibuja con <circle>). */
export const PUNTOS = {
  triangulo: [[50, 14], [90, 82], [10, 82]],
  cuadrado: [[20, 20], [80, 20], [80, 80], [20, 80]],
  rectangulo: [[8, 30], [92, 30], [92, 70], [8, 70]],
  rombo: [[50, 8], [88, 50], [50, 92], [12, 50]],
  trapecio: [[28, 26], [72, 26], [94, 74], [6, 74]],
  pentagono: poligonoRegular(5, 42),
  hexagono: poligonoRegular(6, 42, 50, 50, 0),
  octagono: poligonoRegular(8, 42, 50, 50, -67.5),
};

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad) };
}
export const problemasGeometria = (actividad = {}) => problemasRondas(actividad);

// ---------------------------------------------------------------- ángulos

export const clasificarAngulo = (g) => (g < 90 ? 'agudo' : g === 90 ? 'recto' : 'obtuso');
export const TIPOS_ANGULO = ['agudo', 'recto', 'obtuso'];

// ---------------------------------------------------------------- simetría

/** Lado de la cuadrícula según el nivel (columnas y filas). */
export const LADO_SIMETRIA = { facil: 4, medio: 6, dificil: 6 };
const DENSIDAD = { facil: 0.45, medio: 0.45, dificil: 0.6 };

/** Mitad izquierda al azar: `mitad[fila][col]`. Siempre hay al menos 3 cuadritos pintados. */
export function generarMitad(nivel, r = Math.random) {
  const n = LADO_SIMETRIA[nivel];
  for (let intento = 0; intento < 20; intento++) {
    const mitad = Array.from({ length: n }, () => Array.from({ length: n / 2 }, () => r() < DENSIDAD[nivel]));
    if (mitad.flat().filter(Boolean).length >= 3 && mitad.flat().filter(Boolean).length <= n * (n / 2) - 2) return mitad;
  }
  return Array.from({ length: n }, (_, i) => Array.from({ length: n / 2 }, (_, j) => (i + j) % 2 === 0));
}

/** Mitad derecha que se espera (el espejo): la columna j de la derecha refleja la columna (n/2 − 1 − j) de la izquierda. */
export const espejoDe = (mitad) => mitad.map((fila) => [...fila].reverse());

/** Cuántos cuadritos faltan y cuántos sobran respecto al espejo. */
export function diferenciaSimetria(mitad, derecha) {
  const esp = espejoDe(mitad);
  let faltan = 0;
  let sobran = 0;
  esp.forEach((fila, i) => fila.forEach((v, j) => {
    if (v && !derecha[i]?.[j]) faltan++;
    if (!v && derecha[i]?.[j]) sobran++;
  }));
  return { faltan, sobran };
}

// ---------------------------------------------------------------- rondas

export function generarRonda(modo, cfg, r = Math.random) {
  if (modo === 'simetria') {
    const mitad = generarMitad(cfg.nivel, r);
    return { id: `s${mitad.flat().map(Number).join('')}`, tipo: 'simetria', mitad, pregunta: 'Pinta la otra mitad igual, como en un espejo' };
  }
  if (modo === 'angulo') {
    const tipo = elegir(TIPOS_ANGULO, r);
    const grados = tipo === 'recto' ? 90 : tipo === 'agudo' ? entre(25, 75, r) : entre(105, 155, r);
    return { id: `a${grados}`, tipo: 'angulo', grados, clase: tipo, pregunta: '¿Qué tipo de ángulo es?', opciones: TIPOS_ANGULO, correcta: TIPOS_ANGULO.indexOf(tipo) };
  }
  const ids = figurasDe(cfg.nivel);
  const fig = elegir(ids, r);
  if (r() < 0.3) {
    const lados = FIGURAS[fig].lados;
    return { id: `l${fig}`, tipo: 'figura', fig, pregunta: '¿Cuántos lados tiene?', ...conDistractores(lados, [0, 3, 4, 5, 6, 8, lados + 1, lados + 2].filter((x) => x >= 0), 3, String, r), opcionesTexto: false, lados };
  }
  const ronda = { id: `f${fig}`, tipo: 'figura', fig, pregunta: '¿Qué figura es?', opcionesTexto: true };
  const { opciones, correcta } = conDistractores(fig, ids, 3, String, r);
  return { ...ronda, opciones, correcta };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['figura', 'angulo', 'simetria'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: índice (figura, ángulo) o la mitad derecha pintada (simetría). */
export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'simetria') {
    const { faltan, sobran } = diferenciaSimetria(ronda.mitad, respuesta || []);
    return faltan === 0 && sobran === 0;
  }
  return respuesta === ronda.correcta;
}

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'simetria') {
    const { faltan, sobran } = diferenciaSimetria(ronda.mitad, respuesta);
    if (faltan && sobran) return `Hay ${faltan} cuadrito${faltan > 1 ? 's' : ''} sin pintar y ${sobran} de más. Imagina un espejo en el centro.`;
    return faltan ? `Te falta pintar ${faltan} cuadrito${faltan > 1 ? 's' : ''}.` : `Pintaste ${sobran} cuadrito${sobran > 1 ? 's' : ''} de más.`;
  }
  if (ronda.tipo === 'angulo') return 'Recto: como la esquina de una hoja. Agudo: más cerrado. Obtuso: más abierto.';
  return ronda.lados !== undefined ? 'Cuenta los lados (los lados son las líneas rectas).' : 'Fíjate en cuántos lados tiene y si son todos iguales.';
}

export function explicacionRonda(ronda) {
  if (ronda.tipo === 'simetria') return 'En una figura simétrica, un lado es el espejo del otro: cada cuadrito se repite a la misma distancia del centro.';
  if (ronda.tipo === 'angulo') {
    const e = { agudo: 'menos de 90°: es más cerrado que la esquina de una hoja', recto: 'exactamente 90°: como la esquina de una hoja', obtuso: 'más de 90°: es más abierto que la esquina de una hoja' };
    return `Es un ángulo ${ronda.clase}: mide ${e[ronda.clase]}.`;
  }
  const f = FIGURAS[ronda.fig];
  const mayus = f.nombre[0].toUpperCase() + f.nombre.slice(1);
  return f.lados === 0 ? `${mayus} es redondo y no tiene lados rectos.` : `${mayus} tiene ${f.lados} lados.`;
}
