import { useState } from 'react';
import { EmojiInput } from './ui.jsx';
import { ESTILOS_RESPUESTA, configVoz, preguntasNecesarias } from '../../dominio/juegos/vozLaberintoLogica.js';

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
  reloj: { nombre: 'El reloj', ayuda: 'Para aprender la hora: el estudiante lee un reloj de manecillas y elige la hora, o pone las manecillas en la hora que se le pide. Los ejercicios se crean solos; tú eliges el nivel (desde horas en punto hasta minuto a minuto).', nuevo: { tipo: 'reloj', titulo: '', instruccion: 'Aprende a leer la hora y a poner el reloj.', modo: 'mixto', nivel: 'cuartos', rondas: 8 }, campos: [TITULO, INSTR, { k: 'sel', n: 'modo', l: 'Qué practicar', o: [['mixto', 'Un poco de todo'], ['leer', 'Leer el reloj'], ['poner', 'Poner la hora']] }, { k: 'sel', n: 'nivel', l: 'Nivel', o: [['hora', 'Horas en punto'], ['media', 'Horas y medias'], ['cuartos', 'Con cuartos (y cuarto, menos cuarto)'], ['cinco', 'De 5 en 5 minutos'], ['minuto', 'Minuto a minuto']] }, { k: 'num', n: 'rondas', l: 'Número de rondas (de 3 a 15)', min: 3, max: 15 }] },
  dinero: { nombre: "Dinero y vueltos", ayuda: "Para aprender el dinero: contar monedas y billetes, pagar justo y calcular el vuelto (en dólares y centavos). Los ejercicios se crean solos; tú eliges el nivel.", nuevo: {"tipo": "dinero", "titulo": "", "instruccion": "Cuenta el dinero, paga justo y calcula el vuelto.", "modo": "mixto", "nivel": "mixto", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Un poco de todo"], ["contar", "Contar el dinero"], ["pagar", "Pagar justo"], ["vuelto", "Calcular el vuelto"]] }, { k: 'sel', n: "nivel", l: "Nivel", o: [["centavos", "Solo centavos (menos de $1)"], ["dolares", "Dólares enteros"], ["mixto", "Dólares y centavos"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  medidas: { nombre: "Balanza y medidas", ayuda: "Para aprender a medir: leer una regla en centímetros y equilibrar una balanza en kilos. Los ejercicios se crean solos; tú eliges el nivel.", nuevo: {"tipo": "medidas", "titulo": "", "instruccion": "Mide con la regla y equilibra la balanza.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Regla y balanza"], ["regla", "Medir con la regla"], ["balanza", "Equilibrar la balanza"]] }, { k: 'sel', n: "nivel", l: "Nivel", o: [["facil", "Fácil (hasta 10)"], ["medio", "Medio (hasta 15)"], ["dificil", "Difícil (hasta 20, con medios)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  geometria: { nombre: "Figuras y simetría", ayuda: "Para aprender geometría: reconocer figuras (y contar sus lados), clasificar ángulos (agudo, recto, obtuso) y completar dibujos simétricos. Los ejercicios se crean solos; tú eliges el nivel.", nuevo: {"tipo": "geometria", "titulo": "", "instruccion": "Reconoce figuras, clasifica ángulos y completa dibujos simétricos.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Figuras, ángulos y simetría"], ["figura", "Reconocer figuras"], ["angulo", "Clasificar ángulos"], ["simetria", "Completar la simetría"]] }, { k: 'sel', n: "nivel", l: "Nivel", o: [["facil", "Fácil"], ["medio", "Medio"], ["dificil", "Difícil"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  recta: { nombre: "Recta numérica", ayuda: "Para aprender los números en la recta: ubicar un número tocando su lugar y leer el número que marca una bandera. Los ejercicios se crean solos; tú eliges la recta (enteros, de 10 en 10, decimales o con negativos).", nuevo: {"tipo": "recta", "titulo": "", "instruccion": "Ubica los números en la recta y lee el que marca la bandera.", "modo": "mixto", "nivel": "diez", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ubicar y leer"], ["ubicar", "Ubicar números"], ["leer", "Leer números"]] }, { k: 'sel', n: "nivel", l: "Recta", o: [["diez", "Del 0 al 10"], ["veinte", "Del 0 al 20"], ["cien", "Del 0 al 100 (de 10 en 10)"], ["decimales", "Decimales (de 0 a 1)"], ["negativos", "Con negativos (−10 a 10)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  arreglos: { nombre: "Multiplicación con arreglos", ayuda: "Para entender la multiplicación: contar los puntos de un arreglo (filas × columnas) y armar arreglos como «3 filas de 4». Los ejercicios se crean solos; tú eliges hasta qué tabla llegar.", nuevo: {"tipo": "arreglos", "titulo": "", "instruccion": "Cuenta y arma arreglos de puntos para entender la multiplicación.", "modo": "mixto", "maxFactor": 5, "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Contar y armar"], ["contar", "Contar los puntos"], ["armar", "Armar el arreglo"]] }, { k: 'num', n: 'maxFactor', l: 'Llegar hasta la tabla del (5, 7 o 10)', min: 5, max: 10 }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  graficos: { nombre: "Gráficos de barras", ayuda: "Para aprender estadística básica: leer gráficos de barras (cuántos, quién tiene más o menos, cuántos más, total) y armar el gráfico a partir de una tabla de datos. Los ejercicios se crean solos; tú eliges el nivel.", nuevo: {"tipo": "graficos", "titulo": "", "instruccion": "Lee gráficos de barras y arma los tuyos con los datos de la tabla.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Leer y armar gráficos"], ["leer", "Leer gráficos"], ["armar", "Armar gráficos"]] }, { k: 'sel', n: "nivel", l: "Nivel", o: [["facil", "Fácil (3 barras, hasta 5, con números)"], ["medio", "Medio (4 barras, hasta 10)"], ["dificil", "Difícil (5 barras, hasta 20)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  silabas: { nombre: "Separar en sílabas", ayuda: "Para aprender a separar palabras en sílabas: tocar entre las letras donde se corta la palabra y contar cuántas sílabas tiene. Si no escribes palabras, salen palabras del nivel que elijas; si las escribes, solo saldrán las tuyas (con guiones, como ma-ri-po-sa, o sin ellos: se separan solas).", nuevo: {"tipo": "silabas", "titulo": "", "instruccion": "Corta las palabras en sílabas y cuenta cuántas tienen.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Cortar y contar"], ["cortar", "Cortar en sílabas"], ["contar", "Contar sílabas"]] }, { k: 'sel', n: "nivel", l: "Nivel de las palabras", o: [["facil", "Fácil (palabras cortas)"], ["medio", "Medio (3 sílabas)"], ["dificil", "Difícil (largas, diptongos y hiatos)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'strs', n: "palabras", l: "Solo estas palabras (opcional, como ma-ri-po-sa)", add: "Agregar palabra" }] },
  ahorcado: { nombre: "Adivina la palabra", ayuda: "Ahorcado en versión amable: el estudiante adivina una palabra letra por letra y cada error revienta un globo (tiene 6). Si no escribes palabras, salen palabras del nivel que elijas. Si las escribes, puedes agregar una pista después de dos puntos, como «gato: animal que maúlla».", nuevo: {"tipo": "ahorcado", "titulo": "", "instruccion": "Adivina la palabra letra por letra. ¡Cuidado con los globos!", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "nivel", l: "Nivel de las palabras", o: [["facil", "Fácil (palabras cortas)"], ["medio", "Medio"], ["dificil", "Difícil (palabras largas)"]] }, { k: 'num', n: "rondas", l: "Número de palabras (de 3 a 15)", min: 3, max: 15 }, { k: 'strs', n: "palabras", l: "Solo estas palabras (opcional, como gato: animal que maúlla)", add: "Agregar palabra" }] },
  oraciones: { nombre: "Armar oraciones", ayuda: "Para aprender a escribir oraciones: ordenar las palabras (y al final se muestra la oración con su mayúscula y sus signos) y elegir si una oración termina en punto, es pregunta (¿ ?) o es exclamación (¡ !). Si no escribes oraciones, salen oraciones del nivel que elijas. Si las escribes, ponles sus signos: «El gato duerme.», «¿Dónde vive el cóndor?», «¡Qué susto!».", nuevo: {"tipo": "oraciones", "titulo": "", "instruccion": "Ordena las palabras y elige los signos de cada oración.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ordenar y poner signos"], ["ordenar", "Ordenar las palabras"], ["signos", "Elegir los signos"]] }, { k: 'sel', n: "nivel", l: "Nivel de las oraciones", o: [["facil", "Fácil (3 a 4 palabras)"], ["medio", "Medio (5 a 6 palabras)"], ["dificil", "Difícil (7 o más palabras)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'strs', n: "oraciones", l: "Solo estas oraciones (opcional, con sus signos)", add: "Agregar oración" }] },
  sinonimos: { nombre: "Sinónimos y antónimos", ayuda: "El estudiante elige la palabra que significa lo mismo (sinónimo) o lo contrario (antónimo). Si no escribes parejas, salen parejas del nivel que elijas. Si las escribes, elige «Solo sinónimos» o «Solo antónimos» según lo que sean tus parejas.", nuevo: {"tipo": "sinonimos", "titulo": "", "instruccion": "Elige la palabra que significa lo mismo o lo contrario.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Sinónimos y antónimos"], ["sinonimos", "Solo sinónimos (significan lo mismo)"], ["antonimos", "Solo antónimos (significan lo contrario)"]] }, { k: 'sel', n: "nivel", l: "Nivel", o: [["facil", "Fácil"], ["medio", "Medio"], ["dificil", "Difícil"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'pares', n: 'pares', l: 'Tus parejas (opcional)', a: 'Palabra', b: 'Su pareja' }] },
  alfabeto: { nombre: "Letra y dibujo", ayuda: "Para los más pequeños: ver un dibujo y elegir con qué letra empieza, o ver una letra y tocar el dibujo que empieza con ella. La pregunta se lee en voz alta. Puedes elegir solo vocales, letras comunes o todo el abecedario, o escribir las letras que quieras practicar (al menos 4).", nuevo: {"tipo": "alfabeto", "titulo": "", "instruccion": "Descubre con qué letra empieza cada dibujo.", "modo": "mixto", "nivel": "vocales", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Dibujo → letra y letra → dibujo"], ["inicial", "¿Con qué letra empieza?"], ["imagen", "Toca el dibujo de la letra"]] }, { k: 'sel', n: "nivel", l: "Letras", o: [["vocales", "Solo vocales"], ["comunes", "Letras comunes"], ["todas", "Todo el abecedario"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'strs', n: "letras", l: "Solo estas letras (opcional, al menos 4)", add: "Agregar letra" }] },
  ciclos: { nombre: "Ciclos y procesos", ayuda: "Para aprender ciclos y procesos: ordenar las etapas (el ciclo del agua, de la mariposa, de una planta…) y responder «¿qué pasa después?». Elige un proceso preparado o escribe el tuyo: ponle nombre y escribe sus etapas en orden (de 3 a 7).", nuevo: {"tipo": "ciclos", "titulo": "", "instruccion": "Ordena las etapas de cada ciclo y descubre qué pasa después.", "modo": "mixto", "proceso": "todos", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ordenar y «¿qué pasa después?»"], ["ordenar", "Ordenar las etapas"], ["siguiente", "¿Qué pasa después?"]] }, { k: 'sel', n: "proceso", l: "Proceso", o: [["todos", "Todos los procesos"], ["agua", "El ciclo del agua"], ["mariposa", "El ciclo de la mariposa"], ["planta", "El ciclo de una planta"], ["rana", "El ciclo de la rana"], ["dia", "Las partes del día"], ["pan", "Cómo se hace el pan"], ["reciclaje", "El camino del reciclaje"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'text', n: 'nombreProceso', l: 'Nombre de tu proceso (opcional)' }, { k: 'strs', n: "pasos", l: "Tus etapas, en orden (opcional, de 3 a 7)", add: "Agregar etapa" }] },
  mapa: { nombre: "Mapa del Ecuador", ayuda: "Un mapa esquemático del Ecuador con las 24 provincias (casillas ordenadas como en el país, con colores por región). El estudiante ubica provincias tocando su casilla, reconoce su región (Costa, Sierra, Oriente, Insular) y aprende sus capitales. Tú eliges cuántas provincias usar.", nuevo: {"tipo": "mapa", "titulo": "", "instruccion": "Ubica las provincias, descubre su región y aprende sus capitales.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ubicar, región y capital"], ["ubicar", "Ubicar provincias"], ["region", "Reconocer la región"], ["capital", "Conocer las capitales"]] }, { k: 'sel', n: "nivel", l: "Cuántas provincias", o: [["facil", "Fácil (10 provincias)"], ["medio", "Medio (18 provincias)"], ["dificil", "Difícil (las 24 provincias)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  'planta-partes': { nombre: "La planta (partes)", ayuda: "Un dibujo de una planta con raíz, tallo, hojas, flor y fruto. El estudiante ubica cada parte tocándola, aprende para qué sirve y si está sobre o bajo la tierra. Tú eliges cuántas partes usar.", nuevo: {"tipo":"planta-partes","titulo":"","instruccion":"Ubica las partes de la planta y descubre para qué sirve cada una.","modo":"mixto","nivel":"facil","rondas":8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ubicar y aprender"], ["ubicar", "Ubicar partes"], ["dato", "¿Para qué sirve cada parte?"], ["grupo", "¿Sobre o bajo la tierra?"]] }, { k: 'sel', n: "nivel", l: "Cuántas partes", o: [["facil", "Fácil (3 partes)"], ["medio", "Medio (4 partes)"], ["dificil", "Difícil (las 5 partes)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  'sistema-solar': { nombre: "Sistema solar", ayuda: "El Sol y los ocho planetas en orden (no está a escala). El estudiante ubica cada astro tocándolo, descubre sus datos curiosos y su tipo (rocoso, gigante de gas o de hielo). Tú eliges cuántos astros usar.", nuevo: {"tipo":"sistema-solar","titulo":"","instruccion":"Ubica el Sol y los planetas, y descubre qué hace especial a cada uno.","modo":"mixto","nivel":"facil","rondas":8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ubicar y aprender"], ["ubicar", "Ubicar astros"], ["dato", "¿Qué sabes de cada uno?"], ["grupo", "¿Qué tipo de astro es?"]] }, { k: 'sel', n: "nivel", l: "Cuántos astros", o: [["facil", "Fácil (5 astros)"], ["medio", "Medio (7 astros)"], ["dificil", "Difícil (los 9 astros)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  'esqueleto-huesos': { nombre: "El esqueleto (huesos)", ayuda: "Un esqueleto con diez huesos principales. El estudiante ubica cada hueso tocándolo, aprende para qué sirve y en qué parte del cuerpo está. Tú eliges cuántos huesos usar.", nuevo: {"tipo":"esqueleto-huesos","titulo":"","instruccion":"Ubica los huesos del cuerpo y descubre para qué sirve cada uno.","modo":"mixto","nivel":"facil","rondas":8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ubicar y aprender"], ["ubicar", "Ubicar huesos"], ["dato", "¿Para qué sirve cada hueso?"], ["grupo", "¿En qué parte del cuerpo está?"]] }, { k: 'sel', n: "nivel", l: "Cuántos huesos", o: [["facil", "Fácil (5 huesos)"], ["medio", "Medio (7 huesos)"], ["dificil", "Difícil (los 10 huesos)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  'celula-partes': { nombre: "La célula (partes)", ayuda: "Una célula animal con siete partes. El estudiante ubica cada parte tocándola y aprende para qué sirve. Tú eliges cuántas partes usar.", nuevo: {"tipo":"celula-partes","titulo":"","instruccion":"Ubica las partes de la célula y descubre para qué sirve cada una.","modo":"mixto","nivel":"facil","rondas":8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ubicar y aprender"], ["ubicar", "Ubicar partes"], ["dato", "¿Para qué sirve cada parte?"]] }, { k: 'sel', n: "nivel", l: "Cuántas partes", o: [["facil", "Fácil (3 partes)"], ["medio", "Medio (5 partes)"], ["dificil", "Difícil (las 7 partes)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  'mapa-america': { nombre: "Mapa de América", ayuda: "Un mapa de América con los 35 países, con colores por subregión. El estudiante ubica países tocándolos en el mapa, reconoce en qué parte de América están (Norteamérica, Centroamérica, El Caribe o Sudamérica) y aprende sus capitales. Tú eliges cuántos países usar.", nuevo: {"tipo": "mapa-america", "titulo": "", "instruccion": "Ubica los países de América, descubre en qué parte están y aprende sus capitales.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ubicar, subregión y capital"], ["ubicar", "Ubicar países"], ["subregion", "Reconocer la subregión"], ["capital", "Conocer las capitales"]] }, { k: 'sel', n: "nivel", l: "Cuántos países", o: [["facil", "Fácil (12 países)"], ["medio", "Medio (24 países)"], ["dificil", "Difícil (los 35 países)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  'cuerpo-organos': { nombre: "Cuerpo humano (órganos)", ayuda: "Un dibujo del cuerpo humano con nueve órganos. El estudiante ubica los órganos tocándolos, aprende para qué sirven y a qué sistema pertenecen (nervioso, respiratorio, circulatorio, digestivo o excretor). Tú eliges cuántos órganos usar.", nuevo: {"tipo": "cuerpo-organos", "titulo": "", "instruccion": "Ubica los órganos, descubre para qué sirven y a qué sistema pertenecen.", "modo": "mixto", "nivel": "facil", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ubicar, función y sistema"], ["ubicar", "Ubicar órganos"], ["funcion", "¿Para qué sirve?"], ["sistema", "¿A qué sistema pertenece?"]] }, { k: 'sel', n: "nivel", l: "Cuántos órganos", o: [["facil", "Fácil (5 órganos)"], ["medio", "Medio (7 órganos)"], ["dificil", "Difícil (los 9 órganos)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  tiempo: { nombre: "Línea de tiempo", ayuda: "El estudiante ordena hechos históricos del más antiguo al más reciente, elige cuál ocurrió primero y adivina el año. Usa hechos preparados (Ecuador o el mundo) o escribe los tuyos: el hecho y su año (al menos 4, sin repetir años).", nuevo: {"tipo": "tiempo", "titulo": "", "instruccion": "Ordena los hechos del más antiguo al más reciente.", "modo": "mixto", "tema": "ecuador", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Ordenar, «¿cuál fue primero?» y año"], ["ordenar", "Ordenar de más antiguo a más reciente"], ["primero", "¿Cuál ocurrió primero?"], ["anio", "¿En qué año ocurrió?"]] }, { k: 'sel', n: "tema", l: "Tema", o: [["ecuador", "Historia del Ecuador"], ["mundo", "Historia del mundo"], ["todos", "Ecuador y el mundo"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'pares', n: 'pares', l: 'Tus hechos (opcional, al menos 4)', a: 'Hecho', b: 'Año (ej. 1830)' }] },
  partes: { nombre: "Partes y funciones", ayuda: "El estudiante aprende para qué sirve cada parte de un todo (la planta, el cuerpo humano, la computadora, la célula) y reconoce qué parte hace cada función. Elige un tema preparado o escribe el tuyo: ponle nombre y escribe cada parte con su función (al menos 4).", nuevo: {"tipo": "partes", "titulo": "", "instruccion": "Descubre para qué sirve cada parte.", "modo": "mixto", "conjunto": "todos", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "¿Para qué sirve? y «¿qué parte es?»"], ["funcion", "¿Para qué sirve cada parte?"], ["parte", "¿Qué parte hace esto?"]] }, { k: 'sel', n: "conjunto", l: "Tema", o: [["todos", "Todos los temas"], ["planta", "La planta"], ["cuerpo", "El cuerpo humano"], ["computadora", "La computadora"], ["celula", "La célula"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'text', n: 'nombreTodo', l: 'Nombre de tu tema (opcional)' }, { k: 'pares', n: 'pares', l: 'Tus partes (opcional, al menos 4)', a: 'Parte', b: 'Para qué sirve' }] },
  clasificar: { nombre: "Clasificación", ayuda: "El estudiante elige a qué grupo pertenece cada cosa: seres vivos y no vivos, vertebrados e invertebrados, reciclaje, estados de la materia… Elige un tema preparado o escribe el tuyo: cada elemento con su grupo (al menos 4 elementos y de 2 a 4 grupos).", nuevo: {"tipo": "clasificar", "titulo": "", "instruccion": "Elige a qué grupo pertenece cada cosa.", "tema": "todos", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "tema", l: "Tema", o: [["todos", "Todos los temas"], ["vivos", "Seres vivos y no vivos"], ["reinos", "Animales, plantas y hongos"], ["vertebrados", "Vertebrados e invertebrados"], ["reciclaje", "Reciclaje"], ["materia", "Estados de la materia"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'text', n: 'nombreTema', l: 'Nombre de tu tema (opcional)' }, { k: 'pares', n: 'pares', l: 'Tus elementos (opcional, al menos 4)', a: 'Elemento', b: 'Grupo' }] },
  calendario: { nombre: "Calendario", ayuda: "El estudiante aprende los días de la semana, los meses, cuántos días tiene cada mes y las fechas importantes del Ecuador. Si quieres, escribe tus propias fechas: la celebración y su fecha, por ejemplo «10 de agosto» (al menos 4).", nuevo: {"tipo": "calendario", "titulo": "", "instruccion": "Aprende los días, los meses y las fechas importantes.", "modo": "mixto", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Secuencias, días del mes y fechas"], ["secuencia", "¿Qué día o mes viene?"], ["dias", "¿Cuántos días tiene el mes?"], ["fechas", "Fechas importantes"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'pares', n: 'pares', l: 'Tus fechas (opcional, al menos 4)', a: 'Celebración', b: 'Fecha (ej. 10 de agosto)' }] },
  emociones: { nombre: "Emociones", ayuda: "El estudiante reconoce emociones en caritas y dice cómo se sentiría en una situación. Puedes escribir tus propias situaciones con la emoción: alegría, tristeza, enojo, miedo, sorpresa, asco, vergüenza o cansancio (al menos 4).", nuevo: {"tipo": "emociones", "titulo": "", "instruccion": "Descubre qué emoción es y cómo nos sentimos.", "modo": "mixto", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Caritas y situaciones"], ["cara", "¿Qué emoción es?"], ["situacion", "¿Cómo te sientes si…?"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'pares', n: 'pares', l: 'Tus situaciones (opcional, al menos 4)', a: 'Situación', b: 'Emoción (alegría, miedo…)' }] },
  ingles: { nombre: "Inglés con imágenes", ayuda: "Vocabulario básico de inglés con dibujos: tocar el dibujo de una palabra, decir cómo se escribe en inglés y qué significa. La palabra se lee en voz alta en inglés. Elige un tema o escribe tus palabras con un emoji como dibujo (al menos 4).", nuevo: {"tipo": "ingles", "titulo": "", "instruccion": "Aprende palabras en inglés con dibujos.", "modo": "mixto", "tema": "todos", "rondas": 8}, campos: [TITULO, INSTR, { k: 'sel', n: "modo", l: "Qué practicar", o: [["mixto", "Dibujos, palabras y significados"], ["imagen", "Toca el dibujo"], ["palabra", "¿Cómo se dice en inglés?"], ["espanol", "¿Qué significa?"]] }, { k: 'sel', n: "tema", l: "Tema", o: [["todos", "Todos los temas"], ["animales", "Animales (Animals)"], ["frutas", "Frutas (Fruits)"], ["escuela", "Escuela (School)"], ["casa", "Casa (Home)"], ["naturaleza", "Naturaleza (Nature)"], ["transporte", "Transporte (Transport)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }, { k: 'pares', n: 'pares', l: 'Tus palabras (opcional, al menos 4)', a: 'Palabra en inglés', b: 'Dibujo (emoji)' }] },
  sudoku: { nombre: "Sudoku mini", ayuda: "Un sudoku de 4×4: se completa con los números 1, 2, 3 y 4 sin repetirlos en filas, columnas ni cuadros de 2×2. Cada tablero tiene una sola solución y se genera solo, distinto cada vez. Elige cuántas pistas ve el estudiante.", nuevo: {"tipo": "sudoku", "titulo": "", "instruccion": "Completa el cuadro con los números del 1 al 4 sin repetir.", "nivel": "facil", "rondas": 3}, campos: [TITULO, INSTR, { k: 'sel', n: "nivel", l: "Dificultad", o: [["facil", "Fácil (muchas pistas)"], ["medio", "Medio"], ["dificil", "Difícil (pocas pistas)"]] }, { k: 'num', n: "rondas", l: "Número de rondas (de 3 a 15)", min: 3, max: 15 }] },
  "camara-secuencia": { nombre: "Cámara: ordena la secuencia con la pinza", ayuda: "El estudiante agarra cada etapa juntando pulgar e índice y la suelta en su casillero numerado, en el orden correcto. Sin cámara se arrastra con el dedo. Elige un proceso preparado (el ciclo del agua, de la mariposa…) o escribe el tuyo: ponle nombre y escribe sus etapas en orden (de 3 a 6).", nuevo: {"tipo": "camara-secuencia", "titulo": "", "instruccion": "Agarra cada etapa y suéltala en su casillero, en orden.", "proceso": "todos", "nombreProceso": "", "pasos": ["", "", ""]}, campos: [TITULO, INSTR, { k: 'sel', n: "proceso", l: "Proceso", o: [["todos", "Uno al azar"], ["agua", "El ciclo del agua"], ["mariposa", "El ciclo de la mariposa"], ["planta", "El ciclo de una planta"], ["rana", "El ciclo de la rana"], ["dia", "Las partes del día"], ["pan", "Cómo se hace el pan"], ["reciclaje", "El camino del reciclaje"]] }, { k: 'text', n: 'nombreProceso', l: 'Nombre de tu proceso (opcional)' }, { k: 'strs', n: "pasos", l: "Tus etapas, en orden (opcional, de 3 a 6)", add: "Agregar etapa" }] },
  fracciones: { nombre: 'Fracciones', ayuda: 'Figuras (pizza y barra) para aprender fracciones: leer la fracción pintada, pintar una fracción y comparar. Los ejercicios se crean solos; tú eliges qué practicar. Si escribes fracciones (como 1/2 o 3/4), solo saldrán esas.', nuevo: { tipo: 'fracciones', titulo: '', instruccion: 'Mira las figuras: lee, pinta y compara fracciones.', modo: 'mixto', figura: 'mixta', maxDenominador: 8, rondas: 8 }, campos: [TITULO, INSTR, { k: 'sel', n: 'modo', l: 'Qué practicar', o: [['mixto', 'Un poco de todo'], ['leer', 'Leer fracciones'], ['pintar', 'Pintar fracciones'], ['comparar', 'Comparar fracciones']] }, { k: 'sel', n: 'figura', l: 'Figura', o: [['mixta', 'Pizza y barra'], ['pizza', 'Pizza'], ['barra', 'Barra']] }, { k: 'num', n: 'maxDenominador', l: 'Partes más pequeñas (denominador más grande, de 3 a 12)', min: 3, max: 12 }, { k: 'num', n: 'rondas', l: 'Número de rondas (de 3 a 15)', min: 3, max: 15 }, { k: 'strs', n: 'fracciones', l: 'Solo estas fracciones (opcional, como 3/4)', add: 'Agregar fracción' }] },
  'trazar-letras': { nombre: 'Trazar letras', ayuda: 'Una manita muestra cómo se escribe cada letra (con el orden de los trazos) y luego el estudiante la repasa con el dedo o el mouse y gana estrellas. Escribe cada una en su casillero: letras (a-z, A-Z, ñ, vocales con tilde) o números (0-9), hasta 3 caracteres seguidos, como «a», «A», «ma» o «12». Máximo 12.', nuevo: { tipo: 'trazar-letras', titulo: '', instruccion: 'Mira cómo se escribe la letra y luego repásala con el dedo, siguiendo los números, sin salirte del contorno.', letras: ['a', 'e', 'i'] }, campos: [TITULO, INSTR, { k: 'strs', n: 'letras', l: 'Letras o sílabas (hasta 12)', add: 'Agregar letra' }] },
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
  'camara-cabeza': { nombre: 'Cámara: apunta con la nariz', ayuda: 'Aparecen dos respuestas, una a cada lado: el estudiante gira la cabeza (la cámara sigue su nariz) hacia la correcta y la sostiene un momento. Si escribes 3 o 4 opciones, en cada ronda se muestran la correcta y una incorrecta al azar. Sin cámara, se toca la respuesta.', nuevo: { tipo: 'camara-cabeza', titulo: '', instruccion: 'Apunta con la nariz a la respuesta correcta y sostenla un momento.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  'camara-sino': { nombre: 'Cámara: sí o no con la cabeza', ayuda: 'Aparece una frase sobre la cámara: si es verdadera, el estudiante asiente con la cabeza (sí); si es falsa, la niega (no). Sin cámara, toca Sí o No.', nuevo: { tipo: 'camara-sino', titulo: '', instruccion: 'Lee la frase: si es verdad, asiente con la cabeza; si es falsa, niega.', afirmaciones: [{ texto: '', verdadero: true }, { texto: '', verdadero: false }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'afirmaciones', l: 'Afirmaciones', add: 'Agregar afirmación', nuevo: { texto: '', verdadero: true }, tit: (a) => a.texto, campos: [T('texto', 'Afirmación'), { k: 'sel', n: 'verdadero', l: 'Es', bool: true, o: [['true', 'Verdadera'], ['false', 'Falsa']] }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  'camara-boca': { nombre: 'Cámara: come la respuesta', ayuda: 'Las respuestas flotan en burbujas sobre la imagen de la cámara. El estudiante mueve la cara para llevar su boca hasta la respuesta correcta y la abre para «comérsela». Si come una incorrecta pierde una vida. Sin cámara, se toca la burbuja.', nuevo: { tipo: 'camara-boca', titulo: '', instruccion: 'Lleva tu boca hasta la respuesta correcta y ábrela para comértela.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  'camara-mirada': { nombre: 'Cámara: elige con la mirada', ayuda: 'Aparecen de 2 a 4 respuestas en los bordes de la cámara. Un punto sigue hacia dónde mira el estudiante (cabeza y ojos); si sostiene la mirada sobre una respuesta un momento, la elige. Sin cámara, se toca la respuesta.', nuevo: { tipo: 'camara-mirada', titulo: '', instruccion: 'Mira la respuesta correcta y sostén la mirada un momento.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  'ritmo-palmas': { nombre: 'Cofre de las palmas', ayuda: 'Se juega con palmas (o golpecitos en la mesa) frente al micrófono. «Palmas por sílaba»: el juego dice una palabra y el estudiante da una palma por cada sílaba. «Repetir el ritmo»: el juego toca un ritmo y el estudiante lo repite. Si no escribes palabras, salen palabras del nivel que elijas. Sin micrófono se juega con un botón.', nuevo: { tipo: 'ritmo-palmas', titulo: '', instruccion: 'Da una palma por cada sílaba para abrir el cofre.', modo: 'silabas', nivel: 'facil', rondas: 8 }, campos: [TITULO, INSTR, { k: 'sel', n: 'modo', l: 'Qué practicar', o: [['silabas', 'Palmas por sílaba'], ['ritmo', 'Repetir el ritmo']] }, { k: 'sel', n: 'nivel', l: 'Nivel', o: [['facil', 'Fácil'], ['medio', 'Medio'], ['dificil', 'Difícil']] }, { k: 'num', n: 'rondas', l: 'Número de cofres (de 3 a 15)', min: 3, max: 15 }, { k: 'strs', n: 'palabras', l: 'Solo estas palabras (opcional, como 🦋 mariposa o ma-ri-po-sa)', add: 'Agregar palabra' }] },
  'dibuja-figura': { nombre: 'Dibuja y colorea', ayuda: 'El estudiante dibuja con el dedo o el mouse en una hoja en blanco y la colorea. En «Dibujar» y «Completar» la app reconoce la figura (círculo, triángulo, cuadrado…). En «Dibujo libre» escribes una consigna por dibujo («Dibuja tu familia») y no se califica: puede guardar su dibujo.', nuevo: { tipo: 'dibuja-figura', titulo: '', instruccion: 'Dibuja las figuras con el dedo o el mouse, y coloréalas.', modo: 'mixto', figuras: ['circulo', 'triangulo', 'cuadrado', 'rectangulo'], rondas: 8, consignas: [] }, campos: [TITULO, INSTR, { k: 'sel', n: 'modo', l: 'Qué hará el estudiante', o: [['mixto', 'Dibujar y completar figuras'], ['dibujar', 'Dibujar la figura que se pide'], ['completar', 'Completar la parte que falta'], ['libre', 'Dibujo libre (tú escribes qué dibujar)']] }, { k: 'checks', n: 'figuras', l: 'Figuras (no se usan en dibujo libre)', o: [['circulo', '⚪ Círculo'], ['triangulo', '🔺 Triángulo'], ['cuadrado', '🟥 Cuadrado'], ['rectangulo', '▭ Rectángulo'], ['rombo', '🔶 Rombo'], ['estrella', '⭐ Estrella'], ['linea', '📏 Línea recta']] }, { k: 'num', n: 'rondas', l: 'Número de rondas (de 3 a 15; no se usa en dibujo libre)', min: 3, max: 15 }, { k: 'strs', n: 'consignas', l: 'Solo para dibujo libre: qué dibujar (una por dibujo)', add: 'Agregar consigna' }] },
  francotirador: { nombre: 'Francotirador de respuestas', ayuda: 'Un campo de tiro con carteles de madera que llevan las respuestas: se deslizan por rieles o asoman detrás de cajas. El estudiante apunta con la mira (dedo, mouse o flechas) y dispara al cartel correcto. Si le da a uno incorrecto pierde una vida. Respuestas cortas (2 a 4).', nuevo: { tipo: 'francotirador', titulo: '', instruccion: 'Apunta al cartel con la respuesta correcta y dispara.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  kart: { nombre: 'Kart de respuestas', ayuda: 'Carrera de karts: por la pista vienen cápsulas con las opciones; el estudiante cambia de carril para recoger la correcta y esquivar las incorrectas. Opciones cortas (2 a 4).', nuevo: { tipo: 'kart', titulo: '', instruccion: 'Cambia de carril y recoge la cápsula con la respuesta correcta. ¡Esquiva las demás!', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'dj-mezclas': { nombre: 'DJ de mezclas', ayuda: 'App de música con una pista distorsionada: el estudiante arrastra al reproductor la carátula con la respuesta correcta para que la canción suene limpia. Opciones cortas (2 a 4), pueden llevar emoji.', nuevo: { tipo: 'dj-mezclas', titulo: '', instruccion: 'La canción suena rara: arrastra al reproductor la carátula con la respuesta correcta para arreglarla.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'camara-escalada': { nombre: 'Cámara: escalada del conocimiento', ayuda: 'Juego para el proyector: un escalador sube una montaña, un tramo por cada respuesta correcta. El estudiante pasa la mano abierta sobre la respuesta que cree correcta y cierra la mano (puño) para agarrarla (sin cámara se toca). Una respuesta equivocada es un resbalón: quita una vida. Funciona con cualquier materia: escribe tus preguntas (2 a 4 respuestas cada una; se usan hasta 10 por partida). Con el teclado: teclas 1 a 4.', nuevo: { tipo: 'camara-escalada', titulo: '', instruccion: 'Sube a la cima: abre la mano sobre la respuesta correcta y ciérrala para agarrarla.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Preguntas (al menos 3)', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'voz-laberinto': { nombre: 'Voz: laberinto de voz', ayuda: 'El estudiante guía a un personaje (ratón, gatito, perrito o conejito) por un laberinto hablando: dice «izquierda», «derecha», «arriba» o «abajo», las palabras que ve en pantalla (también varias seguidas). Las direcciones son desde la vista del estudiante, como se ve la pantalla. La salida es una puerta que solo se abre cuando recoge todas las llaves: al pisar una llave sale una pregunta y, si responde bien, la consigue (si se equivoca pierde una vida y puede probar otra respuesta). Escribe una pregunta (2 a 4 respuestas) por cada llave de la partida: laberintos × llaves. Si faltan, el formulario te avisa. El estudiante puede responder tocando o por voz, diciendo como tú elijas (1, 2, 3 · A, B, C · opción 1). Necesita el micrófono; si no hay, se juega tocando las palabras o con las flechas. Los laberintos se crean solos: elige la dificultad (a más dificultad, laberinto más grande y enredado), cuántos serán (hasta 5), cuántas llaves y el personaje (uno de la lista o una imagen tuya).', nuevo: { tipo: 'voz-laberinto', titulo: '', instruccion: 'Recoge las llaves respondiendo y sal por la puerta diciendo: izquierda, derecha, arriba o abajo.', nivel: 'facil', laberintos: 2, llaves: 2, respuestas: 'numeros', personaje: 'raton', personajeImagen: '', preguntas: [0, 1, 2, 3].map(() => ({ pregunta: '', opciones: ['', ''], correcta: 0 })) }, campos: [TITULO, INSTR, { k: 'sel', n: 'personaje', l: 'Personaje', o: [['raton', 'Ratón 🐭'], ['gato', 'Gatito 🐱'], ['perro', 'Perrito 🐶'], ['conejo', 'Conejito 🐰']] }, { k: 'imagen', n: 'personajeImagen', l: 'O sube una imagen para tu personaje (opcional; si la subes, se usa en lugar del animal)' }, { k: 'sel', n: 'nivel', l: 'Dificultad del laberinto', o: [['facil', 'Fácil (pequeño: 5×4 casillas)'], ['medio', 'Medio (7×5)'], ['dificil', 'Difícil (grande: 9×7)'], ['experto', 'Experto (muy grande y enredado: 11×8)']] }, { k: 'num', n: 'laberintos', l: 'Cuántos laberintos (de 1 a 5)', min: 1, max: 5 }, { k: 'num', n: 'llaves', l: 'Llaves en cada laberinto (de 0 a 5; con 0 la puerta ya está abierta)', min: 0, max: 5 }, { k: 'sel', n: 'respuestas', l: 'Cómo dicen las respuestas los estudiantes (por voz o tocando)', o: Object.entries(ESTILOS_RESPUESTA).map(([id, e]) => [id, e.nombre]) }, { k: 'aviso', fn: (a) => { const hacen = preguntasNecesarias(a); const { llaves } = configVoz(a); const tiene = (a.preguntas || []).filter((p) => String(p?.pregunta ?? '').trim()).length; if (!llaves) return null; return tiene >= hacen ? { ok: true, texto: `✅ Tienes ${tiene} preguntas: las ${hacen} que necesita la partida.` } : { ok: false, texto: `⚠️ Faltan ${hacen - tiene} preguntas: ${configVoz(a).laberintos} laberintos × ${llaves} llaves = ${hacen} y tienes ${tiene}. Agrega las que faltan abajo.` }; } }, OPC()] },
  'camara-baldosas': { nombre: 'Cámara: dispara la respuesta', ayuda: 'Juego para el proyector: las respuestas son dianas y la mano es la mira. El estudiante apunta con la mano abierta a la que cree correcta y cierra el puño para disparar (sin cámara se toca la diana). Elige jugar con un estudiante (con vidas) o con dos equipos por turnos. Funciona con cualquier materia: escribe tus preguntas (2 a 4 respuestas cortas cada una; se usan hasta 10 por partida). Con el teclado: teclas 1 a 4.', nuevo: { tipo: 'camara-baldosas', titulo: '', instruccion: 'Apunta a la respuesta correcta con la mano abierta y cierra el puño para disparar.', equipos: 1, rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'sel', n: 'equipos', l: 'Cómo se juega', o: [['1', 'Un estudiante (3 vidas)'], ['2', 'Dos equipos por turnos']] }, { k: 'lista', n: 'rondas', l: 'Preguntas (al menos 3)', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al responder)')] }] },
  'salta-responde': { nombre: 'Salta y responde', ayuda: 'Juego de plataformas para cualquier materia: el niño salta, toma la ficha con la respuesta correcta y llega a la puerta antes de que se acabe el tiempo. Una ficha equivocada quita una vida. Escribe respuestas cortas (2 a 4 por pregunta); las de hasta 4 letras se ven en la ficha y las más largas se leen en la lista de abajo.', nuevo: { tipo: 'salta-responde', titulo: '', instruccion: 'Salta por las plataformas, toma la ficha con la respuesta correcta y llega a la puerta antes de que se acabe el tiempo.', segundos: 40, rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'num', n: 'segundos', l: 'Segundos por pregunta (de 15 a 90)', min: 15 }, { k: 'lista', n: 'rondas', l: 'Preguntas', add: 'Agregar pregunta', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'oferta-relampago': { nombre: 'Oferta relámpago', ayuda: 'Tienda online con ofertas flash: los productos tienen las opciones; el estudiante añade al carrito y compra solo la correcta antes de que se acabe el tiempo. Opciones cortas (2 a 4), pueden llevar emoji.', nuevo: { tipo: 'oferta-relampago', titulo: '', instruccion: 'Añade al carrito la respuesta correcta y pulsa «Comprar ahora» antes de que se agote la oferta.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'stream-chat': { nombre: 'Moderador del directo', ayuda: 'Directo con chat en vivo: los comentarios suben y desaparecen; el estudiante fija el que tiene la respuesta correcta antes de que se pierda. Fijar uno falso quita una vida. Opciones cortas (2 a 4).', nuevo: { tipo: 'stream-chat', titulo: '', instruccion: 'El streamer hace una pregunta: toca el comentario del chat con la respuesta correcta para fijarlo antes de que desaparezca.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'caja-fuerte': { nombre: 'Decodificador de caja fuerte', ayuda: 'Bóveda con anillos concéntricos que giran: el estudiante alinea la respuesta correcta en la marca de lectura y pulsa Abrir. Si la respuesta tiene 2-3 palabras, se usa un anillo por palabra.', nuevo: { tipo: 'caja-fuerte', titulo: '', instruccion: 'Gira los anillos hasta formar la respuesta correcta en la ventana de lectura y pulsa «Abrir».', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  ritmo: { nombre: 'Beat del saber', ayuda: 'Juego de ritmo con 4 carriles (A-D) y música electrónica: el estudiante toca el carril de la respuesta correcta justo cuando la nota cruza la línea. Opciones cortas (2 a 4).', nuevo: { tipo: 'ritmo', titulo: '', instruccion: 'Toca el carril de la respuesta correcta justo cuando su nota cruce la línea. Deja pasar las demás.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
  'chat-misterio': { nombre: 'Chat de misterio', ayuda: 'Simula un chat de mensajería: un contacto pide ayuda urgente con la pregunta y el estudiante elige la respuesta rápida correcta antes de que se desconecte. Opciones cortas (2 a 4).', nuevo: { tipo: 'chat-misterio', titulo: '', instruccion: 'Tu contacto necesita ayuda urgente: elige la respuesta correcta antes de que se desconecte.', rondas: [{ pregunta: '', opciones: ['', ''], correcta: 0 }] }, campos: [TITULO, INSTR, { k: 'lista', n: 'rondas', l: 'Rondas', add: 'Agregar ronda', nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 }, tit: (p) => p.pregunta, campos: [T('pregunta', 'Pregunta'), { k: 'opc' }, T('explicacion', 'Explicación (opcional, se muestra al acertar)')] }] },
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
