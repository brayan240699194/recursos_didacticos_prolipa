// «Decodificador de caja fuerte» — lógica pura, sin DOM (fácil de probar).
//
// Construcción de los anillos a partir de una ronda { opciones, correcta }:
//  · Modo «palabras»: si la respuesta correcta tiene 2 o 3 partes separadas por espacios, hay un anillo
//    por parte (el exterior es la primera palabra, el interior la última). Cada anillo contiene la
//    palabra correcta de esa posición + distractores: primero las palabras de las opciones incorrectas
//    en la misma posición y, si faltan, otras palabras de todas las opciones. Sin repetir, mezclados.
//    Si algún anillo quedara con menos de 2 elementos distintos, se usa el modo «opciones».
//  · Modo «opciones»: respuesta de 1 palabra/número (o de 4+ palabras): un solo anillo con las opciones
//    completas. Con pocas opciones se repiten los DISTRACTORES (nunca la correcta) hasta tener al menos
//    6 sectores, evitando que dos iguales queden juntos. Así solo hay una posición que abre.
//
// Ángulos: grados en sentido horario. El sector k de un anillo con n sectores está en k·(360/n) + giro.
// La ventana de lectura está arriba (0°): se lee el sector cuyo ángulo efectivo está más cerca de 0°.

export const MIN_SECTORES_UNICO = 6;
export const MAX_SECTORES = 8;
export const VISTA = { radioExterior: 160, radioCentro: 40, separacion: 4 };

const partes = (texto) => String(texto ?? '').trim().split(/\s+/).filter(Boolean);
const barajar = (a, aleatorio) => {
  const r = [...a];
  for (let k = r.length - 1; k > 0; k--) {
    const j = Math.floor(aleatorio() * (k + 1));
    [r[k], r[j]] = [r[j], r[k]];
  }
  return r;
};
const unicos = (arr) => [...new Set(arr)];

/** Máximo de sectores que caben en un anillo de radio medio `r` (≈ 52 px de cuerda por sector). */
export function sectoresQueCaben(rMedio) {
  return Math.max(3, Math.min(MAX_SECTORES, Math.floor((2 * Math.PI * rMedio) / 52)));
}

/** Radios [{ interior, exterior, medio }] para `cantidad` anillos (índice 0 = exterior). */
export function radiosAnillos(cantidad, vista = VISTA) {
  const total = vista.radioExterior - vista.radioCentro;
  const grosor = total / cantidad;
  return Array.from({ length: cantidad }, (_, k) => {
    const exterior = vista.radioExterior - k * grosor;
    const interior = exterior - grosor + vista.separacion;
    return { exterior, interior, medio: (exterior + interior) / 2, grosor: grosor - vista.separacion };
  });
}

/** Reordena para que no haya dos elementos iguales seguidos (también entre el último y el primero). */
export function separarRepetidos(items) {
  const r = [...items];
  for (let pasada = 0; pasada < 3; pasada++) {
    for (let k = 0; k < r.length; k++) {
      const sig = (k + 1) % r.length;
      if (r.length > 2 && r[k] === r[sig]) {
        const j = r.findIndex((x, m) => m !== k && m !== sig && x !== r[k] && r[(m - 1 + r.length) % r.length] !== r[k] && r[(m + 1) % r.length] !== r[k]);
        if (j >= 0) [r[sig], r[j]] = [r[j], r[sig]];
      }
    }
  }
  return r;
}

/**
 * Anillos de la ronda: { modo: 'palabras' | 'opciones', anillos: [{ items: string[], correcto: number }] }.
 * `correcto` = índice del sector que debe quedar en la ventana.
 */
export function construirAnillos(ronda, aleatorio = Math.random) {
  const opciones = (ronda?.opciones || []).map((o) => String(o));
  const correcta = opciones[ronda?.correcta] ?? opciones[0] ?? '';
  const palabras = partes(correcta);

  if (palabras.length >= 2 && palabras.length <= 3) {
    const radios = radiosAnillos(palabras.length);
    const incorrectas = opciones.filter((o, k) => k !== ronda.correcta).map(partes);
    const todas = unicos(opciones.flatMap(partes));
    const anillos = palabras.map((palabra, pos) => {
      const max = sectoresQueCaben(radios[pos].medio);
      const mismaPos = unicos(incorrectas.map((p) => p[pos]).filter(Boolean)).filter((w) => w !== palabra);
      const otras = barajar(todas.filter((w) => w !== palabra && !mismaPos.includes(w)), aleatorio);
      const distractores = [...barajar(mismaPos, aleatorio), ...otras].slice(0, Math.max(1, max - 1));
      const items = barajar([palabra, ...distractores], aleatorio);
      return { items, correcto: items.indexOf(palabra) };
    });
    if (anillos.every((a) => a.items.length >= 2)) return { modo: 'palabras', anillos };
  }

  const distractores = unicos(opciones.filter((o) => o !== correcta));
  let items = [correcta, ...distractores];
  if (distractores.length) {
    let k = 0;
    while (items.length < MIN_SECTORES_UNICO) items.push(distractores[k++ % distractores.length]);
  }
  items = separarRepetidos(barajar(items, aleatorio));
  return { modo: 'opciones', anillos: [{ items, correcto: items.indexOf(correcta) }] };
}

/** Normaliza un ángulo a (-180, 180]. */
export function normalizarDelta(d) {
  let r = ((d % 360) + 360) % 360;
  if (r > 180) r -= 360;
  return r;
}

/** Ángulo (grados, horario desde arriba) de un punto (x, y) relativo al centro. */
export const anguloDePunto = (x, y) => (Math.atan2(x, -y) * 180) / Math.PI;

/** Sector que queda en la ventana con el giro `giro` (grados) y `n` sectores. */
export function sectorEnVentana(giro, n) {
  const paso = 360 / n;
  return ((Math.round(-giro / paso) % n) + n) % n;
}

/** Giro más cercano a `giro` que deja un sector centrado (encaje magnético). */
export function encajar(giro, n) {
  const paso = 360 / n;
  return Math.round(giro / paso) * paso;
}

/** Giro más cercano a `giro` que deja el sector `k` en la ventana (sin dar vueltas de más). */
export function giroParaSector(giro, k, n) {
  const paso = 360 / n;
  const objetivo = -k * paso;
  return giro + normalizarDelta(objetivo - giro);
}

/** Texto que se lee en la ventana con los giros dados. */
export function lectura(anillos, giros) {
  return anillos.map((a, k) => a.items[sectorEnVentana(giros[k] || 0, a.items.length)]).join(' ');
}

/** ¿La combinación actual abre? */
export const combinacionCorrecta = (anillos, giros) => anillos.every((a, k) => sectorEnVentana(giros[k] || 0, a.items.length) === a.correcto);

/** Giros iniciales: cada anillo arranca en un sector al azar que NO sea el correcto (si se puede). */
export function girosIniciales(anillos, aleatorio = Math.random) {
  return anillos.map((a) => {
    const n = a.items.length;
    const libres = Array.from({ length: n }, (_, k) => k).filter((k) => k !== a.correcto);
    const k = libres.length ? libres[Math.floor(aleatorio() * libres.length)] : 0;
    return giroParaSector(0, k, n);
  });
}

/** Puntos al abrir: 100 base + hasta 50 de bonus si se abre rápido (fracción de tiempo restante 0..1). */
export function puntosApertura(fraccionRestante, racha = 1) {
  const bonus = Math.round(50 * Math.max(0, Math.min(1, fraccionRestante || 0)));
  return Math.round((100 + bonus) * (1 + Math.min(Math.max(0, racha - 1), 5) * 0.1));
}
