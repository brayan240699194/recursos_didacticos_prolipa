// Validación de integridad del currículo antes de publicar (regla pura, se prueba con node --test).
import { problemasOracion } from '../juegos/detectiveLogica.js';
import { PROBLEMAS_POR_TIPO } from '../juegos/validadores.js';
import { problemasLetras } from '../juegos/trazoLogica.js';
import { problemasPareja } from '../pareja/configPareja.js';
import { esVisible } from './visibilidad.js';
import { problemasHorario } from './horario.js';
import { problemasPuntaje } from '../progreso/puntaje.js';

/**
 * Validación de integridad antes de publicar. Devuelve una lista de problemas (vacía = OK).
 * Cada problema trae { texto, donde? } para poder saltar directo a corregirlo.
 */
export function validarCurriculo(data) {
  const errs = [];
  const ids = new Set();
  const mods = new Set(data.materias.map((m) => m.id));
  const add = (texto, donde) => errs.push({ texto, donde });
  const repetido = (tipo, id, donde) => {
    const k = `${tipo}:${id}`;
    if (ids.has(k)) add(`id de ${tipo} repetido: ${id}`, donde);
    ids.add(k);
  };
  data.materias.forEach((m) => repetido('asignatura', m.id));
  if (!data.grados.some(esVisible)) add('debe haber al menos un grado visible');
  data.grados.forEach((g) => {
    repetido('grado', g.id);
    g.unidades.forEach((u) => {
      repetido('unidad', u.id);
      if (u.portada && !/^data:image\/(jpeg|png|webp);base64,/.test(u.portada)) add(`${u.titulo}: la portada no es una imagen válida`);
      if (u.materia && !mods.has(u.materia)) add(`${u.titulo}: la unidad apunta a una asignatura inexistente`);
      u.lecciones.forEach((l) => {
        if (l.portada && !/^data:image\/(jpeg|png|webp);base64,/.test(l.portada)) add(`${l.titulo}: la imagen del tema no es válida`);
        const donde = mods.has(l.modulo) ? { grado: g.id, materia: l.modulo, leccion: l.id } : undefined;
        repetido('lección', l.id, donde);
        if (!mods.has(l.modulo)) add(`${l.titulo}: asignatura inexistente`);
        if (!String(l.titulo || '').trim()) add(`lección ${l.id}: sin título`, donde);
        // Un tema puede estar vacío mientras se arma: los estudiantes no lo ven hasta que tenga juegos (soloVisible).
        l.actividades?.forEach((a, i) => {
          // Preguntas (opción múltiple…) y rondas (juegos): la respuesta correcta debe existir.
          for (const [lista, nombre] of [[a.preguntas, 'pregunta'], [a.rondas, 'ronda']]) {
            if (!Array.isArray(lista)) continue;
            lista.forEach((p, k) => {
              if (!p || !Array.isArray(p.opciones)) return;
              if (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= p.opciones.length) add(`${l.titulo} › act. ${i + 1} › ${nombre} ${k + 1}: "correcta" fuera de rango`, donde);
              else if (p.opciones.some((o) => typeof o === 'string' && !o.trim())) add(`${l.titulo} › act. ${i + 1} › ${nombre} ${k + 1}: hay una opción vacía`, donde);
            });
          }
          // Detective de ortografía: cada oración debe contener la palabra y tener un error distinto.
          // Trazar letras: cada letra debe poder trazarse (y haber al menos una).
          problemasHorario(a).forEach((p) => add(`${l.titulo} › act. ${i + 1}: ${p}`, donde));
          problemasPuntaje(a).forEach((p) => add(`${l.titulo} › act. ${i + 1}: ${p}`, donde));
          PROBLEMAS_POR_TIPO[a.tipo]?.(a).forEach((p) => add(`${l.titulo} › act. ${i + 1}: ${p}`, donde));
          if (a.tipo === 'trazar-letras') problemasLetras(a).forEach((p) => add(`${l.titulo} › act. ${i + 1}: ${p}`, donde));
          if (a.tipo === 'detective-ortografia') {
            if (!a.oraciones?.length) add(`${l.titulo} › act. ${i + 1}: necesita al menos una oración`, donde);
            (a.oraciones || []).forEach((o, k) => problemasOracion(o).forEach((p) => add(`${l.titulo} › act. ${i + 1} › oración ${k + 1}: ${p}`, donde)));
          }
        });
      });
    });
  });
  problemasPareja(data).forEach((t) => add(t, { tab: 'pareja' }));
  return errs;
}
