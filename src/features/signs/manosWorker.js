// Worker de detección de manos: MediaPipe corre aquí, en otro hilo, para que el juego (60 fps)
// nunca se trabe mientras se analiza un cuadro de la cámara. Lo usa useHandTracking.js.
//
// Mensajes (principal → worker):
//   { tipo: 'iniciar', rutas: [{ wasm, modelo }, …], manos }
//   { tipo: 'manos', manos }
//   { tipo: 'cuadro', imagen: ImageBitmap, ts }        (la imagen se transfiere y aquí se cierra)
// Respuestas (worker → principal):
//   { tipo: 'listo', delegado }   |   { tipo: 'error', mensaje }
//   { tipo: 'resultado', landmarks, ts, costo }
//
// Elección automática GPU / CPU: en equipos sin tarjeta gráfica real (render por software) la GPU es
// varias veces más lenta que la CPU; se detecta al iniciar y, si la GPU resulta lenta, se cambia a CPU.
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// MediaPipe carga su script con importScripts(), que no existe en los workers de tipo módulo:
// se reemplaza por una versión que lo descarga y lo evalúa en el ámbito global del worker.
self.importScripts = (...urls) => {
  for (const url of urls) {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, false);
    xhr.send();
    if (xhr.status && (xhr.status < 200 || xhr.status >= 300)) throw new Error(`No se pudo cargar ${url}`);
    (0, eval)(`${xhr.responseText}\n//# sourceURL=${url}`);
  }
};

const MUESTRAS_PRUEBA = 12; // detecciones que se miden antes de decidir si la GPU conviene
const GPU_LENTA_MS = 35;

let detector = null;
let delegado = 'CPU';
let fileset = null;
let rutasUsadas = null;
let manosActuales = 1;
let ultimoTs = 0;
let muestras = [];
let probandoCpu = false;

function renderPorSoftware() {
  try {
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const nombre = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(nombre);
  } catch {
    return true;
  }
}

const opciones = (rutas, delegate) => ({
  baseOptions: { modelAssetPath: rutas.modelo, delegate },
  runningMode: 'VIDEO',
  numHands: manosActuales,
  minHandDetectionConfidence: 0.5,
  minHandPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
});

async function crear(rutas, delegate) {
  fileset = await FilesetResolver.forVisionTasks(rutas.wasm);
  return HandLandmarker.createFromOptions(fileset, opciones(rutas, delegate));
}

async function iniciar({ rutas, manos }) {
  manosActuales = manos || 1;
  const preferido = renderPorSoftware() ? 'CPU' : 'GPU';
  let ultimoError = null;
  for (const r of rutas) {
    for (const d of preferido === 'GPU' ? ['GPU', 'CPU'] : ['CPU']) {
      try {
        detector = await crear(r, d);
        delegado = d;
        rutasUsadas = r;
        self.postMessage({ tipo: 'listo', delegado });
        return;
      } catch (e) {
        ultimoError = e;
      }
    }
  }
  self.postMessage({ tipo: 'error', mensaje: String(ultimoError?.message || ultimoError) });
}

/** Si la GPU resultó lenta en este equipo, se prueba la CPU una vez y se queda la más rápida. */
async function quizaCambiarACpu(costoGpu) {
  if (probandoCpu || delegado !== 'GPU' || costoGpu < GPU_LENTA_MS) return;
  probandoCpu = true;
  try {
    const cpu = await HandLandmarker.createFromOptions(fileset, opciones(rutasUsadas, 'CPU'));
    detector.close();
    detector = cpu;
    delegado = 'CPU';
    self.postMessage({ tipo: 'listo', delegado });
  } catch {
    /* se sigue con la GPU */
  }
}

self.onmessage = async ({ data }) => {
  if (data.tipo === 'iniciar') return iniciar(data);
  if (data.tipo === 'manos') {
    manosActuales = data.manos;
    if (detector) await detector.setOptions({ numHands: data.manos });
    return undefined;
  }
  if (data.tipo !== 'cuadro') return undefined;
  const { imagen } = data;
  if (!detector) {
    imagen.close();
    return self.postMessage({ tipo: 'resultado', landmarks: [], ts: data.ts, costo: 0 });
  }
  const inicio = performance.now();
  let landmarks = [];
  try {
    const ts = Math.max(data.ts, ultimoTs + 1); // MediaPipe exige marcas de tiempo crecientes
    ultimoTs = ts;
    landmarks = detector.detectForVideo(imagen, ts).landmarks || [];
  } catch {
    /* un cuadro dañado no detiene el juego */
  } finally {
    imagen.close();
  }
  const costo = performance.now() - inicio;
  self.postMessage({ tipo: 'resultado', landmarks, ts: data.ts, costo });
  if (delegado === 'GPU' && !probandoCpu) {
    muestras.push(costo);
    if (muestras.length === MUESTRAS_PRUEBA) {
      const orden = [...muestras].sort((a, b) => a - b);
      quizaCambiarACpu(orden[Math.floor(orden.length / 2)]);
      muestras = [];
    }
  }
  return undefined;
};
