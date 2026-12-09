// Reglas puras del banco de preguntas (sin base de datos): validar parámetros y convertir filas
// de MariaDB al formato de preguntas de la app { pregunta, opciones, correcta, explicacion?, tema, libro }.

export const GRADOS = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'bgu1', 'bgu2', 'bgu3'];
export const CANTIDAD_POR_DEFECTO = 10;
export const CANTIDAD_MAXIMA = 30;
export const MAX_OPCIONES = 4;

export const gradoValido = (g) => GRADOS.includes(g);
export const materiaConFormato = (m) => typeof m === 'string' && /^[a-z0-9-]{1,32}$/.test(m);

/** `cantidad` de la consulta → entero en [1, 30]; null si no es un número. Vacío = 10. */
export function leerCantidad(valor) {
  if (valor === undefined || valor === null || valor === '') return CANTIDAD_POR_DEFECTO;
  const n = Number(valor);
  if (!Number.isFinite(n)) return null;
  return Math.min(CANTIDAD_MAXIMA, Math.max(1, Math.trunc(n)));
}

/** Mezcla (Fisher-Yates) sin modificar el original; `aleatorio` inyectable. */
export function mezclar(lista, aleatorio = Math.random) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

/** Quita etiquetas HTML, decodifica entidades básicas y compacta espacios. */
export function limpiarTexto(texto) {
  if (texto === null || texto === undefined) return '';
  return String(texto)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e) => ENTIDADES[e])
    .replace(/\s+/g, ' ')
    .trim();
}

const sinTildes = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** 0 si el texto dice «verdadero», 1 si dice «falso», null si no se reconoce. */
export function valorVerdadero(texto) {
  const t = sinTildes(limpiarTexto(texto)).replace(/^[a-d][).]\s*/, '').replace(/[.¡!]+$/, '').trim();
  if (/^(v|verdadero|cierto|correcto|si|true)$/.test(t)) return 0;
  if (/^(f|falso|incorrecto|no|false)$/.test(t)) return 1;
  return null;
}

/**
 * Convierte una pregunta y sus opciones (filas de la base) al formato de la app.
 * @param {{ enunciado, explicacion?, tipo: 'simple'|'vf', tema, libro }} fila
 * @param {{ texto, correcta, orden? }[]} opciones ordenadas por `orden`
 * @returns {object|null} null si está mal formada (sin correcta, pocas opciones, etc.)
 */
export function preguntaDeFilas(fila, opciones = [], aleatorio = Math.random) {
  const pregunta = limpiarTexto(fila?.enunciado);
  if (!pregunta) return null;
  const limpias = opciones
    .map((o) => ({ texto: limpiarTexto(o.texto), correcta: Number(o.correcta) === 1 }))
    .filter((o) => o.texto);
  let resultado;
  if (fila.tipo === 'vf') {
    const marcadas = limpias.filter((o) => o.correcta);
    if (marcadas.length !== 1) return null;
    const correcta = valorVerdadero(marcadas[0].texto);
    if (correcta === null) return null;
    resultado = { pregunta, opciones: ['Verdadero', 'Falso'], correcta };
  } else if (fila.tipo === 'simple') {
    // Sin textos repetidos: dos opciones iguales confundirían al estudiante.
    const vistas = new Set();
    const unicas = limpias.filter((o) => {
      const clave = sinTildes(o.texto);
      if (vistas.has(clave)) return false;
      vistas.add(clave);
      return true;
    });
    const correctas = unicas.filter((o) => o.correcta);
    if (correctas.length !== 1) return null;
    const incorrectas = mezclar(unicas.filter((o) => !o.correcta), aleatorio).slice(0, MAX_OPCIONES - 1);
    if (!incorrectas.length) return null;
    const elegidas = mezclar([correctas[0], ...incorrectas], aleatorio);
    resultado = { pregunta, opciones: elegidas.map((o) => o.texto), correcta: elegidas.indexOf(correctas[0]) };
  } else {
    return null;
  }
  const explicacion = limpiarTexto(fila.explicacion);
  if (explicacion) resultado.explicacion = explicacion;
  resultado.tema = limpiarTexto(fila.tema);
  resultado.libro = limpiarTexto(fila.libro);
  return resultado;
}

/** Agrupa filas de opciones `{ pregunta_id, … }` por pregunta. */
export function agruparOpciones(filas) {
  const mapa = new Map();
  for (const f of filas) {
    if (!mapa.has(f.pregunta_id)) mapa.set(f.pregunta_id, []);
    mapa.get(f.pregunta_id).push(f);
  }
  return mapa;
}
