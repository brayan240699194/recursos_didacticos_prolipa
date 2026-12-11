// ============================================================================
//  Generadores de actividades con IA (definiciones puras, sin red).
//  Cada tipo describe: la consigna para la IA, el esquema JSON (formato
//  Gemini) y `armar`, que valida/limpia la respuesta y devuelve la actividad
//  lista para el currículo (o lanza un Error si no sirve).
// ============================================================================
import { mezclar } from '../comun/utilidades.js';

const S = { type: 'STRING' };
const I = { type: 'INTEGER' };
const B = { type: 'BOOLEAN' };
const arr = (items) => ({ type: 'ARRAY', items });
const obj = (properties, required = Object.keys(properties)) => ({ type: 'OBJECT', properties, required });
const d = (base, description) => ({ ...base, description });

const txt = (v) => String(v ?? '').trim();
const unicos = (lista) => [...new Set(lista.map(txt).filter(Boolean))];
const fallo = (que) => {
  throw new Error(`La IA no devolvió ${que} válidos. Intenta de nuevo o cambia el tema.`);
};
const minimo = (lista, n, que) => (lista.length >= n ? lista : fallo(que));
const quitarTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const VOC = 'áéíóúÁÉÍÓÚ';
/** Quita solo las tildes de las vocales (conserva ñ y ü). */
const sinTilde = (s) => s.replace(/[áéíóúÁÉÍÓÚ]/g, (c) => 'aeiouAEIOU'[VOC.indexOf(c)]);
const slug = (s, i) => quitarTildes(txt(s).toLowerCase()).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `c${i + 1}`;
const esEmoji = (s) => /\p{Extended_Pictographic}/u.test(s);

/** Idioma de voz según la asignatura (inglés → en-US). */
export const idiomaDe = (materia = '') => (/ingl[eé]s|english/i.test(materia) ? 'en-US' : 'es-EC');

// ---- preguntas de opción múltiple (base de varios juegos) ----
const PREGUNTA = obj({
  pregunta: S,
  opciones: arr(S),
  correcta: d(I, 'Índice (desde 0) de la opción correcta.'),
  explicacion: d(S, 'Por qué es correcta, en 1-2 frases sencillas.'),
});
const ESQ_PREGUNTAS = obj({ preguntas: arr(PREGUNTA) });

/** Limpia preguntas: opciones únicas, correcta válida y posición mezclada. */
export function limpiarPreguntas(lista, { max = 99, maxOpc = 4, maxLargo = Infinity } = {}) {
  const ok = [];
  for (const p of lista || []) {
    const ops = (p?.opciones || []).map(txt).filter(Boolean);
    if (!txt(p?.pregunta) || !Number.isInteger(p?.correcta) || p.correcta < 0 || p.correcta >= ops.length) continue;
    const correcta = ops[p.correcta];
    const resto = unicos(ops.filter((o, i) => i !== p.correcta && o !== correcta)).slice(0, maxOpc - 1);
    if (!resto.length || [correcta, ...resto].some((o) => [...o].length > maxLargo)) continue;
    const m = mezclar([correcta, ...resto]);
    ok.push({ pregunta: txt(p.pregunta), opciones: m, correcta: m.indexOf(correcta), ...(txt(p.explicacion) ? { explicacion: txt(p.explicacion) } : {}) });
  }
  return ok.slice(0, max);
}

const juegoPreguntas = (tipo, { maxOpc = 4, maxLargo, campo = 'preguntas', extra = '' }) => ({
  consigna: (n) =>
    `Genera exactamente ${n} preguntas con ${maxOpc === 3 ? '3' : '3 o 4'} opciones y UNA correcta.${maxLargo ? ` Cada opción tiene como máximo ${maxLargo} caracteres (una palabra, número o emoji).` : ''} ${extra}`.trim(),
  esquema: ESQ_PREGUNTAS,
  armar: (j, { titulo, cantidad }) => ({
    tipo,
    titulo,
    [campo]: minimo(limpiarPreguntas(j.preguntas, { max: cantidad, maxOpc, maxLargo }), 1, 'preguntas'),
  }),
});

// ---- tipos ----
export const GENERADORES = {
  // ---------- Preguntas ----------
  'opcion-multiple': { grupo: 'Preguntas', icono: '🔘', nombre: 'Opción múltiple', sub: '4 opciones, una correcta', unidad: 'preguntas', ...juegoPreguntas('opcion-multiple', {}) },
  desliza: {
    grupo: 'Preguntas', icono: '✅', nombre: 'Verdadero o falso', sub: 'Afirmaciones para deslizar', unidad: 'afirmaciones',
    consigna: (n) => `Genera exactamente ${n} afirmaciones para verdadero o falso (aprox. mitad verdaderas y mitad falsas). Frases cortas, claras y sin ambigüedad.`,
    esquema: obj({ afirmaciones: arr(obj({ texto: S, verdadero: B, explicacion: d(S, 'Por qué es verdadera o falsa, 1-2 frases.') })) }),
    armar: (j, { titulo, cantidad }) => ({
      tipo: 'desliza',
      titulo,
      afirmaciones: minimo(
        (j.afirmaciones || []).filter((x) => txt(x?.texto) && typeof x.verdadero === 'boolean').slice(0, cantidad)
          .map((x) => ({ texto: txt(x.texto), verdadero: x.verdadero, ...(txt(x.explicacion) ? { explicacion: txt(x.explicacion) } : {}) })),
        3, 'afirmaciones',
      ),
    }),
  },
  'completar-letra': {
    grupo: 'Preguntas', icono: '🔤', nombre: 'Completar la letra', sub: 'Palabra con una letra que falta', unidad: 'palabras',
    consigna: (n) => `Genera exactamente ${n} palabras del tema a las que les falta UNA letra (ortografía: b/v, c/s/z, g/j, ll/y, h…). "plantilla" es la palabra con un guion bajo _ en lugar de la letra; "respuesta" es la letra que falta; "opciones" son 2 o 3 letras distintas que incluyen la respuesta.`,
    esquema: obj({ items: arr(obj({ plantilla: S, respuesta: S, opciones: arr(S), pista: d(S, 'Pista corta o emoji (opcional).') }, ['plantilla', 'respuesta', 'opciones'])) }),
    armar: (j, { titulo, cantidad }) => ({
      tipo: 'completar-letra',
      titulo,
      instruccion: 'Elige la letra que falta.',
      items: minimo(
        (j.items || []).map((x) => {
          const respuesta = txt(x?.respuesta).toLowerCase();
          const opciones = unicos([respuesta, ...(x?.opciones || []).map((o) => txt(o).toLowerCase())]).slice(0, 3);
          return { plantilla: txt(x?.plantilla), respuesta, opciones: mezclar(opciones), ...(txt(x?.pista) ? { pista: txt(x.pista) } : {}) };
        }).filter((x) => x.respuesta && (x.plantilla.match(/_/g) || []).length === 1 && x.opciones.length >= 2).slice(0, cantidad),
        1, 'palabras',
      ),
    }),
  },

  // ---------- Juegos ----------
  globos: { grupo: 'Juegos', icono: '🎈', nombre: 'Globos', sub: 'Las respuestas flotan en globos', unidad: 'preguntas', ...juegoPreguntas('globos', { maxLargo: 24 }) },
  carrera: { grupo: 'Juegos', icono: '🏁', nombre: 'Carrera', sub: 'Responde rápido contra un robot', unidad: 'preguntas', ...juegoPreguntas('carrera', { maxLargo: 40 }) },
  'laberinto-sensor': {
    grupo: 'Juegos', icono: '⚽', nombre: 'Fútbol del saber', sub: 'Inclina la tablet y mete gol en la respuesta', unidad: 'rondas',
    ...juegoPreguntas('laberinto-sensor', { maxLargo: 14, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden ser emojis.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('laberinto-sensor', { maxLargo: 14, campo: 'rondas' }).armar(j, ctx), instruccion: 'Inclina la tablet para llevar el balón al arco correcto. ¡Agítala para mezclar los arcos!' }),
  },
  'sopla': {
    grupo: 'Juegos', icono: '🌬️', nombre: 'Sopla y navega', sub: 'Sopla al micrófono y detente en la respuesta', unidad: 'rondas',
    ...juegoPreguntas('sopla', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('sopla', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Sopla al micrófono para mover el barco y detente frente a la puerta correcta.' }),
  },
  'sintonizador': {
    grupo: 'Juegos', icono: '📻', nombre: 'Sintoniza la radio', sub: 'Gira el dial hasta la emisora correcta', unidad: 'rondas',
    ...juegoPreguntas('sintonizador', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('sintonizador', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Gira el dial para sintonizar las emisoras y elige la respuesta correcta.' }),
  },
  'esquiva-atrapa': {
    grupo: 'Juegos', icono: '🚀', nombre: 'Atrapa en el espacio', sub: 'Inclina la tablet: atrapa la correcta y esquiva', unidad: 'rondas',
    ...juegoPreguntas('esquiva-atrapa', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('esquiva-atrapa', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Inclina la tablet para mover el cohete: atrapa la respuesta correcta y esquiva las demás.' }),
  },
  'catapulta': {
    grupo: 'Juegos', icono: '🎯', nombre: 'Lanza y acierta', sub: 'Estira la resortera y apunta a la respuesta', unidad: 'rondas',
    ...juegoPreguntas('catapulta', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('catapulta', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Estira la resortera, apunta y lanza hacia la diana de la respuesta correcta.' }),
  },
  'pesca': {
    grupo: 'Juegos', icono: '🎣', nombre: 'Pesca submarina', sub: 'Toca a tiempo para pescar la respuesta', unidad: 'rondas',
    ...juegoPreguntas('pesca', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('pesca', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Toca la pantalla en el momento justo para pescar el pez con la respuesta correcta.' }),
  },
  'alimenta': {
    grupo: 'Juegos', icono: '👾', nombre: 'Alimenta al monstruo', sub: 'Arrastra a su boca la comida correcta', unidad: 'rondas',
    ...juegoPreguntas('alimenta', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('alimenta', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Arrastra hasta la boca del monstruo la comida con la respuesta correcta.' }),
  },
  'carrera-carriles': {
    grupo: 'Juegos', icono: '🏃', nombre: 'Carrera de obstáculos', sub: 'Desliza de carril y cruza el portal correcto', unidad: 'rondas',
    ...juegoPreguntas('carrera-carriles', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('carrera-carriles', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Desliza el dedo para cambiar de carril y cruza el portal con la respuesta correcta. ¡Ganarás velocidad!' }),
  },
  'zona-segura': {
    grupo: 'Juegos', icono: '🪂', nombre: 'Zona segura', sub: 'Corre al refugio correcto antes de la tormenta', unidad: 'rondas',
    ...juegoPreguntas('zona-segura', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('zona-segura', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Mueve al personaje hasta el refugio con la respuesta correcta antes de que llegue la tormenta.' }),
  },
  'camara-cabeza': {
    grupo: 'Juegos', icono: '👃', nombre: 'Apunta con la nariz', sub: 'Apunta con la nariz a la respuesta correcta', unidad: 'rondas',
    ...juegoPreguntas('camara-cabeza', { maxLargo: 18, campo: 'rondas', extra: 'Respuestas muy cortas (se leen a los lados de la cámara); las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('camara-cabeza', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Apunta con la nariz a la respuesta correcta y sostenla un momento.' }),
  },
  'camara-sino': {
    grupo: 'Juegos', icono: '🙂', nombre: 'Sí o no con la cabeza', sub: 'Asiente si es verdad, niega si es falso', unidad: 'afirmaciones',
    consigna: (n) => `Genera exactamente ${n} afirmaciones para verdadero o falso (aprox. mitad verdaderas y mitad falsas). Frases MUY cortas (máximo 12 palabras), claras y sin ambigüedad: se leen sobre la cámara.`,
    esquema: obj({ afirmaciones: arr(obj({ texto: S, verdadero: B, explicacion: d(S, 'Por qué es verdadera o falsa, 1 frase.') })) }),
    armar: (j, { titulo, cantidad }) => ({
      tipo: 'camara-sino',
      titulo,
      instruccion: 'Lee la frase: si es verdad, asiente con la cabeza; si es falsa, niega.',
      afirmaciones: minimo(
        (j.afirmaciones || []).filter((x) => txt(x?.texto) && typeof x.verdadero === 'boolean').slice(0, cantidad)
          .map((x) => ({ texto: txt(x.texto), verdadero: x.verdadero, ...(txt(x.explicacion) ? { explicacion: txt(x.explicacion) } : {}) })),
        3, 'afirmaciones',
      ),
    }),
  },
  'camara-boca': {
    grupo: 'Juegos', icono: '😋', nombre: 'Come la respuesta', sub: 'Abre la boca sobre la respuesta correcta', unidad: 'rondas',
    ...juegoPreguntas('camara-boca', { maxLargo: 20, campo: 'rondas', extra: 'Respuestas cortas (van dentro de burbujas sobre la cámara); pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('camara-boca', { maxLargo: 20, campo: 'rondas' }).armar(j, ctx), instruccion: 'Lleva tu boca hasta la respuesta correcta y ábrela para comértela.' }),
  },
  'camara-mirada': {
    grupo: 'Juegos', icono: '👀', nombre: 'Elige con la mirada', sub: 'Mira la respuesta correcta y sostén la mirada', unidad: 'rondas',
    ...juegoPreguntas('camara-mirada', { maxLargo: 22, campo: 'rondas', extra: 'Respuestas cortas (se leen en las esquinas de la cámara); pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('camara-mirada', { maxLargo: 22, campo: 'rondas' }).armar(j, ctx), instruccion: 'Mira la respuesta correcta y sostén la mirada un momento.' }),
  },
  francotirador: {
    grupo: 'Juegos', icono: '🏹', nombre: 'Francotirador de respuestas', sub: 'Apunta y dispara al cartel correcto', unidad: 'rondas',
    ...juegoPreguntas('francotirador', { maxLargo: 20, campo: 'rondas', extra: 'Respuestas cortas (van en carteles que se mueven); pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('francotirador', { maxLargo: 20, campo: 'rondas' }).armar(j, ctx), instruccion: 'Apunta al cartel con la respuesta correcta y dispara.' }),
  },
  kart: {
    grupo: 'Juegos', icono: '🏎️', nombre: 'Kart de respuestas', sub: 'Cambia de carril y recoge la respuesta correcta', unidad: 'rondas',
    ...juegoPreguntas('kart', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('kart', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Cambia de carril y recoge la cápsula con la respuesta correcta. ¡Esquiva las demás!' }),
  },
  'dj-mezclas': {
    grupo: 'Juegos', icono: '🎧', nombre: 'DJ de mezclas', sub: 'Arrastra la carátula correcta para limpiar la música', unidad: 'rondas',
    ...juegoPreguntas('dj-mezclas', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('dj-mezclas', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'La canción suena rara: arrastra al reproductor la carátula con la respuesta correcta para arreglarla.' }),
  },
  'salta-responde': {
    grupo: 'Juegos', icono: '🧒', nombre: 'Salta y responde', sub: 'Salta, toma la respuesta correcta y llega a la puerta', unidad: 'preguntas',
    ...juegoPreguntas('salta-responde', { maxLargo: 24, campo: 'rondas', extra: 'Respuestas cortas: números, palabras o frases muy breves.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('salta-responde', { maxLargo: 24, campo: 'rondas' }).armar(j, ctx), segundos: 40, instruccion: 'Salta por las plataformas, toma la ficha con la respuesta correcta y llega a la puerta antes de que se acabe el tiempo.' }),
  },
  'oferta-relampago': {
    grupo: 'Juegos', icono: '🛒', nombre: 'Oferta relámpago', sub: 'Compra la respuesta correcta antes de que se agote', unidad: 'rondas',
    ...juegoPreguntas('oferta-relampago', { maxLargo: 18, campo: 'rondas', extra: 'Preguntas muy cortas para niños pequeños; las opciones pueden llevar un emoji.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('oferta-relampago', { maxLargo: 18, campo: 'rondas' }).armar(j, ctx), instruccion: 'Añade al carrito la respuesta correcta y pulsa «Comprar ahora» antes de que se agote la oferta.' }),
  },
  'stream-chat': {
    grupo: 'Juegos', icono: '📺', nombre: 'Moderador del directo', sub: 'Fija en el chat el comentario correcto', unidad: 'rondas',
    ...juegoPreguntas('stream-chat', { maxLargo: 30, campo: 'rondas', extra: 'Para adolescentes (12-17 años): preguntas de programación o tecnología claras; opciones breves, sin emojis.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('stream-chat', { maxLargo: 30, campo: 'rondas' }).armar(j, ctx), instruccion: 'El streamer hace una pregunta: toca el comentario del chat con la respuesta correcta para fijarlo antes de que desaparezca.' }),
  },
  'caja-fuerte': {
    grupo: 'Juegos', icono: '🔐', nombre: 'Decodificador de caja fuerte', sub: 'Gira los anillos y abre la bóveda', unidad: 'rondas',
    ...juegoPreguntas('caja-fuerte', { maxLargo: 30, campo: 'rondas', extra: 'Para adolescentes (12-17 años): preguntas de programación o tecnología claras; opciones breves, sin emojis.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('caja-fuerte', { maxLargo: 30, campo: 'rondas' }).armar(j, ctx), instruccion: 'Gira los anillos hasta formar la respuesta correcta en la ventana de lectura y pulsa «Abrir».' }),
  },
  ritmo: {
    grupo: 'Juegos', icono: '🎵', nombre: 'Beat del saber', sub: 'Toca el carril correcto al ritmo de la música', unidad: 'rondas',
    ...juegoPreguntas('ritmo', { maxLargo: 30, campo: 'rondas', extra: 'Para adolescentes (12-17 años): preguntas de programación o tecnología claras; opciones breves, sin emojis.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('ritmo', { maxLargo: 30, campo: 'rondas' }).armar(j, ctx), instruccion: 'Toca el carril de la respuesta correcta justo cuando su nota cruce la línea. Deja pasar las demás.' }),
  },
  'chat-misterio': {
    grupo: 'Juegos', icono: '💬', nombre: 'Chat de misterio', sub: 'Responde al contacto antes de que se desconecte', unidad: 'rondas',
    ...juegoPreguntas('chat-misterio', { maxLargo: 30, campo: 'rondas', extra: 'Para adolescentes (12-17 años): preguntas de programación o tecnología claras; opciones breves, sin emojis.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('chat-misterio', { maxLargo: 30, campo: 'rondas' }).armar(j, ctx), instruccion: 'Tu contacto necesita ayuda urgente: elige la respuesta correcta antes de que se desconecte.' }),
  },
  unir: {
    grupo: 'Juegos', icono: '🔗', nombre: 'Unir parejas', sub: 'Une cada elemento con su pareja', unidad: 'parejas', maxCantidad: 6,
    consigna: (n) => `Genera exactamente ${Math.min(n, 6)} parejas para unir (cada elemento de la izquierda va con UNO de la derecha). Textos muy cortos (1 a 3 palabras o un emoji). Sin repetidos.`,
    esquema: obj({ pares: arr(obj({ a: S, b: S })) }),
    armar: (j, { titulo }) => ({ tipo: 'unir', titulo, pares: minimo(limpiarPares(j.pares, 6), 2, 'parejas') }),
  },
  memoria: {
    grupo: 'Juegos', icono: '🃏', nombre: 'Memoria', sub: 'Cartas para encontrar parejas', unidad: 'parejas', maxCantidad: 8,
    consigna: (n) => `Genera exactamente ${Math.min(n, 8)} parejas para un juego de memoria (concepto ↔ emoji, palabra ↔ significado, operación ↔ resultado…). Cada carta tiene como máximo 3 palabras. Sin repetidos.`,
    esquema: obj({ pares: arr(obj({ a: S, b: S })) }),
    armar: (j, { titulo }) => ({ tipo: 'memoria', titulo, instruccion: 'Encuentra las parejas.', pares: minimo(limpiarPares(j.pares, 8), 2, 'parejas') }),
  },
  clasificar: {
    grupo: 'Juegos', icono: '🗂️', nombre: 'Clasificar tarjetas', sub: 'Arrastra cada tarjeta a su caja', unidad: 'tarjetas',
    consigna: (n) => `Genera 2 o 3 categorías claras del tema y exactamente ${n} tarjetas, cada una pertenece a UNA sola categoría (usa el nombre exacto de la categoría). Textos cortos y un emoji por tarjeta.`,
    esquema: ESQ_CLASIFICAR(),
    armar: (j, ctx) => armarClasificar('clasificar', j, ctx, 'Arrastra cada tarjeta a la caja correcta.'),
  },
  ordenar: {
    grupo: 'Juegos', icono: '↕️', nombre: 'Ordenar elementos', sub: 'Poner en orden (tamaño, tiempo, pasos…)', unidad: 'elementos', maxCantidad: 8,
    consigna: (n) => `Genera una secuencia de exactamente ${Math.min(Math.max(n, 3), 8)} elementos del tema en su ORDEN CORRECTO (pasos de un proceso, línea de tiempo, de menor a mayor…). "inicio" y "fin" son etiquetas de los extremos (ej. "Primero"/"Último", "Menor"/"Mayor"). "dato" es un dato breve que se muestra al final.`,
    esquema: obj({ instruccion: S, inicio: S, fin: S, items: arr(obj({ texto: S, dato: S }, ['texto'])) }),
    armar: (j, { titulo }) => ({
      tipo: 'ordenar',
      titulo,
      instruccion: txt(j.instruccion) || 'Ordena las tarjetas.',
      inicio: txt(j.inicio) || 'Primero',
      fin: txt(j.fin) || 'Último',
      items: minimo((j.items || []).filter((x) => txt(x?.texto)).slice(0, 8).map((x) => ({ texto: txt(x.texto), ...(txt(x.dato) ? { dato: txt(x.dato) } : {}) })), 3, 'elementos'),
    }),
  },
  'sopa-letras': {
    grupo: 'Juegos', icono: '🔍', nombre: 'Sopa de letras', sub: 'Encontrar palabras escondidas', unidad: 'palabras', maxCantidad: 10,
    consigna: (n) => `Genera exactamente ${Math.min(n, 10)} palabras clave del tema para una sopa de letras. Una sola palabra cada una (sin espacios), de 3 a 10 letras.`,
    esquema: obj({ palabras: arr(S) }),
    armar: (j, { titulo, dificultad }) => ({
      tipo: 'sopa-letras',
      titulo,
      palabras: minimo(unicos((j.palabras || []).map((p) => sinTilde(txt(p)).toUpperCase())).filter((p) => /^[A-ZÑ]{3,12}$/.test(p)).slice(0, 10), 2, 'palabras'),
      nivel: { fácil: 'facil', media: 'medio', difícil: 'dificil' }[dificultad] || 'facil',
    }),
  },
  atrapar: {
    grupo: 'Juegos', icono: '🧺', nombre: 'Atrapa lo correcto', sub: 'Caen palabras: atrapa solo las correctas', unidad: 'palabras',
    consigna: (n) => `Genera un objetivo corto (ej. "Atrapa los animales vertebrados"), ${Math.max(n, 4)} elementos que SÍ cumplen y ${Math.max(Math.ceil(n * 0.8), 3)} que NO cumplen. Cada elemento tiene 1 a 3 palabras o es un emoji.`,
    esquema: obj({ objetivo: S, correctos: arr(S), incorrectos: arr(S) }),
    armar: (j, { titulo }) => {
      const correctos = minimo(unicos(j.correctos || []), 3, 'elementos');
      const incorrectos = minimo(unicos(j.incorrectos || []).filter((x) => !correctos.includes(x)), 2, 'elementos');
      return { tipo: 'atrapar', titulo, objetivo: txt(j.objetivo) || titulo, correctos, incorrectos, meta: Math.min(6, correctos.length) };
    },
  },
  patron: {
    grupo: 'Juegos', icono: '🔁', nombre: 'Patrones', sub: '¿Qué sigue en la secuencia?', unidad: 'retos',
    consigna: (n) => `Genera exactamente ${n} retos de patrones o secuencias del tema. "secuencia" tiene de 3 a 6 elementos cortos (emojis, números o letras) que muestran la regla; "opciones" son 3 posibles siguientes elementos y "correcta" el índice del que continúa el patrón.`,
    esquema: obj({ retos: arr(obj({ secuencia: arr(S), opciones: arr(S), correcta: I })) }),
    armar: (j, { titulo, cantidad }) => ({
      tipo: 'patron',
      titulo,
      instruccion: 'Mira la fila y elige lo que va en el espacio.',
      retos: minimo(
        limpiarPreguntas((j.retos || []).map((r) => ({ ...r, pregunta: (r?.secuencia || []).map(txt).filter(Boolean).join(' ') })), { max: cantidad, maxOpc: 3 })
          .filter((r) => r.pregunta.split(' ').length >= 2)
          .map((r) => ({ secuencia: r.pregunta.split(' '), opciones: r.opciones, correcta: r.correcta })),
        1, 'retos',
      ),
    }),
  },
  'ordenar-palabras': {
    grupo: 'Juegos', icono: '🧱', nombre: 'Ordenar la frase', sub: 'Una actividad por cada frase', unidad: 'frases', maxCantidad: 8,
    consigna: (n, { idioma }) => `Genera exactamente ${Math.min(n, 8)} frases cortas del tema${idioma === 'en-US' ? ' en INGLÉS (con su traducción al español)' : ''}, de 3 a 9 palabras cada una, para que el estudiante las ordene.`,
    esquema: obj({ frases: arr(obj({ frase: S, traduccion: S }, ['frase'])) }),
    armar: (j, { cantidad, idioma }) =>
      minimo(
        (j.frases || []).map((x) => ({ frase: txt(x?.frase), traduccion: txt(x?.traduccion) })).filter((x) => x.frase.split(/\s+/).length >= 2).slice(0, Math.min(cantidad, 8))
          .map((x) => ({ tipo: 'ordenar-palabras', idioma, instruccion: 'Ordena las palabras para formar la frase.', frase: x.frase, ...(x.traduccion && idioma === 'en-US' ? { traduccion: x.traduccion } : {}) })),
        1, 'frases',
      ),
  },

  // ---------- Lectura y voz ----------
  'lectura-karaoke': {
    grupo: 'Lectura y voz', icono: '🎤', nombre: 'Lectura en voz alta', sub: 'Texto corto + preguntas de comprensión', unidad: 'preguntas', maxCantidad: 6,
    consigna: (n, { idioma }) => `Escribe un texto narrativo o informativo breve del tema${idioma === 'en-US' ? ' en INGLÉS sencillo' : ''} (60 a 150 palabras según el grado), un emoji que lo represente y exactamente ${Math.min(n, 6)} preguntas de comprensión con 3 o 4 opciones.`,
    esquema: obj({ texto: S, imagen: d(S, 'Un emoji.'), preguntas: arr(PREGUNTA) }),
    armar: (j, { titulo, cantidad, idioma }) => ({
      tipo: 'lectura-karaoke',
      idioma,
      titulo,
      imagen: txt(j.imagen) || '📖',
      texto: txt(j.texto) || fallo('texto'),
      preguntas: limpiarPreguntas(j.preguntas, { max: Math.min(cantidad, 6) }),
    }),
  },
  escucha: {
    grupo: 'Lectura y voz', icono: '👂', nombre: 'Escucha y responde', sub: 'Diálogo leído en voz alta + preguntas', unidad: 'preguntas', maxCantidad: 6,
    consigna: (n, { idioma }) => `Escribe un diálogo breve del tema${idioma === 'en-US' ? ' en INGLÉS sencillo' : ''} entre 2 personajes (4 a 8 intervenciones cortas, con un emoji de avatar por personaje) y exactamente ${Math.min(n, 6)} preguntas de comprensión auditiva con 3 o 4 opciones.`,
    esquema: obj({ dialogo: arr(obj({ personaje: S, avatar: d(S, 'Un emoji.'), texto: S })), preguntas: arr(PREGUNTA) }),
    armar: (j, { titulo, cantidad, idioma }) => ({
      tipo: 'escucha',
      idioma,
      titulo,
      dialogo: minimo((j.dialogo || []).filter((x) => txt(x?.texto)).map((x) => ({ personaje: txt(x.personaje) || 'Persona', avatar: txt(x.avatar) || '🧑', voz: 'normal', texto: txt(x.texto) })), 2, 'diálogos'),
      preguntas: minimo(limpiarPreguntas(j.preguntas, { max: Math.min(cantidad, 6) }), 1, 'preguntas'),
    }),
  },
  dictado: {
    grupo: 'Lectura y voz', icono: '✍️', nombre: 'Dictado', sub: 'Se lee en voz alta y el estudiante escribe', unidad: 'palabras o frases',
    consigna: (n, { idioma }) => `Genera exactamente ${n} palabras o frases muy cortas del tema${idioma === 'en-US' ? ' en INGLÉS' : ''} para dictado, con ortografía cuidada, cada una con un emoji de pista.`,
    esquema: obj({ items: arr(obj({ texto: S, pista: d(S, 'Un emoji.') })) }),
    armar: (j, { titulo, cantidad, idioma }) => ({
      tipo: 'dictado',
      idioma,
      titulo,
      instruccion: 'Escucha con atención y escribe lo que oyes.',
      items: minimo((j.items || []).filter((x) => txt(x?.texto)).slice(0, cantidad).map((x) => ({ texto: txt(x.texto), ...(txt(x.pista) ? { pista: txt(x.pista) } : {}) })), 1, 'textos'),
    }),
  },

  // ---------- Cámara ----------
  'camara-baldosas': {
    grupo: 'Cámara', icono: '🎯', nombre: 'Dispara la respuesta', sub: 'Apunta con la mano abierta y dispara con el puño', unidad: 'preguntas',
    ...juegoPreguntas('camara-baldosas', { maxLargo: 24, campo: 'rondas', extra: 'Respuestas cortas: se leen desde lejos en un proyector.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('camara-baldosas', { maxLargo: 24, campo: 'rondas' }).armar(j, ctx), equipos: 1, instruccion: 'Apunta a la respuesta correcta con la mano abierta y cierra el puño para disparar.' }),
  },
  'camara-escalada': {
    grupo: 'Cámara', icono: '🧗', nombre: 'Escalada del conocimiento', sub: 'Mano abierta sobre la respuesta y puño para subir', unidad: 'preguntas',
    ...juegoPreguntas('camara-escalada', { maxLargo: 24, campo: 'rondas', extra: 'Respuestas cortas: se leen desde lejos en un proyector.' }),
    armar: (j, ctx) => ({ ...juegoPreguntas('camara-escalada', { maxLargo: 24, campo: 'rondas' }).armar(j, ctx), instruccion: 'Sube a la cima: abre la mano sobre la respuesta correcta y ciérrala para agarrarla.' }),
  },
  'camara-globos': {
    grupo: 'Cámara', icono: '🎈', nombre: 'Revienta los globos', sub: 'Apunta con el dedo a los correctos', unidad: 'rondas', maxCantidad: 6,
    consigna: (n) => `Genera exactamente ${Math.min(n, 6)} rondas. Cada una tiene una consigna corta (ej. "Revienta los números pares"), 2 a 4 globos correctos y 2 a 4 incorrectos (máximo 8 en total). Cada globo tiene 1 a 2 palabras, un número o un emoji.`,
    esquema: obj({ rondas: arr(obj({ consigna: S, correctos: arr(S), incorrectos: arr(S) })) }),
    armar: (j, { titulo, cantidad }) => ({
      tipo: 'camara-globos',
      titulo,
      rondas: minimo(
        (j.rondas || []).map((r) => {
          const correctos = unicos(r?.correctos || []).slice(0, 4);
          return { consigna: txt(r?.consigna), correctos, incorrectos: unicos(r?.incorrectos || []).filter((x) => !correctos.includes(x)).slice(0, 8 - correctos.length) };
        }).filter((r) => r.consigna && r.correctos.length && r.incorrectos.length).slice(0, Math.min(cantidad, 6)),
        1, 'rondas',
      ),
    }),
  },
  'camara-clasificar': {
    grupo: 'Cámara', icono: '🤏', nombre: 'Clasifica con la pinza', sub: 'Agarra cada objeto y suéltalo en su caja', unidad: 'objetos', maxCantidad: 10,
    consigna: (n) => `Genera 2 o 3 categorías claras del tema y exactamente ${Math.min(n, 10)} objetos, cada uno pertenece a UNA sola categoría (usa el nombre exacto de la categoría). Textos de 1 a 2 palabras y un emoji por objeto.`,
    esquema: ESQ_CLASIFICAR(),
    armar: (j, ctx) => armarClasificar('camara-clasificar', j, { ...ctx, cantidad: Math.min(ctx.cantidad, 10) }, 'Agarra cada objeto y suéltalo en su caja.'),
  },
  'camara-dedos': {
    grupo: 'Cámara', icono: '🖐️', nombre: 'Cuenta con tus dedos', sub: 'Respuestas numéricas de 0 a 10', unidad: 'retos', soloNumeros: true,
    consigna: (n) => `Genera exactamente ${n} retos cortos cuya respuesta es un número entero de 0 a 10 (operaciones, conteos, preguntas del tema). El estudiante responde mostrando los dedos.`,
    esquema: obj({ retos: arr(obj({ pregunta: S, respuesta: I })) }),
    armar: (j, { titulo, cantidad }) => ({
      tipo: 'camara-dedos',
      titulo,
      retos: minimo((j.retos || []).filter((r) => txt(r?.pregunta) && Number.isInteger(r.respuesta) && r.respuesta >= 0 && r.respuesta <= 10).slice(0, cantidad).map((r) => ({ pregunta: txt(r.pregunta), respuesta: r.respuesta })), 1, 'retos'),
    }),
  },
};

function limpiarPares(pares, max) {
  const vistos = new Set();
  return (pares || [])
    .map((x) => [txt(x?.a), txt(x?.b)])
    .filter(([a, b]) => a && b && a !== b && !vistos.has(a) && !vistos.has(b) && vistos.add(a) && vistos.add(b))
    .slice(0, max);
}

function ESQ_CLASIFICAR() {
  return obj({
    categorias: arr(obj({ nombre: S, icono: d(S, 'Un emoji.') })),
    elementos: arr(obj({ texto: S, icono: d(S, 'Un emoji.'), categoria: d(S, 'Nombre exacto de una de las categorías.') })),
  });
}

function armarClasificar(tipo, j, { titulo, cantidad }, instruccion) {
  const usados = new Set();
  const categorias = (j.categorias || [])
    .filter((c) => txt(c?.nombre))
    .slice(0, 3)
    .map((c, i) => {
      let id = slug(c.nombre, i);
      while (usados.has(id)) id += '2';
      usados.add(id);
      return { id, nombre: txt(c.nombre), icono: esEmoji(txt(c.icono)) ? txt(c.icono) : '📦' };
    });
  minimo(categorias, 2, 'categorías');
  const porNombre = new Map(categorias.map((c) => [quitarTildes(c.nombre.toLowerCase()), c.id]));
  const elementos = (j.elementos || [])
    .map((e) => ({ texto: txt(e?.texto), icono: esEmoji(txt(e?.icono)) ? txt(e.icono) : '⭐', categoria: porNombre.get(quitarTildes(txt(e?.categoria).toLowerCase())) }))
    .filter((e) => e.texto && e.categoria)
    .slice(0, cantidad);
  minimo(elementos, 2, 'tarjetas');
  return { tipo, titulo, instruccion, categorias, elementos };
}

/** Grupos para el selector, en orden. */
export const GRUPOS_GEN = ['Preguntas', 'Juegos', 'Lectura y voz', 'Cámara'];
