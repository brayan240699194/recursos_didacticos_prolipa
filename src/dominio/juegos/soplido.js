// Lógica pura de «Sopla y navega»: detector de soplido (energía del micrófono) y física del barquito.
// Sin DOM ni Web Audio: se puede probar con node:test.
import { limitar } from '../comun/utilidades.js';

/** Energía (RMS) de un bloque de muestras de audio en [-1, 1]. */
export function rmsDe(muestras) {
  if (!muestras || !muestras.length) return 0;
  let suma = 0;
  for (let i = 0; i < muestras.length; i++) suma += muestras[i] * muestras[i];
  return Math.sqrt(suma / muestras.length);
}

/** Convierte muestras de 8 bits (getByteTimeDomainData, centradas en 128) a [-1, 1]. */
export function bytesAMuestras(bytes, destino = new Float32Array(bytes.length)) {
  for (let i = 0; i < bytes.length; i++) destino[i] = (bytes[i] - 128) / 128;
  return destino;
}

/**
 * Cuánto se parece el sonido a una voz (0..1): la voz (vocales, «aaa», «uuu», hablar, cantar) es periódica
 * (repite su forma de onda al ritmo del tono, 80–500 Hz); el soplido es aire turbulento, un ruido sin tono.
 * Autocorrelación normalizada del bloque, bajado a ~8 kHz y con preénfasis (quita el retumbo grave del
 * viento en el micrófono, que de otro modo parece «periódico»). Solo cuentan los picos de la autocorrelación.
 */
export function periodicidad(muestras, frecuencia = 48000, { fMin = 80, fMax = 500, objetivo = 8000 } = {}) {
  if (!muestras || muestras.length < 64 || !(frecuencia > 0)) return 0;
  const k = Math.max(1, Math.floor(frecuencia / objetivo));
  const fs = frecuencia / k;
  const n = Math.floor(muestras.length / k);
  const x = new Float32Array(n);
  let previo = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < k; j++) s += muestras[i * k + j];
    s /= k;
    x[i] = s - 0.95 * previo; // preénfasis
    previo = s;
  }
  const lagMin = Math.max(2, Math.floor(fs / fMax));
  const lagMax = Math.min(Math.floor(n / 2), Math.ceil(fs / fMin));
  if (lagMax <= lagMin + 1) return 0;
  const r = new Float32Array(lagMax + 2);
  for (let lag = lagMin - 1; lag <= lagMax + 1; lag++) {
    let xy = 0;
    let xx = 0;
    let yy = 0;
    for (let i = 0; i + lag < n; i++) {
      xy += x[i] * x[i + lag];
      xx += x[i] * x[i];
      yy += x[i + lag] * x[i + lag];
    }
    r[lag] = xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : 0;
  }
  let mejor = 0;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    if (r[lag] > r[lag - 1] && r[lag] >= r[lag + 1] && r[lag] > mejor) mejor = r[lag];
  }
  return limitar(mejor, 0, 1);
}

/**
 * Detector de soplido con calibración del ruido ambiente y umbral relativo.
 * - Durante `calibracion` ms promedia el ruido del ambiente (se le pide al niño silencio).
 * - Umbral = máx(ambiente × factor, ambiente + margen, piso).
 * - La señal se suaviza: sube rápido (ataque) y baja más despacio (liberación) para que el barco no tiemble.
 * - Si el ambiente baja (p. ej. el niño sopló durante la calibración), el piso de ruido se adapta hacia abajo.
 * - La voz no empuja: si el sonido es periódico (`periodicidad` ≥ umbralVoz), la fuerza es 0 mientras se habla
 *   y un momento después (las consonantes entre vocales tampoco cuentan).
 * leer(rms, ms, periodicidad?) → { calibrando, fuerza: 0..1, soplando, voz, nivel: 0..1 (señal cruda para el medidor) }
 */
export function crearDetectorSoplido({
  calibracion = 600,
  factor = 2.6,
  margen = 0.012,
  piso = 0.015,
  techoAmbiente = 0.06,
  ataque = 0.45,
  liberacion = 0.12,
  rango = 0.12,
  umbralVoz = 0.5,
  pausaVoz = 400,
} = {}) {
  let inicio = null;
  let muestras = [];
  let ambiente = null;
  let suave = 0;
  let vozHasta = -Infinity;

  const umbral = () => Math.max((ambiente ?? 0) * factor, (ambiente ?? 0) + margen, piso);

  function leer(rms, ahora, periodo = 0) {
    const x = Number.isFinite(rms) ? Math.max(0, rms) : 0;
    if (ambiente == null) {
      if (inicio == null) inicio = ahora;
      muestras.push(x);
      if (ahora - inicio < calibracion) return { calibrando: true, fuerza: 0, soplando: false, voz: false, nivel: 0 };
      // Mediana: un golpe o una palabra suelta durante la calibración no la arruina.
      const orden = [...muestras].sort((a, b) => a - b);
      ambiente = Math.min(techoAmbiente, orden[Math.floor(orden.length / 2)] || 0);
      muestras = [];
    }
    const u = umbral();
    if (periodo >= umbralVoz && x > u) vozHasta = ahora + pausaVoz;
    if (ahora < vozHasta) {
      // Hablando: no empuja ni cambia el piso de ruido; la fuerza acumulada se apaga.
      suave += (0 - suave) * liberacion;
      return { calibrando: false, fuerza: 0, soplando: false, voz: true, nivel: limitar(x / (u + rango + u), 0, 1) };
    }
    suave += (x - suave) * (x > suave ? ataque : liberacion);
    // Piso de ruido adaptativo: baja enseguida si el ambiente se calma, sube muy despacio si no hay soplido.
    if (x < ambiente) ambiente += (x - ambiente) * 0.05;
    else if (suave < u) ambiente = Math.min(techoAmbiente, ambiente + (x - ambiente) * 0.002);
    const fuerza = limitar((suave - u) / (rango + u), 0, 1);
    return { calibrando: false, fuerza, soplando: fuerza > 0.02, voz: false, nivel: limitar(suave / (u + rango + u), 0, 1) };
  }

  return {
    leer,
    /** Vuelve a medir el ambiente desde el instante `ahora` (o en la próxima lectura). */
    recalibrar(ahora = null) {
      inicio = ahora;
      muestras = [];
      ambiente = null;
      suave = 0;
      vozHasta = -Infinity;
    },
    get ambiente() {
      return ambiente;
    },
    get umbral() {
      return umbral();
    },
  };
}

// ---------------------------------------------------------------------------
//  Física del barquito (eje horizontal, unidades del viewBox por segundo)
// ---------------------------------------------------------------------------

export const RIO = { inicio: 40, fin: 384, primerMuelle: 116, ultimoMuelle: 338 };
export const BARCO = {
  aceleracion: 270, // u/s² con soplido a tope
  friccion: 1.5, // 1/s (proporcional a la velocidad): sin soplar sigue deslizándose un poco y se frena suave
  frenoMinimo: 18, // u/s² extra para que termine de detenerse
  velMax: 140,
};

/** Un paso de simulación. `empuje` 0..1 = fuerza del soplido. Nunca retrocede por sí solo ni se teletransporta. */
export function pasoBarco({ x, v }, empuje, dt, { inicio = RIO.inicio, fin = RIO.fin, ...op } = {}) {
  const b = { ...BARCO, ...op };
  const e = limitar(empuje || 0, 0, 1);
  let nv = v + (e * b.aceleracion - b.friccion * v) * dt;
  // Freno mínimo (rozamiento seco): sin soplar, el barco acaba quieto en vez de deslizarse eternamente.
  if (e < 0.02) {
    const freno = b.frenoMinimo * dt;
    nv = Math.abs(nv) <= freno ? 0 : nv - Math.sign(nv) * freno;
  }
  nv = limitar(nv, -b.velMax, b.velMax);
  let nx = x + nv * dt;
  if (nx < inicio) {
    nx = inicio;
    nv = Math.max(0, nv);
  }
  const alFinal = nx >= fin;
  if (alFinal) nx = fin;
  return { x: nx, v: alFinal ? 0 : nv, alFinal };
}

/** Posición x de cada muelle (2–4) repartidos a lo largo del río. */
export function posicionesMuelles(n, { desde = RIO.primerMuelle, hasta = RIO.ultimoMuelle } = {}) {
  const k = Math.max(1, n);
  if (k === 1) return [(desde + hasta) / 2];
  return Array.from({ length: k }, (_, i) => desde + (i * (hasta - desde)) / (k - 1));
}

/** Índice del muelle cuyo centro está a menos de `tolerancia` de x (el más cercano), o -1. */
export function muelleCercano(x, muelles, tolerancia = 20) {
  let mejor = -1;
  let dist = Infinity;
  muelles.forEach((m, i) => {
    const d = Math.abs(x - m);
    if (d <= tolerancia && d < dist) {
      mejor = i;
      dist = d;
    }
  });
  return mejor;
}

/**
 * Progreso del «atraque» (0..1). Sube mientras el barco esté casi quieto frente al mismo muelle;
 * si se aleja o va rápido, baja deprisa. `duracion` en segundos.
 */
export function avanzarAtraque(progreso, atracando, dt, duracion = 1) {
  if (atracando) return Math.min(1, progreso + dt / duracion);
  return Math.max(0, progreso - (dt / duracion) * 3);
}

/** Velocidad del regreso automático al inicio (rápida lejos, suave al llegar). Siempre ≥ 30 u/s. */
export function velocidadRegreso(x, inicio = RIO.inicio) {
  return Math.min(190, 30 + (x - inicio) * 1.6);
}

/**
 * Forma del río para una escena de `cw × ch` píxeles. El río corre en horizontal (PC, celular girado) o en vertical
 * (celular de pie, la salida abajo). Las posiciones lógicas del barco (`x`, 0–400) se pasan a la pantalla con `k`
 * (`largo / 400`), así el río llena toda la pantalla en cualquier forma sin deformar el barco ni los carteles.
 * Devuelve { vertical, ancho, alto, largo, cruce, k, rio: { v0, v1, ancho }, orilla } (`ancho`/`alto` = tamaño del dibujo).
 */
export function tableroRio(cw, ch) {
  const r = cw > 0 && ch > 0 ? cw / ch : 1.33;
  const vertical = r < 0.95;
  let largo;
  let cruce;
  if (vertical) {
    cruce = 300;
    largo = cruce / r;
    if (largo < 400) {
      largo = 400;
      cruce = largo * r;
    }
  } else {
    cruce = 240;
    largo = cruce * r;
    if (largo < 400) {
      largo = 400;
      cruce = largo / r;
    }
  }
  const anchoRio = limitar(cruce * 0.38, 54, 110);
  const v0 = (cruce - anchoRio) / 2;
  return {
    vertical,
    ancho: vertical ? cruce : largo,
    alto: vertical ? largo : cruce,
    largo,
    cruce,
    k: largo / 400,
    rio: { v0, v1: v0 + anchoRio, ancho: anchoRio },
    orilla: v0,
  };
}

/** Punto del dibujo (x, y) para la posición `u` a lo largo del río (0–400) y `v` a lo ancho. */
export function puntoRio(t, u, v) {
  return t.vertical ? { x: v, y: t.largo - u * t.k } : { x: u * t.k, y: v };
}
