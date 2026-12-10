import { useCallback, useEffect, useRef, useState } from 'react';

// Seguimiento de manos con MediaPipe Tasks Vision (Google), ejecutado 100 % en el navegador
// con WebAssembly. El video NUNCA sale del dispositivo.
//
// Archivos (se preparan con `npm run setup:senas`, que corre automáticamente antes de dev/build):
//   public/mediapipe/wasm/vision_wasm_internal.{js,wasm}
//   public/mediapipe/models/hand_landmarker.task
// Si no existen localmente, se usan desde CDN (requiere internet la primera vez; luego el
// Service Worker los guarda para uso offline).
//
// Fluidez:
//  - La detección corre en un Web Worker (manosWorker.js): el juego sigue a 60 fps aunque analizar
//    un cuadro tarde. Si el navegador no lo permite, se detecta en el hilo principal con ritmo adaptativo.
//  - Se analiza cada cuadro NUEVO de la cámara (requestVideoFrameCallback), hasta ~30 por segundo,
//    y nunca más de uno a la vez.
//  - GPU o CPU según el equipo: sin tarjeta gráfica real, la CPU es varias veces más rápida.
//  - Solo se buscan las manos que el juego necesita (`manos`): con una mano es casi el doble de rápido.

const BASE = import.meta.env.BASE_URL;
const MP_VERSION = '1.2.3';
const absoluta = (ruta) => (typeof location === 'undefined' ? ruta : new URL(ruta, location.href).href);
const LOCAL = { wasm: `${BASE}mediapipe/wasm`, modelo: `${BASE}mediapipe/models/hand_landmarker.task` };
const CDN = {
  wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`,
  modelo: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
};
const INTERVALO_MIN_MS = 30; // tope ~33 detecciones por segundo
const PRESUPUESTO_MS = 12; // hilo principal: si detectar tarda más, se deja aire para el juego
const ESPERA_WORKER_MS = 45000;

let manosActuales = 1;

// ---------- Motor 1: Web Worker (preferido) ----------
let trabajador = null; // { worker, listo: Promise }
let sinWorker = typeof Worker === 'undefined' || typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined';

function obtenerTrabajador() {
  if (sinWorker) return Promise.reject(new Error('sin worker'));
  if (!trabajador) {
    const worker = new Worker(new URL('./manosWorker.js', import.meta.url), { type: 'module' });
    const listo = new Promise((ok, mal) => {
      const tope = setTimeout(() => mal(new Error('El worker no respondió.')), ESPERA_WORKER_MS);
      worker.addEventListener('message', ({ data }) => {
        if (data.tipo === 'listo') {
          clearTimeout(tope);
          ok();
        } else if (data.tipo === 'error') {
          clearTimeout(tope);
          mal(new Error(data.mensaje));
        }
      });
      worker.addEventListener('error', (e) => {
        clearTimeout(tope);
        mal(e);
      });
    });
    worker.postMessage({
      tipo: 'iniciar',
      manos: manosActuales,
      rutas: [{ wasm: absoluta(LOCAL.wasm), modelo: absoluta(LOCAL.modelo) }, CDN],
    });
    trabajador = { worker, listo };
    listo.catch(() => {
      worker.terminate();
      trabajador = null;
      sinWorker = true; // no se reintenta: se usa el hilo principal
    });
  }
  return trabajador.listo.then(() => trabajador.worker);
}

// ---------- Motor 2: hilo principal (respaldo) ----------
let detectorPromesa = null;

function renderPorSoftware() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const nombre = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(nombre);
  } catch {
    return true;
  }
}

async function crearCon(rutas) {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(rutas.wasm);
  const opciones = (delegate) => ({
    baseOptions: { modelAssetPath: rutas.modelo, delegate },
    runningMode: 'VIDEO',
    numHands: manosActuales,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  if (renderPorSoftware()) return HandLandmarker.createFromOptions(fileset, opciones('CPU'));
  try {
    return await HandLandmarker.createFromOptions(fileset, opciones('GPU'));
  } catch {
    return HandLandmarker.createFromOptions(fileset, opciones('CPU')); // equipos sin WebGL2
  }
}

function cargarDetector() {
  if (!detectorPromesa) {
    // Primero los archivos locales (offline); si no están, el CDN.
    detectorPromesa = crearCon(LOCAL).catch(() => crearCon(CDN)).catch((e) => {
      detectorPromesa = null;
      throw e;
    });
  }
  return detectorPromesa;
}

/** Prepara el motor de detección: worker si se puede; si no, el hilo principal. */
async function prepararMotor() {
  try {
    return { worker: await obtenerTrabajador() };
  } catch {
    return { detector: await cargarDetector() };
  }
}

/** Descarga y prepara el detector por adelantado (portada del juego), para que la cámara arranque al instante. */
export function precargarManos() {
  prepararMotor().catch(() => {}); // si falla, se reintenta al iniciar la cámara
}

/** Ajusta cuántas manos busca el detector (solo si cambia). */
async function usarManos(motor, manos) {
  if (manos === manosActuales) return;
  manosActuales = manos;
  if (motor.worker) motor.worker.postMessage({ tipo: 'manos', manos });
  else await motor.detector.setOptions({ numHands: manos });
}

/**
 * @param onPuntos (landmarks|null, todas, tiempoMs) => void   se llama en cada detección (hasta ~30/s)
 * @param opciones { manos = 2 }   cuántas manos buscar (1 es más rápido)
 * @returns { videoRef, estado: 'inactivo'|'cargando'|'activo'|'error', error, iniciar, detener }
 */
export function useHandTracking(onPuntos, { manos = 2 } = {}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cancelarRef = useRef(() => {});
  const callbackRef = useRef(onPuntos);
  const manosRef = useRef(manos);
  manosRef.current = manos;
  const [estado, setEstado] = useState('inactivo');
  const [error, setError] = useState(null);

  useEffect(() => {
    callbackRef.current = onPuntos;
  }, [onPuntos]);

  const vivoRef = useRef(false);

  const detener = useCallback(() => {
    vivoRef.current = false;
    cancelarRef.current();
    cancelarRef.current = () => {};
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setEstado('inactivo');
  }, []);

  useEffect(() => detener, [detener]);

  const iniciar = useCallback(async () => {
    cancelarRef.current(); // «Reintentar» no deja un bucle anterior vivo
    cancelarRef.current = () => {};
    setError(null);
    setEstado('cargando');
    vivoRef.current = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Este navegador no permite usar la cámara (se necesita HTTPS o localhost).');
      setEstado('error');
      return;
    }
    try {
      const [motor, stream] = await Promise.all([
        prepararMotor(),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30, max: 30 } },
          audio: false,
        }),
      ]);
      await usarManos(motor, manosRef.current);
      if (!vivoRef.current) {
        // el componente se cerró mientras cargaba: liberar la cámara
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setEstado('activo');

      let ultimo = 0; // última detección pedida (ms)
      let detectar;
      let limpiarMotor = () => {};

      if (motor.worker) {
        // El análisis ocurre en el worker; aquí solo se copia el cuadro (rápido) y se espera la respuesta.
        let enVuelo = false;
        const alResultado = ({ data }) => {
          if (data.tipo !== 'resultado') return;
          enVuelo = false;
          if (!vivoRef.current) return;
          const todas = data.landmarks || [];
          callbackRef.current?.(todas[0] || null, todas, data.ts);
        };
        motor.worker.addEventListener('message', alResultado);
        limpiarMotor = () => motor.worker.removeEventListener('message', alResultado);
        detectar = async () => {
          if (enVuelo || !vivoRef.current || video.readyState < 2) return;
          const ahora = performance.now();
          if (ahora - ultimo < INTERVALO_MIN_MS) return;
          ultimo = ahora;
          enVuelo = true;
          try {
            const imagen = await createImageBitmap(video);
            if (!vivoRef.current) {
              imagen.close();
              enVuelo = false;
              return;
            }
            motor.worker.postMessage({ tipo: 'cuadro', imagen, ts: ahora }, [imagen]);
          } catch {
            enVuelo = false;
          }
        };
      } else {
        // Respaldo en el hilo principal, con ritmo adaptativo para no trabar la animación.
        let ultimoTs = 0;
        let costo = 8;
        detectar = () => {
          if (!vivoRef.current || video.readyState < 2) return;
          const ahora = performance.now();
          const espera = Math.max(INTERVALO_MIN_MS, costo > PRESUPUESTO_MS ? costo * 2.2 : 0);
          if (ahora - ultimo < espera) return;
          ultimo = ahora;
          const ts = Math.max(ahora, ultimoTs + 1); // MediaPipe exige marcas de tiempo crecientes
          ultimoTs = ts;
          const res = motor.detector.detectForVideo(video, ts);
          costo = costo * 0.85 + (performance.now() - ahora) * 0.15;
          callbackRef.current?.(res.landmarks?.[0] || null, res.landmarks || [], ahora);
        };
      }

      // Un cuadro nuevo de la cámara = una oportunidad de detectar (sin repetir cuadros).
      if (typeof video.requestVideoFrameCallback === 'function') {
        let id = 0;
        const cuadro = () => {
          if (!vivoRef.current) return;
          id = video.requestVideoFrameCallback(cuadro);
          detectar();
        };
        id = video.requestVideoFrameCallback(cuadro);
        cancelarRef.current = () => {
          video.cancelVideoFrameCallback?.(id);
          limpiarMotor();
        };
      } else {
        let id = 0;
        const bucle = () => {
          id = requestAnimationFrame(bucle);
          detectar();
        };
        id = requestAnimationFrame(bucle);
        cancelarRef.current = () => {
          cancelAnimationFrame(id);
          limpiarMotor();
        };
      }
    } catch (e) {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      const nombre = e?.name;
      setError(
        nombre === 'NotAllowedError'
          ? 'Necesito permiso para usar la cámara. Pide ayuda a un adulto.'
          : nombre === 'NotFoundError'
            ? 'No encontré una cámara en este equipo.'
            : 'No se pudo cargar el reconocimiento de manos. Abre la app una vez con internet para descargarlo.',
      );
      setEstado('error');
    }
  }, []);

  return { videoRef, estado, error, iniciar, detener };
}
