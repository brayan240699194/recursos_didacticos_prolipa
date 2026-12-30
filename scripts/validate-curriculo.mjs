// Valida public/curriculo-data.json antes de publicar.
// Uso: npm run validate:data   (o: node scripts/validate-curriculo.mjs ruta/al/archivo.json)
// Pensado para el equipo editorial: mensajes claros indicando DÓNDE está el error.
import { readFileSync } from 'node:fs';
import { generarSopa } from '../src/dominio/juegos/sopa.js';
import { TIPOS_RETIRADOS } from '../src/dominio/contenido/curriculo.js';
import { PROBLEMAS_POR_TIPO } from '../src/dominio/juegos/validadores.js';

const ruta = process.argv[2] || 'public/curriculo-data.json';
const errores = [];
const avisos = [];
const err = (donde, msg) => errores.push(`✖ ${donde}: ${msg}`);
const aviso = (donde, msg) => avisos.push(`⚠ ${donde}: ${msg}`);

let data;
try {
  data = JSON.parse(readFileSync(ruta, 'utf8'));
} catch (e) {
  console.error(`✖ El archivo ${ruta} no es un JSON válido:\n  ${e.message}\n  Revisa comas, comillas y llaves.`);
  process.exit(1);
}

const MODULOS = (data.materias || []).map((m) => m.id);
const ids = new Set();
const idUnico = (id, donde) => {
  if (!id) return err(donde, 'falta el campo "id"');
  if (ids.has(id)) err(donde, `el id "${id}" está repetido`);
  ids.add(id);
};

function validarPreguntas(preguntas, donde) {
  if (!Array.isArray(preguntas) || !preguntas.length) return err(donde, 'necesita al menos una pregunta');
  preguntas.forEach((p, i) => {
    const d = `${donde} › pregunta ${i + 1}`;
    if (!p.pregunta) err(d, 'falta el texto "pregunta"');
    if (!Array.isArray(p.opciones) || p.opciones.length < 2) err(d, 'necesita al menos 2 opciones');
    else if (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= p.opciones.length)
      err(d, `"correcta" debe ser un índice entre 0 y ${p.opciones.length - 1} (la primera opción es 0)`);
  });
}

function validarActividad(a, donde) {
  // Los tipos retirados siguen en el JSON base, pero la app los oculta (TIPOS_RETIRADOS): no se validan.
  if (TIPOS_RETIRADOS.has(a.tipo)) return;
  switch (a.tipo) {
    case 'opcion-multiple':
    case 'carrera':
      validarPreguntas(a.preguntas, donde);
      break;
    case 'desliza':
      if ((a.afirmaciones?.length || 0) < 3) err(donde, 'necesita al menos 3 "afirmaciones"');
      a.afirmaciones?.forEach((x, i) => typeof x.verdadero !== 'boolean' && err(`${donde} › afirmación ${i + 1}`, '"verdadero" debe ser true o false'));
      break;
    case 'sopa-letras':
      if ((a.palabras?.length || 0) < 2) err(donde, 'necesita al menos 2 "palabras"');
      a.palabras?.forEach((p) => p.replace(/s/g, '').length > 12 && err(donde, `"${p}" es demasiado larga (máximo 12 letras)`));
      try { generarSopa(a.palabras || [], { nivel: a.nivel }); } catch { err(donde, 'no se pudo generar la sopa con esas palabras'); }
      break;
    case 'sopla':
    case 'sintonizador':
    case 'esquiva-atrapa':
    case 'catapulta':
    case 'pesca':
    case 'alimenta':
    case 'carrera-carriles':
    case 'zona-segura':
    case 'kart':
    case 'dj-mezclas':
    case 'oferta-relampago':
    case 'stream-chat':
    case 'ritmo':
    case 'chat-misterio':
      if (!a.rondas?.length) err(donde, 'necesita "rondas"');
      validarPreguntas(a.rondas || [], donde);
      (a.rondas || []).forEach((r, i) => {
        if ((r.opciones?.length || 0) > 4) err(`${donde} › ronda ${i + 1}`, 'máximo 4 opciones');
      });
      break;
    case 'laberinto-sensor':
      if (!a.rondas?.length) err(donde, 'necesita "rondas"');
      validarPreguntas(a.rondas || [], donde);
      (a.rondas || []).forEach((r, i) => {
        if ((r.opciones?.length || 0) > 4) err(`${donde} › ronda ${i + 1}`, 'máximo 4 opciones (no caben más bloques en el tablero)');
        if (r.opciones?.some((o) => [...o].length > 14)) aviso(`${donde} › ronda ${i + 1}`, 'opciones de más de 14 letras no caben bien en un bloque');
      });
      break;
    case 'unir':
      if ((a.pares?.length || 0) < 2) err(donde, 'necesita al menos 2 "pares"');
      if ((a.pares?.length || 0) > 6) aviso(donde, 'más de 6 pares es mucho para una pantalla de celular');
      break;
    case 'camara-globos':
      if (!a.rondas?.length) err(donde, 'necesita "rondas"');
      a.rondas?.forEach((r, i) => {
        if (!r.consigna) err(`${donde} › ronda ${i + 1}`, 'falta "consigna"');
        if ((r.correctos?.length || 0) < 1 || (r.incorrectos?.length || 0) < 1) err(`${donde} › ronda ${i + 1}`, 'necesita globos correctos e incorrectos');
        if ((r.correctos?.length || 0) + (r.incorrectos?.length || 0) > 8) aviso(`${donde} › ronda ${i + 1}`, 'más de 8 globos no caben bien');
      });
      break;
    case 'memoria':
      if (!a.pares?.length || a.pares.length < 2) err(donde, 'necesita al menos 2 "pares"');
      if (a.pares?.some((p) => !Array.isArray(p) || p.length !== 2)) err(donde, 'cada par debe ser ["texto A", "texto B"]');
      if (a.pares?.length > 8) aviso(donde, 'más de 8 pares puede ser demasiado para niños pequeños');
      break;
    default:
      if (PROBLEMAS_POR_TIPO[a.tipo]) PROBLEMAS_POR_TIPO[a.tipo](a).forEach((p) => err(donde, p));
      else err(donde, `tipo de actividad desconocido "${a.tipo}"`);
  }
}

if (!MODULOS.length) err('materias', 'falta el catálogo "materias"');
(data.materias || []).forEach((m, i) => idUnico(`materia:${m.id}`, `materia ${i + 1}`));
(data.insignias || []).forEach((ins, i) => {
  idUnico(ins.id, `insignia ${i + 1}`);
  if (ins.criterio?.tipo === 'modulo' && !MODULOS.includes(ins.criterio.modulo))
    err(`insignia ${ins.nombre}`, `la materia "${ins.criterio.modulo}" no existe en "materias"`);
});

let totalLecciones = 0;
(data.grados || []).forEach((g) => {
  idUnico(g.id, `grado ${g.nombre}`);
  (g.unidades || []).forEach((u) => {
    const du = `${g.nombre} › ${u.titulo}`;
    idUnico(u.id, du);
    (u.lecciones || []).forEach((l) => {
      totalLecciones++;
      const dl = `${du} › ${l.titulo}`;
      idUnico(l.id, dl);
      if (!MODULOS.includes(l.modulo)) err(dl, `módulo "${l.modulo}" inválido (usa: ${MODULOS.join(', ')})`);
      if (!l.actividades?.length) err(dl, 'la lección no tiene actividades');
      (l.actividades || []).forEach((a, i) => validarActividad(a, `${dl} › actividad ${i + 1} (${a.tipo})`));
    });
  });
});

avisos.forEach((a) => console.warn(a));
if (errores.length) {
  errores.forEach((e) => console.error(e));
  console.error(`\n${errores.length} error(es). Corrígelos antes de publicar.`);
  process.exit(1);
}
console.log(`✔ Currículo válido: ${data.grados.length} grados, ${totalLecciones} lecciones.`);
