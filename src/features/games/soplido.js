// Lógica pura de «Sopla y navega»: detector de soplido (energía del micrófono) y física del barquito.
// Sin DOM ni Web Audio: se puede probar con node:test.

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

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
 * Detector de soplido con calibración del ruido ambiente y umbral relativo.
 * - Durante `calibracion` ms promedia el ruido del ambiente (se le pide al niño silencio).
 * - Umbral = máx(ambiente × factor, ambiente + margen, piso).
 * - La señal se suaviza: sube rápido (ataque) y baja más despacio (liberación) para que el barco no tiemble.
 * - Si el ambiente baja (p. ej. el niño sopló durante la calibración), el piso de ruido se adapta hacia abajo.
 * leer(rms, ms) → { calibrando, fuerza: 0..1, soplando, nivel: 0..1 (señal cruda para el medidor) }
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
} = {}) {
  let inicio = null;
  let muestras = [];
  let ambiente = null;
  let suave = 0;

  const umbral = () => Math.max((ambiente ?? 0) * factor, (ambiente ?? 0) + margen, piso);

  function leer(rms, ahora) {
    const x = Number.isFinite(rms) ? Math.max(0, rms) : 0;
    if (ambiente == null) {
      if (inicio == null) inicio = ahora;
      muestras.push(x);
      if (ahora - inicio < calibracion) return { calibrando: true, fuerza: 0, soplando: false, nivel: 0 };
      // Mediana: un golpe o una palabra suelta durante la calibración no la arruina.
      const orden = [...muestras].sort((a, b) => a - b);
      ambiente = Math.min(techoAmbiente, orden[Math.floor(orden.length / 2)] || 0);
      muestras = [];
    }
    suave += (x - suave) * (x > suave ? ataque : liberacion);
    const u = umbral();
    // Piso de ruido adaptativo: baja enseguida si el ambiente se calma, sube muy despacio si no hay soplido.
    if (x < ambiente) ambiente += (x - ambiente) * 0.05;
    else if (suave < u) ambiente = Math.min(techoAmbiente, ambiente + (x - ambiente) * 0.002);
    const fuerza = limitar((suave - u) / (rango + u), 0, 1);
    return { calibrando: false, fuerza, soplando: fuerza > 0.02, nivel: limitar(suave / (u + rango + u), 0, 1) };
  }

  return {
    leer,
    /** Vuelve a medir el ambiente desde el instante `ahora` (o en la próxima lectura). */
    recalibrar(ahora = null) {
      inicio = ahora;
      muestras = [];
      ambiente = null;
      suave = 0;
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
  friccion: 2.2, // 1/s (proporcional a la velocidad): sin soplar se frena suave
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
