// Lógica pura de «Laberinto de voz» (sin React ni DOM): se prueba con node:test.
// El estudiante guía a un personaje por un laberinto DICIÉNDOLE hacia dónde ir, con las palabras que ve en pantalla:
// «izquierda», «derecha», «arriba» y «abajo». Son desde la vista del JUGADOR (como se ve la pantalla), no desde la del
// personaje: «izquierda» siempre lo mueve a la izquierda de la pantalla.
// La meta es una PUERTA de salida que solo abre cuando el personaje recogió todas las LLAVES del laberinto; al pisar una
// llave se hace una pregunta del docente (o una operación) y la llave se recoge si se responde bien.
// El reconocimiento de voz está en la pantalla; aquí solo se entiende el texto y se mueve al personaje.

import { limitar, mezclar } from '../comun/utilidades.js';
import { tokenizar } from '../comun/texto.js';
import { camino, generarLaberinto, preguntasPropias } from './robotLaberintoLogica.js';
import { opcionDe } from './rondasComun.js';

// Dificultad = tamaño del laberinto: más casillas, más pasillos que no llevan a ningún lado y más órdenes para llegar.
export const NIVELES_VOZ = {
  facil: { cols: 5, filas: 4, nombre: 'Fácil' },
  medio: { cols: 7, filas: 5, nombre: 'Medio' },
  dificil: { cols: 9, filas: 7, nombre: 'Difícil' },
  experto: { cols: 11, filas: 8, nombre: 'Experto' },
};

export const VIDAS_VOZ = 5; // fallos que se permiten en cada laberinto: choques contra la pared y respuestas equivocadas
export const LABERINTOS_MIN = 1;
export const LABERINTOS_MAX = 5;
export const LABERINTOS_POR_DEFECTO = 2;
export const LLAVES_MIN = 0; // 0 = la puerta ya está abierta
export const LLAVES_MAX = 5;
export const LLAVES_POR_DEFECTO = 2;
export const PUNTOS_LLAVE = 50;
export const ORDENES_MAX = 12; // tope por frase: evita que el ruido del salón dispare muchas órdenes

// Personajes que el docente puede elegir.
export const PERSONAJES = {
  raton: { nombre: 'Ratón', emoji: '🐭' },
  gato: { nombre: 'Gatito', emoji: '🐱' },
  perro: { nombre: 'Perrito', emoji: '🐶' },
  conejo: { nombre: 'Conejito', emoji: '🐰' },
};

export const IMAGEN_PERSONAJE_MAX = 60000; // caracteres de la imagen propia (data URL ya reducida por el formulario)

/** ¿Es una imagen propia válida? (data URL de imagen, no demasiado grande). */
export const imagenValida = (v) => typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(v) && v.length <= IMAGEN_PERSONAJE_MAX;

// Cómo se nombran las respuestas de la pregunta de la llave (el docente elige; sirve para decirlas en voz alta).
export const ESTILOS_RESPUESTA = {
  numeros: { nombre: '1, 2, 3', rotulo: (k) => String(k + 1), ejemplo: (k) => String(k + 1) },
  letras: { nombre: 'A, B, C', rotulo: (k) => 'ABCD'[k], ejemplo: (k) => 'ABCD'[k] },
  opcion: { nombre: 'Opción 1, Opción 2, Opción 3', rotulo: (k) => String(k + 1), ejemplo: (k) => `opción ${k + 1}` },
};

const NUM_PALABRAS = [['uno', 'un', 'una'], ['dos'], ['tres'], ['cuatro']];
const LETRA_PALABRAS = [['a', 'ah'], ['b', 'be', 've'], ['c', 'ce', 'se'], ['d', 'de']];
const RELLENO = new Set(['la', 'el', 'letra', 'numero', 'respuesta', 'es', 'quiero']);

/** Cómo se dice la respuesta `k` según el estilo (para la ayuda en pantalla): «A», «2», «opción 3». */
export const decirRespuesta = (estilo, k) => (ESTILOS_RESPUESTA[estilo] || ESTILOS_RESPUESTA.numeros).ejemplo(k);

/**
 * Qué respuesta (índice) se dijo en una frase, según cómo las nombra el docente, o -1 si no se entiende.
 * numeros: «uno», «2»… · letras: «a», «be», «letra c»… · opcion: «opción 1», «opción dos»…
 */
export function respuestaDeVoz(texto = '', estilo = 'numeros', cantidad = 4) {
  let palabras = tokenizar(texto);
  const tabla = estilo === 'letras' ? LETRA_PALABRAS : NUM_PALABRAS;
  if (estilo === 'opcion') {
    const i = palabras.indexOf('opcion');
    if (i < 0) return -1;
    palabras = palabras.slice(i + 1);
  }
  palabras = palabras.filter((p) => !RELLENO.has(p) && (estilo !== 'opcion' || p !== 'opcion'));
  if (!palabras.length || palabras.length > 2) return -1;
  const k = tabla.findIndex((alias) => alias.includes(palabras[0]));
  return k >= 0 && k < cantidad ? k : -1;
}

export const NOMBRE_ORDEN = { arriba: 'Arriba', abajo: 'Abajo', izquierda: 'Izquierda', derecha: 'Derecha' };

// Solo cuentan las palabras que se muestran en los botones (ya sin tildes ni mayúsculas, como las entrega `tokenizar`).
export const PALABRAS = { arriba: 'arriba', abajo: 'abajo', izquierda: 'izquierda', derecha: 'derecha' };
const ORDEN_DE_PALABRA = new Map(Object.entries(PALABRAS).map(([orden, palabra]) => [palabra, orden]));

/** Órdenes que contiene una frase hablada, en el orden en que se dijeron: «arriba izquierda» → ['arriba', 'izquierda']. */
export function ordenesDe(texto = '') {
  const out = [];
  for (const palabra of tokenizar(texto)) {
    const orden = ORDEN_DE_PALABRA.get(palabra);
    if (orden) out.push(orden);
    if (out.length >= ORDENES_MAX) break;
  }
  return out;
}

// Direcciones en el sentido del reloj (como se ven en pantalla): 0 arriba, 1 derecha, 2 abajo, 3 izquierda.
const DELTAS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const DIR_DE_ORDEN = { arriba: 0, derecha: 1, abajo: 2, izquierda: 3 };
const ORDEN_DE_DIR = ['arriba', 'derecha', 'abajo', 'izquierda'];

/** Casilla vecina en una dirección, o -1 si hay pared (o se acaba el laberinto). */
export function vecino(lab, i, dir) {
  const x = i % lab.cols;
  const y = Math.floor(i / lab.cols);
  const [dx, dy] = DELTAS[dir];
  const nx = x + dx;
  const ny = y + dy;
  if (nx < 0 || ny < 0 || nx >= lab.cols || ny >= lab.filas) return -1;
  const j = ny * lab.cols + nx;
  return lab.pasos[i].includes(j) ? j : -1;
}

/** Hacia dónde mira el personaje al empezar: hacia la primera casilla del camino a la meta. */
export function direccionInicial(lab) {
  const ruta = camino(lab, lab.inicio, lab.meta);
  if (ruta.length < 2) return 1;
  const dir = [0, 1, 2, 3].find((d) => vecino(lab, lab.inicio, d) === ruta[1]);
  return dir ?? 1;
}

/**
 * Aplica una orden: el personaje se mueve una casilla hacia ese lado de la pantalla si no hay pared.
 * Si la casilla es la puerta y todavía está cerrada (`puertaAbierta` falso), no entra.
 * Devuelve { estado: { i, dir }, resultado: 'avanza' | 'pared' | 'cerrada' | 'meta' | 'nada' }; `dir` es hacia dónde miró por última vez.
 */
export function aplicarOrden(lab, estado, orden, puertaAbierta = true) {
  const dir = DIR_DE_ORDEN[orden];
  if (dir == null) return { estado, resultado: 'nada' };
  const j = vecino(lab, estado.i, dir);
  if (j < 0) return { estado: { i: estado.i, dir }, resultado: 'pared' };
  if (j === lab.meta && !puertaAbierta) return { estado: { i: estado.i, dir }, resultado: 'cerrada' };
  return { estado: { i: j, dir }, resultado: j === lab.meta ? 'meta' : 'avanza' };
}

/** La orden que conviene decir ahora para ir por el camino más corto a `destino` (la «pista»), o null si ya llegó. */
export function siguienteOrden(lab, estado, destino = lab.meta) {
  const ruta = camino(lab, estado.i, destino);
  if (ruta.length < 2) return null;
  const dir = [0, 1, 2, 3].find((d) => vecino(lab, estado.i, d) === ruta[1]);
  return dir == null ? null : ORDEN_DE_DIR[dir];
}

/** A dónde ir ahora: la llave pendiente más cercana o, si ya están todas, la puerta. */
export function destinoDePista(lab, estado, pendientes = []) {
  let mejor = lab.meta;
  let largo = Infinity;
  for (const c of pendientes) {
    const d = camino(lab, estado.i, c).length;
    if (d > 0 && d < largo) {
      largo = d;
      mejor = c;
    }
  }
  return mejor;
}

/** Casillas a las que se llega desde la salida sin cruzar la puerta (con la puerta cerrada, el resto es inalcanzable). */
export function alcanzablesSinPuerta(lab) {
  const visto = new Set([lab.inicio]);
  const cola = [lab.inicio];
  for (let k = 0; k < cola.length; k++) {
    for (const j of lab.pasos[cola[k]]) {
      if (j !== lab.meta && !visto.has(j)) {
        visto.add(j);
        cola.push(j);
      }
    }
  }
  return visto;
}

/**
 * Casillas de las llaves: siempre alcanzables sin cruzar la puerta, lejos unas de otras y, mientras se pueda, FUERA del
 * camino directo a la puerta, así hay que explorar. Nunca en la salida ni en la puerta.
 */
export function colocarLlaves(lab, cantidad, r = Math.random) {
  const ruta = new Set(camino(lab, lab.inicio, lab.meta));
  const alcanzables = alcanzablesSinPuerta(lab);
  const libres = [];
  for (let i = 0; i < lab.cols * lab.filas; i++) if (i !== lab.inicio && i !== lab.meta && alcanzables.has(i)) libres.push(i);
  const candidatas = [...mezclar(libres.filter((i) => !ruta.has(i)), r), ...mezclar(libres.filter((i) => ruta.has(i)), r)];
  const lejos = (a, b) => Math.abs((a % lab.cols) - (b % lab.cols)) + Math.abs(Math.floor(a / lab.cols) - Math.floor(b / lab.cols)) >= 3;
  const elegidas = [];
  const total = Math.min(cantidad, candidatas.length);
  for (const c of candidatas) {
    if (elegidas.length >= total) break;
    if (elegidas.every((e) => lejos(e, c))) elegidas.push(c);
  }
  for (const c of candidatas) {
    if (elegidas.length >= total) break;
    if (!elegidas.includes(c)) elegidas.push(c);
  }
  return elegidas;
}

/** Órdenes mínimas para recoger todas las llaves (en el mejor orden) y llegar a la puerta. */
export function recorridoOptimo(lab, llaves = []) {
  const memo = new Map();
  const d = (a, b) => {
    const clave = a * 10000 + b;
    if (!memo.has(clave)) memo.set(clave, Math.max(0, camino(lab, a, b).length - 1));
    return memo.get(clave);
  };
  let mejor = Infinity;
  const recorrer = (resto, desde, acumulado) => {
    if (acumulado >= mejor) return;
    if (!resto.length) {
      mejor = Math.min(mejor, acumulado + d(desde, lab.meta));
      return;
    }
    resto.forEach((c, k) => recorrer([...resto.slice(0, k), ...resto.slice(k + 1)], c, acumulado + d(desde, c)));
  };
  recorrer(llaves, lab.inicio, 0);
  return mejor;
}

/** Configuración del docente con valores seguros: { nivel, laberintos, personaje, personajeImagen, llaves, respuestas }. */
export function configVoz(actividad = {}) {
  const nivel = Object.hasOwn(NIVELES_VOZ, actividad.nivel) ? actividad.nivel : 'facil';
  const personaje = Object.hasOwn(PERSONAJES, actividad.personaje) ? actividad.personaje : 'raton';
  const entero = (valor, min, max, defecto) => {
    const n = Number(valor);
    return Number.isFinite(n) && valor !== '' && valor != null ? limitar(Math.round(n), min, max) : defecto;
  };
  return {
    nivel,
    personaje,
    laberintos: entero(actividad.laberintos, LABERINTOS_MIN, LABERINTOS_MAX, LABERINTOS_POR_DEFECTO),
    llaves: entero(actividad.llaves, LLAVES_MIN, LLAVES_MAX, LLAVES_POR_DEFECTO),
    personajeImagen: imagenValida(actividad.personajeImagen) ? actividad.personajeImagen : '',
    respuestas: opcionDe(actividad.respuestas, ESTILOS_RESPUESTA, 'numeros'),
  };
}

/** Datos para dibujar al personaje: { nombre, emoji, imagen } (la imagen propia del docente manda sobre el emoji). */
export function personajeDe(cfg) {
  if (cfg.personajeImagen) return { nombre: 'Tu personaje', emoji: '', imagen: cfg.personajeImagen };
  return { ...PERSONAJES[cfg.personaje], imagen: '' };
}

/** Preguntas que hacen falta en toda la partida: una por llave de cada laberinto. */
export const preguntasNecesarias = (actividad = {}) => {
  const { laberintos, llaves } = configVoz(actividad);
  return laberintos * llaves;
};

/** Reparte las preguntas del docente entre todas las llaves: sin repetir mientras alcancen; con las respuestas mezcladas. */
export function repartirPreguntas(propias, total, r = Math.random) {
  const out = [];
  let baraja = [];
  while (propias.length && out.length < total) {
    if (!baraja.length) baraja = mezclar(propias, r);
    const p = baraja.pop();
    const orden = mezclar(p.opciones.map((_, i) => i), r);
    out.push({ ...p, opciones: orden.map((i) => p.opciones[i]), correcta: orden.indexOf(p.correcta) });
  }
  return out;
}

/**
 * Los laberintos de la partida: [{ lab, dir (hacia dónde mira al empezar), llaves (casillas), preguntas (una por llave,
 * en el mismo orden), optimo (órdenes mínimas, pasando por las llaves) }].
 * `vertical` (celular en vertical) los hace más altos que anchos, para que llenen la pantalla.
 */
export function armarPartida(actividad = {}, r = Math.random, vertical = false) {
  const { nivel, laberintos, llaves: cuantas } = configVoz(actividad);
  const { cols, filas } = NIVELES_VOZ[nivel];
  // Una pregunta distinta por llave en toda la partida; si el docente dejó menos, se repiten (sin ellas no hay llaves).
  const reparto = repartirPreguntas(preguntasPropias(actividad), laberintos * cuantas, r);
  return Array.from({ length: laberintos }, (_, n) => {
    const lab = vertical ? generarLaberinto(filas, cols, r) : generarLaberinto(cols, filas, r);
    const preguntas = reparto.slice(n * cuantas, (n + 1) * cuantas);
    const llaves = colocarLlaves(lab, preguntas.length, r);
    return { lab, dir: direccionInicial(lab), llaves, preguntas, optimo: recorridoOptimo(lab, llaves) };
  });
}

/** Puntos por salir por la puerta: 100 + hasta 100 por ir directo − 10 por cada fallo (nunca menos de 50). */
export function puntosLaberinto({ ordenes, optimo, choques }) {
  const eficiencia = ordenes > 0 ? limitar(optimo / ordenes, 0, 1) : 0;
  return Math.max(50, Math.round(100 + 100 * eficiencia - 10 * choques));
}

/** Problemas de una actividad «voz-laberinto» (lista vacía = datos buenos). */
export function problemasVozLaberinto(actividad = {}) {
  const out = [];
  if (actividad.nivel != null && actividad.nivel !== '' && !Object.hasOwn(NIVELES_VOZ, actividad.nivel)) out.push('La dificultad del laberinto debe ser fácil, medio, difícil o experto.');
  if (actividad.personaje != null && actividad.personaje !== '' && !Object.hasOwn(PERSONAJES, actividad.personaje)) out.push('El personaje debe ser ratón, gatito, perrito o conejito.');
  const fuera = (valor, min, max) => valor != null && valor !== '' && (!Number.isFinite(Number(valor)) || Number(valor) < min || Number(valor) > max);
  if (fuera(actividad.laberintos, LABERINTOS_MIN, LABERINTOS_MAX)) out.push(`Los laberintos deben ser de ${LABERINTOS_MIN} a ${LABERINTOS_MAX}.`);
  if (fuera(actividad.llaves, LLAVES_MIN, LLAVES_MAX)) out.push(`Las llaves deben ser de ${LLAVES_MIN} a ${LLAVES_MAX}.`);
  const cfg = configVoz(actividad);
  const propias = preguntasPropias(actividad);
  const escritas = (Array.isArray(actividad.preguntas) ? actividad.preguntas : Array.isArray(actividad.rondas) ? actividad.rondas : []).filter((p) => String(p?.pregunta ?? '').trim());
  if (escritas.length > propias.length) out.push('Revisa tus preguntas: cada una necesita de 2 a 4 respuestas distintas y una marcada como correcta.');
  if (actividad.respuestas != null && actividad.respuestas !== '' && !Object.hasOwn(ESTILOS_RESPUESTA, actividad.respuestas)) out.push('Las respuestas se nombran con números, letras u «opción 1».');
  if (actividad.personajeImagen && !imagenValida(actividad.personajeImagen)) out.push('La imagen del personaje no se puede usar: sube otra más pequeña (PNG, JPG o WEBP).');
  const hacen = preguntasNecesarias(actividad);
  if (hacen > 0 && propias.length < hacen) {
    const faltan = hacen - propias.length;
    out.push(`Faltan ${faltan} ${faltan === 1 ? 'pregunta' : 'preguntas'}: con ${cfg.laberintos} ${cfg.laberintos === 1 ? 'laberinto' : 'laberintos'} y ${cfg.llaves} ${cfg.llaves === 1 ? 'llave' : 'llaves'} en cada uno necesitas ${hacen} y tienes ${propias.length}.`);
  }
  return out;
}
