// Configuración de los juegos en pareja. Vive en el currículo (`data.pareja`), así que se edita
// en el panel administrador y se publica, respalda y deshace como el resto del contenido.
//
//  pareja: {
//    visible: true,                      // false = nadie ve los juegos en pareja
//    juegos: {
//      cohetes: {
//        visible: true,
//        gradosOcultos: ['g1'],            // sin definir = los del juego (los de jóvenes, desde 8.º)
//        nombre, emoji, descripcion,       // vacíos = los del juego
//        cantidad: 8,                      // preguntas (o parejas en memoria) por partida
//        materias: ['matematica'],         // de dónde salen las preguntas ([] = todas)
//        preguntas: { todos: [{ pregunta, opciones, correcta }] }, // propias del docente (memoria usa `pares`)
//                                          // «todos» = para todos los grados que ven el juego; las claves
//                                          // de un grado (g1…) son de versiones anteriores y se siguen usando
//        soloPropias: false,               // true = no completa con las de las lecciones
//      }, …
//    }
//  }

/**
 * Valores por defecto y límites de cada juego (los límites respetan las reglas de Firestore).
 * `desde`: número de grado desde el que se muestra por defecto (juegos para jóvenes).
 */
export const AJUSTES_JUEGO = {
  cohetes: { emoji: '🚀', corto: 'duelo', tipo: 'preguntas', cantidad: 8, min: 4, max: 15, unidad: 'preguntas por partida' },
  cuerda: { emoji: '🪢', corto: 'cuerda', tipo: 'preguntas', cantidad: 30, min: 10, max: 40, unidad: 'preguntas como máximo' },
  memoria: { emoji: '🃏', corto: 'memoria', tipo: 'pares', cantidad: 6, min: 4, max: 8, unidad: 'parejas en el tablero' },
  raya: { emoji: '⭕', corto: 'tres en raya', tipo: 'preguntas', cantidad: 24, min: 12, max: 30, unidad: 'preguntas disponibles' },
  pulsador: { emoji: '🔔', corto: 'pulsador', tipo: 'preguntas', cantidad: 15, min: 9, max: 25, unidad: 'preguntas como máximo', desde: 8 },
  apuesta: { emoji: '🎲', corto: 'apuesta segura', tipo: 'preguntas', cantidad: 10, min: 6, max: 15, unidad: 'preguntas por partida', desde: 8 },
  territorios: { emoji: '🗺️', corto: 'territorios', tipo: 'preguntas', cantidad: 20, min: 16, max: 30, unidad: 'preguntas disponibles', desde: 8 },
};
export const ORDEN_JUEGOS = Object.keys(AJUSTES_JUEGO);
/** Mínimo de propias para jugar con «solo mis preguntas». */
export const MINIMO_PROPIAS = { cohetes: 4, cuerda: 10, memoria: 4, raya: 9, pulsador: 9, apuesta: 6, territorios: 16 };

const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const acotar = (n, a) => (Number.isFinite(n) ? Math.min(a.max, Math.max(a.min, Math.round(n))) : a.cantidad);
const porGrado = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
/** Clave de las preguntas propias que valen para todos los grados. */
export const TODOS_LOS_GRADOS = 'todos';
const lista = (v) => (Array.isArray(v) ? v : []);
/** Propias que recibe un grado: las comunes y las que se escribieron solo para él. */
const propiasDe = (listas, gradoId) => [...lista(listas[TODOS_LOS_GRADOS]), ...(gradoId === TODOS_LOS_GRADOS ? [] : lista(listas[gradoId]))];

/** Grados ocultos por defecto: los juegos para jóvenes no se muestran antes de su grado. */
export function gradosOcultosPorDefecto(data, id) {
  const desde = AJUSTES_JUEGO[id]?.desde;
  if (!desde) return [];
  return (data?.grados || []).filter((g, i) => (Number(g.numero) || i + 1) < desde).map((g) => g.id);
}

/**
 * Configuración completa de un juego (con valores por defecto). Con `gradoId`, `preguntas` y
 * `pares` son las propias de ese grado; sin él, el objeto { grado: [...] } completo.
 */
export function configJuego(data, id, gradoId) {
  const a = AJUSTES_JUEGO[id] || AJUSTES_JUEGO.cohetes;
  const c = data?.pareja?.juegos?.[id] || {};
  const preguntas = porGrado(c.preguntas);
  const pares = porGrado(c.pares);
  return {
    visible: c.visible !== false,
    gradosOcultos: Array.isArray(c.gradosOcultos) ? c.gradosOcultos : gradosOcultosPorDefecto(data, id),
    nombre: texto(c.nombre),
    emoji: texto(c.emoji),
    descripcion: texto(c.descripcion),
    cantidad: acotar(Number(c.cantidad), a),
    materias: Array.isArray(c.materias) ? c.materias : [],
    preguntas: gradoId === undefined ? preguntas : propiasDe(preguntas, gradoId),
    pares: gradoId === undefined ? pares : propiasDe(pares, gradoId),
    soloPropias: c.soloPropias === true,
  };
}

/** ¿El módulo de juegos en pareja está activo? */
export const parejaActiva = (data) => data?.pareja?.visible !== false;

/** ¿Un juego se ofrece a un grado? */
export function juegoDisponible(data, id, gradoId) {
  if (!parejaActiva(data) || !AJUSTES_JUEGO[id]) return false;
  const c = configJuego(data, id);
  return c.visible && !c.gradosOcultos.includes(gradoId);
}

/** Ids de los juegos que ve un grado, en orden. */
export const juegosDelGrado = (data, gradoId) => ORDEN_JUEGOS.filter((id) => juegoDisponible(data, id, gradoId));

/** Texto de la tarjeta del inicio: emojis y nombres cortos de los juegos del grado. */
export function resumenPareja(data, gradoId) {
  const ids = juegosDelGrado(data, gradoId);
  const nombres = ids.map((id) => configJuego(data, id).nombre.toLowerCase() || AJUSTES_JUEGO[id].corto);
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0] || '';
  return { ids, emojis: ids.map((id) => configJuego(data, id).emoji || AJUSTES_JUEGO[id].emoji).join(''), lista };
}

/** Datos visibles de un juego (nombre, emoji y descripción con lo editado en el admin). */
export function presentarJuego(modulo, data) {
  const c = configJuego(data, modulo.id);
  return { ...modulo, nombre: c.nombre || modulo.nombre, emoji: c.emoji || modulo.emoji, descripcion: c.descripcion || modulo.descripcion };
}

/** Cambia la configuración de un juego y devuelve el currículo nuevo (sin claves vacías). */
export function conConfigJuego(data, id, cambios) {
  const actual = data?.pareja?.juegos?.[id] || {};
  const nuevo = { ...actual, ...cambios };
  const porDefecto = gradosOcultosPorDefecto(data, id);
  for (const [k, v] of Object.entries(nuevo)) {
    const objetoVacio = v && typeof v === 'object' && !Array.isArray(v) && !Object.values(v).some((x) => Array.isArray(x) && x.length);
    const vacio =
      v === '' ||
      v == null ||
      objetoVacio ||
      (k === 'gradosOcultos' ? Array.isArray(v) && [...v].sort().join() === [...porDefecto].sort().join() : Array.isArray(v) && !v.length) ||
      (k === 'visible' && v === true) ||
      (k === 'soloPropias' && v === false) ||
      (k === 'cantidad' && v === AJUSTES_JUEGO[id]?.cantidad);
    if (vacio) delete nuevo[k];
  }
  const juegos = { ...(data?.pareja?.juegos || {}), [id]: nuevo };
  if (!Object.keys(nuevo).length) delete juegos[id];
  return { ...data, pareja: { ...(data?.pareja || {}), juegos } };
}

/** Cambia las preguntas (o parejas) propias de un grado (o de todos, con `TODOS_LOS_GRADOS`). */
export function conPropiasDeGrado(data, id, gradoId, lista) {
  const campo = AJUSTES_JUEGO[id]?.tipo === 'pares' ? 'pares' : 'preguntas';
  const actual = { ...porGrado(data?.pareja?.juegos?.[id]?.[campo]) };
  if (Array.isArray(lista) && lista.length) actual[gradoId] = lista;
  else delete actual[gradoId];
  return conConfigJuego(data, id, { [campo]: actual });
}

/** Cambia si el módulo entero está activo. */
export function conParejaActiva(data, activa) {
  const { visible: _, ...resto } = data?.pareja || {};
  return { ...data, pareja: activa ? resto : { ...resto, visible: false } };
}

const esTexto = (x, max) => typeof x === 'string' && x.trim() && x.length <= max;

/** ¿Pregunta propia válida? (2 a 4 opciones, textos cortos para que la sala quepa en Firestore). */
export const preguntaValida = (p) =>
  Boolean(p) && esTexto(p.pregunta, 160) && Array.isArray(p.opciones) && p.opciones.length >= 2 && p.opciones.length <= 4 && p.opciones.every((o) => esTexto(o, 60)) && Number.isInteger(p.correcta) && p.correcta >= 0 && p.correcta < p.opciones.length;

/** ¿Pareja propia válida? */
export const parValido = (p) => Array.isArray(p) && p.length === 2 && p.every((x) => esTexto(x, 40)) && p[0].trim().toLowerCase() !== p[1].trim().toLowerCase();

/** Problemas de la configuración (para la validación antes de publicar). */
export function problemasPareja(data) {
  const out = [];
  const nombreGrado = (gid) => (gid === TODOS_LOS_GRADOS ? 'Tus preguntas' : data?.grados?.find((g) => g.id === gid)?.corto || gid);
  for (const id of ORDEN_JUEGOS) {
    const c = data?.pareja?.juegos?.[id];
    if (!c) continue;
    const nombre = c.nombre || AJUSTES_JUEGO[id].corto.replace(/^./, (x) => x.toUpperCase());
    const esPares = AJUSTES_JUEGO[id].tipo === 'pares';
    const listas = porGrado(esPares ? c.pares : c.preguntas);
    for (const [gid, lista] of Object.entries(listas)) {
      if (!Array.isArray(lista)) continue;
      const donde = `Juegos en pareja · ${nombre} · ${nombreGrado(gid)}`;
      lista.forEach((p, i) => {
        if (esPares ? !parValido(p) : !preguntaValida(p))
          out.push(esPares ? `${donde}: la pareja propia ${i + 1} está incompleta o repetida (hasta 40 letras por carta).` : `${donde}: la pregunta propia ${i + 1} está incompleta (pregunta de hasta 160 letras, 2 a 4 opciones de hasta 60).`);
      });
      const ok = lista.filter(esPares ? parValido : preguntaValida).length;
      if (c.soloPropias && ok && ok < MINIMO_PROPIAS[id]) out.push(`${donde}: con «solo mis ${esPares ? 'parejas' : 'preguntas'}» necesitas al menos ${MINIMO_PROPIAS[id]} (tienes ${ok}).`);
    }
  }
  return out;
}
