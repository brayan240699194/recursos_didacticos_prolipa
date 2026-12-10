// Lógica pura de «Ordena la secuencia con la pinza»: agarrar cada etapa y soltarla en su casillero numerado.
// Las etapas salen de un proceso preparado (el mismo catálogo de «Ciclos y procesos») o las escribe el docente.

import { NOMBRES_PROCESO, PROCESOS, desordenar, etapasPropias } from './ciclosLogica.js';
import { elegir, opcionDe } from './rondasComun.js';

export const VIDAS_SECUENCIA = 3;
export const MIN_ETAPAS = 3;
export const MAX_ETAPAS = 6;
export { NOMBRES_PROCESO };

export function configDe(actividad = {}) {
  return {
    proceso: opcionDe(actividad.proceso, NOMBRES_PROCESO, 'todos'),
    propias: etapasPropias(actividad).slice(0, MAX_ETAPAS),
    nombrePropio: String(actividad.nombreProceso || '').trim() || 'Mi proceso',
  };
}

export function problemasSecuenciaPinza(actividad = {}) {
  const escritas = (Array.isArray(actividad.pasos) ? actividad.pasos : []).filter((t) => String(t ?? '').trim());
  if (!escritas.length) return [];
  const n = etapasPropias(actividad).length;
  if (n < MIN_ETAPAS) return [`escribe al menos ${MIN_ETAPAS} etapas distintas, en orden (de la primera a la última)`];
  if (n > MAX_ETAPAS) return [`el máximo es ${MAX_ETAPAS} etapas para que quepan en la pantalla`];
  return [];
}

/** { nombre, etapas: [[emoji, texto]] en el orden correcto, orden: posiciones de las tarjetas (siempre desordenadas) }. */
export function generarPartida(cfg, r = Math.random) {
  const propio = cfg.propias.length >= MIN_ETAPAS;
  const p = propio ? { nombre: cfg.nombrePropio, etapas: cfg.propias } : cfg.proceso === 'todos' ? elegir(Object.values(PROCESOS), r) : PROCESOS[cfg.proceso];
  return { nombre: p.nombre, etapas: p.etapas, orden: desordenar(p.etapas.length, r) };
}

/** Centro del casillero k (el casillero 0 es el primer paso). Coordenadas 0-1 de la escena. */
export const posRanura = (k, n) => ({ x: (k + 0.5) / n, y: 0.22 });
export const ALTO_RANURAS = 0.46; // los casilleros ocupan la parte de arriba de la escena

/** Dónde empieza cada tarjeta: filas abajo (una sola fila con 3 o menos). */
export function posCartaInicial(j, n) {
  if (n <= 3) return { x: (j + 0.5) / n, y: 0.8 };
  const porFila = Math.ceil(n / 2);
  return { x: (Math.floor(j / 2) + 0.5) / porFila, y: 0.64 + (j % 2) * 0.2 };
}

/** Casillero bajo un punto (o -1 si está fuera de la fila de casilleros). */
export function ranuraBajo(x, y, n) {
  if (y >= ALTO_RANURAS || x < 0 || x > 1) return -1;
  return Math.min(n - 1, Math.max(0, Math.floor(x * n)));
}

/** Tarjeta libre más cercana a un punto, dentro del radio (o -1). `pos[i]` = posición de la tarjeta de rango i. */
export function tarjetaCercana(pos, colocadas, x, y, radio = 0.18) {
  let mejor = -1;
  let md = radio;
  pos.forEach((p, i) => {
    if (colocadas.has(i)) return;
    const d = Math.hypot((p.x - x) * 4, (p.y - y) * 3) / 4;
    if (d < md) { md = d; mejor = i; }
  });
  return mejor;
}

/** Soltar la tarjeta de rango `rango` en el casillero `ranura`: 'ocupada' (no cuenta), 'bien' o 'mal'. */
export function evaluarColocacion(rango, ranura, colocadas) {
  if (colocadas.has(ranura)) return 'ocupada';
  return rango === ranura ? 'bien' : 'mal';
}

export const textoPista = (etapas, colocadas) => {
  const siguiente = etapas.findIndex((_, i) => !colocadas.has(i));
  return siguiente < 0 ? '' : siguiente === 0 ? '¿Con qué etapa empieza todo?' : `Ya está «${etapas[siguiente - 1][1].toLowerCase()}». ¿Qué pasa después?`;
};
