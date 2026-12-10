// Lógica pura de «Sinónimos y antónimos»: ¿qué palabra significa lo mismo (o lo contrario)?
// Con banco propio por nivel o con las parejas que escriba el docente.

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Sinónimos y antónimos', sinonimos: 'Solo sinónimos (significan lo mismo)', antonimos: 'Solo antónimos (significan lo contrario)' };
export const NIVELES = { facil: 'Fácil', medio: 'Medio', dificil: 'Difícil' };
export const MIN_PAREJAS = 4;

/** Parejas de sinónimos y antónimos por nivel. Ninguna palabra se repite dentro de una misma lista. */
export const BANCO = {
  sinonimos: {
    facil: [['grande', 'enorme'], ['pequeño', 'chico'], ['bonito', 'hermoso'], ['feliz', 'contento'], ['rápido', 'veloz'], ['casa', 'hogar'], ['empezar', 'comenzar'], ['terminar', 'acabar'], ['regresar', 'volver'], ['fácil', 'sencillo']],
    medio: [['hablar', 'conversar'], ['mirar', 'observar'], ['caminar', 'andar'], ['cansado', 'agotado'], ['inteligente', 'listo'], ['enojado', 'furioso'], ['valiente', 'bravo'], ['pelear', 'luchar'], ['mojado', 'húmedo'], ['difícil', 'complicado']],
    dificil: [['comprar', 'adquirir'], ['brillante', 'reluciente'], ['labor', 'trabajo'], ['sabio', 'erudito'], ['alegría', 'regocijo'], ['rápidamente', 'velozmente'], ['conocer', 'saber'], ['mentira', 'falsedad'], ['ayuda', 'auxilio'], ['preguntar', 'interrogar']],
  },
  antonimos: {
    facil: [['grande', 'pequeño'], ['alto', 'bajo'], ['día', 'noche'], ['caliente', 'frío'], ['arriba', 'abajo'], ['abrir', 'cerrar'], ['subir', 'bajar'], ['feliz', 'triste'], ['rápido', 'lento'], ['limpio', 'sucio']],
    medio: [['lleno', 'vacío'], ['duro', 'blando'], ['gordo', 'flaco'], ['antes', 'después'], ['cerca', 'lejos'], ['entrar', 'salir'], ['nuevo', 'viejo'], ['fácil', 'difícil'], ['ganar', 'perder'], ['dentro', 'fuera']],
    dificil: [['amar', 'odiar'], ['valiente', 'cobarde'], ['generoso', 'egoísta'], ['sabio', 'ignorante'], ['construir', 'destruir'], ['presente', 'ausente'], ['alegría', 'tristeza'], ['orden', 'desorden'], ['permitir', 'prohibir'], ['verdad', 'mentira']],
  },
};

export function parejasDe(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const p of Array.isArray(actividad.pares) ? actividad.pares : []) {
    const a = String(p?.[0] ?? '').trim();
    const b = String(p?.[1] ?? '').trim();
    if (a && b && a.toLowerCase() !== b.toLowerCase() && !vistas.has(`${a}|${b}`.toLowerCase())) { vistas.add(`${a}|${b}`.toLowerCase()); out.push([a, b]); }
  }
  return out;
}

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad), propias: parejasDe(actividad) };
}

export function problemasSinonimos(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  const propias = parejasDe(actividad);
  const hay = (actividad.pares || []).some((p) => String(p?.[0] ?? '').trim() || String(p?.[1] ?? '').trim());
  if (hay) {
    if (propias.length < MIN_PAREJAS) out.push(`escribe al menos ${MIN_PAREJAS} parejas completas (si dejas una casilla vacía, la pareja no cuenta)`);
    if (Object.hasOwn(MODOS, actividad.modo) ? actividad.modo === 'mixto' : true) out.push('si escribes tus propias parejas, elige «Solo sinónimos» o «Solo antónimos» en «Qué practicar»');
  }
  return out;
}

/** Palabras que significan lo mismo que `w` según las parejas de sinónimos dadas (cierre transitivo). */
export function claseSinonimos(w, pares) {
  const clase = new Set([w.toLowerCase()]);
  let crece = true;
  while (crece) {
    crece = false;
    for (const [a, b] of pares) {
      const x = a.toLowerCase();
      const y = b.toLowerCase();
      if (clase.has(x) !== clase.has(y)) { clase.add(x); clase.add(y); crece = true; }
    }
  }
  return clase;
}

const bancoNivel = (cfg) => ({ sin: BANCO.sinonimos[cfg.nivel], ant: BANCO.antonimos[cfg.nivel] });

export function generarRonda(modo, cfg, r = Math.random) {
  const propias = cfg.propias.length > 0;
  const lista = propias ? cfg.propias : modo === 'sinonimo' ? bancoNivel(cfg).sin : bancoNivel(cfg).ant;
  let [a, b] = elegir(lista, r);
  if (r() < 0.5) [a, b] = [b, a];
  // todas las palabras del nivel (o del docente) sirven de distractores, menos las que también serían correctas
  const universo = propias ? cfg.propias.flat() : [...bancoNivel(cfg).sin.flat(), ...bancoNivel(cfg).ant.flat()];
  const validas = claseSinonimos(b, [...(propias ? [] : BANCO.sinonimos.facil.concat(BANCO.sinonimos.medio, BANCO.sinonimos.dificil))]);
  const cand = universo.filter((w) => !validas.has(w.toLowerCase()) && w.toLowerCase() !== a.toLowerCase());
  const pregunta = modo === 'sinonimo' ? `¿Qué palabra significa lo mismo que «${a}»?` : `¿Cuál es el contrario de «${a}»?`;
  return { id: `${modo}${a}`, tipo: modo, palabra: a, respuesta: b, pregunta, ...conDistractores(b, cand, 3, (x) => x.toLowerCase(), r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modo = cfg.propias.length && cfg.modo === 'mixto' ? 'sinonimos' : cfg.modo;
  const modos = modo === 'mixto' ? ['sinonimo', 'antonimo'] : [modo === 'sinonimos' ? 'sinonimo' : 'antonimo'];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

export const evaluarRespuesta = (ronda, respuesta) => respuesta === ronda.correcta;
export const pistaRonda = (ronda) => (ronda.tipo === 'sinonimo' ? 'Busca la palabra que podrías usar en lugar de esa, sin cambiar lo que dices.' : 'Piensa en lo opuesto: ¿qué palabra dice todo lo contrario?');
export const explicacionRonda = (ronda) => (ronda.tipo === 'sinonimo' ? `«${ronda.palabra}» y «${ronda.respuesta}» son sinónimos: significan lo mismo.` : `«${ronda.palabra}» y «${ronda.respuesta}» son antónimos: significan lo contrario.`);
