// Reglas puras del currículo: estructura válida y ajustes al cargar lo publicado.
import { migrarCatalogo } from './catalogo.js';

/** Estructura mínima de un currículo válido (para importar archivos o respaldos). */
export function esCurriculoValido(d) {
  return Boolean(
    d &&
      Array.isArray(d.grados) &&
      d.grados.length &&
      Array.isArray(d.materias) &&
      d.grados.every((g) => g && typeof g.id === 'string' && Array.isArray(g.unidades) && g.unidades.every((u) => u && typeof u.id === 'string' && Array.isArray(u.lecciones))),
  );
}

// Tipos de actividad retirados de la app: si el contenido publicado aún los tiene, se ocultan
// (y la lección desaparece si se queda sin actividades).
export const TIPOS_RETIRADOS = new Set(['tildes', 'construir-palabra', 'entrenar-ia', 'linterna', 'emergencias', 'camara-robot', 'caja-fuerte', 'camara-boca', 'camara-mirada', 'senas', 'respiracion', 'clasificar', ...['sinonimos', 'alfabeto', 'cuerpo-organos', 'esqueleto-huesos', 'ciclos'], ...['emociones', 'sudoku', 'tiempo', 'partes', 'simulador'],
  // Plantillas que la plataforma Vue no usa (se borraron sus componentes).
  ...['camara-cabeza', 'arreglos', 'atrapar', 'calculo-rapido', 'calendario', 'camara-clasificar', 'camara-dedos', 'camara-secuencia', 'celula-partes', 'completar-letra', 'detective-ortografia', 'dibuja-figura', 'dictado', 'dinero', 'escucha', 'fracciones', 'geometria', 'globos', 'graficos', 'ingles', 'lectura-karaoke', 'mapa', 'mapa-america', 'medidas', 'oraciones', 'ordenar', 'ordenar-palabras', 'patron', 'planta-partes', 'pronunciacion', 'recta', 'reloj', 'ritmo-palmas', 'robot', 'silabas', 'sistema-solar', 'trazar-letras']]);
const sinRetirados = (lecciones) =>
  lecciones.flatMap((l) => {
    if (!l.actividades?.some((a) => TIPOS_RETIRADOS.has(a.tipo))) return [l];
    const actividades = l.actividades.filter((a) => !TIPOS_RETIRADOS.has(a.tipo));
    return actividades.length ? [{ ...l, actividades }] : [];
  });

/**
 * Prepara lo publicado para mostrarlo: actualiza el catálogo de áreas, quita tipos retirados y
 * agrega las lecciones de demostración (id con "-demo-") y asignaturas del contenido base que
 * falten (lo publicado puede ser anterior a ellas).
 */
export function conDemos(publicado, base) {
  const d = migrarCatalogo(publicado);
  const out = { ...d, grados: d.grados.map((g) => ({ ...g, unidades: g.unidades.map((u) => ({ ...u, lecciones: sinRetirados(u.lecciones) })) })) };
  const existentes = new Set(out.grados.flatMap((g) => g.unidades.flatMap((u) => u.lecciones.map((l) => l.id))));
  for (const gb of base.grados) {
    const g = out.grados.find((x) => x.id === gb.id);
    if (!g) continue;
    for (const ub of gb.unidades) {
      for (const lb of ub.lecciones) {
        if (!lb.id.includes('-demo-') || existentes.has(lb.id)) continue;
        const u = g.unidades.find((x) => x.id === ub.id) || g.unidades[0];
        if (u) u.lecciones.push(lb);
      }
    }
  }
  const materias = out.materias || [];
  for (const m of base.materias || []) if (!materias.some((x) => x.id === m.id)) materias.push(m);
  out.materias = materias;
  return out;
}
