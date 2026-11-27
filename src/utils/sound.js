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

const SONIDOS = {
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
};

export function sonar(nombre) {
  if (!habilitado) return;
  try {
    SONIDOS[nombre]?.();
  } catch {
    /* el audio nunca debe romper la app */
  }
}
