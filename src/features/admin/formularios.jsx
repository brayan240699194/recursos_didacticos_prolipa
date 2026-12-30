import { useState } from 'react';
import { EmojiInput } from './ui.jsx';
import { ESTILOS_RESPUESTA, configVoz, preguntasNecesarias } from '../../dominio/juegos/vozLaberintoLogica.js';
import { configPortales, preguntasNecesarias as preguntasPortales } from '../../dominio/juegos/portalesLogica.js';

// ============================================================================
//  Editor por formularios: cada tipo de actividad se describe con una lista de
//  campos. Así cualquier persona edita el contenido sin conocer JSON.
//  Tipos de campo: text, area, num, sel, bool, emoji, strs, nums, pares, lista,
//  opc (opciones + respuesta correcta), rango, grupo.
// ============================================================================

export const inp = 'w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm';
const btnMini = 'inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-bold text-marca-700 hover:bg-marca-50';
const btnQuitar = 'shrink-0 rounded-md px-2 text-lg leading-none text-suave hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30';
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
const TITULO = T('titulo', 'Título');
const INSTR = T('instruccion', 'Instrucción para el estudiante');
const OPC = (extra = []) => ({ k: 'lista', n: 'preguntas', l: 'Preguntas', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)'), ...extra] });
const TUTOR = { k: 'sel', n: 'tutor', l: 'Patito tutor', bool: true, def: true, o: [['true', '🦆 Mostrar el patito tutor (da pistas y anima)'], ['false', 'Sin patito tutor']] };

export const TIPOS = {
  ahorcado: { nombre: "El ahorcado", ayuda: "Ahorcado en versión amable: el estudiante adivina una palabra letra por letra y cada error revienta un globo (tiene 6). Si no escribes palabras, salen palabras del nivel que elijas. Si las escribes, puedes agregar una pista después de dos puntos, como «gato: animal que maúlla».", nuevo: {"tipo": "ahorcado", "titulo": "", "instruccion": "Adivina la palabra letra por letra. ¡Cuidado con los globos!", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "nivel", l: "Nivel de las palabras", o: [["facil", "Fácil (palabras cortas)"], ["medio", "Medio"], ["dificil", "Difícil (palabras largas)"]] }, { k: 'num', n: "rondas", l: "Número de palabras (de 3 a 15)", min: 3, max: 15 }, { k: 'strs', n: "palabras", l: "Solo estas palabras (opcional, como gato: animal que maúlla)", add: "Agregar palabra" }] },
  'opcion-multiple': { nombre: 'Preguntas de opción múltiple', ayuda: 'Preguntas con varias opciones y una correcta.', nuevo: { tipo: 'opcion-multiple', titulo: '', vision: false, tutor: true, preguntas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, { k: 'sel', n: 'vision', l: 'Cómo responde el estudiante', bool: true, o: [['false', 'Normal (tocar o hacer clic)'], ['true', '📷 Con visión artificial (apunta con el dedo a la cámara)']] }, TUTOR, OPC([T('pista', 'Pista que da el patito tutor (opcional, sin decir la respuesta)')])] },
  carrera: { nombre: 'Juego: carrera', ayuda: 'Preguntas como carrera contra un robot.', nuevo: { tipo: 'carrera', titulo: '', preguntas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, OPC()] },
  'camara-globos': { nombre: 'Cámara: revienta los globos', ayuda: 'El estudiante apunta con el dedo (o toca) solo los globos que cumplen la consigna.', nuevo: { tipo: 'camara-globos', titulo: '', rondas: [{ consigna: '', correctos: ['', ''], incorrectos: ['', ''] }] }, campos: [TITULO, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { consigna: '', correctos: ['', ''], incorrectos: ['', ''] }, tit: (r) => r.consigna, campos: [T('consigna', 'Consigna (ej. Revienta los números pares)'), { k: 'strs', n: 'correctos', l: 'Globos correctos', add: 'Agregar correcto' }, { k: 'strs', n: 'incorrectos', l: 'Globos incorrectos', add: 'Agregar incorrecto' }] }] },
  'sopa-letras': { nombre: 'Sopa de letras', ayuda: 'Palabras escondidas en una cuadrícula (máx. 12 letras).', nuevo: { tipo: 'sopa-letras', titulo: '', palabras: ['', ''], nivel: 'facil' }, campos: [TITULO, { k: 'strs', n: 'palabras', l: 'Palabras a encontrar', add: 'Agregar palabra', upper: true }, { k: 'sel', n: 'nivel', l: 'Dificultad', o: [['facil', 'Fácil'], ['medio', 'Medio'], ['dificil', 'Difícil']] }] },
  unir: { nombre: 'Unir parejas', ayuda: 'Unir cada palabra con su pareja (2 a 6 parejas).', nuevo: { tipo: 'unir', titulo: '', pares: [['', ''], ['', '']] }, campos: [TITULO, { k: 'pares', n: 'pares', l: 'Parejas', a: 'Palabra', b: 'Pareja (puede ser emoji)' }] },
  memoria: { nombre: 'Memoria', ayuda: 'Juego de cartas para encontrar las parejas.', nuevo: { tipo: 'memoria', titulo: '', instruccion: 'Encuentra las parejas.', pares: [['', ''], ['', '']] }, campos: [TITULO, INSTR, { k: 'pares', n: 'pares', l: 'Parejas', a: 'Carta 1', b: 'Carta 2' }] },
  desliza: { nombre: 'Verdadero o falso', ayuda: 'El estudiante desliza cada afirmación a verdadero o falso.', nuevo: { tipo: 'desliza', titulo: '', afirmaciones: [{ texto: '', verdadero: true }] }, campos: [TITULO, { k: 'lista', n: 'afirmaciones', l: 'Afirmaciones', add: 'Agregar afirmación', nuevo: { texto: '', verdadero: true }, tit: (a) => a.texto, campos: [T('texto', 'Afirmación'), { k: 'sel', n: 'verdadero', l: 'Es', bool: true, o: [['true', 'Verdadera'], ['false', 'Falsa']] }, T('explicacion', 'Explicación (opcional)')] }] },
  'laberinto-sensor': { nombre: 'Fútbol del saber (giroscopio)', ayuda: 'El estudiante inclina la tablet (o arrastra con el dedo / usa flechas en PC) para llevar el balón al arco de la respuesta correcta, esquivando defensas. Agitar mezcla los arcos. Opciones muy cortas (2 a 4, ideal con emoji).', nuevo: { tipo: 'laberinto-sensor', titulo: '', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'sopla': { nombre: 'Sopla y navega (micrófono)', ayuda: 'El estudiante sopla al micrófono para mover un barquito y detenerse frente a la puerta de la respuesta correcta. Sin micrófono: botón «mantén presionado». Opciones cortas (2 a 4).', nuevo: { tipo: 'sopla', titulo: '', instruccion: 'Sopla al micrófono para mover el barco y detente frente a la puerta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'sintonizador': { nombre: 'Sintoniza la radio (dial)', ayuda: 'El estudiante gira un dial para sintonizar emisoras; cada emisora es una opción. Confirma con «¡Sintonizar!» en la correcta. Opciones cortas (2 a 4).', nuevo: { tipo: 'sintonizador', titulo: '', instruccion: 'Gira el dial para sintonizar las emisoras y elige la respuesta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'esquiva-atrapa': { nombre: 'Atrapa en el espacio (giroscopio)', ayuda: 'El estudiante mueve un cohete inclinando la tablet (o arrastrando / flechas) para atrapar la respuesta correcta que cae del cielo y esquivar las incorrectas. Opciones cortas (2 a 4).', nuevo: { tipo: 'esquiva-atrapa', titulo: '', instruccion: 'Inclina la tablet para mover el cohete: atrapa la respuesta correcta y esquiva las demás.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'catapulta': { nombre: 'Lanza y acierta (resortera)', ayuda: 'El estudiante estira una resortera, apunta y lanza hacia la diana de la respuesta correcta. Opciones cortas (2 a 4).', nuevo: { tipo: 'catapulta', titulo: '', instruccion: 'Estira la resortera, apunta y lanza hacia la diana de la respuesta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'pesca': { nombre: 'Pesca submarina', ayuda: 'Los peces nadan con las opciones. El estudiante mueve el anzuelo con el dedo o el mouse hasta el pez de la respuesta correcta y lo toca para pescarlo. Opciones cortas (2 a 4).', nuevo: { tipo: 'pesca', titulo: '', instruccion: 'Mueve el anzuelo hasta el pez con la respuesta correcta y tócalo para pescarlo.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'alimenta': { nombre: 'Alimenta al monstruo', ayuda: 'Un monstruo hambriento hace una pregunta; el estudiante arrastra a su boca la comida con la respuesta correcta. Si es incorrecta, la escupe. Opciones cortas (2 a 4).', nuevo: { tipo: 'alimenta', titulo: '', instruccion: 'Arrastra hasta la boca del monstruo la comida con la respuesta correcta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'carrera-carriles': { nombre: 'Carrera de obstáculos (carriles)', ayuda: 'Un corredor avanza solo por 3 carriles; en cada ronda llegan 3 portales con respuestas. El estudiante desliza el dedo (o usa flechas/botones) para cruzar el portal correcto y ganar velocidad. Con 2 opciones, el tercer carril lleva una valla. Opciones cortas (2 a 4).', nuevo: { tipo: 'carrera-carriles', titulo: '', instruccion: 'Desliza el dedo para cambiar de carril y cruza el portal con la respuesta correcta. ¡Ganarás velocidad!', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'zona-segura': { nombre: 'Zona segura', ayuda: 'Estilo battle royale sin violencia: el personaje cae en paracaídas al centro y debe entrar al refugio con la respuesta correcta (4 esquinas) antes de que la tormenta se cierre. Opciones cortas (2 a 4).', nuevo: { tipo: 'zona-segura', titulo: '', instruccion: 'Mueve al personaje hasta el refugio con la respuesta correcta antes de que llegue la tormenta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'camara-cabeza': { nombre: 'Cámara: apunta con la nariz', ayuda: 'Aparecen dos respuestas, una a cada lado: el estudiante gira la cabeza (la cámara sigue su nariz) hacia la correcta y la sostiene un momento. Si escribes 3 o 4 opciones, en cada ronda se muestran la correcta y una incorrecta al azar. Sin cámara, se toca la respuesta.', nuevo: { tipo: 'camara-cabeza', titulo: '', instruccion: 'Apunta con la nariz a la respuesta correcta y sostenla un momento.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  'camara-sino': { nombre: 'Cámara: sí o no con la cabeza', ayuda: 'Aparece una frase sobre la cámara: si es verdadera, el estudiante asiente con la cabeza (sí); si es falsa, la niega (no). Sin cámara, toca Sí o No.', nuevo: { tipo: 'camara-sino', titulo: '', instruccion: 'Lee la frase: si es verdad, asiente con la cabeza; si es falsa, niega.', afirmaciones: [{ texto: '', verdadero: true }, { texto: '', verdadero: false }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'afirmaciones', l: 'Afirmaciones', add: 'Agregar afirmación', nuevo: { texto: '', verdadero: true }, tit: (a) => a.texto, campos: [T('texto', 'Afirmación'), { k: 'sel', n: 'verdadero', l: 'Es', bool: true, o: [['true', 'Verdadera'], ['false', 'Falsa']] }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  francotirador: { nombre: 'Francotirador de respuestas', ayuda: 'Un campo de tiro con carteles de madera que llevan las respuestas: se deslizan por rieles o asoman detrás de cajas. El estudiante apunta con la mira (dedo, mouse o flechas) y dispara al cartel correcto. Si le da a uno incorrecto pierde una vida. Respuestas cortas (2 a 4).', nuevo: { tipo: 'francotirador', titulo: '', instruccion: 'Apunta al cartel con la respuesta correcta y dispara.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  kart: { nombre: 'Kart de respuestas', ayuda: 'Carrera de karts: por la pista vienen cápsulas con las opciones; el estudiante cambia de carril para recoger la correcta y esquivar las incorrectas. Opciones cortas (2 a 4).', nuevo: { tipo: 'kart', titulo: '', instruccion: 'Cambia de carril y recoge la cápsula con la respuesta correcta. ¡Esquiva las demás!', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'dj-mezclas': { nombre: 'DJ de mezclas', ayuda: 'App de música con una pista distorsionada: el estudiante arrastra al reproductor la carátula con la respuesta correcta para que la canción suene limpia. Opciones cortas (2 a 4), pueden llevar emoji.', nuevo: { tipo: 'dj-mezclas', titulo: '', instruccion: 'La canción suena rara: arrastra al reproductor la carátula con la respuesta correcta para arreglarla.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'camara-escalada': { nombre: 'Cámara: escalada del conocimiento', ayuda: 'Juego para el proyector: un escalador sube una montaña, un tramo por cada respuesta correcta. El estudiante pasa la mano abierta sobre la respuesta que cree correcta y cierra la mano (puño) para agarrarla (sin cámara se toca). Una respuesta equivocada es un resbalón: quita una vida. Funciona con cualquier materia: escribe tus preguntas (2 a 4 respuestas cada una; se usan hasta 10 por partida). Con el teclado: teclas 1 a 4.', nuevo: { tipo: 'camara-escalada', titulo: '', instruccion: 'Sube a la cima: abre la mano sobre la respuesta correcta y ciérrala para agarrarla.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Preguntas (al menos 3)', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'camara-portales': { nombre: 'Cámara: laberinto de portales', ayuda: 'El estudiante mueve la mano frente a la cámara y, al cerrar el puño, el personaje camina hacia ella por un laberinto (con la mano abierta se queda quieto): solo un camino llega a la puerta y los demás son callejones. En el laberinto hay portales 🌀 por parejas: al pisar uno, el personaje aparece en el otro, en otro camino (puede ser un atajo o alejarlo). La puerta solo se abre con todas las llaves 🔑: al pisar una llave sale una pregunta y se elige dejando el dedo quieto sobre la respuesta (si se equivoca pierde una vida y puede probar otra). Escribe una pregunta (2 a 4 respuestas) por cada llave de la partida: laberintos × llaves; si faltan, el formulario te avisa. Sin cámara se juega presionando y arrastrando con el mouse o el dedo. Los laberintos se crean solos: elige la dificultad, cuántos serán (hasta 5), cuántas llaves, cuántas parejas de portales y el personaje (uno de la lista o una imagen tuya).', nuevo: { tipo: 'camara-portales', titulo: '', instruccion: 'Cierra el puño para caminar y ábrelo para parar: recoge las llaves y llega a la puerta. ¡Usa los portales!', nivel: 'facil', laberintos: 2, llaves: 2, portales: 1, personaje: 'raton', personajeImagen: '', preguntas: [0, 1, 2, 3].map(() => ({ pregunta: '', opciones: ['', ''], correcta: 0 })) }, campos: [TITULO, INSTR, { k: 'sel', n: 'personaje', l: 'Personaje', o: [['raton', 'Ratón 🐭'], ['gato', 'Gatito 🐱'], ['perro', 'Perrito 🐶'], ['conejo', 'Conejito 🐰']] }, { k: 'imagen', n: 'personajeImagen', l: 'O sube una imagen para tu personaje (opcional; si la subes, se usa en lugar del animal)' }, { k: 'sel', n: 'nivel', l: 'Dificultad del laberinto', o: [['facil', 'Fácil (pequeño: 7×5 casillas)'], ['medio', 'Medio (9×6)'], ['dificil', 'Difícil (grande: 12×8, pide más pulso)']] }, { k: 'num', n: 'laberintos', l: 'Cuántos laberintos (de 1 a 5)', min: 1, max: 5 }, { k: 'num', n: 'llaves', l: 'Llaves en cada laberinto (de 0 a 5; con 0 la puerta ya está abierta)', min: 0, max: 5 }, { k: 'num', n: 'portales', l: 'Parejas de portales en cada laberinto (de 0 a 3)', min: 0, max: 3 }, { k: 'aviso', fn: (a) => { const hacen = preguntasPortales(a); const { llaves, laberintos } = configPortales(a); const tiene = (a.preguntas || []).filter((p) => String(p?.pregunta ?? '').trim()).length; if (!llaves) return null; return tiene >= hacen ? { ok: true, texto: `✅ Tienes ${tiene} preguntas: las ${hacen} que necesita la partida.` } : { ok: false, texto: `⚠️ Faltan ${hacen - tiene} preguntas: ${laberintos} laberintos × ${llaves} llaves = ${hacen} y tienes ${tiene}. Agrega las que faltan abajo.` }; } }, OPC()] },
  'voz-laberinto': { nombre: 'Voz: laberinto de voz', ayuda: 'El estudiante guía a un personaje (ratón, gatito, perrito o conejito) por un laberinto hablando: dice «izquierda», «derecha», «arriba» o «abajo», las palabras que ve en pantalla (también varias seguidas). Las direcciones son desde la vista del estudiante, como se ve la pantalla. La salida es una puerta que solo se abre cuando recoge todas las llaves: al pisar una llave sale una pregunta y, si responde bien, la consigue (si se equivoca pierde una vida y puede probar otra respuesta). Escribe una pregunta (2 a 4 respuestas) por cada llave de la partida: laberintos × llaves. Si faltan, el formulario te avisa. El estudiante puede responder tocando o por voz, diciendo como tú elijas (1, 2, 3 · A, B, C · opción 1). Necesita el micrófono; si no hay, se juega tocando las palabras o con las flechas. Los laberintos se crean solos: elige la dificultad (a más dificultad, laberinto más grande y enredado), cuántos serán (hasta 5), cuántas llaves y el personaje (uno de la lista o una imagen tuya).', nuevo: { tipo: 'voz-laberinto', titulo: '', instruccion: 'Recoge las llaves respondiendo y sal por la puerta diciendo: izquierda, derecha, arriba o abajo.', nivel: 'facil', laberintos: 2, llaves: 2, respuestas: 'numeros', personaje: 'raton', personajeImagen: '', preguntas: [0, 1, 2, 3].map(() => ({ pregunta: '', opciones: ['', ''], correcta: 0 })) }, campos: [TITULO, INSTR, { k: 'sel', n: 'personaje', l: 'Personaje', o: [['raton', 'Ratón 🐭'], ['gato', 'Gatito 🐱'], ['perro', 'Perrito 🐶'], ['conejo', 'Conejito 🐰']] }, { k: 'imagen', n: 'personajeImagen', l: 'O sube una imagen para tu personaje (opcional; si la subes, se usa en lugar del animal)' }, { k: 'sel', n: 'nivel', l: 'Dificultad del laberinto', o: [['facil', 'Fácil (pequeño: 5×4 casillas)'], ['medio', 'Medio (7×5)'], ['dificil', 'Difícil (grande: 9×7)'], ['experto', 'Experto (muy grande y enredado: 11×8)']] }, { k: 'num', n: 'laberintos', l: 'Cuántos laberintos (de 1 a 5)', min: 1, max: 5 }, { k: 'num', n: 'llaves', l: 'Llaves en cada laberinto (de 0 a 5; con 0 la puerta ya está abierta)', min: 0, max: 5 }, { k: 'sel', n: 'respuestas', l: 'Cómo dicen las respuestas los estudiantes (por voz o tocando)', o: Object.entries(ESTILOS_RESPUESTA).map(([id, e]) => [id, e.nombre]) }, { k: 'aviso', fn: (a) => { const hacen = preguntasNecesarias(a); const { llaves } = configVoz(a); const tiene = (a.preguntas || []).filter((p) => String(p?.pregunta ?? '').trim()).length; if (!llaves) return null; return tiene >= hacen ? { ok: true, texto: `✅ Tienes ${tiene} preguntas: las ${hacen} que necesita la partida.` } : { ok: false, texto: `⚠️ Faltan ${hacen - tiene} preguntas: ${configVoz(a).laberintos} laberintos × ${llaves} llaves = ${hacen} y tienes ${tiene}. Agrega las que faltan abajo.` }; } }, OPC()] },
  'camara-baldosas': { nombre: 'Cámara: dispara la respuesta', ayuda: 'Juego para el proyector: las respuestas son dianas y la mano es la mira. El estudiante apunta con la mano abierta a la que cree correcta y cierra el puño para disparar (sin cámara se toca la diana). Elige jugar con un estudiante (con vidas) o con dos equipos por turnos. Funciona con cualquier materia: escribe tus preguntas (2 a 4 respuestas cortas cada una; se usan hasta 10 por partida). Con el teclado: teclas 1 a 4.', nuevo: { tipo: 'camara-baldosas', titulo: '', instruccion: 'Apunta a la respuesta correcta con la mano abierta y cierra el puño para disparar.', equipos: 1, rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'sel', n: 'equipos', l: 'Cómo se juega', o: [['1', 'Un estudiante (3 vidas)'], ['2', 'Dos equipos por turnos']] }, { k: 'lista', n: 'rondas', l: 'Preguntas (al menos 3)', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  'camara-agarra': { nombre: 'Cámara: agarra la respuesta con la pinza', ayuda: 'Se lee la pregunta y el estudiante agarra con la pinza (pulgar e índice juntos) la tarjeta con la respuesta correcta y la suelta en la caja de arriba. Sin cámara la arrastra con el mouse o el dedo. Tiene 3 vidas: soltar una respuesta equivocada quita una. Funciona con cualquier materia: escribe tus preguntas (2 a 4 respuestas cortas cada una; se usan hasta 10 por partida).', nuevo: { tipo: 'camara-agarra', titulo: '', instruccion: 'Agarra la respuesta correcta y suéltala en la caja.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Preguntas (al menos 3)', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  'salta-responde': { nombre: 'Salta y responde', ayuda: 'Juego de plataformas para cualquier materia: el niño salta, toma la ficha con la respuesta correcta y llega a la puerta antes de que se acabe el tiempo. Una ficha equivocada quita una vida. Escribe respuestas cortas (2 a 4 por pregunta); las de hasta 4 letras se ven en la ficha y las más largas se leen en la lista de abajo.', nuevo: { tipo: 'salta-responde', titulo: '', instruccion: 'Salta por las plataformas, toma la ficha con la respuesta correcta y llega a la puerta antes de que se acabe el tiempo.', segundos: 40, rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'num', n: 'segundos', l: 'Segundos por pregunta (de 15 a 90)', min: 15 }, { k: 'lista', n: 'rondas', l: 'Preguntas', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'oferta-relampago': { nombre: 'Oferta relámpago', ayuda: 'Tienda online con ofertas flash: los productos tienen las opciones; el estudiante añade al carrito y compra solo la correcta antes de que se acabe el tiempo. Opciones cortas (2 a 4), pueden llevar emoji.', nuevo: { tipo: 'oferta-relampago', titulo: '', instruccion: 'Añade al carrito la respuesta correcta y pulsa «Comprar ahora» antes de que se agote la oferta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'stream-chat': { nombre: 'Moderador del directo', ayuda: 'Directo con chat en vivo: los comentarios suben y desaparecen; el estudiante fija el que tiene la respuesta correcta antes de que se pierda. Fijar uno falso quita una vida. Opciones cortas (2 a 4).', nuevo: { tipo: 'stream-chat', titulo: '', instruccion: 'El streamer hace una pregunta: toca el comentario del chat con la respuesta correcta para fijarlo antes de que desaparezca.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  ritmo: { nombre: 'Beat del saber', ayuda: 'Juego de ritmo con 4 carriles (A-D) y música electrónica: el estudiante toca el carril de la respuesta correcta justo cuando la nota cruza la línea. Opciones cortas (2 a 4).', nuevo: { tipo: 'ritmo', titulo: '', instruccion: 'Toca el carril de la respuesta correcta justo cuando su nota cruce la línea. Deja pasar las demás.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'chat-misterio': { nombre: 'Chat de misterio', ayuda: 'Simula un chat de mensajería: un contacto pide ayuda urgente con la pregunta y el estudiante elige la respuesta rápida correcta antes de que se desconecte. Opciones cortas (2 a 4).', nuevo: { tipo: 'chat-misterio', titulo: '', instruccion: 'Tu contacto necesita ayuda urgente: elige la respuesta correcta antes de que se desconecte.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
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

/** Imagen propia: se reduce a 128 px (PNG) y se guarda dentro de la actividad. */
function reducirImagen(archivo, lado = 128) {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo.'));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => rechazar(new Error('Ese archivo no es una imagen válida.'));
      img.onload = () => {
        const escala = Math.min(1, lado / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * escala));
        c.height = Math.max(1, Math.round(img.height * escala));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolver(c.toDataURL('image/png'));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

function CampoImagen({ f, v, onChange }) {
  const [error, setError] = useState('');
  const elegir = async (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    try {
      setError('');
      onChange(await reducirImagen(archivo));
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <Etiqueta l={f.l}>
      <div className="flex items-center gap-3">
        {v ? <img src={v} alt="Tu personaje" className="size-14 rounded-lg border border-borde bg-slate-100 object-contain" /> : <span className="flex size-14 items-center justify-center rounded-lg border border-dashed border-borde text-xs text-suave">Sin imagen</span>}
        <label className={`${btnMini} cursor-pointer`}>
          {v ? 'Cambiar imagen' : 'Subir imagen'}
          <input type="file" accept="image/*" className="hidden" onChange={elegir} />
        </label>
        {v && <button type="button" className={btnMini} onClick={() => onChange('')}>Quitar</button>}
      </div>
      {error && <p className="mt-1 text-xs font-bold text-rose-600">{error}</p>}
    </Etiqueta>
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
          case 'imagen':
            return <CampoImagen key={key} f={f} v={v} onChange={(x) => set(f.n, x)} />;
          case 'aviso': {
            const r = f.fn(obj);
            return r ? <p key={key} role="status" className={`rounded-lg px-3 py-2 text-sm font-bold ${r.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>{r.texto}</p> : null;
          }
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

