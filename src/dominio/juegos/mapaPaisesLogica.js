// Motor de los mapas de países por continente (Europa, África, Asia…). Cada mapa aporta sus datos con `crearMapaPaises({...})`.
//   - ubicar:    «¿Dónde está Francia?» → tocar el país en el mapa
//   - subregion: ¿en qué parte del continente está?
//   - capital:   ¿cuál es su capital?
// (El mapa de América tiene su propia lógica en mapaAmericaLogica.js.)

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';

const PALETA = ['#f59e0b', '#ef4444', '#06b6d4', '#22c55e', '#a855f7'];

/**
 * def = {
 *   continente: 'Europa',                         // para las preguntas: «¿En qué parte de Europa está…?»
 *   subregiones: { clave: 'Nombre' },
 *   paises: [{ id (ISO de 3 letras = clave de la geometría), nombre, capital, subregion }],
 *   niveles: { facil: ['ID', …], medio: […] },    // difícil = todos
 *   nombresNivel: { facil: 'Fácil (12 países)', … },
 *   pistaSubregion: 'texto',
 * }
 */
export function crearMapaPaises(def) {
  const { paises, subregiones } = def;
  const MODOS = { mixto: 'Ubicar, subregión y capital', ubicar: 'Ubicar países', subregion: 'Reconocer la subregión', capital: 'Conocer las capitales' };
  const NIVELES = def.nombresNivel;
  const COLOR_SUBREGION = Object.fromEntries(Object.keys(subregiones).map((k, i) => [k, PALETA[i % PALETA.length]]));
  const porId = (id) => paises.find((p) => p.id === id);
  const paisesDe = (nivel) => {
    const ids = def.niveles[nivel];
    return ids ? paises.filter((p) => ids.includes(p.id)) : paises;
  };
  const configDe = (actividad = {}) => ({ modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad) });

  function generarRonda(modo, cfg, r = Math.random) {
    const pais = elegir(paisesDe(cfg.nivel), r);
    if (modo === 'ubicar') return { id: `u${pais.id}`, tipo: 'ubicar', pais: pais.id, pregunta: `¿Dónde está ${pais.nombre}?` };
    if (modo === 'subregion') {
      const claves = Object.keys(subregiones);
      return { id: `s${pais.id}`, tipo: 'subregion', pais: pais.id, pregunta: `¿En qué parte de ${def.continente} está ${pais.nombre}?`, ...conDistractores(pais.subregion, claves, 3, String, r) };
    }
    return { id: `c${pais.id}`, tipo: 'capital', pais: pais.id, pregunta: `¿Cuál es la capital de ${pais.nombre}?`, ...conDistractores(pais.capital, paises.map((p) => p.capital), 3, String, r) };
  }

  function generarPartida(cfg, r = Math.random) {
    const modos = cfg.modo === 'mixto' ? ['ubicar', 'subregion', 'capital'] : [cfg.modo];
    return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
  }

  /** Respuesta: id del país tocado (ubicar) o índice de la opción. */
  const evaluarRespuesta = (ronda, respuesta) => (ronda.tipo === 'ubicar' ? respuesta === ronda.pais : respuesta === ronda.correcta);

  function pistaRonda(ronda, respuesta) {
    const p = porId(ronda.pais);
    if (ronda.tipo === 'ubicar') {
      const t = porId(respuesta);
      return `Ese es ${t.nombre} (${subregiones[t.subregion]}). ${p.nombre} está en: ${subregiones[p.subregion]}.`;
    }
    if (ronda.tipo === 'subregion') return def.pistaSubregion;
    return 'Piensa en la ciudad más importante del país, o en la que tiene el gobierno.';
  }

  function explicacionRonda(ronda) {
    const p = porId(ronda.pais);
    if (ronda.tipo === 'subregion') return `${p.nombre} está en: ${subregiones[p.subregion]}.`;
    if (ronda.tipo === 'capital') return `La capital de ${p.nombre} es ${p.capital}.`;
    return `${p.nombre} está en: ${subregiones[p.subregion]}. Su capital es ${p.capital}.`;
  }

  return { MODOS, NIVELES, SUBREGIONES: subregiones, COLOR_SUBREGION, PAISES: paises, porId, paisesDe, configDe, problemas: (a = {}) => problemasRondas(a), generarRonda, generarPartida, evaluarRespuesta, pistaRonda, explicacionRonda };
}
