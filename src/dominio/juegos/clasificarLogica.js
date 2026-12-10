// Lógica pura de «Clasificación»: ¿a qué grupo pertenece? (seres vivos, reciclaje, materia…).
// Con grupos preparados o con los que escriba el docente (elemento + grupo).

import { opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MIN_ELEMENTOS = 4;
export const MIN_GRUPOS = 2;
export const MAX_GRUPOS = 4;

/** Cada elemento: [emoji, nombre, grupo]. */
export const TEMAS = {
  vivos: { nombre: 'Seres vivos y no vivos', grupos: ['Ser vivo', 'No vivo'], items: [['🐶', 'Perro', 'Ser vivo'], ['🌳', 'Árbol', 'Ser vivo'], ['🐟', 'Pez', 'Ser vivo'], ['🌻', 'Girasol', 'Ser vivo'], ['🪨', 'Piedra', 'No vivo'], ['💧', 'Agua', 'No vivo'], ['☁️', 'Nube', 'No vivo'], ['🚗', 'Carro', 'No vivo']] },
  reinos: { nombre: 'Animales, plantas y hongos', grupos: ['Animal', 'Planta', 'Hongo'], items: [['🐘', 'Elefante', 'Animal'], ['🦋', 'Mariposa', 'Animal'], ['🐸', 'Rana', 'Animal'], ['🌹', 'Rosa', 'Planta'], ['🌵', 'Cactus', 'Planta'], ['🌽', 'Maíz', 'Planta'], ['🍄', 'Champiñón', 'Hongo'], ['🍞', 'Moho del pan', 'Hongo']] },
  vertebrados: { nombre: 'Vertebrados e invertebrados', grupos: ['Vertebrado', 'Invertebrado'], items: [['🐕', 'Perro', 'Vertebrado'], ['🐦', 'Pájaro', 'Vertebrado'], ['🐍', 'Serpiente', 'Vertebrado'], ['🐟', 'Pez', 'Vertebrado'], ['🐛', 'Oruga', 'Invertebrado'], ['🐜', 'Hormiga', 'Invertebrado'], ['🐌', 'Caracol', 'Invertebrado'], ['🦑', 'Calamar', 'Invertebrado']] },
  reciclaje: { nombre: 'Reciclaje', grupos: ['Orgánico', 'Papel', 'Plástico', 'Vidrio'], items: [['🍌', 'Cáscara de banano', 'Orgánico'], ['🍎', 'Resto de manzana', 'Orgánico'], ['📰', 'Periódico', 'Papel'], ['📦', 'Caja de cartón', 'Papel'], ['🧴', 'Botella plástica', 'Plástico'], ['🛍️', 'Funda', 'Plástico'], ['🍾', 'Botella de vidrio', 'Vidrio'], ['🫙', 'Frasco de vidrio', 'Vidrio']] },
  materia: { nombre: 'Estados de la materia', grupos: ['Sólido', 'Líquido', 'Gas'], items: [['🧊', 'Hielo', 'Sólido'], ['🪑', 'Silla', 'Sólido'], ['🥛', 'Leche', 'Líquido'], ['🌊', 'Agua del mar', 'Líquido'], ['🛢️', 'Aceite', 'Líquido'], ['🎈', 'Aire del globo', 'Gas'], ['💨', 'Viento', 'Gas'], ['🫧', 'Vapor', 'Gas']] },
};
export const NOMBRES_TEMA = { todos: 'Todos los temas', ...Object.fromEntries(Object.entries(TEMAS).map(([k, t]) => [k, t.nombre])) };

/** Elementos del docente: [elemento, grupo] → [emoji, nombre, grupo]. */
export function itemsPropios(actividad = {}) {
  const nombres = new Set();
  const out = [];
  for (const p of Array.isArray(actividad.pares) ? actividad.pares : []) {
    const a = String(p?.[0] ?? '').trim();
    const g = String(p?.[1] ?? '').trim();
    if (a && g && !nombres.has(a.toLowerCase())) { nombres.add(a.toLowerCase()); out.push(['🔹', a, g]); }
  }
  const grupos = [...new Set(out.map((i) => i[2]))];
  return { items: out, grupos };
}

export function configDe(actividad = {}) {
  return { tema: opcionDe(actividad.tema, NOMBRES_TEMA, 'todos'), rondas: rondasDe(actividad), propios: itemsPropios(actividad), nombrePropio: String(actividad.nombreTema || '').trim() || 'Mis grupos' };
}

export function problemasClasificar(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const hay = (Array.isArray(actividad.pares) ? actividad.pares : []).some((p) => String(p?.[0] ?? '').trim() || String(p?.[1] ?? '').trim());
  if (hay) {
    const { items, grupos } = itemsPropios(actividad);
    if (items.length < MIN_ELEMENTOS) out.push(`escribe al menos ${MIN_ELEMENTOS} elementos, cada uno con su grupo`);
    if (grupos.length < MIN_GRUPOS) out.push('usa al menos 2 grupos distintos');
    if (grupos.length > MAX_GRUPOS) out.push(`el máximo es ${MAX_GRUPOS} grupos`);
  }
  return out;
}

function temaDe(cfg, r) {
  const { items, grupos } = cfg.propios;
  if (items.length >= MIN_ELEMENTOS && grupos.length >= MIN_GRUPOS && grupos.length <= MAX_GRUPOS) return { nombre: cfg.nombrePropio, grupos, items };
  const claves = Object.keys(TEMAS);
  return TEMAS[cfg.tema === 'todos' ? claves[Math.floor(r() * claves.length)] : cfg.tema];
}

export function generarRonda(cfg, r = Math.random) {
  const t = temaDe(cfg, r);
  const [emoji, nombre, grupo] = t.items[Math.floor(r() * t.items.length)];
  return { id: `${t.nombre}${nombre}`, tipo: 'clasificar', tema: t.nombre, emoji, nombre, grupo, pregunta: `${t.nombre}: ¿a qué grupo pertenece «${nombre}»?`, opciones: t.grupos, correcta: t.grupos.indexOf(grupo) };
}

export function generarPartida(cfg, r = Math.random) {
  return partidaAlternada(['clasificar'], cfg.rondas, (_m, rr) => generarRonda(cfg, rr), r);
}

export const evaluarRespuesta = (ronda, respuesta) => respuesta === ronda.correcta;
export const pistaRonda = (ronda) => `Piensa en las características de «${ronda.nombre.toLowerCase()}»: ¿con qué grupo se parece más?`;
export const explicacionRonda = (ronda) => `«${ronda.nombre}» pertenece al grupo «${ronda.grupo}».`;
