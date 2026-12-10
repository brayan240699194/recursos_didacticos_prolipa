// Lógica pura de «Dinero y vueltos» (dólares y centavos). Todo se calcula en centavos (enteros).
//   - contar: se ven monedas y billetes → ¿cuánto dinero hay?
//   - pagar:  un precio → el niño toca monedas y billetes hasta pagar justo
//   - vuelto: se paga con una pieza más grande → ¿cuánto sobra (el vuelto)?

import { mezclar } from '../comun/utilidades.js';
import { conDistractores, elegir, entre, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Un poco de todo', contar: 'Contar el dinero', pagar: 'Pagar justo', vuelto: 'Calcular el vuelto' };
export const NIVELES = {
  centavos: 'Solo centavos (menos de $1)',
  dolares: 'Dólares enteros',
  mixto: 'Dólares y centavos',
};

/**
 * Piezas que existen: valor en centavos → cómo se ve. Son las monedas y billetes reales que se usan en Ecuador
 * (fotos en public/img: `m*.webp` monedas, `b*.jpg` billetes). `radio` es el de la moneda dentro de su imagen
 * (todas las imágenes miden lo mismo, así que los tamaños son proporcionales a los reales).
 * `color`/`texto` sirven de respaldo si la imagen no carga.
 */
export const PIEZAS = {
  1: { tipo: 'moneda', texto: '1¢', nombre: 'moneda de un centavo', imagen: 'm1.webp', color: '#b45f2c', radio: 8.4 },
  5: { tipo: 'moneda', texto: '5¢', nombre: 'moneda de cinco centavos', imagen: 'm5.webp', color: '#94a3b8', radio: 9.4 },
  10: { tipo: 'moneda', texto: '10¢', nombre: 'moneda de diez centavos', imagen: 'm10.webp', color: '#a8b3c4', radio: 8 },
  25: { tipo: 'moneda', texto: '25¢', nombre: 'moneda de veinticinco centavos', imagen: 'm25.webp', color: '#a8b3c4', radio: 10.8 },
  50: { tipo: 'moneda', texto: '50¢', nombre: 'moneda de cincuenta centavos', imagen: 'm50.webp', color: '#b4bfcf', radio: 13.5 },
  100: { tipo: 'moneda', texto: '$1', nombre: 'moneda de un dólar', imagen: 'm100.webp', color: '#d9a21b', radio: 11.5 },
  500: { tipo: 'billete', texto: '$5', nombre: 'billete de cinco dólares', imagen: 'b5.jpg', color: '#16a34a' },
  1000: { tipo: 'billete', texto: '$10', nombre: 'billete de diez dólares', imagen: 'b10.jpg', color: '#15803d' },
  2000: { tipo: 'billete', texto: '$20', nombre: 'billete de veinte dólares', imagen: 'b20.jpg', color: '#166534' },
};
/** Piezas que se pueden usar para pagar en cada nivel. */
export const PIEZAS_NIVEL = {
  centavos: [1, 5, 10, 25, 50],
  dolares: [100, 500, 1000, 2000],
  mixto: [5, 10, 25, 50, 100, 500, 1000],
};

const PRODUCTOS = [['🍎', 'una manzana'], ['🍞', 'un pan'], ['🥛', 'una leche'], ['🍌', 'un banano'], ['🍫', 'un chocolate'], ['✏️', 'un lápiz'], ['📒', 'un cuaderno'], ['🧃', 'un jugo'], ['🍪', 'una galleta'], ['⚽', 'una pelota'], ['🎈', 'un globo'], ['🥕', 'una zanahoria']];

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'mixto'), rondas: rondasDe(actividad) };
}
export const problemasDinero = (actividad = {}) => problemasRondas(actividad);

/** 75 → «75 ¢»; 100 → «$1»; 125 → «$1,25»; 1000 → «$10». */
export function formato(c) {
  if (c < 100) return `${c} ¢`;
  const d = Math.floor(c / 100);
  const cc = c % 100;
  return cc === 0 ? `$${d}` : `$${d},${String(cc).padStart(2, '0')}`;
}
export const suma = (piezas) => piezas.reduce((t, p) => t + p, 0);

/** Pieza más grande con la que se puede pagar un precio (para el vuelto). */
const PAGOS_VUELTO = { centavos: [100], dolares: [500, 1000, 2000], mixto: [100, 500, 1000] };

/** Precio al azar que cabe en el nivel (siempre > 0). */
export function generarPrecio(nivel, r = Math.random) {
  if (nivel === 'centavos') return entre(1, 19, r) * 5;
  if (nivel === 'dolares') return entre(1, 19, r) * 100;
  const dolares = entre(0, 9, r);
  const cent = entre(0, 19, r) * 5 % 100;
  return Math.max(dolares * 100 + cent, 25);
}

/** Piezas al azar para «contar»: cantidad pequeña y total razonable. */
export function generarPiezas(nivel, r = Math.random) {
  const lista = PIEZAS_NIVEL[nivel];
  const tope = nivel === 'centavos' ? 99 : nivel === 'dolares' ? 40 * 100 : 20 * 100;
  for (let intento = 0; intento < 30; intento++) {
    const n = entre(3, 6, r);
    const piezas = Array.from({ length: n }, () => elegir(lista, r)).sort((a, b) => b - a);
    const t = suma(piezas);
    if (t <= tope && (nivel !== 'centavos' || t >= 11)) return piezas;
  }
  return nivel === 'centavos' ? [25, 10, 5] : [500, 100, 100];
}

const distractoresTotal = (total, nivel) => {
  const d = nivel === 'dolares' ? 100 : nivel === 'centavos' ? 5 : 25;
  return [total + d, total - d, total + 2 * d, total + 10, total - 10, total + 100, total - 100, total + 5, total - 5].filter((x) => x > 0);
};

export function generarRonda(modo, cfg, r = Math.random) {
  const nivel = cfg.nivel;
  if (modo === 'contar') {
    const piezas = generarPiezas(nivel, r);
    const total = suma(piezas);
    return { id: `c${piezas.join('-')}`, tipo: 'contar', piezas, total, pregunta: '¿Cuánto dinero hay?', ...conDistractores(total, distractoresTotal(total, nivel), 3, String, r) };
  }
  const [emoji, producto] = elegir(PRODUCTOS, r);
  if (modo === 'pagar') {
    const precio = generarPrecio(nivel, r);
    return { id: `p${precio}${emoji}`, tipo: 'pagar', precio, emoji, producto, pregunta: `Paga ${formato(precio)} justos` };
  }
  const precio = generarPrecio(nivel, r);
  const pagos = PAGOS_VUELTO[nivel].filter((p) => p > precio);
  const pago = pagos.length ? elegir(pagos, r) : 2000;
  const cambio = pago - precio;
  const ra = { id: `v${precio}-${pago}${emoji}`, tipo: 'vuelto', precio, pago, cambio, emoji, producto, pregunta: `¿Cuánto es el vuelto?` };
  const cand = [cambio + (nivel === 'dolares' ? 100 : 25), cambio - (nivel === 'dolares' ? 100 : 25), precio, pago + precio, cambio + 5, cambio - 5, cambio + 100, cambio - 100].filter((x) => x > 0 && x !== cambio);
  return { ...ra, ...conDistractores(cambio, cand, 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? mezclar(['contar', 'pagar', 'vuelto'], r) : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: índice de opción (contar, vuelto) o lista de piezas con las que se pagó (pagar). */
export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'pagar') return Array.isArray(respuesta) && suma(respuesta) === ronda.precio;
  return respuesta === ronda.correcta;
}

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'pagar') {
    const t = suma(respuesta);
    return t < ronda.precio ? `Pagaste ${formato(t)}: todavía falta dinero.` : `Pagaste ${formato(t)}: te pasaste.`;
  }
  if (ronda.tipo === 'vuelto') return 'El vuelto es lo que sobra: lo que entregas menos lo que cuesta.';
  return 'Suma el valor de cada moneda y billete, de la más grande a la más chica.';
}

export function explicacionRonda(ronda) {
  if (ronda.tipo === 'pagar') return `${ronda.producto[0].toUpperCase()}${ronda.producto.slice(1)} cuesta ${formato(ronda.precio)}: hay que juntar piezas hasta llegar justo a ${formato(ronda.precio)}.`;
  if (ronda.tipo === 'vuelto') return `${formato(ronda.pago)} − ${formato(ronda.precio)} = ${formato(ronda.cambio)}. Ese es el vuelto.`;
  return `${ronda.piezas.map(formato).join(' + ')} = ${formato(ronda.total)}.`;
}
