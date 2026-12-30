// Carrera de carriles (runner) — lógica pura, sin DOM (fácil de probar).
// Profundidad z: 1 = horizonte (lejos) · 0 = la línea del corredor.
import { limitar } from '../comun/utilidades.js';

export const ESCENA_RUNNER = { ancho: 360, alto: 480, horizonte: 120, piso: 420, anchoCarril: 112 };
export const CARRILES = 3;
export const LLEGADA_MIN = 6; // s que tarda en llegar una respuesta corta (tiempo para leer)
export const LLEGADA_MAX = 18;

/** Factor de perspectiva: 1 en el corredor, 0.25 en el horizonte. */
export const perspectiva = (z) => 1 / (1 + 3 * limitar(z, 0, 1));

/** Proyecta una profundidad y un carril (puede ser fraccionario) a pantalla: { x, y, escala }. */
export function proyectar(z, carril, e = ESCENA_RUNNER) {
  const p = perspectiva(z);
  const t = (p - 0.25) / 0.75; // 0 en el horizonte, 1 en el corredor
  return { x: e.ancho / 2 + (carril - 1) * e.anchoCarril * p, y: e.horizonte + (e.piso - e.horizonte) * t, escala: p };
}

/**
 * Reparte la ronda en los 3 carriles: la correcta siempre está; con más de 3 opciones se eligen
 * 2 incorrectas al azar; con 2 opciones el carril libre lleva una valla.
 * Devuelve [{ tipo: 'opcion', indice } | { tipo: 'valla' }] de largo 3.
 */
export function repartirCarriles(nOpciones, correcta, rng = Math.random) {
  const incorrectas = Array.from({ length: nOpciones }, (_, k) => k).filter((k) => k !== correcta);
  for (let k = incorrectas.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [incorrectas[k], incorrectas[j]] = [incorrectas[j], incorrectas[k]];
  }
  const items = [{ tipo: 'opcion', indice: correcta }, ...incorrectas.slice(0, CARRILES - 1).map((indice) => ({ tipo: 'opcion', indice }))];
  while (items.length < CARRILES) items.push({ tipo: 'valla' });
  for (let k = items.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [items[k], items[j]] = [items[j], items[k]];
  }
  return items;
}

/** Dirección de un deslizamiento: -1 izquierda, 1 derecha, 0 nada (muy corto o vertical). */
export function direccionDeslizamiento(dx, dy, umbral = 30) {
  if (Math.abs(dx) < umbral || Math.abs(dx) < Math.abs(dy) * 1.2) return 0;
  return dx > 0 ? 1 : -1;
}

/** Cambia de carril sin salirse de la pista. */
export const moverCarril = (carril, dir) => limitar(carril + dir, 0, CARRILES - 1);

/**
 * Segundos que tardan en llegar las respuestas: más tiempo si el texto más largo es largo y tras cada fallo,
 * para que quien lee despacio no pierda por falta de tiempo. Entre LLEGADA_MIN y LLEGADA_MAX.
 */
export function segundosDeLlegada(opciones, fallos = 0) {
  const largo = Math.max(0, ...(opciones || []).map((o) => String(o ?? '').trim().length));
  const porTexto = Math.min(largo, 60) * 0.12;
  const porFallos = Math.min(Math.max(0, fallos), 4) * 1.2;
  return limitar(LLEGADA_MIN + porTexto + porFallos, LLEGADA_MIN, LLEGADA_MAX);
}
