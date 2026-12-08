// «Detective de ortografía»: lógica pura (sin React ni navegador). Se prueba con node:test.
// Cada oración trae una palabra mal escrita. Las rondas alternan dos preguntas:
//  · «tocar»: se muestra la oración con el error y hay que tocar la palabra mal escrita;
//  · «elegir»: se muestra la oración con el error resaltado y hay que elegir cómo se escribe bien.
//
// Actividad: { tipo: 'detective-ortografia', titulo, instruccion, vidas?, oraciones: [
//   { frase: 'Mi tío tiene un campo de maíz.',  // la oración BIEN escrita
//     bien: 'campo',                            // la palabra de la frase que aparecerá mal escrita
//     mal: 'canpo',                             // cómo aparece escrita con el error
//     otras: ['cambo', 'kampo'],                // opcional: otras opciones incorrectas para «elegir»
//     regla: 'Antes de p y de b se escribe m.'  // opcional: se muestra al responder
//   } ] }
// Si no hay `otras`, la opción incorrecta de «elegir» es el propio error (`mal`).
import { mezclar } from '../comun/utilidades.js';

export const MAX_OPCIONES = 3;

const texto = (v) => (typeof v === 'string' ? v.trim() : '');
/** Palabra sin los signos pegados (¿ ¡ comillas, puntuación final). */
export const limpiarPalabra = (t = '') => String(t).replace(/^[¿¡"«“(]+|[.,;:!?"»”)…]+$/g, '');
const igual = (a, b) => a.toLocaleLowerCase('es') === b.toLocaleLowerCase('es');
const palabrasDe = (frase) => String(frase || '').split(/\s+/).filter(Boolean);

/** Posiciones (en la frase partida por espacios) donde está la palabra `bien`. */
function posiciones(frase, bien) {
  const b = texto(bien);
  if (!b) return [];
  return palabrasDe(frase).flatMap((t, k) => (igual(limpiarPalabra(t), b) ? [k] : []));
}

/** Respeta la mayúscula inicial: si la palabra original empieza en mayúscula, el error también. */
function conMayuscula(modelo, nueva) {
  const esMayus = modelo.charAt(0) !== modelo.charAt(0).toLocaleLowerCase('es');
  return esMayus ? nueva.charAt(0).toLocaleUpperCase('es') + nueva.slice(1) : nueva;
}

/** Errores de una oración (lista vacía si está bien). Sirve al panel y al validador. */
export function problemasOracion(o) {
  const p = [];
  const frase = texto(o?.frase);
  const bien = texto(o?.bien);
  const mal = texto(o?.mal);
  if (!frase) p.push('falta la frase');
  if (!bien) p.push('falta la palabra que aparecerá mal escrita ("bien")');
  if (!mal) p.push('falta cómo se escribe con el error ("mal")');
  if (bien && mal && igual(bien, mal)) p.push('"mal" es igual a "bien": el error debe ser distinto');
  if (frase && bien) {
    const n = posiciones(frase, bien).length;
    if (n === 0) p.push(`la palabra «${bien}» no está en la frase`);
    else if (n > 1) p.push(`la palabra «${bien}» aparece ${n} veces en la frase (debe aparecer una sola)`);
  }
  const otras = (Array.isArray(o?.otras) ? o.otras : []).map(texto).filter(Boolean);
  if (otras.length > MAX_OPCIONES - 1) p.push(`"otras" admite como máximo ${MAX_OPCIONES - 1} opciones`);
  if (new Set(otras.map((x) => x.toLocaleLowerCase('es'))).size !== otras.length) p.push('hay opciones repetidas en "otras"');
  if (bien && otras.some((x) => igual(x, bien))) p.push('"otras" no puede incluir la palabra correcta');
  return p;
}

/** La oración partida en palabras, con la palabra mal escrita ya cambiada: [{ t, mal, solo }]. */
export function partirOracion(o) {
  const donde = posiciones(o?.frase, o?.bien)[0];
  return palabrasDe(o?.frase).map((t, k) => {
    if (k !== donde) return { t, mal: false, solo: limpiarPalabra(t) };
    const limpia = limpiarPalabra(t);
    const desde = t.indexOf(limpia);
    const error = conMayuscula(limpia, texto(o.mal));
    const nuevo = t.slice(0, desde) + error + t.slice(desde + limpia.length);
    return { t: nuevo, mal: true, solo: error };
  });
}

/** Opciones de «elegir»: la correcta + hasta 2 incorrectas, sin repetir. */
export function opcionesDe(o, azar = mezclar) {
  const bien = texto(o?.bien);
  const otras = (Array.isArray(o?.otras) ? o.otras : []).map(texto).filter(Boolean);
  const malas = otras.length ? otras : [texto(o?.mal)];
  const vistas = new Set([bien.toLocaleLowerCase('es')]);
  const incorrectas = malas.filter((m) => m && !vistas.has(m.toLocaleLowerCase('es')) && vistas.add(m.toLocaleLowerCase('es')));
  return azar([bien, ...incorrectas].slice(0, MAX_OPCIONES));
}

/** Oraciones utilizables de una actividad (las mal formadas se ignoran). */
export function oracionesValidas(actividad) {
  return (Array.isArray(actividad?.oraciones) ? actividad.oraciones : []).filter((o) => problemasOracion(o).length === 0);
}

/**
 * Rondas de una partida: alternan «tocar» y «elegir» (la primera es «tocar»).
 * `azar` es el barajador (para pruebas repetibles); con `barajar: false` se respeta el orden escrito.
 */
export function rondasDetective(actividad, { azar = mezclar, barajar = true } = {}) {
  const orden = barajar ? azar(oracionesValidas(actividad)) : oracionesValidas(actividad);
  return orden.map((o, k) => {
    const partes = partirOracion(o);
    const base = { frase: texto(o.frase), bien: texto(o.bien), mal: texto(o.mal), regla: texto(o.regla), partes };
    if (k % 2 === 0) return { ...base, modo: 'tocar', objetivo: partes.findIndex((x) => x.mal) };
    const opciones = opcionesDe(o, barajar ? azar : (a) => a);
    return { ...base, modo: 'elegir', opciones, correcta: opciones.findIndex((x) => igual(x, base.bien)) };
  });
}
