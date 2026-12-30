// Modo evaluación: cuando la Plataforma Prolipa abre un juego dentro de una evaluación normal, el juego solo
// sirve para responder (sin rachas ni combos). Reglas puras: sin React ni navegador.

let activo = false;
let opciones = { mostrarNota: true, vistaPrevia: false };

/**
 * Activa o apaga el modo evaluación (lo enciende `Embebido` al recibir el recurso de la plataforma).
 * `mostrarNota`: el estudiante puede ver su nota al terminar. `vistaPrevia`: el docente prueba la plantilla (no se guarda).
 */
export function activarModoEvaluacion(valor = true, nuevas = {}) {
  activo = Boolean(valor);
  opciones = { mostrarNota: nuevas.mostrarNota !== false, vistaPrevia: nuevas.vistaPrevia === true };
}

export function opcionesEvaluacion() {
  return opciones;
}

export function enModoEvaluacion() {
  return activo;
}

/** ¿Puede el juego mostrar cuál era la respuesta correcta tras un fallo (resaltarla, «Era X», pista, explicación)? No en evaluación. */
export function revelarCorrecta() {
  return !activo;
}

// Ayuda «cómo se responde»: cada juego publica su instrucción y la plataforma la muestra arriba (el iframe se la manda a Vue).
let oyentesAyuda = [];
let ultimaAyuda = null;

/** Se suscribe a la ayuda de la plantilla en curso (recibe también la última ya publicada). Devuelve la función para darse de baja. */
export function alPublicarAyuda(fn) {
  oyentesAyuda.push(fn);
  if (ultimaAyuda) fn(ultimaAyuda);
  return () => {
    oyentesAyuda = oyentesAyuda.filter((f) => f !== fn);
  };
}

/** Un juego publica su instrucción y reglas ya limpias (sin «juego» ni rachas). */
export function publicarAyuda({ titulo = '', instruccion = '', reglas = [] } = {}) {
  const limpiar = (t) => quitarRacha(textoDeEvaluacion(String(t || ''))).trim();
  ultimaAyuda = {
    titulo: limpiar(titulo),
    instruccion: limpiar(instruccion),
    reglas: reglasSinRacha(Array.isArray(reglas) ? reglas : []).map(limpiar).filter(Boolean),
  };
  oyentesAyuda.forEach((f) => f(ultimaAyuda));
}

// Formas con que los juegos hablan de rachas: « · racha de 3», « · 3 seguidos», « Mejor racha: 3 seguidas.»,
// « Racha máxima: 3.», « Mejor combo: ×3.», «Combo ×3. », « · ¡3 seguidos!».
const FORMAS_RACHA = [
  /\s*·\s*¡?(?:racha\s+(?:de|×|x)\s*[\d.,]+|[\d.,]+\s+seguid[oa]s|combo\s*[×x]\s*[\d.,]+)!?/gi,
  /\s*·?\s*(?:mejor\s+(?:racha|combo)|racha\s+máxima):\s*[×x]?\s*[\d.,]+(?:\s+[a-záéíóúñ]+)?(?:\s+seguid[oa]s)?\.?/gi,
  /\bcombo\s*[×x]\s*[\d.,]+\.\s*/gi,
];

/** Quita de un texto de juego lo que habla de rachas o combos. Si no es texto, lo devuelve igual. */
export function quitarRacha(texto) {
  if (typeof texto !== 'string') return texto;
  let t = texto;
  for (const forma of FORMAS_RACHA) t = t.replace(forma, '');
  t = t.replace(/\s*(?:🛡️?\s*)?¡?Tu escudo te protegió!?\.?/gi, '').replace(/🔥/g, '').replace(/¡\s*!/g, '');
  return t.replace(/\s{2,}/g, ' ').trim();
}

// Textos que, solos en su cajita, son un adorno de racha: «🔥 ×1.5», «¡3 seguidas!», «Racha de 4», «🛡️ Escudo con 5 seguidas», «¡ESCUDO!».
const SOLO_RACHA = [
  /^(?:🔥\s*)?×\s*[\d.,]+$/,
  /^🔥$/,
  /^(?:🔥\s*)?¡?\d+\s+seguid[oa]s!?$/i,
  /^(?:🔥\s*)?racha(?:\s+(?:de|máxima:?)\s*[\d.,]+)?!?$/i,
  /^(?:🛡️?\s*)?¡?(?:tu\s+)?escudo(?:\s+con\s+\d+\s+seguid[oa]s|\s+te\s+protegió)?!?$/i,
  /^🛡️?$/,
];

/** ¿Este texto, solo en su cajita, es un chip de racha, combo o escudo? (para ocultar la cajita entera) */
export function esTextoDeRacha(texto) {
  if (typeof texto !== 'string') return false;
  const t = texto.replace(/\s+/g, ' ').trim();
  return t.length > 0 && t.length <= 40 && SOLO_RACHA.some((forma) => forma.test(t));
}

/** Reglas de la portada sin las que hablan de rachas, combos o escudos («Racha = más puntos», «Sube el combo», «Escudo con 5 seguidas»…). */
export function reglasSinRacha(reglas) {
  return Array.isArray(reglas) ? reglas.filter((r) => !/racha|combo|seguid[oa]s|escudo|más puntos|bonus|estrellas/i.test(String(r))) : reglas;
}

// Palabras de «juego» que el estudiante no debe ver: en la plataforma esto es una evaluación.
// Orden importa: primero las frases completas, al final las palabras sueltas.
const CAMBIOS_TEXTO = [
  [/Listo para jugar/g, 'Listo para empezar'],
  [/Jugar (?:de nuevo|otra vez)/g, 'Intentar de nuevo'],
  [/Jugar tocando(?: la pantalla)?/g, 'Responder tocando la pantalla'],
  [/Jugar con la cámara/g, 'Responder con la cámara'],
  [/¡A jugar!/g, '¡A empezar!'],
  [/¡Buen juego!/g, '¡Buen trabajo!'],
  [/Terminar partida/g, 'Terminar evaluación'],
  [/Juego en pausa/g, 'Evaluación en pausa'],
  [/^\s*Jugar\s*$/g, 'Empezar'],
  [/\bjugando\b/g, 'respondiendo'],
  [/\bJugando\b/g, 'Respondiendo'],
  [/\bjugar\b/g, 'responder'],
  [/\bJugar\b/g, 'Responder'],
  [/\bjuegos\b/g, 'evaluaciones'],
  [/\bjuego\b/g, 'evaluación'],
  [/\bJuegos\b/g, 'Evaluaciones'],
  [/\bJuego\b/g, 'Evaluación'],
  [/\bpartidas\b/g, 'intentos'],
  [/\bpartida\b/g, 'intento'],
  [/\bPartida\b/g, 'Intento'],
];

/** Cambia las palabras de «juego» por las de evaluación. Lo que no es texto se devuelve igual. */
export function textoDeEvaluacion(texto) {
  if (typeof texto !== 'string' || !texto) return texto;
  let t = texto;
  for (const [forma, nuevo] of CAMBIOS_TEXTO) t = t.replace(forma, nuevo);
  return t;
}
