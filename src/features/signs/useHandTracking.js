import { useCallback, useEffect, useRef, useState } from 'react';

// Seguimiento de manos con MediaPipe Tasks Vision (Google), ejecutado 100 % en el navegador
// con WebAssembly. El video NUNCA sale del dispositivo.
//
// Archivos (se preparan con `npm run setup:senas`, que corre automáticamente antes de dev/build):
//   public/mediapipe/wasm/vision_wasm_internal.{js,wasm}
//   public/mediapipe/models/hand_landmarker.task
// Si no existen localmente, se usan desde CDN (requiere internet la primera vez; luego el
// Service Worker los guarda para uso offline).

const BASE = import.meta.env.BASE_URL;
const MP_VERSION = '1.2.3';
const LOCAL = { wasm: `${BASE}mediapipe/wasm`, modelo: `${BASE}mediapipe/models/hand_landmarker.task` };
const CDN = {
  wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`,
  modelo: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
};
const INTERVALO_MS = 66; // ~15 fps: suficiente para señas estáticas y liviano para equipos modestos

let detectorPromesa = null;

async function crearCon(rutas) {
  const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(rutas.wasm);
  const opciones = (delegate) => ({
    baseOptions: { modelAssetPath: rutas.modelo, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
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

/**
 * @param onPuntos (landmarks|null) => void   se llama ~15 veces por segundo
 * @returns { videoRef, estado: 'inactivo'|'cargando'|'activo'|'error', error, iniciar, detener }
 */
export function useHandTracking(onPuntos) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const frameRef = useRef(null);
  const ultimoRef = useRef(0);
  const callbackRef = useRef(onPuntos);
  const [estado, setEstado] = useState('inactivo');
  const [error, setError] = useState(null);

  useEffect(() => {
    callbackRef.current = onPuntos;
  }, [onPuntos]);

  const vivoRef = useRef(false);

  const detener = useCallback(() => {
    vivoRef.current = false;
    cancelAnimationFrame(frameRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setEstado('inactivo');
  }, []);

  useEffect(() => detener, [detener]);

  const iniciar = useCallback(async () => {
    setError(null);
    setEstado('cargando');
    vivoRef.current = true;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Este navegador no permite usar la cámara (se necesita HTTPS o localhost).');
      setEstado('error');
      return;
    }
    try {
      const [detector, stream] = await Promise.all([
        cargarDetector(),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } }, audio: false }),
      ]);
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

      const bucle = (t) => {
        frameRef.current = requestAnimationFrame(bucle);
        if (t - ultimoRef.current < INTERVALO_MS || video.readyState < 2) return;
        ultimoRef.current = t;
        const res = detector.detectForVideo(video, t);
        callbackRef.current?.(res.landmarks?.[0] || null, res.landmarks || []);
      };
      frameRef.current = requestAnimationFrame(bucle);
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
