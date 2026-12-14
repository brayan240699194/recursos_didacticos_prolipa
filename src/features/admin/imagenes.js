/**
 * Portada: la imagen elegida se recorta a 16:9 y se reduce a 480×270 (JPEG), para que quepa
 * dentro del contenido que se guarda (unas decenas de KB).
 */
export const ANCHO_PORTADA = 480;
export const ALTO_PORTADA = 270;

export function reducirPortada(archivo) {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => rechazar(new Error('Ese archivo no es una imagen válida.'));
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = ANCHO_PORTADA;
        c.height = ALTO_PORTADA;
        const ctx = c.getContext('2d');
        // «cover»: llena todo el recuadro recortando lo que sobra
        const escala = Math.max(ANCHO_PORTADA / img.width, ALTO_PORTADA / img.height);
        const w = img.width * escala;
        const h = img.height * escala;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, (ANCHO_PORTADA - w) / 2, (ALTO_PORTADA - h) / 2, w, h);
        resolver(c.toDataURL('image/jpeg', 0.78));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}
