import { useCallback, useEffect, useRef, useState } from 'react';

// Malla del rostro con MediaPipe FaceLandmarker (~3,6 MB): 478 puntos (incluye el iris) y 52 «blendshapes»
// (jawOpen = boca abierta, eyeLookInLeft/OutLeft/UpLeft/DownLeft… = hacia dónde miran los ojos).
// Corre en el navegador (GPU si hay; si no, CPU): el video nunca sale del dispositivo.
// Lo usan «Come la respuesta» (boca) y «Elige con la mirada» (ojos y cabeza).
// Para solo la nariz y los ojos basta useCara.js (BlazeFace, mucho más liviano).
//
// Archivos: public/mediapipe/wasm y public/mediapipe/models/face_landmarker.task
// (los prepara scripts/setup-mediapipe.mjs); si faltan, se usan desde el CDN.

const BASE = import.meta.env.BASE_URL;
const MP_VERSION = '1.2.3';
const LOCAL = { wasm: `${BASE}mediapipe/wasm`, modelo: `${BASE}mediapipe/models/face_landmarker.task` };
const CDN = {
  wasm: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`,
  modelo: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
};
const INTERVALO_MIN_MS = 45; // ~20 lecturas por segundo: suficiente y no traba celulares modestos

let promesa = null;

async function crearCon(rutas, delegate) {
  const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(rutas.wasm);
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: rutas.modelo, delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

function cargarRostro() {
  if (!promesa) {
    promesa = crearCon(LOCAL, 'GPU')
      .catch(() => crearCon(LOCAL, 'CPU'))
      .catch(() => crearCon(CDN, 'GPU'))
      .catch(() => crearCon(CDN, 'CPU'))
      .catch((e) => {
        promesa = null;
        throw e;
      });
  }
  return promesa;
}

/** Prepara el modelo por adelantado (mientras se lee la portada del juego). */
export function precargarRostro() {
  cargarRostro().catch(() => {});
}

/** Convierte la lista de blendshapes de MediaPipe en { nombre: 0..1 }. */
function aMapa(categorias) {
  const m = {};
  for (const c of categorias || []) m[c.categoryName] = c.score;
  return m;
}

/**
 * @param onRostro ({ puntos, gestos } | null, tiempoMs) => void   en cada lectura (~20/s).
 *   puntos: 478 landmarks { x, y, z } (0..1, imagen SIN espejar); gestos: { jawOpen, eyeLookInLeft, … }.
 * @returns { videoRef, estado: 'inactivo'|'cargando'|'activo'|'error', error, iniciar, detener }
 */
export function useRostro(onRostro) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const vivoRef = useRef(false);
  const cancelarRef = useRef(() => {});
  const callbackRef = useRef(onRostro);
  const [estado, setEstado] = useState('inactivo');
  const [error, setError] = useState(null);

  useEffect(() => {
    callbackRef.current = onRostro;
  }, [onRostro]);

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
        cargarRostro(),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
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
      let id = 0;
      let tiempoVideo = -1;
      const bucle = () => {
        id = requestAnimationFrame(bucle);
        if (!vivoRef.current || video.readyState < 2 || video.currentTime === tiempoVideo) return;
        const ahora = performance.now();
        if (ahora - ultimo < INTERVALO_MIN_MS) return;
        tiempoVideo = video.currentTime;
        ultimo = ahora;
        const ts = Math.max(ahora, ultimoTs + 1); // MediaPipe exige marcas de tiempo crecientes
        ultimoTs = ts;
        let lectura = null;
        try {
          const r = detector.detectForVideo(video, ts);
          const puntos = r.faceLandmarks?.[0];
          if (puntos?.length) lectura = { puntos, gestos: aMapa(r.faceBlendshapes?.[0]?.categories) };
        } catch {
          /* un cuadro dañado no detiene el juego */
        }
        callbackRef.current?.(lectura, ahora);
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
            : 'No se pudo cargar el reconocimiento del rostro. Abre la app una vez con internet para descargarlo.',
      );
      setEstado('error');
    }
  }, []);

  return { videoRef, estado, error, iniciar, detener };
}
