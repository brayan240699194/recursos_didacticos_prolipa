// «Cofre de las palmas» — lógica pura (sin DOM ni Web Audio).
// Cada ronda es un cofre con candado: se abre dando palmas (o golpecitos en la mesa) al micrófono.
//   - silabas: una palabra → una palma por sílaba («ma-ri-po-sa» = 4 palmas).
//   - ritmo:   el juego toca un patrón de golpes (tiempos de 1 o ½) → el estudiante lo repite.
// El detector de golpes recibe la energía (RMS) de cada cuadro del micrófono y marca los «arranques»
// bruscos (palmas), no los sonidos largos (voz sostenida, ruido del aula).
//
// { tipo: 'ritmo-palmas', titulo?, instruccion?, modo: 'silabas'|'ritmo', nivel: 'facil'|'medio'|'dificil',
//   rondas: 3–15, palabras?: ['🦋 mariposa', 'ca-sa', …] }

import { limitar, mezclar } from '../comun/utilidades.js';
import { opcionDe, problemasRondas, rondasDe } from './rondasComun.js';
import { BANCO, MAX_LETRAS, parsearPalabra } from './silabasLogica.js';

export const MODOS = { silabas: 'Palmas por sílaba', ritmo: 'Repetir el ritmo' };
export const NIVELES = { facil: 'Fácil', medio: 'Medio', dificil: 'Difícil' };
export const INTENTOS_PALMAS = 2;
export const SILENCIO_FIN_MS = 1500; // la respuesta termina tras este silencio después del último golpe
export const TOLERANCIA_RITMO = 0.35; // error relativo permitido en cada intervalo (ya normalizado)
export const PULSO_MS = 600; // duración de un tiempo en la demostración
export const REFRACTARIO_MS = 150; // dos golpes más juntos que esto son uno solo (eco, palma + voz)

/** Emojis para las palabras del banco (las del docente pueden traer el suyo: «🦋 mariposa»). */
const EMOJI_BANCO = {
  sol: '☀️', pan: '🍞', mar: '🌊', sapo: '🐸', casa: '🏠', luna: '🌙', mano: '✋', pato: '🦆', gato: '🐱', sopa: '🍲',
  rosa: '🌹', oso: '🐻', uva: '🍇', mono: '🐒', nido: '🪺', boca: '👄', queso: '🧀', libro: '📖', lápiz: '✏️', papel: '📄',
  pelota: '⚽', zapato: '👟', ventana: '🪟', tortuga: '🐢', hormiga: '🐜', guitarra: '🎸', pájaro: '🐦', mariposa: '🦋',
  elefante: '🐘', bicicleta: '🚲', teléfono: '📞', hipopótamo: '🦛', murciélago: '🦇', dinosaurio: '🦕', zanahoria: '🥕',
  helicóptero: '🚁', chocolate: '🍫', pingüino: '🐧', paraguas: '☂️', lluvia: '🌧️', sandía: '🍉', león: '🦁', río: '🏞️',
  cuaderno: '📓', cocina: '🍳', camino: '🛤️', caballito: '🐴', instrumento: '🎺',
};

/** «🦋 mariposa» o «ma-ri-po-sa» → { palabra, silabas, emoji } (o null si no se puede usar). */
export function palabraPalmas(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  // Una sola palabra: «dos palabras» no vale (el emoji puede ir separado con un espacio).
  if (/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ-]\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ-]/.test(t)) return null;
  const letras = t.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ-]/g, '');
  const p = parsearPalabra(letras);
  if (!p) return null;
  const emoji = t.replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s-]/g, '').trim();
  return { ...p, emoji: emoji || EMOJI_BANCO[p.palabra] || '' };
}

/** Palabras escritas por el docente, sin repetidas ni inválidas. */
export function palabrasPalmas(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const t of Array.isArray(actividad.palabras) ? actividad.palabras : []) {
    const p = palabraPalmas(t);
    if (p && !vistas.has(p.palabra)) {
      vistas.add(p.palabra);
      out.push(p);
    }
  }
  return out;
}

/**
 * Patrón de ritmo: tiempos (en pulsos) de cada golpe, empezando en 0. Intervalos de 1 o ½ pulso.
 * fácil 3–4 golpes · medio 4–5 · difícil 5–6. Desde «medio» siempre mezcla largos y cortos.
 */
export function patronRitmo(nivel = 'facil', aleatorio = Math.random) {
  const [min, max] = nivel === 'dificil' ? [5, 6] : nivel === 'medio' ? [4, 5] : [3, 4];
  const golpes = min + Math.floor(aleatorio() * (max - min + 1));
  const n = golpes - 1;
  let intervalos;
  if (nivel === 'facil') {
    // Casi todo a pulso; a veces un golpe rápido.
    intervalos = Array(n).fill(1);
    if (aleatorio() < 0.5) intervalos[Math.floor(aleatorio() * n)] = 0.5;
  } else {
    intervalos = Array.from({ length: n }, () => (aleatorio() < 0.5 ? 0.5 : 1));
    if (!intervalos.includes(0.5)) intervalos[Math.floor(aleatorio() * n)] = 0.5;
    if (!intervalos.includes(1)) intervalos[Math.floor(aleatorio() * n)] = 1;
    // Nunca dos medios seguidos en «medio»: tres golpes muy rápidos son difíciles de repetir a los 7 años.
    if (nivel === 'medio') for (let k = 1; k < n; k++) if (intervalos[k] === 0.5 && intervalos[k - 1] === 0.5) intervalos[k] = 1;
  }
  const tiempos = [0];
  for (const d of intervalos) tiempos.push(tiempos.at(-1) + d);
  return tiempos;
}

/** Configuración y rondas listas para jugar. */
export function configPalmas(actividad = {}, aleatorio = Math.random) {
  const modo = opcionDe(actividad.modo, MODOS, 'silabas');
  const nivel = opcionDe(actividad.nivel, NIVELES, 'facil');
  const total = rondasDe(actividad);
  let rondas;
  if (modo === 'ritmo') {
    rondas = [];
    let previo = '';
    for (let k = 0; k < total; k++) {
      let tiempos = patronRitmo(nivel, aleatorio);
      // Evita repetir el mismo patrón dos veces seguidas.
      for (let intento = 0; intento < 4 && tiempos.join() === previo; intento++) tiempos = patronRitmo(nivel, aleatorio);
      previo = tiempos.join();
      rondas.push({ id: `r${k}`, tipo: 'ritmo', tiempos });
    }
  } else {
    const propias = palabrasPalmas(actividad);
    const lista = propias.length ? propias : BANCO[nivel].map(palabraPalmas).filter(Boolean);
    rondas = [];
    // Recorre la lista mezclada (sin repetir hasta agotarla).
    let bolsa = [];
    for (let k = 0; k < total; k++) {
      if (!bolsa.length) bolsa = mezclar(lista, aleatorio);
      const p = bolsa.pop();
      rondas.push({ id: `s${k}`, tipo: 'silabas', ...p, tiempos: p.silabas.map((_, j) => j) });
    }
  }
  return { modo, nivel, rondas };
}

/**
 * Compara los golpes del estudiante (instantes en ms) con el objetivo (tiempos en pulsos).
 * - Siempre debe coincidir la cantidad.
 * - Con `ritmo`, además los intervalos (normalizados al tempo del estudiante) deben parecerse.
 * @returns {{ ok: boolean, motivo: null|'pocos'|'muchos'|'ritmo', cantidad: number, esperado: number }}
 */
export function compararPatron(objetivo, golpes, { ritmo = false, tolerancia = TOLERANCIA_RITMO } = {}) {
  const esperado = objetivo.length;
  const cantidad = golpes.length;
  const base = { cantidad, esperado };
  if (cantidad < esperado) return { ...base, ok: false, motivo: 'pocos' };
  if (cantidad > esperado) return { ...base, ok: false, motivo: 'muchos' };
  if (!ritmo || esperado < 3) return { ...base, ok: true, motivo: null };
  const ia = objetivo.slice(1).map((t, k) => t - objetivo[k]);
  const ib = golpes.slice(1).map((t, k) => t - golpes[k]);
  const sa = ia.reduce((a, b) => a + b, 0);
  const sb = ib.reduce((a, b) => a + b, 0);
  if (!(sb > 0) || !(sa > 0)) return { ...base, ok: false, motivo: 'ritmo' };
  const escala = sb / sa; // ms por pulso del estudiante
  const bien = ia.every((d, k) => Math.abs(ib[k] / escala - d) / d <= tolerancia);
  return { ...base, ok: bien, motivo: bien ? null : 'ritmo' };
}

/**
 * Detector de golpes (palmas, golpecitos) a partir del RMS de cada cuadro del micrófono.
 * - Calibra el ruido ambiente (mediana) durante `calibracion` ms.
 * - Golpe = energía por encima del umbral absoluto (ambiente × factor, ambiente + margen, piso) Y una subida
 *   brusca frente al promedio reciente (× `subida`). Un sonido largo (voz sostenida, ruido) sube el promedio
 *   y deja de contar: solo su arranque podría marcar un golpe.
 * - Tras un golpe, `refractario` ms sin contar otro (eco de la palma, palma + voz a la vez).
 * leer(rms, ms) → { calibrando, golpe, nivel: 0..1 }
 */
/**
 * Frecuencia típica (Hz) de un bloque de audio: la de un tono puro con la misma relación entre la energía de la
 * diferencia de muestras y la de la señal. Una palma es un chasquido agudo (≈ 1,5–4 kHz); la voz y un golpe en la
 * mesa concentran su energía en los graves (< 1 kHz).
 */
export function frecuenciaDe(muestras, frecuencia = 48000) {
  if (!muestras || muestras.length < 8) return 0;
  let e = 0;
  let d = 0;
  let previo = muestras[0];
  for (let i = 1; i < muestras.length; i++) {
    const x = muestras[i];
    e += x * x;
    d += (x - previo) * (x - previo);
    previo = x;
  }
  if (e <= 0) return 0;
  return (frecuencia / Math.PI) * Math.asin(Math.min(1, Math.sqrt(d / e) / 2));
}

export function crearDetectorGolpes({
  calibracion = 500,
  factor = 3,
  margen = 0.015,
  piso = 0.02,
  subida = 3,
  refractario = REFRACTARIO_MS,
  tau = 120,
  techoAmbiente = 0.08,
  caida = 0.4,
  ventana = 140,
  umbralVoz = 0.5,
  agudoMin = 1000, // Hz: por debajo no es una palma
} = {}) {
  let inicio = null;
  let muestras = [];
  let ambiente = null;
  let promedio = 0;
  let anterior = null;
  let ultimo = -Infinity;
  let pendiente = null; // { t0, pico, voz, agudo }: un arranque que aún no se sabe si es palma
  let sostenido = false; // sonido largo (voz, ruido): no hay arranques nuevos hasta que baje

  const umbral = () => Math.max((ambiente ?? 0) * factor, (ambiente ?? 0) + margen, piso);

  function leer(rms, ahora, periodo = 0, frecuencia = null) {
    const x = Number.isFinite(rms) ? Math.max(0, rms) : 0;
    const esVoz = Number.isFinite(periodo) && periodo >= umbralVoz;
    const agudo = frecuencia == null ? Infinity : frecuencia; // sin dato (pruebas antiguas): no se filtra
    if (ambiente == null) {
      if (inicio == null) inicio = ahora;
      muestras.push(x);
      if (ahora - inicio < calibracion) return { calibrando: true, golpe: false, en: null, nivel: 0 };
      const orden = [...muestras].sort((a, b) => a - b);
      ambiente = Math.min(techoAmbiente, orden[Math.floor(orden.length / 2)] || 0);
      muestras = [];
      promedio = ambiente;
      anterior = ahora;
    }
    const dt = anterior == null ? 16 : Math.max(1, ahora - anterior);
    anterior = ahora;
    const u = umbral();
    // Una palma o un golpe en la mesa sube de golpe y se apaga en menos de ~140 ms, sin tono.
    // La voz y los ruidos largos se sostienen (o tienen tono): se descartan.
    let golpe = false;
    let en = null;
    if (pendiente) {
      if (x > pendiente.pico) {
        pendiente.pico = x;
        pendiente.agudo = agudo; // el timbre del momento más fuerte
      }
      if (esVoz) pendiente.voz = true;
      if (x < pendiente.pico * caida) {
        if (!pendiente.voz && pendiente.agudo >= agudoMin) {
          golpe = true;
          en = pendiente.t0;
          ultimo = pendiente.t0;
        }
        pendiente = null;
      } else if (ahora - pendiente.t0 > ventana) {
        pendiente = null;
        sostenido = true;
      }
    } else if (sostenido) {
      if (x < u) sostenido = false;
    } else if (x > u && x > promedio * subida && ahora - ultimo >= refractario) {
      pendiente = { t0: ahora, pico: x, voz: esVoz, agudo };
      ultimo = ahora; // un eco justo después no abre otro arranque
    }
    promedio += (x - promedio) * Math.min(1, dt / tau);
    // Piso de ruido: baja enseguida si el aula se calma, sube muy despacio con ruido de fondo constante.
    if (x < ambiente) ambiente += (x - ambiente) * 0.05;
    else if (x < u) ambiente = Math.min(techoAmbiente, ambiente + (x - ambiente) * 0.002);
    return { calibrando: false, golpe, en, nivel: limitar(x / (u * 3), 0, 1) };
  }

  return {
    leer,
    /** Vuelve a medir el ambiente (en la próxima lectura). */
    recalibrar() {
      inicio = null;
      muestras = [];
      ambiente = null;
      promedio = 0;
      anterior = null;
      pendiente = null;
      sostenido = false;
    },
    /** Tras la demostración: no cuenta como golpe el final de los sonidos del propio juego. */
    silenciar(ahora) {
      ultimo = ahora;
      pendiente = null;
    },
    get ambiente() {
      return ambiente;
    },
    get umbral() {
      return umbral();
    },
  };
}

/** Puntos de una ronda: 100 al primer intento, 50 al segundo, + 20 por racha (hasta +100). */
export function puntosPalmas(intento, racha) {
  return (intento <= 1 ? 100 : 50) + Math.min(Math.max(racha - 1, 0), 5) * 20;
}

/** Problemas de los datos (lista vacía = bien). */
export function problemasPalmas(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  if (actividad.modo != null && !Object.hasOwn(MODOS, actividad.modo)) out.push('elige qué practicar: palmas por sílaba o repetir el ritmo');
  for (const t of Array.isArray(actividad.palabras) ? actividad.palabras : []) {
    if (String(t ?? '').trim() && !palabraPalmas(t))
      out.push(`«${String(t).trim()}» no se puede usar (una sola palabra, hasta ${MAX_LETRAS} letras; los guiones separan las sílabas, como ma-ri-po-sa)`);
  }
  return out;
}
