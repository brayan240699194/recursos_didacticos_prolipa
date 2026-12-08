// Pesca submarina: movimiento del anzuelo y de los peces en función del tiempo (funciones puras, sin DOM).
// Unidades: píxeles lógicos de la escena (viewBox) y segundos.

export const ESCENA = {
  ancho: 360,
  alto: 500,
  superficie: 92, // línea del agua
  anzueloX: 180, // el anzuelo cuelga siempre en el centro
  anzueloArriba: 112, // punto más alto del recorrido (justo bajo el agua)
  anzueloAbajo: 448, // punto más bajo (sobre la arena)
  periodoAnzuelo: 7, // s que tarda en bajar y volver a subir
};

/** Mitad del ancho/alto de la zona de contacto de un pez (generosa para manos pequeñas). */
export const CONTACTO = { rx: 64, ry: 34 };

/** Margen horizontal: el centro del pez nunca sale de [margen, ancho - margen]. */
export const MARGEN_PEZ = 72;

/** Profundidad del anzuelo: baja y sube con suavidad (coseno), empezando arriba en t = 0. */
export function anzueloY(t, escena = ESCENA) {
  const { anzueloArriba: a, anzueloAbajo: b, periodoAnzuelo: p } = escena;
  return a + ((b - a) * (1 - Math.cos((2 * Math.PI * t) / p))) / 2;
}

/** Profundidad (y) de los carriles de `n` peces: más juntos cuando hay pocos, siempre al alcance del anzuelo. */
export function carriles(n, escena = ESCENA) {
  const k = Math.max(1, Math.min(4, n));
  const recorte = (4 - k) * 25;
  const arriba = escena.anzueloArriba + 48 + recorte;
  const abajo = escena.anzueloAbajo - 38 - recorte;
  if (k === 1) return [(arriba + abajo) / 2];
  return Array.from({ length: k }, (_, i) => Math.round(arriba + ((abajo - arriba) * i) / (k - 1)));
}

const PERIODOS = [10, 12.5, 15, 17.5]; // s por ida y vuelta: velocidades tranquilas y distintas

/**
 * Crea los parámetros de `n` peces (uno por carril). `aleatorio` permite pruebas deterministas.
 * Cada pez: { y, periodo, fase, min, max, balanceo }.
 */
export function crearPeces(n, aleatorio = Math.random, escena = ESCENA) {
  const ys = carriles(n, escena);
  const periodos = [...PERIODOS];
  // mezcla los periodos para que el pez rápido no esté siempre arriba
  for (let i = periodos.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [periodos[i], periodos[j]] = [periodos[j], periodos[i]];
  }
  return ys.map((y, i) => ({
    y,
    periodo: periodos[i % periodos.length],
    // fases repartidas (+ algo de azar) para que no naden todos juntos
    fase: ((i / ys.length) + aleatorio() * 0.25) * 2 * Math.PI,
    min: MARGEN_PEZ,
    max: escena.ancho - MARGEN_PEZ,
    balanceo: aleatorio() * 2 * Math.PI,
  }));
}

/**
 * Posición de un pez en el instante t: va y viene entre min y max, frenando suave en los bordes.
 * Devuelve { x, y, dir, giro } — dir: 1 → derecha, -1 → izquierda; giro: -1..1 (escala X para voltear suave).
 */
export function posicionPez(pez, t) {
  const th = (2 * Math.PI * t) / pez.periodo + pez.fase;
  const x = pez.min + ((pez.max - pez.min) * (1 - Math.cos(th))) / 2;
  const s = Math.sin(th);
  const y = pez.y + 4 * Math.sin(t * 1.4 + pez.balanceo);
  return { x, y, dir: s >= 0 ? 1 : -1, giro: Math.max(-1, Math.min(1, s * 5)) };
}

/** ¿El anzuelo (punto) toca la zona elíptica del pez? */
export function enContacto(anzuelo, pez, radios = CONTACTO) {
  const dx = (anzuelo.x - pez.x) / radios.rx;
  const dy = (anzuelo.y - pez.y) / radios.ry;
  return dx * dx + dy * dy <= 1;
}

/**
 * Índice del pez que toca el anzuelo (el más cercano si hubiera varios) o -1.
 * `posiciones` puede contener null (peces que ya no están: escaparon).
 */
export function pezEnAnzuelo(anzuelo, posiciones, radios = CONTACTO) {
  let mejor = -1;
  let dMejor = Infinity;
  posiciones.forEach((p, i) => {
    if (!p || !enContacto(anzuelo, p, radios)) return;
    const d = ((anzuelo.x - p.x) / radios.rx) ** 2 + ((anzuelo.y - p.y) / radios.ry) ** 2;
    if (d < dMejor) {
      dMejor = d;
      mejor = i;
    }
  });
  return mejor;
}

/** Puntos por pez correcto: 10 base, la racha multiplica (×1, ×1.5, ×2… hasta ×3). */
export function puntosPesca(racha) {
  return Math.round(10 * Math.min(3, 1 + (Math.max(1, racha) - 1) * 0.5));
}

/** Suavizado de entrada-salida (0..1 → 0..1). */
export const suave = (p) => {
  const q = Math.max(0, Math.min(1, p));
  return q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
};
