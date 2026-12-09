import { useState } from 'react';
import { EmojiInput } from './ui.jsx';

// ============================================================================
//  Editor por formularios: cada tipo de actividad se describe con una lista de
//  campos. Así cualquier persona edita el contenido sin conocer JSON.
//  Tipos de campo: text, area, num, sel, bool, emoji, strs, nums, pares, lista,
//  opc (opciones + respuesta correcta), rango, mapa (robot), dedos, grupo.
// ============================================================================

export const inp = 'w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm';
const btnMini = 'inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-bold text-marca-700 hover:bg-marca-50';
const btnQuitar = 'shrink-0 rounded-md px-2 text-lg leading-none text-suave hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30';
const IDIOMAS = [['es-EC', 'Español'], ['en-US', 'Inglés']];
const clon = (o) => JSON.parse(JSON.stringify(o));
const mover = (arr, i, d) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const c = [...arr];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
};
const quitar = (arr, i) => arr.filter((_, j) => j !== i);

const T = (n, l, ph) => ({ k: 'text', n, l, ph });
const IDIOMA = { k: 'sel', n: 'idioma', l: 'Idioma', o: IDIOMAS };
const TITULO = T('titulo', 'Título');
const INSTR = T('instruccion', 'Instrucción para el estudiante');
const OPC = (extra = []) => ({ k: 'lista', n: 'preguntas', l: 'Preguntas', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)'), ...extra] });
const TUTOR = { k: 'sel', n: 'tutor', l: 'Patito tutor', bool: true, def: true, o: [['true', '🦆 Mostrar el patito tutor (da pistas y anima)'], ['false', 'Sin patito tutor']] };
const CATEGORIAS = { k: 'lista', n: 'categorias', l: 'Categorías (cajas)', add: 'Agregar categoría', nuevo: { id: '', nombre: '', icono: '📦' }, tit: (c) => c.nombre, campos: [T('id', 'Código corto (sin espacios, ej. seguro)'), T('nombre', 'Nombre visible'), { k: 'emoji', n: 'icono', l: 'Emoji' }] };

export const TIPOS = {
  'lectura-karaoke': { nombre: 'Lectura en voz alta', ayuda: 'El estudiante lee un texto y se resalta lo que va leyendo.', nuevo: { tipo: 'lectura-karaoke', idioma: 'es-EC', titulo: '', imagen: '📖', texto: '' }, campos: [TITULO, IDIOMA, { k: 'emoji', n: 'imagen', l: 'Imagen (emoji)' }, { k: 'area', n: 'texto', l: 'Texto a leer' }, { ...OPC(), l: 'Preguntas de comprensión (opcionales)', opcional: true }] },
  pronunciacion: { nombre: 'Pronunciación', ayuda: 'El estudiante repite frases en voz alta y se evalúa.', nuevo: { tipo: 'pronunciacion', idioma: 'en-US', instruccion: 'Escucha y repite en voz alta.', umbral: 0.6, frases: [{ texto: '', traduccion: '', pista: '' }] }, campos: [IDIOMA, INSTR, { k: 'num', n: 'umbral', l: 'Exigencia (0.3 fácil · 0.6 normal · 0.9 estricto)', step: 0.1, min: 0, max: 1 }, { k: 'lista', n: 'frases', l: 'Frases', add: 'Agregar frase', nuevo: { texto: '', traduccion: '', pista: '' }, tit: (f) => f.texto, campos: [T('texto', 'Frase'), T('traduccion', 'Traducción (opcional)'), { k: 'emoji', n: 'pista', l: 'Pista (emoji)' }] }] },
  escucha: { nombre: 'Escucha y responde', ayuda: 'Un diálogo que se lee en voz alta, con preguntas.', nuevo: { tipo: 'escucha', idioma: 'en-US', titulo: '', dialogo: [{ personaje: '', avatar: '🧑', voz: 'normal', texto: '' }], preguntas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, IDIOMA, { k: 'lista', n: 'dialogo', l: 'Diálogo', add: 'Agregar intervención', nuevo: { personaje: '', avatar: '🧑', voz: 'normal', texto: '' }, tit: (d) => `${d.personaje}: ${d.texto}`, campos: [T('personaje', 'Personaje'), { k: 'emoji', n: 'avatar', l: 'Avatar (emoji)' }, { k: 'sel', n: 'voz', l: 'Voz', o: [['normal', 'Normal'], ['aguda', 'Aguda'], ['grave', 'Grave']] }, T('texto', 'Lo que dice')] }, OPC()] },
  'opcion-multiple': { nombre: 'Preguntas de opción múltiple', ayuda: 'Preguntas con varias opciones y una correcta.', nuevo: { tipo: 'opcion-multiple', titulo: '', vision: false, tutor: true, preguntas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, { k: 'sel', n: 'vision', l: 'Cómo responde el estudiante', bool: true, o: [['false', 'Normal (tocar o hacer clic)'], ['true', '📷 Con visión artificial (apunta con el dedo a la cámara)']] }, TUTOR, OPC([T('pista', 'Pista que da el patito tutor (opcional, sin decir la respuesta)')])] },
  globos: { nombre: 'Juego: globos', ayuda: 'Preguntas donde las respuestas flotan en globos. Opciones cortas.', nuevo: { tipo: 'globos', titulo: '', preguntas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, OPC()] },
  carrera: { nombre: 'Juego: carrera', ayuda: 'Preguntas como carrera contra un robot.', nuevo: { tipo: 'carrera', titulo: '', preguntas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, OPC()] },
  'camara-dedos': { nombre: 'Cámara: cuenta con tus dedos', ayuda: 'La cámara cuenta los dedos que muestra el estudiante (0 a 10, con una o dos manos). Sin cámara usa un teclado numérico.', nuevo: { tipo: 'camara-dedos', titulo: '', retos: [{ pregunta: 'Muestra 3 dedos', respuesta: 3 }] }, campos: [TITULO, { k: 'lista', n: 'retos', l: 'Retos', add: 'Agregar reto', nuevo: { pregunta: '', respuesta: 1 }, tit: (r) => r.pregunta, campos: [T('pregunta', 'Consigna (ej. «2 + 3 = ?»)'), { k: 'num', n: 'respuesta', l: 'Dedos que debe mostrar (0 a 10)', min: 0, max: 10 }] }] },
  'camara-globos': { nombre: 'Cámara: revienta los globos', ayuda: 'El estudiante apunta con el dedo (o toca) solo los globos que cumplen la consigna.', nuevo: { tipo: 'camara-globos', titulo: '', rondas: [{ consigna: '', correctos: ['', ''], incorrectos: ['', ''] }] }, campos: [TITULO, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { consigna: '', correctos: ['', ''], incorrectos: ['', ''] }, tit: (r) => r.consigna, campos: [T('consigna', 'Consigna (ej. Revienta los números pares)'), { k: 'strs', n: 'correctos', l: 'Globos correctos', add: 'Agregar correcto' }, { k: 'strs', n: 'incorrectos', l: 'Globos incorrectos', add: 'Agregar incorrecto' }] }] },
  'camara-clasificar': { nombre: 'Cámara: clasifica con la pinza', ayuda: 'El estudiante agarra cada objeto juntando pulgar e índice y lo suelta en su caja. Sin cámara se arrastra con el dedo.', nuevo: { tipo: 'camara-clasificar', titulo: '', instruccion: 'Agarra cada objeto y suéltalo en su caja.', categorias: [{ id: 'a', nombre: '', icono: '📦' }, { id: 'b', nombre: '', icono: '📦' }], elementos: [{ texto: '', icono: '⭐', categoria: 'a' }] }, campos: null },
  clasificar: { nombre: 'Clasificar tarjetas', ayuda: 'Arrastrar cada tarjeta a la caja correcta.', nuevo: { tipo: 'clasificar', titulo: '', instruccion: 'Arrastra cada tarjeta a la caja correcta.', categorias: [{ id: 'a', nombre: '', icono: '📦' }, { id: 'b', nombre: '', icono: '📦' }], elementos: [{ texto: '', icono: '⭐', categoria: 'a' }] }, campos: [TITULO, INSTR, CATEGORIAS, { k: 'lista', n: 'elementos', l: 'Tarjetas', add: 'Agregar tarjeta', nuevo: { texto: '', icono: '⭐', categoria: '' }, tit: (e) => e.texto, campos: [T('texto', 'Texto'), { k: 'emoji', n: 'icono', l: 'Emoji' }, { k: 'sel', n: 'categoria', l: 'Va en la caja', dyn: (root) => (root.categorias || []).map((c) => [c.id, c.nombre || c.id]) }] }] },
  'ordenar-palabras': { nombre: 'Ordenar la frase', ayuda: 'El estudiante ordena palabras sueltas para formar la frase.', nuevo: { tipo: 'ordenar-palabras', idioma: 'es-EC', instruccion: 'Ordena las palabras para formar la frase.', frase: '', traduccion: '' }, campos: [IDIOMA, INSTR, T('frase', 'Frase correcta'), T('traduccion', 'Traducción (opcional)')] },
  'sopa-letras': { nombre: 'Sopa de letras', ayuda: 'Palabras escondidas en una cuadrícula (máx. 12 letras).', nuevo: { tipo: 'sopa-letras', titulo: '', palabras: ['', ''], nivel: 'facil' }, campos: [TITULO, { k: 'strs', n: 'palabras', l: 'Palabras a encontrar', add: 'Agregar palabra', upper: true }, { k: 'sel', n: 'nivel', l: 'Dificultad', o: [['facil', 'Fácil'], ['medio', 'Medio'], ['dificil', 'Difícil']] }] },
  unir: { nombre: 'Unir parejas', ayuda: 'Unir cada palabra con su pareja (2 a 6 parejas).', nuevo: { tipo: 'unir', titulo: '', pares: [['', ''], ['', '']] }, campos: [TITULO, { k: 'pares', n: 'pares', l: 'Parejas', a: 'Palabra', b: 'Pareja (puede ser emoji)' }] },
  memoria: { nombre: 'Memoria', ayuda: 'Juego de cartas para encontrar las parejas.', nuevo: { tipo: 'memoria', titulo: '', instruccion: 'Encuentra las parejas.', pares: [['', ''], ['', '']] }, campos: [TITULO, INSTR, { k: 'pares', n: 'pares', l: 'Parejas', a: 'Carta 1', b: 'Carta 2' }] },
  desliza: { nombre: 'Verdadero o falso', ayuda: 'El estudiante desliza cada afirmación a verdadero o falso.', nuevo: { tipo: 'desliza', titulo: '', afirmaciones: [{ texto: '', verdadero: true }] }, campos: [TITULO, { k: 'lista', n: 'afirmaciones', l: 'Afirmaciones', add: 'Agregar afirmación', nuevo: { texto: '', verdadero: true }, tit: (a) => a.texto, campos: [T('texto', 'Afirmación'), { k: 'sel', n: 'verdadero', l: 'Es', bool: true, o: [['true', 'Verdadera'], ['false', 'Falsa']] }, T('explicacion', 'Explicación (opcional)')] }] },
  atrapar: { nombre: 'Juego: atrapa lo correcto', ayuda: 'Caen palabras; hay que atrapar solo las correctas.', nuevo: { tipo: 'atrapar', titulo: '', objetivo: '', correctos: ['', ''], incorrectos: ['', ''], meta: 6 }, campos: [TITULO, T('objetivo', 'Objetivo (ej. Atrapa las palabras bien escritas)'), { k: 'strs', n: 'correctos', l: 'Palabras correctas', add: 'Agregar correcta' }, { k: 'strs', n: 'incorrectos', l: 'Palabras incorrectas', add: 'Agregar incorrecta' }, { k: 'num', n: 'meta', l: 'Cuántas debe atrapar para ganar', min: 1 }] },
  ordenar: { nombre: 'Ordenar elementos', ayuda: 'Ordenar tarjetas (ej. de menor a mayor). Escríbelas en el ORDEN CORRECTO.', nuevo: { tipo: 'ordenar', titulo: '', instruccion: '', inicio: '', fin: '', items: [{ texto: '' }, { texto: '' }] }, campos: [TITULO, INSTR, T('inicio', 'Etiqueta del inicio (ej. Menor)'), T('fin', 'Etiqueta del final (ej. Mayor)'), { k: 'lista', n: 'items', l: 'Elementos (en el orden correcto)', add: 'Agregar elemento', nuevo: { texto: '' }, tit: (i) => i.texto, campos: [T('texto', 'Texto'), T('dato', 'Dato que se muestra al final (opcional)')] }] },
  'laberinto-sensor': { nombre: 'Fútbol del saber (giroscopio)', ayuda: 'El estudiante inclina la tablet (o arrastra con el dedo / usa flechas en PC) para llevar el balón al arco de la respuesta correcta, esquivando defensas. Agitar mezcla los arcos. Opciones muy cortas (2 a 4, ideal con emoji).', nuevo: { tipo: 'laberinto-sensor', titulo: '', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'sopla': { nombre: 'Sopla y navega (micrófono)', ayuda: 'El estudiante sopla al micrófono para mover un barquito y detenerse frente a la puerta de la respuesta correcta. Sin micrófono: botón «mantén presionado». Opciones cortas (2 a 4).', nuevo: { tipo: 'sopla', titulo: '', instruccion: 'Sopla al micrófono para mover el barco y detente frente a la puerta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'sintonizador': { nombre: 'Sintoniza la radio (dial)', ayuda: 'El estudiante gira un dial para sintonizar emisoras; cada emisora es una opción. Confirma con «¡Sintonizar!» en la correcta. Opciones cortas (2 a 4).', nuevo: { tipo: 'sintonizador', titulo: '', instruccion: 'Gira el dial para sintonizar las emisoras y elige la respuesta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'esquiva-atrapa': { nombre: 'Atrapa en el espacio (giroscopio)', ayuda: 'El estudiante mueve un cohete inclinando la tablet (o arrastrando / flechas) para atrapar la respuesta correcta que cae del cielo y esquivar las incorrectas. Opciones cortas (2 a 4).', nuevo: { tipo: 'esquiva-atrapa', titulo: '', instruccion: 'Inclina la tablet para mover el cohete: atrapa la respuesta correcta y esquiva las demás.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'catapulta': { nombre: 'Lanza y acierta (resortera)', ayuda: 'El estudiante estira una resortera, apunta y lanza hacia la diana de la respuesta correcta. Opciones cortas (2 a 4).', nuevo: { tipo: 'catapulta', titulo: '', instruccion: 'Estira la resortera, apunta y lanza hacia la diana de la respuesta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'pesca': { nombre: 'Pesca submarina', ayuda: 'El anzuelo sube y baja; los peces nadan con las opciones. El estudiante toca en el momento justo para pescar el pez con la respuesta correcta. Opciones cortas (2 a 4).', nuevo: { tipo: 'pesca', titulo: '', instruccion: 'Toca la pantalla en el momento justo para pescar el pez con la respuesta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'alimenta': { nombre: 'Alimenta al monstruo', ayuda: 'Un monstruo hambriento hace una pregunta; el estudiante arrastra a su boca la comida con la respuesta correcta. Si es incorrecta, la escupe. Opciones cortas (2 a 4).', nuevo: { tipo: 'alimenta', titulo: '', instruccion: 'Arrastra hasta la boca del monstruo la comida con la respuesta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'carrera-carriles': { nombre: 'Carrera de obstáculos (carriles)', ayuda: 'Un corredor avanza solo por 3 carriles; en cada ronda llegan 3 portales con respuestas. El estudiante desliza el dedo (o usa flechas/botones) para cruzar el portal correcto y ganar velocidad. Con 2 opciones, el tercer carril lleva una valla. Opciones cortas (2 a 4).', nuevo: { tipo: 'carrera-carriles', titulo: '', instruccion: 'Desliza el dedo para cambiar de carril y cruza el portal con la respuesta correcta. ¡Ganarás velocidad!', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'zona-segura': { nombre: 'Zona segura', ayuda: 'Estilo battle royale sin violencia: el personaje cae en paracaídas al centro y debe entrar al refugio con la respuesta correcta (4 esquinas) antes de que la tormenta se cierre. Opciones cortas (2 a 4).', nuevo: { tipo: 'zona-segura', titulo: '', instruccion: 'Mueve al personaje hasta el refugio con la respuesta correcta antes de que llegue la tormenta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  kart: { nombre: 'Kart de respuestas', ayuda: 'Carrera de karts: por la pista vienen cápsulas con las opciones; el estudiante cambia de carril para recoger la correcta y esquivar las incorrectas. Opciones cortas (2 a 4).', nuevo: { tipo: 'kart', titulo: '', instruccion: 'Cambia de carril y recoge la cápsula con la respuesta correcta. ¡Esquiva las demás!', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'dj-mezclas': { nombre: 'DJ de mezclas', ayuda: 'App de música con una pista distorsionada: el estudiante arrastra al reproductor la carátula con la respuesta correcta para que la canción suene limpia. Opciones cortas (2 a 4), pueden llevar emoji.', nuevo: { tipo: 'dj-mezclas', titulo: '', instruccion: 'La canción suena rara: arrastra al reproductor la carátula con la respuesta correcta para arreglarla.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'oferta-relampago': { nombre: 'Oferta relámpago', ayuda: 'Tienda online con ofertas flash: los productos tienen las opciones; el estudiante añade al carrito y compra solo la correcta antes de que se acabe el tiempo. Opciones cortas (2 a 4), pueden llevar emoji.', nuevo: { tipo: 'oferta-relampago', titulo: '', instruccion: 'Añade al carrito la respuesta correcta y pulsa «Comprar ahora» antes de que se agote la oferta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'stream-chat': { nombre: 'Moderador del directo', ayuda: 'Directo con chat en vivo: los comentarios suben y desaparecen; el estudiante fija el que tiene la respuesta correcta antes de que se pierda. Fijar uno falso quita una vida. Opciones cortas (2 a 4).', nuevo: { tipo: 'stream-chat', titulo: '', instruccion: 'El streamer hace una pregunta: toca el comentario del chat con la respuesta correcta para fijarlo antes de que desaparezca.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  emergencias: { nombre: 'Central de emergencias', ayuda: 'Central de despacho: entra una llamada con un problema urgente que contiene la pregunta y el estudiante despacha la unidad (respuesta) correcta antes de que se corte. Opciones cortas (2 a 4).', nuevo: { tipo: 'emergencias', titulo: '', instruccion: 'Escucha la llamada y despacha la unidad correcta antes de que se corte la señal.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'caja-fuerte': { nombre: 'Decodificador de caja fuerte', ayuda: 'Bóveda con anillos concéntricos que giran: el estudiante alinea la respuesta correcta en la marca de lectura y pulsa Abrir. Si la respuesta tiene 2-3 palabras, se usa un anillo por palabra.', nuevo: { tipo: 'caja-fuerte', titulo: '', instruccion: 'Gira los anillos hasta formar la respuesta correcta en la ventana de lectura y pulsa «Abrir».', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  ritmo: { nombre: 'Beat del saber', ayuda: 'Juego de ritmo con 4 carriles (A-D) y música electrónica: el estudiante toca el carril de la respuesta correcta justo cuando la nota cruza la línea. Opciones cortas (2 a 4).', nuevo: { tipo: 'ritmo', titulo: '', instruccion: 'Toca el carril de la respuesta correcta justo cuando su nota cruce la línea. Deja pasar las demás.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'chat-misterio': { nombre: 'Chat de misterio', ayuda: 'Simula un chat de mensajería: un contacto pide ayuda urgente con la pregunta y el estudiante elige la respuesta rápida correcta antes de que se desconecte. Opciones cortas (2 a 4).', nuevo: { tipo: 'chat-misterio', titulo: '', instruccion: 'Tu contacto necesita ayuda urgente: elige la respuesta correcta antes de que se desconecte.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'linterna': { nombre: 'Linterna en la oscuridad', ayuda: 'La pantalla está a oscuras con objetos escondidos que tienen las opciones. El estudiante mueve un haz de luz con el dedo (o ratón/flechas) y deja la luz quieta sobre la respuesta correcta antes de que se agote la pila. Opciones cortas (2 a 4).', nuevo: { tipo: 'linterna', titulo: '', instruccion: 'Mueve la luz con el dedo para buscar en la oscuridad y deja la luz quieta sobre la respuesta correcta antes de que se acabe la pila.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'calculo-rapido': { nombre: 'Cálculo rápido', ayuda: 'Operaciones generadas automáticamente contra el reloj.', nuevo: { tipo: 'calculo-rapido', titulo: '', modo: 'suma', rango: [1, 10], meta: 8, segundos: 90 }, campos: [TITULO, { k: 'sel', n: 'modo', l: 'Operación', o: ['suma', 'resta', 'multiplicacion', 'division', 'mixto', 'potencias', 'raices', 'ecuaciones', 'porcentajes', 'enteros'].map((m) => [m, m]) }, { k: 'rango', n: 'rango', l: 'Rango de números' }, { k: 'num', n: 'meta', l: 'Aciertos para ganar', min: 1 }, { k: 'num', n: 'segundos', l: 'Segundos', min: 10 }] },
  patron: { nombre: 'Patrones', ayuda: '¿Qué sigue en la secuencia?', nuevo: { tipo: 'patron', titulo: '', instruccion: 'Mira la fila y elige lo que va en el espacio.', retos: [{ secuencia: ['', ''], opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'retos', l: 'Retos', add: 'Agregar reto', nuevo: { secuencia: ['', ''], opciones: ['', ''], correcta: 0 }, tit: (r) => (r.secuencia || []).join(' '), campos: [{ k: 'strs', n: 'secuencia', l: 'Secuencia (emojis, números o letras)', add: 'Agregar' }, { k: 'opc', rotulo: 'Opciones para completar (marca la correcta)' }, T('explicacion', 'Explicación (opcional)')] }] },
  'completar-letra': { nombre: 'Completar la letra', ayuda: 'Palabra con una letra faltante (usa _ donde falta).', nuevo: { tipo: 'completar-letra', titulo: '', instruccion: '', items: [{ plantilla: '_apato', respuesta: 'z', opciones: ['c', 's', 'z'], pista: '' }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'items', l: 'Palabras', add: 'Agregar palabra', nuevo: { plantilla: '', respuesta: '', opciones: ['', ''], pista: '' }, tit: (i) => i.plantilla, campos: [T('plantilla', 'Palabra con _ en la letra que falta'), T('respuesta', 'Letra correcta'), { k: 'strs', n: 'opciones', l: 'Letras entre las que elige', add: 'Agregar letra' }, { k: 'emoji', n: 'pista', l: 'Pista (emoji)' }, T('regla', 'Regla ortográfica (opcional)')] }] },
  'detective-ortografia': { nombre: 'Detective de ortografía', ayuda: 'Cada oración trae una palabra mal escrita: el estudiante la toca y elige cómo se escribe bien. Escribe la oración BIEN escrita; el juego pone el error.', nuevo: { tipo: 'detective-ortografia', titulo: '', instruccion: 'Encuentra la palabra mal escrita y descubre cómo se escribe bien.', vidas: 3, oraciones: [{ frase: '', bien: '', mal: '', otras: [], regla: '' }] }, campos: [TITULO, INSTR, { k: 'num', n: 'vidas', l: 'Vidas (0 = sin vidas)', min: 0, max: 9 }, { k: 'lista', n: 'oraciones', l: 'Oraciones', add: 'Agregar oración', nuevo: { frase: '', bien: '', mal: '', otras: [], regla: '' }, tit: (o) => o.frase, campos: [T('frase', 'Oración bien escrita (ej. Mi tío tiene un campo de maíz.)'), T('bien', 'Palabra que aparecerá mal escrita (tal como está en la oración, ej. campo)'), T('mal', 'Cómo aparece con el error (ej. canpo)'), { k: 'strs', n: 'otras', l: 'Otras opciones incorrectas (opcional; si no pones ninguna se usa el error)', add: 'Agregar opción' }, T('regla', 'Regla ortográfica (opcional, se muestra al responder)')] }] },
  dictado: { nombre: 'Dictado', ayuda: 'Se lee en voz alta y el estudiante escribe (tildes y mayúsculas cuentan).', nuevo: { tipo: 'dictado', idioma: 'es-EC', titulo: '', instruccion: 'Escucha con atención y escribe lo que oyes.', items: [{ texto: '', pista: '' }] }, campos: [TITULO, IDIOMA, INSTR, { k: 'lista', n: 'items', l: 'Palabras o frases', add: 'Agregar', nuevo: { texto: '', pista: '' }, tit: (i) => i.texto, campos: [T('texto', 'Texto'), { k: 'emoji', n: 'pista', l: 'Pista (emoji)' }] }] },
  respiracion: { nombre: 'Respiración guiada', ayuda: 'Ejercicio de respirar con un círculo animado.', nuevo: { tipo: 'respiracion', titulo: '', instruccion: 'Sigue el círculo: cuando crece, inhalas; cuando se achica, exhalas.', ciclos: 3, inhalar: 3, sostener: 1, exhalar: 4, mensajeFinal: '' }, campos: [TITULO, INSTR, { k: 'num', n: 'ciclos', l: 'Repeticiones', min: 1 }, { k: 'num', n: 'inhalar', l: 'Segundos inhalando', min: 1 }, { k: 'num', n: 'sostener', l: 'Segundos sosteniendo', min: 0 }, { k: 'num', n: 'exhalar', l: 'Segundos exhalando', min: 1 }, T('mensajeFinal', 'Mensaje final')] },
  robot: { nombre: 'Robot (programación por bloques)', ayuda: 'Dibuja el mapa y elige los bloques disponibles.', nuevo: { tipo: 'robot', titulo: '', instruccion: 'Lleva al robot hasta la luz.', pista: '', mapa: ['...*'], inicio: { x: 0, y: 0, dir: 'E' }, bloques: ['avanzar', 'luz'], maxBloques: 6, optimo: 4, solucionEjemplo: ['avanzar', 'avanzar', 'avanzar', 'luz'] }, campos: [TITULO, INSTR, T('pista', 'Pista'), { k: 'mapa', n: 'mapa' }, { k: 'grupo', n: 'inicio', l: 'Dónde empieza el robot (columna, fila, dirección)', campos: [{ k: 'num', n: 'x', l: 'Columna (0 = primera)', min: 0 }, { k: 'num', n: 'y', l: 'Fila (0 = primera)', min: 0 }, { k: 'sel', n: 'dir', l: 'Mira hacia', o: [['N', 'Arriba'], ['E', 'Derecha'], ['S', 'Abajo'], ['O', 'Izquierda']] }] }, { k: 'checks', n: 'bloques', l: 'Bloques disponibles', o: [['avanzar', 'Avanzar'], ['izquierda', 'Girar izquierda'], ['derecha', 'Girar derecha'], ['luz', 'Encender luz'], ['repetir', 'Repetir']] }, { k: 'num', n: 'maxBloques', l: 'Máximo de bloques permitidos', min: 1 }, { k: 'num', n: 'optimo', l: 'Bloques de la mejor solución (3 estrellas)', min: 1 }, { k: 'strs', n: 'solucionEjemplo', l: 'Solución de ejemplo', add: 'Agregar paso', opts: [['avanzar', 'Avanzar'], ['izquierda', 'Girar izquierda'], ['derecha', 'Girar derecha'], ['luz', 'Encender luz']] }] },
  senas: { nombre: 'Lengua de señas', ayuda: 'Señas con la posición de cada dedo para la cámara.', nuevo: { tipo: 'senas', lengua: 'LSEC', titulo: '', instruccion: 'Mira cada seña e imítala con tu mano.', senas: [{ nombre: '', emoji: '👋', descripcion: '', dedos: { pulgar: 1, indice: 1, medio: 1, anular: 1, menique: 1 } }] }, campos: [TITULO, INSTR, T('lengua', 'Lengua de señas'), { k: 'lista', n: 'senas', l: 'Señas', add: 'Agregar seña', nuevo: { nombre: '', emoji: '👋', descripcion: '', dedos: { pulgar: 1, indice: 1, medio: 1, anular: 1, menique: 1 } }, tit: (s) => s.nombre, campos: [T('nombre', 'Nombre'), { k: 'emoji', n: 'emoji', l: 'Emoji' }, { k: 'area', n: 'descripcion', l: 'Cómo se hace' }, { k: 'dedos' }] }] },
  simulador: { nombre: 'Simulador', ayuda: 'Circuito, ciclo del agua, fracciones o monedas.', nuevo: { tipo: 'simulador', simulador: 'monedas', titulo: '', instruccion: '', config: { monedas: [1, 5, 10, 25], retos: [{ producto: '', icono: '🛍️', precio: 5 }] } }, campos: [TITULO, INSTR, { k: 'sel', n: 'simulador', l: 'Simulador', o: [['monedas', 'Monedas (tiendita)'], ['fracciones', 'Fracciones'], ['circuito', 'Circuito eléctrico'], ['ciclo-agua', 'Ciclo del agua']] }, { k: 'grupo', n: 'config', l: 'Configuración', campos: (root) => ({ monedas: [{ k: 'nums', n: 'monedas', l: 'Monedas disponibles (valores)' }, { k: 'lista', n: 'retos', l: 'Productos', add: 'Agregar producto', nuevo: { producto: '', icono: '🛍️', precio: 5 }, tit: (r) => r.producto, campos: [T('producto', 'Producto'), { k: 'emoji', n: 'icono', l: 'Emoji' }, { k: 'num', n: 'precio', l: 'Precio', min: 1 }] }], fracciones: [{ k: 'lista', n: 'retos', l: 'Retos', add: 'Agregar reto', nuevo: { numerador: 1, denominador: 2, forma: 'pizza' }, tit: (r) => `${r.numerador}/${r.denominador}`, campos: [{ k: 'num', n: 'numerador', l: 'Numerador', min: 0 }, { k: 'num', n: 'denominador', l: 'Denominador', min: 1 }, { k: 'sel', n: 'forma', l: 'Figura', o: [['pizza', 'Pizza'], ['barra', 'Barra']] }] }], circuito: [{ k: 'lista', n: 'materiales', l: 'Materiales', add: 'Agregar material', nuevo: { id: '', nombre: '', icono: '🔩', conduce: true }, tit: (m) => m.nombre, campos: [T('id', 'Código corto'), T('nombre', 'Nombre'), { k: 'emoji', n: 'icono', l: 'Emoji' }, { k: 'sel', n: 'conduce', l: 'Conduce electricidad', bool: true, o: [['true', 'Sí'], ['false', 'No']] }] }] }[root.simulador] || []) }, { ...OPC(), opcional: true, l: 'Preguntas (opcionales)' }] },
};

// ---------------------------------------------------------------- campos
function Etiqueta({ l, children }) {
  return (
    <label className="block text-xs font-bold text-suave">
      {l}
      <div className="mt-1 font-normal">{children}</div>
    </label>
  );
}

function ListaStrs({ f, valor = [], onChange, num }) {
  const set = (i, v) => onChange(valor.map((x, j) => (j === i ? v : x)));
  return (
    <Etiqueta l={f.l}>
      <div className="space-y-1.5">
        {valor.map((v, i) => (
          <div key={i} className="flex gap-2">
            {f.opts ? (
              <select className={inp} value={v} onChange={(e) => set(i, e.target.value)}>
                {f.opts.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
              </select>
            ) : (
              <input className={inp} type={num ? 'number' : 'text'} step={num ? 0.1 : undefined} value={v} onChange={(e) => set(i, num ? Number(e.target.value) : f.upper ? e.target.value.toUpperCase() : e.target.value)} />
            )}
            <button type="button" aria-label="Quitar" className={btnQuitar} onClick={() => onChange(quitar(valor, i))}>×</button>
          </div>
        ))}
        <button type="button" className={btnMini} onClick={() => onChange([...valor, f.opts ? f.opts[0][0] : num ? 0 : ''])}>+ {f.add || 'Agregar'}</button>
      </div>
    </Etiqueta>
  );
}

function Opciones({ obj, onChange, rotulo = 'Respuestas (toca «Correcta» en la buena)' }) {
  const ops = obj.opciones || [];
  return (
    <Etiqueta l={rotulo}>
      <div className="space-y-1.5">
        {ops.map((o, k) => (
          <div key={k} className="flex items-center gap-2">
            <input className={`${inp} ${obj.correcta === k ? 'border-[#059669] ring-1 ring-[#059669]' : ''}`} placeholder={`Respuesta ${k + 1}`} value={o} onChange={(e) => onChange({ ...obj, opciones: ops.map((y, m) => (m === k ? e.target.value : y)) })} />
            <button
              type="button"
              aria-pressed={obj.correcta === k}
              onClick={() => onChange({ ...obj, correcta: k })}
              className={`w-24 shrink-0 rounded-lg px-2 py-2 text-xs font-bold transition ${obj.correcta === k ? 'bg-[#059669] text-white' : 'text-suave ring-1 ring-borde hover:bg-emerald-50'}`}
            >
              {obj.correcta === k ? '✓ Correcta' : 'Correcta'}
            </button>
            <button type="button" aria-label="Quitar respuesta" className={btnQuitar} disabled={ops.length <= 2} onClick={() => onChange({ ...obj, opciones: quitar(ops, k), correcta: obj.correcta === k ? 0 : obj.correcta > k ? obj.correcta - 1 : obj.correcta })}>×</button>
          </div>
        ))}
        {ops.length < 4 && <button type="button" className={btnMini} onClick={() => onChange({ ...obj, opciones: [...ops, ''] })}>+ Otra respuesta</button>}
      </div>
    </Etiqueta>
  );
}

function Mapa({ valor = ['...'], onChange }) {
  const filas = valor.map((f) => [...f]);
  const ancho = Math.max(1, ...filas.map((f) => f.length));
  const norm = (rows) => rows.map((r) => r.join('').padEnd(ancho, '#'));
  const ciclo = { '.': '*', '*': '#', '#': '.' };
  const celda = { '.': 'bg-emerald-200 text-emerald-900', '*': 'bg-yellow-300 text-yellow-900', '#': 'bg-slate-400 text-slate-100' };
  const redim = (w, h) => {
    const rows = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => filas[y]?.[x] ?? '.'));
    onChange(rows.map((r) => r.join('')));
  };
  return (
    <Etiqueta l="Mapa (toca una casilla para cambiarla)">
      <div className="mb-2 flex flex-wrap gap-3 text-xs">
        <span className="rounded bg-emerald-200 px-2 py-1">🟩 Piso</span>
        <span className="rounded bg-yellow-300 px-2 py-1">💡 Luz por encender</span>
        <span className="rounded bg-slate-400 px-2 py-1 text-white">⬛ Vacío</span>
        <button type="button" className={btnMini} onClick={() => redim(Math.min(ancho + 1, 10), filas.length)}>+ Columna</button>
        <button type="button" className={btnMini} disabled={ancho <= 1} onClick={() => redim(ancho - 1, filas.length)}>− Columna</button>
        <button type="button" className={btnMini} onClick={() => redim(ancho, Math.min(filas.length + 1, 10))}>+ Fila</button>
        <button type="button" className={btnMini} disabled={filas.length <= 1} onClick={() => redim(ancho, filas.length - 1)}>− Fila</button>
      </div>
      <div className="inline-grid gap-1" style={{ gridTemplateColumns: `repeat(${ancho}, 2.5rem)` }}>
        {filas.map((fila, y) =>
          Array.from({ length: ancho }, (_, x) => {
            const c = fila[x] ?? '#';
            return (
              <button key={`${x}-${y}`} type="button" title={`Columna ${x}, fila ${y}`} className={`h-10 rounded text-lg font-black ${celda[c]}`} onClick={() => { const r = filas.map((q) => [...q]); r[y][x] = ciclo[c]; onChange(norm(r)); }}>
                {c === '*' ? '💡' : c === '#' ? '' : '·'}
              </button>
            );
          }),
        )}
      </div>
    </Etiqueta>
  );
}

const DEDOS = [['pulgar', 'Pulgar'], ['indice', 'Índice'], ['medio', 'Medio'], ['anular', 'Anular'], ['menique', 'Meñique']];
function Dedos({ obj, onChange }) {
  const d = obj.dedos || {};
  const val = (v) => (v === null || v === undefined ? 'n' : String(v));
  return (
    <Etiqueta l="Posición de los dedos">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {DEDOS.map(([k, lab]) => (
          <div key={k} className="text-xs">
            {lab}
            <select className={inp} value={val(d[k])} onChange={(e) => onChange({ ...obj, dedos: { ...d, [k]: e.target.value === 'n' ? null : Number(e.target.value) } })}>
              <option value="1">Extendido</option>
              <option value="0">Doblado</option>
              <option value="n">No importa</option>
            </select>
          </div>
        ))}
      </div>
    </Etiqueta>
  );
}

function Lista({ f, valor = [], onChange, raiz }) {
  const set = (i, o) => onChange(valor.map((x, j) => (j === i ? o : x)));
  return (
    <div>
      <h4 className="mb-1.5 text-xs font-black">{f.l} ({valor.length})</h4>
      <div className="space-y-3">
        {valor.map((it, i) => (
          <div key={i} className="rounded-lg border border-borde bg-white p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="flex-1 truncate text-xs font-black text-suave">{i + 1}. {f.tit?.(it) || ''}</span>
              <button type="button" aria-label="Subir" className="rounded px-1.5 text-suave hover:bg-marca-50 disabled:opacity-30" disabled={i === 0} onClick={() => onChange(mover(valor, i, -1))}>↑</button>
              <button type="button" aria-label="Bajar" className="rounded px-1.5 text-suave hover:bg-marca-50 disabled:opacity-30" disabled={i === valor.length - 1} onClick={() => onChange(mover(valor, i, 1))}>↓</button>
              <button type="button" className="rounded px-1.5 text-xs font-bold text-suave hover:bg-rose-50 hover:text-rose-600" onClick={() => onChange(quitar(valor, i))}>Quitar</button>
            </div>
            <Campos campos={f.campos} obj={it} onChange={(o) => set(i, o)} raiz={raiz} />
          </div>
        ))}
        <button type="button" className={btnMini} onClick={() => onChange([...valor, clon(f.nuevo)])}>+ {f.add || 'Agregar'}</button>
      </div>
    </div>
  );
}

const esOpcional = (f) => f.k === 'text' && /\(opcional/i.test(f.l || '');
const sinOpcional = (l) => l.replace(/\s*\(opcional[^)]*\)/i, '');

/** Texto opcional: se muestra como «+ Explicación» y se despliega al tocarlo (o si ya tiene valor). */
function TextoOpcional({ f, v, onChange }) {
  const [abierto, setAbierto] = useState(false);
  if (!abierto && !v)
    return (
      <button type="button" className={btnMini} onClick={() => setAbierto(true)}>
        + {sinOpcional(f.l)}
      </button>
    );
  return (
    <Etiqueta l={f.l}>
      <input className={inp} placeholder={f.ph} value={v ?? ''} onChange={(e) => onChange(e.target.value)} autoFocus={abierto && !v} />
    </Etiqueta>
  );
}

/** Renderiza una lista de campos sobre `obj`; devuelve el objeto nuevo en onChange. */
export function Campos({ campos, obj, onChange, raiz = obj }) {
  const set = (n, v) => onChange({ ...obj, [n]: v });
  return (
    <div className="space-y-3">
      {campos.map((f, idx) => {
        const key = `${f.k}-${f.n || idx}`;
        const v = obj[f.n];
        switch (f.k) {
          case 'emoji':
            return <Etiqueta key={key} l={f.l}><EmojiInput className={inp} placeholder={f.ph} value={v} onChange={(x) => set(f.n, x)} /></Etiqueta>;
          case 'text':
            if (esOpcional(f)) return <TextoOpcional key={key} f={f} v={v} onChange={(x) => set(f.n, x)} />;
            return <Etiqueta key={key} l={f.l}><input className={inp} placeholder={f.ph} value={v ?? ''} onChange={(e) => set(f.n, e.target.value)} /></Etiqueta>;
          case 'area':
            return <Etiqueta key={key} l={f.l}><textarea className={`${inp} min-h-24`} value={v ?? ''} onChange={(e) => set(f.n, e.target.value)} /></Etiqueta>;
          case 'num':
            return <Etiqueta key={key} l={f.l}><input className={inp} type="number" step={f.step} min={f.min} max={f.max} value={v ?? ''} onChange={(e) => set(f.n, e.target.value === '' ? '' : Number(e.target.value))} /></Etiqueta>;
          case 'sel': {
            const opts = f.dyn ? f.dyn(raiz) : f.o;
            const cur = f.bool ? String(v ?? f.def ?? false) : v ?? '';
            return (
              <Etiqueta key={key} l={f.l}>
                <select className={inp} value={cur} onChange={(e) => set(f.n, f.bool ? e.target.value === 'true' : e.target.value)}>
                  {!opts.some(([val]) => String(val) === cur) && <option value={cur}>{cur || '— elegir —'}</option>}
                  {opts.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
                </select>
              </Etiqueta>
            );
          }
          case 'checks':
            return (
              <Etiqueta key={key} l={f.l}>
                <div className="flex flex-wrap gap-3">
                  {f.o.map(([val, lab]) => (
                    <label key={val} className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={(v || []).includes(val)} onChange={(e) => set(f.n, e.target.checked ? [...(v || []), val] : (v || []).filter((x) => x !== val))} />
                      {lab}
                    </label>
                  ))}
                </div>
              </Etiqueta>
            );
          case 'strs':
            return <ListaStrs key={key} f={f} valor={v} onChange={(x) => set(f.n, x)} />;
          case 'nums':
            return <ListaStrs key={key} f={f} valor={v} num onChange={(x) => set(f.n, x)} />;
          case 'pares':
            return (
              <div key={key}>
                <h4 className="mb-1.5 text-xs font-black">{f.l} ({(v || []).length})</h4>
                <div className="space-y-1.5">
                  {(v || []).map((p, i) => (
                    <div key={i} className="flex gap-2">
                      <input className={inp} placeholder={f.a} value={p[0]} onChange={(e) => set(f.n, v.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
                      <input className={inp} placeholder={f.b} value={p[1]} onChange={(e) => set(f.n, v.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
                      <button type="button" aria-label="Quitar" className={btnQuitar} onClick={() => set(f.n, quitar(v, i))}>×</button>
                    </div>
                  ))}
                  <button type="button" className={btnMini} onClick={() => set(f.n, [...(v || []), ['', '']])}>+ Agregar pareja</button>
                </div>
              </div>
            );
          case 'rango':
            return (
              <Etiqueta key={key} l={f.l}>
                <div className="flex items-center gap-2">
                  <input className={inp} type="number" value={v?.[0] ?? 0} onChange={(e) => set(f.n, [Number(e.target.value), v?.[1] ?? 10])} />
                  <span>a</span>
                  <input className={inp} type="number" value={v?.[1] ?? 10} onChange={(e) => set(f.n, [v?.[0] ?? 0, Number(e.target.value)])} />
                </div>
              </Etiqueta>
            );
          case 'opc':
            return <Opciones key={key} obj={obj} onChange={onChange} rotulo={f.rotulo} />;
          case 'mapa':
            return <Mapa key={key} valor={v} onChange={(x) => set(f.n, x)} />;
          case 'dedos':
            return <Dedos key={key} obj={obj} onChange={onChange} />;
          case 'grupo': {
            const cs = typeof f.campos === 'function' ? f.campos(raiz) : f.campos;
            return (
              <fieldset key={key} className="rounded-lg border border-borde p-3">
                <legend className="px-1 text-xs font-black">{f.l}</legend>
                <Campos campos={cs} obj={v || {}} onChange={(o) => set(f.n, o)} raiz={raiz} />
              </fieldset>
            );
          }
          case 'lista':
            if (f.opcional && v === undefined)
              return <button key={key} type="button" className={btnMini} onClick={() => set(f.n, [clon(f.nuevo)])}>+ {f.l}</button>;
            return <Lista key={key} f={f} valor={v} onChange={(x) => set(f.n, x)} raiz={raiz} />;
          default:
            return null;
        }
      })}
    </div>
  );
}

TIPOS['camara-clasificar'].campos = TIPOS.clasificar.campos;
