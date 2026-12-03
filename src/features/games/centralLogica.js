// Lógica pura de la «Central de emergencias» (sin React ni DOM): se prueba con node:test.

export const SEGUNDOS_LLAMADA = 18; // señal de la llamada antes de que se corte
export const AUTO_CONTESTAR_MS = 1000; // si no se pulsa «Contestar», la llamada se atiende sola
export const CARACTERES_POR_SEG = 48; // velocidad de la transcripción en vivo

export const ICONOS_UNIDAD = ['🚑', '🚒', '🚓', '🛟'];
export const LLAMANTES = ['Andrea M.', 'Mateo R.', 'Valeria C.', 'Joaquín P.', 'Camila T.', 'Nicolás V.'];
export const SECTORES = ['Sector Norte', 'Barrio Centro', 'Av. del Río', 'Parque Sur', 'Zona Industrial', 'Colegio Mirador'];
export const APERTURAS = [
  '¡Hola! Necesito ayuda urgente, tenemos un problema aquí:',
  'Central, por favor, escúcheme bien:',
  'No sé a quién más llamar… mire, la situación es esta:',
  '¡Rápido, por favor! Nadie aquí sabe qué hacer:',
  'Disculpe la hora, pero es una emergencia:',
  'Les hablo desde el lugar, la duda es:',
];

/** Mapa esquemático: cuadrícula de calles cada 40 unidades en un lienzo 320 × 240. */
export const MAPA = { ancho: 320, alto: 240, paso: 40, base: { x: 40, y: 200 } };
const PUNTOS_INCIDENTE = [
  { x: 240, y: 40 },
  { x: 120, y: 80 },
  { x: 280, y: 120 },
  { x: 200, y: 160 },
  { x: 80, y: 80 },
  { x: 160, y: 120 },
];

/** Rondas de la actividad (acepta `preguntas` como alias) y descarta las mal formadas. */
export function rondasDe(actividad = {}) {
  const lista = actividad.rondas || actividad.preguntas || [];
  return lista.filter(
    (r) => r && typeof r.pregunta === 'string' && Array.isArray(r.opciones) && r.opciones.length >= 2 && Number.isInteger(r.correcta) && r.correcta >= 0 && r.correcta < r.opciones.length,
  );
}

const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Datos narrativos de la llamada con valores por defecto deterministas. */
export function datosLlamada(ronda, indice) {
  return {
    llamante: texto(ronda.llamante) || LLAMANTES[indice % LLAMANTES.length],
    ubicacion: texto(ronda.ubicacion) || SECTORES[indice % SECTORES.length],
    apertura: texto(ronda.contexto) || APERTURAS[indice % APERTURAS.length],
    linea: (indice % 4) + 1,
  };
}

/** Icono de la unidad en la posición `k` (la ronda puede traer `iconos`). */
export function iconoUnidad(ronda, k) {
  const propios = Array.isArray(ronda.iconos) ? ronda.iconos : [];
  return texto(propios[k]) || ICONOS_UNIDAD[k % ICONOS_UNIDAD.length];
}

/** «UNIDAD A», «UNIDAD B»… */
export function codigoUnidad(k) {
  return `UNIDAD ${String.fromCharCode(65 + k)}`;
}

/** Cantidad de caracteres visibles de la transcripción tras `ms` milisegundos. */
export function caracteresVisibles(total, ms, cps = CARACTERES_POR_SEG) {
  return Math.max(0, Math.min(total, Math.floor((ms / 1000) * cps)));
}

/** Punto del incidente de la ronda (sobre una esquina de la cuadrícula). */
export function puntoIncidente(indice) {
  return PUNTOS_INCIDENTE[((indice % PUNTOS_INCIDENTE.length) + PUNTOS_INCIDENTE.length) % PUNTOS_INCIDENTE.length];
}

/** Ruta por las calles (primero horizontal, luego vertical) como `d` de un path SVG. */
export function rutaCalles(origen, destino) {
  return `M${origen.x} ${origen.y} H${destino.x} V${destino.y}`;
}

/** Largo de esa ruta (para animar el trazo). */
export function largoRuta(origen, destino) {
  return Math.abs(destino.x - origen.x) + Math.abs(destino.y - origen.y);
}

/** Puntos por despacho correcto: base + bonus por señal restante + racha. */
export function puntosDespacho({ fraccion = 0, racha = 1, primerIntento = true }) {
  const f = Math.max(0, Math.min(1, fraccion));
  return (primerIntento ? 100 : 40) + Math.round(f * 80) + Math.min(Math.max(racha - 1, 0), 5) * 20;
}

/** Barras de señal (0-4) según la fracción de tiempo restante. */
export function barrasSenal(fraccion) {
  if (fraccion <= 0) return 0;
  return Math.max(1, Math.min(4, Math.ceil(fraccion * 4)));
}

/** "HH:MM:SS" para el reloj de la consola. */
export function horaConsola(fecha = new Date()) {
  return [fecha.getHours(), fecha.getMinutes(), fecha.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Tecla → posición del protocolo (1-4 o A-D). -1 si no corresponde. */
export function teclaAProtocolo(tecla = '', n = 4) {
  const t = String(tecla).toLowerCase();
  let k = -1;
  if (/^[1-4]$/.test(t)) k = Number(t) - 1;
  else if (/^[a-d]$/.test(t)) k = t.charCodeAt(0) - 97;
  return k >= 0 && k < n ? k : -1;
}

/** Media en segundos (1 decimal) de una lista de milisegundos; 0 si está vacía. */
export function tiempoMedio(ms = []) {
  if (!ms.length) return 0;
  return Math.round(ms.reduce((a, b) => a + b, 0) / ms.length / 100) / 10;
}
