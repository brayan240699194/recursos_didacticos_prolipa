// Prepara los archivos del reconocimiento de manos (Lengua de señas) para funcionar SIN internet.
//  1. Copia el runtime WebAssembly desde node_modules/@mediapipe/tasks-vision/wasm
//  2. Descarga el modelo hand_landmarker.task (~7,5 MB) una sola vez
//  3. Descarga el modelo de la cara blaze_face_short_range.tflite (~230 KB) para «Responde con la cabeza»
//  4. Descarga la malla del rostro face_landmarker.task (~3,6 MB) para los juegos de boca y mirada
// Se ejecuta solo antes de `npm run dev` y `npm run build`. Si falla (sin internet), la app
// usará el CDN en tiempo de ejecución, así que NUNCA interrumpe la compilación.
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';

const DESTINO_WASM = 'public/mediapipe/wasm';
const DESTINO_MODELO = 'public/mediapipe/models/hand_landmarker.task';
const URL_MODELO = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const ORIGEN = 'node_modules/@mediapipe/tasks-vision/wasm';

mkdirSync(DESTINO_WASM, { recursive: true });
mkdirSync('public/mediapipe/models', { recursive: true });

for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  const src = `${ORIGEN}/${f}`;
  const dst = `${DESTINO_WASM}/${f}`;
  if (!existsSync(src)) {
    console.warn(`⚠ No se encontró ${src}. Ejecuta npm install.`);
    continue;
  }
  if (!existsSync(dst) || statSync(dst).size !== statSync(src).size) copyFileSync(src, dst);
}

if (existsSync(DESTINO_MODELO) && statSync(DESTINO_MODELO).size > 1_000_000) {
  console.log('✔ MediaPipe listo (offline).');
} else {
  try {
    const r = await fetch(URL_MODELO, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    writeFileSync(DESTINO_MODELO, Buffer.from(await r.arrayBuffer()));
    console.log('✔ Modelo de manos descargado. Lengua de señas funcionará offline.');
  } catch (e) {
    console.warn(`⚠ No se pudo descargar el modelo de manos (${e.message}). Se usará el CDN cuando haya internet.`);
  }
}

const DESTINO_CARA = 'public/mediapipe/models/blaze_face_short_range.tflite';
const URL_CARA = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
if (!existsSync(DESTINO_CARA) || statSync(DESTINO_CARA).size < 100_000) {
  try {
    const r = await fetch(URL_CARA, { signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    writeFileSync(DESTINO_CARA, Buffer.from(await r.arrayBuffer()));
    console.log('✔ Modelo de la cara descargado.');
  } catch (e) {
    console.warn(`⚠ No se pudo descargar el modelo de la cara (${e.message}). Se usará el CDN cuando haya internet.`);
  }
}

const DESTINO_ROSTRO = 'public/mediapipe/models/face_landmarker.task';
const URL_ROSTRO = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
if (!existsSync(DESTINO_ROSTRO) || statSync(DESTINO_ROSTRO).size < 1_000_000) {
  try {
    const r = await fetch(URL_ROSTRO, { signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    writeFileSync(DESTINO_ROSTRO, Buffer.from(await r.arrayBuffer()));
    console.log('✔ Modelo del rostro descargado.');
  } catch (e) {
    console.warn(`⚠ No se pudo descargar el modelo del rostro (${e.message}). Se usará el CDN cuando haya internet.`);
  }
}
