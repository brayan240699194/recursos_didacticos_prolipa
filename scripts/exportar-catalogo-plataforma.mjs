// Exporta las plantillas que usan preguntas del Banco (preguntas / rondas / afirmaciones) como un
// módulo JS para la Plataforma Prolipa (Vue). Uso:
//   node scripts/exportar-catalogo-plataforma.mjs <ruta de salida .js>
import { readFileSync, writeFileSync } from 'node:fs';

const salida = process.argv[2];
if (!salida) { console.error('Falta la ruta de salida.'); process.exit(1); }

const forms = readFileSync('src/features/admin/formularios.jsx', 'utf8').split('\n');
const ui = readFileSync('src/features/admin/ui.jsx', 'utf8');
const iconos = {};
for (const m of ui.matchAll(/['"]?([a-z-]+)['"]?\s*:\s*'([^'\n]{1,6})'/g)) if (!(m[1] in iconos)) iconos[m[1]] = m[2];

// Necesitan datos extra además de las preguntas (un diálogo): fuera.
const EXCLUIR = new Set([]);
// Límites por plantilla (los mismos de recursoPlataforma.js).
// Vidas por defecto de los juegos que las tienen (el recurso las puede cambiar: `config.vidas`, 1 a 9). `sin`: también admite 0 = sin vidas.
const VIDAS = Object.fromEntries([
  ...['carrera', 'camara-globos', 'unir', 'desliza', 'laberinto-sensor', 'sopla', 'sintonizador', 'esquiva-atrapa', 'catapulta', 'pesca', 'alimenta', 'carrera-carriles', 'zona-segura', 'francotirador', 'kart', 'dj-mezclas', 'camara-escalada', 'laberinto', 'camara-baldosas', 'camara-agarra', 'salta-responde', 'oferta-relampago', 'stream-chat', 'ritmo', 'chat-misterio'].map((t) => [t, 3]),
  ['opcion-multiple', 3],
]);
const SIN_VIDAS = new Set(['opcion-multiple']);
const MAX = { unir: 6, memoria: 8, 'sopa-letras': 12, ahorcado: 15, laberinto: 25 };
// Explicaciones para el docente de la plataforma (en el catálogo del React hablan de otra forma de crear el juego).
const AYUDA = {
  desliza: 'Aparece una afirmación y el estudiante decide si es verdadera o falsa. Al empezar elige cómo responder: deslizando o tocando la tarjeta, o con la cabeza frente a la cámara (asiente = verdadero, niega = falso); puede cambiar de mando cuando quiera. Frases cortas.',
  'camara-globos': 'Las respuestas de cada pregunta suben en globos y el estudiante revienta el de la respuesta correcta. Al empezar elige cómo jugar: con la cámara (apuntando con el dedo) o tocando la pantalla.',
  'sopa-letras': 'Las respuestas correctas se esconden en una sopa de letras y cada pregunta es la pista. Sirve con respuestas de una palabra (o varias letras sin números); una pregunta con varias correctas esconde todas. Hasta 12 palabras.',
  ahorcado: 'El estudiante adivina letra por letra la respuesta correcta; la pregunta es la pista. Solo respuestas de una palabra (2 a 14 letras). Una pregunta con varias correctas aporta todas.',
};
const lista = [];
for (const linea of forms) {
  const m = linea.match(/^\s+['"]?([a-z-]+)['"]?: \{ nombre: (['"])(.+?)\2, ayuda: (['"])(.+?)\4, nuevo:/);
  if (!m || EXCLUIR.has(m[1])) continue;
  const nuevo = linea.slice(linea.indexOf('nuevo:'));
  const formato = m[1] === 'camara-globos' ? 'preguntas' : /"?preguntas"?: ?\[/.test(nuevo) ? 'preguntas' : /"?rondas"?: ?\[/.test(nuevo) ? 'rondas' : /"?afirmaciones"?: ?\[/.test(nuevo) ? 'afirmaciones' : /"?pares"?: ?\[/.test(nuevo) ? 'pares' : (m[1] === 'sopa-letras' || m[1] === 'ahorcado') ? 'palabras' : null;
  if (!formato) continue;
  lista.push({ tipo: m[1], nombre: m[1] === 'camara-globos' ? 'Globos' : m[3].replace(/\\'/g, "'"), ayuda: AYUDA[m[1]] || m[5].replace(/\\'/g, "'"), formato, soloVF: formato === 'afirmaciones', ...(formato === 'pares' ? { soloOpcion: true, cortas: true } : {}), ...(formato === 'palabras' ? { palabras: true } : {}), ...(MAX[m[1]] ? { max: MAX[m[1]] } : {}), ...(VIDAS[m[1]] ? { vidas: VIDAS[m[1]], ...(SIN_VIDAS.has(m[1]) ? { vidasSin: true } : {}) } : {}), emoji: iconos[m[1]] || '🎮' });
}

const cuerpo = '// Generado por recursos_didacticos_prolipa/scripts/exportar-catalogo-plataforma.mjs. No editar a mano.\n' +
  'export default ' + JSON.stringify(lista, null, 2) + '\n';
writeFileSync(salida, cuerpo);
console.log(lista.length + ' plantillas → ' + salida);
