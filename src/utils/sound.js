// Efectos de sonido sintetizados con Web Audio API: cero archivos de audio, funcionan offline.
let ctx = null;
let habilitado = true;

export function setSonidoHabilitado(v) {
  habilitado = v;
}

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function nota(frecuencia, inicio, duracion, tipo = 'sine', volumen = 0.15) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + inicio;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(frecuencia, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volumen, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + duracion + 0.05);
}

/** Ruido filtrado (público, golpes): un buffer corto de ruido blanco por un filtro pasa banda. */
function ruido(inicio, duracion, volumen = 0.12, frecuencia = 1200, q = 0.8) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + inicio;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * duracion), ac.sampleRate);
  const datos = buffer.getChannelData(0);
  for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
  const fuente = ac.createBufferSource();
  fuente.buffer = buffer;
  const filtro = ac.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.frequency.value = frecuencia;
  filtro.Q.value = q;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volumen, t + duracion * 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
  fuente.connect(filtro).connect(gain).connect(ac.destination);
  fuente.start(t);
  fuente.stop(t + duracion + 0.05);
}

const SONIDOS = {
  silbato: () => {
    nota(2600, 0, 0.12, 'sine', 0.07);
    nota(2750, 0.14, 0.28, 'sine', 0.07);
  },
  patada: () => {
    nota(140, 0, 0.09, 'sine', 0.2);
    ruido(0, 0.06, 0.08, 400, 1);
  },
  gol: () => {
    ruido(0, 1.4, 0.16, 900, 0.5); // ¡el público!
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => nota(f, 0.05 + i * 0.1, 0.22, 'triangle', 0.12));
  },
  click: () => nota(660, 0, 0.06, 'triangle', 0.08),
  correcto: () => {
    nota(523, 0, 0.12);
    nota(659, 0.1, 0.12);
    nota(784, 0.2, 0.2);
  },
  incorrecto: () => {
    nota(220, 0, 0.18, 'triangle', 0.12);
    nota(185, 0.15, 0.25, 'triangle', 0.12);
  },
  paso: () => nota(440, 0, 0.05, 'square', 0.04),
  choque: () => nota(110, 0, 0.2, 'sawtooth', 0.08),
  luz: () => {
    nota(880, 0, 0.08);
    nota(1175, 0.06, 0.15);
  },
  victoria: () => [523, 659, 784, 1047].forEach((f, i) => nota(f, i * 0.12, 0.3, 'triangle', 0.14)),
  moneda: () => {
    nota(988, 0, 0.08, 'square', 0.06);
    nota(1319, 0.08, 0.2, 'square', 0.06);
  },
  // Acierto en racha: suena como la moneda y vibra.
  racha: () => SONIDOS.moneda(),
};

// Aciertos: además del sonido, el celular vibra (aunque el sonido esté apagado).
// En iPhone/iPad Safari no existe la vibración web: ahí simplemente no pasa nada.
// Pulsos de ~100 ms: con menos, el motor de muchos Android ni se nota.
const VIBRA = { correcto: 100, gol: [90, 60, 160], victoria: [110, 70, 110, 70, 260], racha: [80, 60, 140] };

export function vibrar(patron = 100) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

export function sonar(nombre) {
  if (VIBRA[nombre]) vibrar(VIBRA[nombre]);
  if (!habilitado) return;
  try {
    SONIDOS[nombre]?.();
  } catch {
    /* el audio nunca debe romper la app */
  }
}
