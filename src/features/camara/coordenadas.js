// Convierte un punto de la imagen de la cámara (0..1, SIN espejar, como lo entrega MediaPipe) a la posición
// en la pantalla (0..1 del elemento <video>), teniendo en cuenta el espejo y el recorte de `object-cover`.
// Hace falta cuando el escenario no tiene la misma forma que el video (p. ej. a pantalla completa en un
// celular en vertical: el video 4:3 se recorta por los lados).

/** @returns {{ x: number, y: number } | null} */
export function puntoEnPantalla(video, nx, ny) {
  const W = video?.clientWidth;
  const H = video?.clientHeight;
  const vw = video?.videoWidth;
  const vh = video?.videoHeight;
  if (!W || !H || !vw || !vh) return { x: 1 - nx, y: ny };
  const escala = Math.max(W / vw, H / vh);
  const sobraX = (vw * escala - W) / 2;
  const sobraY = (vh * escala - H) / 2;
  return { x: ((1 - nx) * vw * escala - sobraX) / W, y: (ny * vh * escala - sobraY) / H };
}
