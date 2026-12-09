// Reglas puras para traer el banco de contenido del sistema Prolipa (base «local_prolipa») a la
// base de la app: limpieza de textos, serie del libro, asignatura del área, grado escrito a mano
// y clasificación de cada pregunta según sirva o no para un juego.
// Sin React, DOM ni acceso a bases de datos: lo usa scripts/bd-datos-prueba.mjs.

/** Área de Prolipa (area.idarea) → id de materia de la app. */
export const MATERIA_DE_AREA = Object.freeze({
  1: 'comunicacion',
  2: 'matematica',
  15: 'ciencia',
  14: 'sociales',
  9: 'arte',
  87: 'emprendimiento',
  71: 'quimica',
  68: 'biologia',
  85: 'fisica',
  86: 'filosofia',
  72: 'historia',
  84: 'civica',
});

/** Tipos de pregunta de Prolipa (tipos_preguntas.id_tipo_pregunta). */
export const TIPO_PREGUNTA = Object.freeze({ MULTIPLE: 1, CERRADA: 2, VF: 3, SIMPLE: 5, ABIERTA: 6 });

const ENTIDADES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'" };

/** Recorta, quita etiquetas HTML simples y colapsa espacios (conserva saltos de línea simples). */
export function limpiarTexto(t) {
  if (t == null) return '';
  return String(t)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:p|div|li)\b[^>]*>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(nbsp|amp|lt|gt|quot|#39|apos);/gi, (_, e) => ENTIDADES[e.toLowerCase()])
    .replace(/\r/g, '')
    .split('\n')
    .map((linea) => linea.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Como limpiarTexto y además quita el prefijo de la opción: «A) », «b. », «1) », «c- ». */
export function limpiarOpcion(t) {
  return limpiarTexto(t)
    .replace(/^(?:[a-z]|\d{1,2})(?:\)\s*|[.:-]\s+)/i, '')
    .trim();
}

// Palabras que indican que el texto antes del guion es una asignatura, no una serie.
const PALABRAS_ASIGNATURA = /\b(lengua|literatura|matem|ciencia|naturales|sociales|educaci|filosof|emprendimiento|qu[ií]mica|f[ií]sica|biolog|historia|ciudadan)/i;

/** «Sinapsis BG - Lengua 1» → «Sinapsis BG». Sin guion (o si es una asignatura) → null. */
export function serieDeNombre(nombreLibro) {
  const texto = limpiarTexto(nombreLibro).replace(/\n/g, ' ');
  const partes = texto.split(/\s+[-–—]\s+/);
  if (partes.length < 2) return null;
  const serie = partes[0].replace(/\s+/g, ' ').trim();
  if (!serie || PALABRAS_ASIGNATURA.test(serie)) return null;
  return serie;
}

/** id del área de Prolipa → id de materia de la app, o null si no se usa. */
export function materiaDeArea(idArea) {
  return MATERIA_DE_AREA[Number(idArea)] ?? null;
}

const ORDINALES = {
  primer: 1, primero: 1, primera: 1, segundo: 2, segunda: 2, tercer: 3, tercero: 3, tercera: 3,
  cuarto: 4, quinto: 5, sexto: 6, septimo: 7, setimo: 7, octavo: 8, noveno: 9, decimo: 10,
};
// Asignaturas que solo existen en Bachillerato: «Química 2» es 2.º BGU.
const SOLO_BGU = /\b(quimica|fisica|biologia|filosofia)\b/;

/**
 * Grado escrito a mano («8VO», «5 EGB», «Primer Grado», «2do BGU», «Segundo de Bachillerato»…)
 * → 'g1'…'g10' | 'bgu1'…'bgu3' | null. Inicial, preparatoria, textos ambiguos o basura → null.
 */
export function gradoDeTexto(texto) {
  if (texto == null) return null;
  const t = String(texto)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!t || /\b(inicial|incial|preparatori[ao]|nivel)\b/.test(t)) return null;

  const numeros = new Set();
  for (const palabra of t.split(' ')) {
    if (/^\d+$/.test(palabra)) numeros.add(Number(palabra));
    else if (ORDINALES[palabra]) numeros.add(ORDINALES[palabra]);
  }
  if (numeros.size !== 1) return null;
  const [n] = numeros;

  const esBgu = /\b(bgu|bach|bachillerato|bg)\b/.test(t) || SOLO_BGU.test(t);
  if (esBgu) return n >= 1 && n <= 3 ? `bgu${n}` : null;
  return n >= 1 && n <= 10 ? `g${n}` : null;
}

/**
 * ¿La pregunta sirve para un juego?
 * @param {{ tipo: number, enunciado: string, imagen?: string|null,
 *           opciones?: { texto: string, correcta: boolean|number, imagen?: string|null }[] }} p
 * @returns {{ estado: 'apta'|'revisar'|'descartada', observacion: string|null }}
 */
export function clasificarPregunta({ tipo, enunciado, imagen, opciones = [] } = {}) {
  const t = Number(tipo);
  if (t === TIPO_PREGUNTA.CERRADA || t === TIPO_PREGUNTA.ABIERTA) {
    return { estado: 'descartada', observacion: 'respuesta abierta: no sirve para juego' };
  }
  const texto = limpiarTexto(enunciado);
  if (!texto) return { estado: 'descartada', observacion: 'enunciado vacío' };
  if (/\.{4,}|…{2,}/.test(texto)) {
    return { estado: 'descartada', observacion: 'enunciado con líneas de puntos para completar' };
  }
  const conImagen = (x) => typeof x === 'string' && x.trim() !== '';
  if (conImagen(imagen) || opciones.some((o) => conImagen(o.imagen))) {
    return { estado: 'revisar', observacion: 'necesita imagen' };
  }

  const validas = opciones.filter((o) => limpiarOpcion(o.texto) !== '');
  const correctas = validas.filter((o) => Number(o.correcta) === 1 || o.correcta === true).length;
  const unaSola = t === TIPO_PREGUNTA.SIMPLE || t === TIPO_PREGUNTA.VF;

  if (unaSola && correctas === 0) return { estado: 'revisar', observacion: 'sin respuesta correcta' };
  if (unaSola && correctas > 1) return { estado: 'revisar', observacion: 'más de una respuesta correcta' };
  if (validas.length < 2) return { estado: 'revisar', observacion: 'menos de 2 opciones' };
  if (t === TIPO_PREGUNTA.MULTIPLE) {
    if (correctas === 1) return { estado: 'apta', observacion: null };
    if (correctas === 0) return { estado: 'revisar', observacion: 'sin respuesta correcta' };
    return { estado: 'revisar', observacion: 'varias correctas: revisar formato' };
  }
  return { estado: 'apta', observacion: null };
}

/**
 * Elige como máximo un libro por grado y materia: el que tenga más preguntas jugables.
 * @param {{ id: number, grado: string|null, materia: string|null, jugables: number }[]} libros
 * @returns {typeof libros} los elegidos, ordenados por grado y materia
 */
export function elegirLibros(libros) {
  const mejor = new Map();
  for (const l of libros) {
    if (!l.grado || !l.materia || !(l.jugables > 0)) continue;
    const clave = `${l.grado}|${l.materia}`;
    const actual = mejor.get(clave);
    if (!actual || l.jugables > actual.jugables || (l.jugables === actual.jugables && l.id < actual.id)) {
      mejor.set(clave, l);
    }
  }
  return [...mejor.values()].sort((a, b) => `${a.grado}|${a.materia}`.localeCompare(`${b.grado}|${b.materia}`));
}

/**
 * Elige hasta `porTipo` juegos de cada tipo con grado reconocido. Prefiere los que tienen más
 * elementos y, entre ellos, grados distintos.
 * @param {{ id: number, tipo: number, grado: string|null, elementos: number }[]} juegos
 */
export function elegirJuegos(juegos, porTipo = 4) {
  const porTipoMapa = new Map();
  for (const j of juegos) {
    if (!j.grado) continue;
    if (!porTipoMapa.has(j.tipo)) porTipoMapa.set(j.tipo, []);
    porTipoMapa.get(j.tipo).push(j);
  }
  const elegidos = [];
  for (const [, lista] of [...porTipoMapa].sort((a, b) => a[0] - b[0])) {
    lista.sort((a, b) => b.elementos - a.elementos || a.id - b.id);
    const tomados = [];
    const grados = new Set();
    for (const j of lista) {
      if (tomados.length >= porTipo) break;
      if (!grados.has(j.grado)) { tomados.push(j); grados.add(j.grado); }
    }
    for (const j of lista) {
      if (tomados.length >= porTipo) break;
      if (!tomados.includes(j)) tomados.push(j);
    }
    elegidos.push(...tomados);
  }
  return elegidos;
}

/** Estado del juego importado: 'apto' si tiene al menos un elemento. */
export function estadoJuego(elementos) {
  return elementos > 0 ? 'apto' : 'revisar';
}
