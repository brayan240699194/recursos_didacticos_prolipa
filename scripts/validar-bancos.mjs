// Valida los bancos de contenido de contenido/bancos/*.json (fuente para generar juegos).
// Uso: node scripts/validar-bancos.mjs [archivo.json ...]   (sin argumentos: todos)
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const DIR = 'contenido/bancos';
const archivos = process.argv.slice(2).length ? process.argv.slice(2) : existsSync(DIR) ? readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => `${DIR}/${f}`) : [];
const errores = [];
const err = (d, m) => errores.push(`✖ ${d}: ${m}`);
const largo = (s) => [...(s ?? '')].length;

function preguntas(lista, d, n = 5) {
  if (!Array.isArray(lista) || lista.length !== n) return err(d, `"preguntas" debe tener exactamente ${n}`);
  const posiciones = new Set();
  lista.forEach((p, i) => {
    const dd = `${d} › pregunta ${i + 1}`;
    if (!p.pregunta || largo(p.pregunta) > 120) err(dd, '"pregunta" vacía o de más de 120 caracteres');
    if (!Array.isArray(p.opciones) || p.opciones.length < 3 || p.opciones.length > 4) err(dd, 'necesita 3 o 4 opciones');
    else {
      p.opciones.forEach((o) => largo(o) > 28 && err(dd, `opción «${o}» supera 28 caracteres`));
      if (new Set(p.opciones).size !== p.opciones.length) err(dd, 'opciones repetidas');
      if (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= p.opciones.length) err(dd, '"correcta" fuera de rango');
      posiciones.add(p.correcta);
    }
  });
  if (posiciones.size < 2) err(d, 'varía la posición de la respuesta correcta entre preguntas');
}
function afirmaciones(lista, d, n = 5) {
  if (!Array.isArray(lista) || lista.length !== n) return err(d, `"afirmaciones" debe tener exactamente ${n}`);
  const v = lista.filter((a) => a.verdadero === true).length;
  if (v < 2 || n - v < 2) err(d, 'mezcla verdaderas y falsas (al menos 2 de cada una)');
  lista.forEach((a, i) => {
    if (typeof a.verdadero !== 'boolean') err(`${d} › afirmación ${i + 1}`, '"verdadero" debe ser true/false');
    if (!a.texto || largo(a.texto) > 100) err(`${d} › afirmación ${i + 1}`, '"texto" vacío o de más de 100 caracteres');
  });
}
function pares(lista, d, n = 5, max = 24) {
  if (!Array.isArray(lista) || lista.length !== n) return err(d, `"pares" debe tener exactamente ${n}`);
  const izq = new Set();
  const der = new Set();
  lista.forEach((p, i) => {
    if (!Array.isArray(p) || p.length !== 2) return err(`${d} › par ${i + 1}`, 'debe ser ["A", "B"]');
    p.forEach((x) => largo(x) > max && err(`${d} › par ${i + 1}`, `«${x}» supera ${max} caracteres`));
    izq.add(p[0]);
    der.add(p[1]);
  });
  if (izq.size !== lista.length || der.size !== lista.length) err(d, 'hay elementos repetidos en los pares');
}
function palabras(lista, d, n = 6) {
  if (!Array.isArray(lista) || lista.length !== n) return err(d, `"palabras" debe tener exactamente ${n}`);
  lista.forEach((p) => {
    if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{3,10}$/.test(p)) err(d, `palabra «${p}» inválida (3–10 letras, sin espacios ni números)`);
  });
  if (new Set(lista.map((p) => p.toUpperCase())).size !== n) err(d, 'palabras repetidas');
}

for (const archivo of archivos) {
  let data;
  try {
    data = JSON.parse(readFileSync(archivo, 'utf8'));
  } catch (e) {
    err(archivo, `JSON inválido: ${e.message}`);
    continue;
  }
  if (!data.grado || !data.materias) {
    err(archivo, 'faltan "grado" o "materias"');
    continue;
  }
  for (const [id, m] of Object.entries(data.materias)) {
    const d = `${archivo} › ${id}`;
    if (!m.tema || largo(m.tema) > 40) err(d, '"tema" vacío o de más de 40 caracteres');
    if (id === 'ortografia') {
      if (!Array.isArray(m.palabras) || m.palabras.length !== 8) err(d, '"palabras" debe tener 8 objetos { correcta, incorrecta, pista }');
      (m.palabras || []).forEach((p, i) => {
        if (!/^[a-záéíóúüñ]{2,10}$/.test(p.correcta || '')) err(`${d} › palabra ${i + 1}`, `"correcta" «${p.correcta}» inválida (2–10 letras en minúscula, sin espacios)`);
        if (!p.incorrecta || p.incorrecta === p.correcta) err(`${d} › palabra ${i + 1}`, '"incorrecta" vacía o igual a la correcta');
        if (!p.pista) err(`${d} › palabra ${i + 1}`, 'falta "pista" (emoji)');
      });
      continue;
    }
    if (id === 'ingles') {
      if (!m.categoria) err(d, 'falta "categoria"');
      pares(m.vocabulario, `${d} › vocabulario`, 8, 16);
      (m.vocabulario || []).forEach(([en]) => !/^[a-zA-Z]{2,10}$/.test(en) && err(d, `palabra en inglés «${en}» inválida (una sola palabra, 2–10 letras)`));
      if (!Array.isArray(m.distractores) || m.distractores.length !== 5) err(d, '"distractores" debe tener 5 palabras');
      const vocab = new Set((m.vocabulario || []).map(([en]) => en.toLowerCase()));
      (m.distractores || []).forEach((x) => vocab.has(x.toLowerCase()) && err(d, `distractor «${x}» está en el vocabulario`));
      preguntas(m.preguntas, d);
      afirmaciones(m.afirmaciones, d, 4);
      continue;
    }
    preguntas(m.preguntas, d);
    afirmaciones(m.afirmaciones, d);
    pares(m.pares, d);
    palabras(m.palabras, d);
    if (m.secuencia) {
      const s = m.secuencia;
      if (!s.titulo || !Array.isArray(s.items) || s.items.length < 4 || s.items.length > 6) err(d, '"secuencia" necesita "titulo" y 4–6 "items"');
      (s.items || []).forEach((it, i) => (!it.texto || largo(it.texto) > 60) && err(`${d} › secuencia ${i + 1}`, '"texto" vacío o de más de 60 caracteres'));
    }
  }
}

errores.forEach((e) => console.error(e));
if (errores.length) {
  console.error(`\n${errores.length} error(es).`);
  process.exit(1);
}
console.log(`✔ Bancos válidos: ${archivos.length} archivo(s).`);
