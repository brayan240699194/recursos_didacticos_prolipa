import { useCallback, useEffect, useRef, useState } from 'react';

// Detección de la cara con MediaPipe FaceDetector (BlazeFace, ~230 KB), 100 % en el navegador:
// el video nunca sale del dispositivo. Entrega los 6 puntos de la cara (ojos, nariz, boca, orejas).
// El modelo es tan liviano (pocos ms por cuadro en CPU) que corre en el hilo principal sin trabar el juego.
//
// Archivos: public/mediapipe/wasm (compartido con las manos) y public/mediapipe/models/blaze_face_short_range.tflite
// (los prepara scripts/setup-mediapipe.mjs); si faltan, se usan desde el CDN.

const BASE = import.meta.env.BASE_URL;
const MP_VERSION = '1.2.3';
const LOCAL = { wasm: `${BASE}mediapipe/wasm`, modelo: `${BASE}mediapipe/models/blaze_face_short_range.tflite` };
const CDN = {
  wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`,
  modelo: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
};
const INTERVALO_MIN_MS = 30; // hasta ~33 lecturas por segundo

let detectorPromesa = null;

async function crearCon(rutas) {
  const { FilesetResolver, FaceDetector } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(rutas.wasm);
  return FaceDetector.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: rutas.modelo, delegate: 'CPU' },
    runningMode: 'VIDEO',
    minDetectionConfidence: 0.5,
  });
}

function cargarDetector() {
  if (!detectorPromesa) {
    detectorPromesa = crearCon(LOCAL)
      .catch(() => crearCon(CDN))
      .catch((e) => {
        detectorPromesa = null;
        throw e;
      });
  }
  return detectorPromesa;
}

/** Prepara el detector por adelantado (mientras se lee la portada del juego). */
export function precargarCara() {
  cargarDetector().catch(() => {}); // si falla, se reintenta al iniciar la cámara
}

/**
 * @param onCara (puntos|null, tiempoMs) => void   en cada lectura (hasta ~30/s); puntos = keypoints de la cara más grande
 * @returns { videoRef, estado: 'inactivo'|'cargando'|'activo'|'error', error, iniciar, detener }
 */
export function useCara(onCara) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const vivoRef = useRef(false);
  const cancelarRef = useRef(() => {});
  const callbackRef = useRef(onCara);
  const [estado, setEstado] = useState('inactivo');
  const [error, setError] = useState(null);

  useEffect(() => {
    callbackRef.current = onCara;
  }, [onCara]);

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
    cancelarRef.current();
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
      const [detector, stream] = await Promise.all([
        cargarDetector(),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 30, max: 30 } },
          audio: false,
        }),
      ]);
      if (!vivoRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
      setEstado('activo');

      let ultimo = 0;
      let ultimoTs = 0;
      const detectar = () => {
        if (!vivoRef.current || video.readyState < 2) return;
        const ahora = performance.now();
        if (ahora - ultimo < INTERVALO_MIN_MS) return;
        ultimo = ahora;
        const ts = Math.max(ahora, ultimoTs + 1); // MediaPipe exige marcas de tiempo crecientes
        ultimoTs = ts;
        let puntos = null;
        try {
          const caras = detector.detectForVideo(video, ts).detections || [];
          // La cara más grande: la del estudiante que juega (no la de quien mira por detrás).
          let mayor = 0;
          for (const c of caras) {
            const area = (c.boundingBox?.width || 0) * (c.boundingBox?.height || 0);
            if (area >= mayor && c.keypoints?.length >= 3) {
              mayor = area;
              puntos = c.keypoints;
            }
          }
        } catch {
          /* un cuadro dañado no detiene el juego */
        }
        callbackRef.current?.(puntos, ahora);
      };

      // Un bucle de animación que solo analiza cuando la cámara trae un cuadro nuevo (currentTime cambia).
      let id = 0;
      let tiempoVideo = -1;
      const bucle = () => {
        id = requestAnimationFrame(bucle);
        if (video.currentTime === tiempoVideo) return;
        tiempoVideo = video.currentTime;
        detectar();
      };
      id = requestAnimationFrame(bucle);
      cancelarRef.current = () => cancelAnimationFrame(id);
    } catch (e) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const nombre = e?.name;
      setError(
        nombre === 'NotAllowedError'
          ? 'Necesito permiso para usar la cámara. Pide ayuda a un adulto.'
          : nombre === 'NotFoundError'
            ? 'No encontré una cámara en este equipo.'
            : 'No se pudo cargar el reconocimiento de la cara. Abre la app una vez con internet para descargarlo.',
      );
      setEstado('error');
    }
  }, []);

  return { videoRef, estado, error, iniciar, detener };
}
