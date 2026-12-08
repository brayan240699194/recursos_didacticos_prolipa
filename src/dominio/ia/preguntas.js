// Reglas puras para las preguntas que devuelve la IA.
import { mezclar } from '../comun/utilidades.js';

/** Valida y mezcla las opciones para que la correcta no quede siempre en la misma posición. */
export function normalizarPreguntas(lista, cantidad, rand = Math.random) {
  const ok = [];
  for (const p of lista || []) {
    const ops = (p.opciones || []).map((o) => String(o).trim()).filter(Boolean);
    if (!p.pregunta?.trim() || ops.length < 2 || !Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= ops.length) continue;
    const correcta = ops[p.correcta];
    const m = mezclar(ops, rand);
    ok.push({
      pregunta: p.pregunta.trim(),
      opciones: m,
      correcta: m.indexOf(correcta),
      explicacion: (p.explicacion || '').trim(),
      pista: (p.pista || '').trim(),
    });
  }
  return ok.slice(0, cantidad);
}
