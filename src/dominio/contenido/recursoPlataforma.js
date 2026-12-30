// Recursos didácticos de la Plataforma Prolipa: convierte las preguntas del Banco (ya limpias por el
// servidor) en la actividad de una plantilla. Reglas puras, sin React ni navegador.
//
// Entrada (la manda la plataforma):
//   recurso   { tipo, titulo, config?, puntaje_max? }
//   preguntas [{ formato:'opcion', pregunta, opciones[], correcta }, { formato:'vf', pregunta, verdadero }]
//   plantilla el objeto `nuevo` del tipo (formularios.jsx), con sus valores por defecto

const MAX_OPCIONES = 4;
const CLAVES = ['preguntas', 'rondas', 'afirmaciones', 'pares', 'palabras'];

// Máximo de preguntas que admite cada plantilla (las demás aceptan hasta 50).
export const MAX_POR_TIPO = { unir: 6, memoria: 8, 'sopa-letras': 12, ahorcado: 15, laberinto: 25, 'camara-portales': 25, 'voz-laberinto': 25 };
// Largo máximo del enunciado y de la respuesta para que quepan en una carta de «parejas».
export const MAX_ENUNCIADO_PAR = 80;
export const MAX_RESPUESTA_PAR = 45;

const clon = (o) => JSON.parse(JSON.stringify(o));

/** Qué formato de datos usa una plantilla: 'preguntas' | 'rondas' | 'afirmaciones' | null. */
export function claveDePlantilla(plantilla) {
  return CLAVES.find((c) => Array.isArray(plantilla?.[c])) || null;
}

/** Deja como máximo 4 opciones y siempre conserva la correcta (las demás, en su orden original). */
export function limitarOpciones(opciones, correcta, max = MAX_OPCIONES) {
  if (opciones.length <= max) return { opciones: [...opciones], correcta };
  const incorrectas = opciones.map((texto, i) => ({ texto, i })).filter((o) => o.i !== correcta);
  const quedan = incorrectas.slice(0, max - 1);
  const elegidas = [...quedan.map((o) => o.i), correcta].sort((a, b) => a - b);
  return { opciones: elegidas.map((i) => opciones[i]), correcta: elegidas.indexOf(correcta) };
}

function aRonda(p) {
  if (p.formato === 'vf') return { pregunta: p.pregunta, opciones: ['Verdadero', 'Falso'], correcta: p.verdadero ? 0 : 1 };
  if (p.formato === 'opcion') {
    const { opciones, correcta } = limitarOpciones(p.opciones, p.correcta);
    return { pregunta: p.pregunta, opciones, correcta };
  }
  return null;
}

// Parejas (unir / memoria): enunciado ↔ respuesta correcta. Solo preguntas de opciones con textos cortos.
export function aPar(p) {
  if (p.formato !== 'opcion') return null;
  const resp = p.opciones?.[p.correcta];
  if (!p.pregunta || !resp || p.pregunta.length > MAX_ENUNCIADO_PAR || resp.length > MAX_RESPUESTA_PAR) return null;
  return [p.pregunta, resp];
}

// Palabras (sopa de letras, ahorcado): la respuesta correcta es la palabra y el enunciado es su pista.
// Una pregunta con VARIAS correctas (formato «multiple») aporta una palabra por cada correcta.
const SOLO_LETRAS = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+$/;
export function palabrasDe(p, tipo) {
  if (!p.pregunta) return [];
  const lista = p.formato === 'opcion' ? [p.opciones?.[p.correcta]] : p.formato === 'multiple' ? p.correctas || [] : [];
  const out = [];
  for (const t of lista) {
    const w = String(t ?? '').trim().replace(/\s+/g, ' ');
    const letras = w.replace(/ /g, '');
    if (tipo === 'ahorcado' ? !(SOLO_LETRAS.test(w) && w.length >= 2 && w.length <= 14) : !(SOLO_LETRAS.test(letras) && letras.length >= 2 && letras.length <= 12)) continue;
    out.push({ palabra: w, pista: p.pregunta });
  }
  return out;
}

/** Laberintos × llaves que caben en `n` preguntas (cada llave pide una; hasta 5 × 5). */
export function repartirLaberintos(n) {
  let mejor = { laberintos: 1, llaves: 1 };
  let mejorProd = 0;
  for (let l = 1; l <= 5; l++) {
    for (let k = 1; k <= 5; k++) {
      const prod = l * k;
      if (prod > n) continue;
      const mejora = prod > mejorProd || (prod === mejorProd && Math.abs(l - k) < Math.abs(mejor.laberintos - mejor.llaves));
      if (mejora) { mejor = { laberintos: l, llaves: k }; mejorProd = prod; }
    }
  }
  return { ...mejor, total: mejorProd };
}

// Una pregunta de opciones no se puede mostrar como afirmación; solo las de verdadero o falso.
const aAfirmacion = (p) => (p.formato === 'vf' ? { texto: p.pregunta, verdadero: p.verdadero } : null);

/**
 * Arma la actividad jugable.
 * @returns {{ actividad: object|null, usadas: number, omitidas: number, error?: string }}
 */
export function armarActividad(recurso, preguntas, plantilla) {
  const clave = claveDePlantilla(plantilla) || (recurso?.tipo === 'ahorcado' ? 'palabras' : null);
  if (!clave) return { actividad: null, usadas: 0, omitidas: preguntas?.length || 0, error: 'Esta plantilla no usa preguntas del Banco.' };

  const convertir = clave === 'afirmaciones' ? aAfirmacion : clave === 'pares' ? aPar : aRonda;
  let items;
  let pistas = null;
  if (clave === 'palabras') {
    // Una entrada por palabra (sin repetir); la pista es el enunciado de su pregunta.
    const vistas = new Set();
    const lista = [];
    for (const p of preguntas || []) for (const x of palabrasDe(p, recurso?.tipo)) {
      const k = x.palabra.toLowerCase().replace(/ /g, '');
      if (!vistas.has(k)) { vistas.add(k); lista.push(x); }
    }
    items = lista;
  } else {
    items = (preguntas || []).map(convertir).filter(Boolean);
  }
  if (clave === 'pares') {
    // Dos parejas con la misma respuesta no se pueden distinguir: se queda la primera.
    const vistas = new Set();
    items = items.filter(([, r]) => (vistas.has(r.toLowerCase()) ? false : vistas.add(r.toLowerCase())));
  }
  const tope = MAX_POR_TIPO[recurso?.tipo];
  if (tope && items.length > tope) items = items.slice(0, tope);
  // Laberinto (y sus ids antiguos de portales y de voz): una pregunta por llave (laberintos × llaves).
  let extra = {};
  if (recurso?.tipo === 'laberinto' || recurso?.tipo === 'camara-portales' || recurso?.tipo === 'voz-laberinto') {
    const r = repartirLaberintos(items.length);
    items = items.slice(0, r.total);
    extra = { laberintos: r.laberintos, llaves: r.llaves };
  }
  if (clave === 'palabras') {
    if (recurso?.tipo === 'ahorcado') { pistas = null; items = items.map((x) => `${x.palabra}: ${x.pista}`); }
    else { pistas = Object.fromEntries(items.map((x) => [x.palabra.toUpperCase().replace(/ /g, ''), x.pista])); items = items.map((x) => x.palabra); }
  }
  if (!items.length) return { actividad: null, usadas: 0, omitidas: preguntas?.length || 0, error: 'Ninguna pregunta sirve para esta plantilla.' };

  const config = recurso?.config && typeof recurso.config === 'object' && !Array.isArray(recurso.config) ? recurso.config : {};
  const actividad = {
    ...clon(plantilla),
    ...clon(config),
    tipo: recurso.tipo,
    titulo: recurso.titulo || plantilla.titulo || 'Recurso didáctico',
    ...extra,
    [clave]: items,
    ...(clave === 'palabras' && recurso?.tipo === 'ahorcado' ? { rondas: Math.min(15, Math.max(3, items.length)) } : {}),
    ...(pistas ? { pistasPalabras: pistas, instruccion: 'Encuentra la respuesta de cada pista. Arrastra el dedo desde la primera hasta la última letra.' } : {}),
  };
  if (Number.isFinite(Number(recurso.puntaje_max)) && Number(recurso.puntaje_max) >= 1) actividad.puntajeMax = Math.min(10, Number(recurso.puntaje_max));
  return { actividad, usadas: items.length, omitidas: (preguntas?.length || 0) - items.length };
}
