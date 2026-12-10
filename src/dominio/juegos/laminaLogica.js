// Motor de las «láminas»: un dibujo con partes que se tocan (planta, sistema solar, esqueleto, célula…).
// Cada lámina aporta sus datos (`crearLamina({...})`) y su dibujo; la lógica de rondas es común:
//   - ubicar: «¿Dónde está la raíz?» → tocar la parte en el dibujo
//   - dato:   «¿Para qué sirve…?» / «¿Cuál frase describe…?» → elegir entre 4 textos
//   - grupo:  «¿A qué grupo pertenece…?» → elegir entre los grupos (solo si la lámina los tiene)

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';

/** «El corazón» → «el corazón»; los nombres propios («Marte») no cambian. */
const enMinuscula = (t) => (/^(El|La|Los|Las) /.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

/**
 * def = {
 *   items: [{ id, nombre (con artículo), plural?, dato, grupo? }],   // el orden es el orden de dibujo
 *   grupos?: { clave: 'Nombre' },
 *   niveles: { facil: ['id', …], medio: […] },  (dificil = todos)  + nombresNivel: { facil: 'Fácil (5 partes)', … }
 *   textos: { ubicar(n, plural), dato(n, plural), grupo(n, plural), datoModo, grupoModo, pistaGrupo?, pistaDato?(n, plural), explicacion(item, grupos) }
 * }
 */
export function crearLamina(def) {
  const { items, grupos = null, textos } = def;
  const MODOS = { mixto: 'Ubicar y aprender', ubicar: def.nombreUbicar || 'Ubicar partes', dato: textos.datoModo, ...(grupos ? { grupo: textos.grupoModo } : {}) };
  const NIVELES = def.nombresNivel;
  const porId = (id) => items.find((i) => i.id === id);
  const itemsDe = (nivel) => {
    const ids = def.niveles[nivel];
    return ids ? items.filter((i) => ids.includes(i.id)) : items;
  };
  const configDe = (actividad = {}) => ({
    modo: opcionDe(actividad.modo, MODOS, 'mixto'),
    nivel: opcionDe(actividad.nivel, NIVELES, 'facil'),
    rondas: rondasDe(actividad),
  });

  function generarRonda(modo, cfg, r = Math.random) {
    const it = elegir(itemsDe(cfg.nivel), r);
    const n = enMinuscula(it.nombre);
    if (modo === 'ubicar') return { id: `u${it.id}`, tipo: 'ubicar', parte: it.id, pregunta: textos.ubicar(n, !!it.plural) };
    if (modo === 'grupo' && grupos) {
      const claves = Object.keys(grupos);
      return { id: `g${it.id}`, tipo: 'grupo', parte: it.id, pregunta: textos.grupo(n, !!it.plural), ...conDistractores(it.grupo, claves, 3, String, r) };
    }
    return { id: `d${it.id}`, tipo: 'dato', parte: it.id, pregunta: textos.dato(n, !!it.plural), ...conDistractores(it.dato, items.map((x) => x.dato), 3, String, r) };
  }

  function generarPartida(cfg, r = Math.random) {
    const modos = cfg.modo === 'mixto' ? ['ubicar', 'dato', ...(grupos ? ['grupo'] : [])] : [cfg.modo];
    return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
  }

  /** Respuesta: id de la parte tocada (ubicar) o índice de la opción. */
  const evaluarRespuesta = (ronda, respuesta) => (ronda.tipo === 'ubicar' ? respuesta === ronda.parte : respuesta === ronda.correcta);

  function pistaRonda(ronda, respuesta) {
    const it = porId(ronda.parte);
    if (ronda.tipo === 'ubicar') {
      const t = porId(respuesta);
      return `Ese es ${enMinuscula(t.nombre)}. ${it.nombre} ${it.plural ? 'están' : 'está'} en otro lugar del dibujo.`;
    }
    if (ronda.tipo === 'grupo') return textos.pistaGrupo || 'Fíjate en el lugar del dibujo donde está.';
    return textos.pistaDato ? textos.pistaDato(enMinuscula(it.nombre), !!it.plural) : 'Busca la parte en el dibujo y piensa qué hace.';
  }

  const explicacionRonda = (ronda) => textos.explicacion(porId(ronda.parte), grupos);

  return { MODOS, NIVELES, items, grupos, porId, itemsDe, configDe, problemas: (a = {}) => problemasRondas(a), generarRonda, generarPartida, evaluarRespuesta, pistaRonda, explicacionRonda };
}
