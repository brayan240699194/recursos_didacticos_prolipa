// Lógica pura de «Globos» (tipo `camara-globos`): acepta las dos formas de datos.
//
//  - Rondas con consigna: { consigna, correctos: [...], incorrectos: [...] } (la forma original del juego).
//  - Preguntas con opciones: { pregunta, opciones: [2-4], correcta } (la forma del Banco de preguntas de la plataforma).
//    La pregunta es la consigna, la opción correcta es el único globo bueno y las demás son los globos malos.

const texto = (t) => String(t ?? '').trim();

/** Ronda lista para jugar `{ consigna, correctos, incorrectos }`, o null si no sirve. */
export function aRondaGlobos(r) {
  if (!r || typeof r !== 'object') return null;
  if (Array.isArray(r.correctos) && Array.isArray(r.incorrectos)) {
    const correctos = r.correctos.map(texto).filter(Boolean);
    const incorrectos = r.incorrectos.map(texto).filter(Boolean);
    return texto(r.consigna) && correctos.length && incorrectos.length ? { consigna: texto(r.consigna), correctos, incorrectos } : null;
  }
  if (Array.isArray(r.opciones) && Number.isInteger(r.correcta) && r.correcta >= 0 && r.correcta < r.opciones.length) {
    const opciones = r.opciones.map(texto);
    const correcto = opciones[r.correcta];
    const incorrectos = opciones.filter((_, i) => i !== r.correcta).filter(Boolean);
    return texto(r.pregunta) && correcto && incorrectos.length ? { consigna: texto(r.pregunta), correctos: [correcto], incorrectos } : null;
  }
  return null;
}

/** Rondas jugables de la actividad (acepta `preguntas` como alias de `rondas`). */
export const rondasGlobos = (actividad = {}) => (actividad.rondas || actividad.preguntas || []).map(aRondaGlobos).filter(Boolean);
