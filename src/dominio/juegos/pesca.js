// Pesca submarina: movimiento del anzuelo y de los peces en función del tiempo (funciones puras, sin DOM).
// Unidades: píxeles lógicos de la escena (viewBox) y segundos.

export const ESCENA = {
  ancho: 540,
  alto: 500,
  superficie: 92, // línea del agua
  anzueloX: 270, // posición horizontal inicial del anzuelo (el estudiante lo mueve)
  anzueloArriba: 112, // punto más alto del recorrido (justo bajo el agua)
  anzueloAbajo: 448, // punto más bajo (sobre la arena)
  margenAnzuelo: 30, // el anzuelo no sale de [margen, ancho - margen]
};

/**
 * Escena (mundo) para un área de pantalla con proporción `ratio` = ancho / alto.
 * - Pantalla ancha (ratio ≥ 1): alto fijo y más ancho (hasta 780): los peces nadan más lejos.
 * - Pantalla muy ancha y baja (ratio ≥ 1,9: celular en horizontal): también menos alto (400), para que todo se vea más grande.
 * - Pantalla alta (celular vertical): ancho 400 y más profundidad (hasta 780); los peces se dibujan al 80 % (`escalaPez`)
 *   y nadan en un recorrido más corto (`margenPez`).
 * Lo que sobre lo rellena el decorado, que se dibuja más allá de la escena.
 */
export function mundoPesca(ratio) {
  const r = Number.isFinite(ratio) && ratio > 0 ? ratio : ESCENA.ancho / ESCENA.alto;
  if (r >= 1.9) {
    const ancho = Math.round(Math.max(ESCENA.ancho, Math.min(780, 400 * r)) / 2) * 2;
    return { ...ESCENA, ancho, alto: 400, superficie: 72, anzueloX: ancho / 2, anzueloArriba: 92, anzueloAbajo: 348, escalaPez: 0.85, margenPez: MARGEN_PEZ };
  }
  if (r >= 1) {
    const ancho = Math.round(Math.max(ESCENA.ancho, Math.min(780, ESCENA.alto * r)) / 2) * 2;
    return { ...ESCENA, ancho, anzueloX: ancho / 2, escalaPez: 1, margenPez: MARGEN_PEZ };
  }
  const ancho = 400;
  const alto = Math.round(Math.max(ESCENA.alto, Math.min(780, ancho / r)) / 2) * 2;
  return { ...ESCENA, ancho, alto, anzueloX: ancho / 2, anzueloAbajo: alto - 52, escalaPez: 0.8, margenPez: 78 };
}

/** Mitad del ancho/alto de la zona de contacto de un pez (generosa para manos pequeñas). */
export const CONTACTO = { rx: 64, ry: 34 };

/**
 * Zona de toque de un pez (mitad del ancho y del alto, en unidades del mundo). Los peces se dibujan a `escalaPez` y en un
 * celular el mundo se achica: la zona nunca baja de `MIN_TOQUE_PX` píxeles de pantalla, así un pez pequeño sigue fácil de tocar.
 * `pxPorUnidad` = píxeles de pantalla por unidad del mundo.
 */
export const MIN_TOQUE_PX = { rx: 42, ry: 30 };
export function radiosToque(escalaPez = 1, pxPorUnidad = 1) {
  const px = Number.isFinite(pxPorUnidad) && pxPorUnidad > 0 ? pxPorUnidad : 1;
  return {
    rx: Math.max(CONTACTO.rx * escalaPez, MIN_TOQUE_PX.rx / px),
    ry: Math.max(CONTACTO.ry * escalaPez, MIN_TOQUE_PX.ry / px),
  };
}

/** Margen horizontal: el centro del pez nunca sale de [margen, ancho - margen]. */
export const MARGEN_PEZ = 100;

/** Posición inicial del anzuelo: centrado y a media profundidad. */
export function anzueloInicial(escena = ESCENA) {
  return { x: escena.anzueloX, y: Math.round((escena.anzueloArriba + escena.anzueloAbajo) / 2) };
}

/** El estudiante mueve el anzuelo: se mantiene dentro del agua y de los bordes de la escena. */
export function limitarAnzuelo(p, escena = ESCENA) {
  const x = Math.max(escena.margenAnzuelo, Math.min(escena.ancho - escena.margenAnzuelo, Number.isFinite(p.x) ? p.x : escena.anzueloX));
  const y = Math.max(escena.anzueloArriba, Math.min(escena.anzueloAbajo, Number.isFinite(p.y) ? p.y : escena.anzueloArriba));
  return { x, y };
}

/** El anzuelo sigue al dedo o al mouse con suavidad (vuelo rápido pero sin saltos). `dt` en segundos. */
export function acercarAnzuelo(actual, objetivo, dt, rapidez = 18) {
  const k = 1 - Math.exp(-Math.max(0, dt) * rapidez);
  return { x: actual.x + (objetivo.x - actual.x) * k, y: actual.y + (objetivo.y - actual.y) * k };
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

// s por ida y vuelta: velocidades tranquilas y distintas. Se escalan con el ancho para que la velocidad en pantalla
// no se dispare con la escena más ancha.
const ESCALA_NADO = 1.15; // recorrido más largo (340 en vez de 216): un poco más rápido, pero siempre tranquilo
const PERIODOS = [10, 12.5, 15, 17.5].map((p) => p * ESCALA_NADO);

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
    min: escena.margenPez ?? MARGEN_PEZ,
    max: escena.ancho - (escena.margenPez ?? MARGEN_PEZ),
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

/** Suavizado de entrada-salida (0..1 → 0..1). */
export const suave = (p) => {
  const q = Math.max(0, Math.min(1, p));
  return q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
};
