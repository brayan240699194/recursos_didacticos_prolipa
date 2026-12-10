// Lógica pura de «Mapa de América»: los 35 países del continente.
//   - ubicar:    «¿Dónde está Perú?» → tocar el país en el mapa
//   - subregion: ¿en qué parte de América está? (Norteamérica, Centroamérica, El Caribe o Sudamérica)
//   - capital:   ¿cuál es su capital?

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Ubicar, subregión y capital', ubicar: 'Ubicar países', subregion: 'Reconocer la subregión', capital: 'Conocer las capitales' };
export const NIVELES = { facil: 'Fácil (12 países)', medio: 'Medio (24 países)', dificil: 'Difícil (los 35 países)' };
export const SUBREGIONES = { norte: 'Norteamérica', centro: 'Centroamérica', caribe: 'El Caribe', sur: 'Sudamérica' };
export const COLOR_SUBREGION = { norte: '#f59e0b', centro: '#ef4444', caribe: '#06b6d4', sur: '#22c55e' };

/** id (código ISO de 3 letras, el mismo de la geometría), nombre, capital y subregión. */
export const PAISES = [
  { id: 'CAN', nombre: 'Canadá', capital: 'Ottawa', subregion: 'norte' },
  { id: 'USA', nombre: 'Estados Unidos', capital: 'Washington D. C.', subregion: 'norte' },
  { id: 'MEX', nombre: 'México', capital: 'Ciudad de México', subregion: 'norte' },
  { id: 'GTM', nombre: 'Guatemala', capital: 'Ciudad de Guatemala', subregion: 'centro' },
  { id: 'BLZ', nombre: 'Belice', capital: 'Belmopán', subregion: 'centro' },
  { id: 'HND', nombre: 'Honduras', capital: 'Tegucigalpa', subregion: 'centro' },
  { id: 'SLV', nombre: 'El Salvador', capital: 'San Salvador', subregion: 'centro' },
  { id: 'NIC', nombre: 'Nicaragua', capital: 'Managua', subregion: 'centro' },
  { id: 'CRI', nombre: 'Costa Rica', capital: 'San José', subregion: 'centro' },
  { id: 'PAN', nombre: 'Panamá', capital: 'Ciudad de Panamá', subregion: 'centro' },
  { id: 'CUB', nombre: 'Cuba', capital: 'La Habana', subregion: 'caribe' },
  { id: 'HTI', nombre: 'Haití', capital: 'Puerto Príncipe', subregion: 'caribe' },
  { id: 'DOM', nombre: 'República Dominicana', capital: 'Santo Domingo', subregion: 'caribe' },
  { id: 'JAM', nombre: 'Jamaica', capital: 'Kingston', subregion: 'caribe' },
  { id: 'BHS', nombre: 'Bahamas', capital: 'Nasáu', subregion: 'caribe' },
  { id: 'TTO', nombre: 'Trinidad y Tobago', capital: 'Puerto España', subregion: 'caribe' },
  { id: 'ATG', nombre: 'Antigua y Barbuda', capital: 'Saint John\'s', subregion: 'caribe' },
  { id: 'KNA', nombre: 'San Cristóbal y Nieves', capital: 'Basseterre', subregion: 'caribe' },
  { id: 'DMA', nombre: 'Dominica', capital: 'Roseau', subregion: 'caribe' },
  { id: 'LCA', nombre: 'Santa Lucía', capital: 'Castries', subregion: 'caribe' },
  { id: 'VCT', nombre: 'San Vicente y las Granadinas', capital: 'Kingstown', subregion: 'caribe' },
  { id: 'GRD', nombre: 'Granada', capital: 'Saint George\'s', subregion: 'caribe' },
  { id: 'BRB', nombre: 'Barbados', capital: 'Bridgetown', subregion: 'caribe' },
  { id: 'COL', nombre: 'Colombia', capital: 'Bogotá', subregion: 'sur' },
  { id: 'VEN', nombre: 'Venezuela', capital: 'Caracas', subregion: 'sur' },
  { id: 'GUY', nombre: 'Guyana', capital: 'Georgetown', subregion: 'sur' },
  { id: 'SUR', nombre: 'Surinam', capital: 'Paramaribo', subregion: 'sur' },
  { id: 'ECU', nombre: 'Ecuador', capital: 'Quito', subregion: 'sur' },
  { id: 'PER', nombre: 'Perú', capital: 'Lima', subregion: 'sur' },
  { id: 'BRA', nombre: 'Brasil', capital: 'Brasilia', subregion: 'sur' },
  { id: 'BOL', nombre: 'Bolivia', capital: 'Sucre', subregion: 'sur' },
  { id: 'PRY', nombre: 'Paraguay', capital: 'Asunción', subregion: 'sur' },
  { id: 'CHL', nombre: 'Chile', capital: 'Santiago', subregion: 'sur' },
  { id: 'ARG', nombre: 'Argentina', capital: 'Buenos Aires', subregion: 'sur' },
  { id: 'URY', nombre: 'Uruguay', capital: 'Montevideo', subregion: 'sur' },
];
export const porId = (id) => PAISES.find((p) => p.id === id);

const IDS_FACIL = ['CAN', 'USA', 'MEX', 'CUB', 'COL', 'VEN', 'ECU', 'PER', 'BRA', 'BOL', 'CHL', 'ARG'];
const IDS_MEDIO = [...IDS_FACIL, 'GTM', 'HND', 'NIC', 'CRI', 'PAN', 'DOM', 'HTI', 'JAM', 'GUY', 'SUR', 'PRY', 'URY'];
export const paisesDe = (nivel) => {
  const ids = nivel === 'facil' ? IDS_FACIL : nivel === 'medio' ? IDS_MEDIO : null;
  return ids ? PAISES.filter((p) => ids.includes(p.id)) : PAISES;
};

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad) };
}
export const problemasMapaAmerica = (actividad = {}) => problemasRondas(actividad);

export function generarRonda(modo, cfg, r = Math.random) {
  const lista = paisesDe(cfg.nivel);
  const pais = elegir(lista, r);
  if (modo === 'ubicar') return { id: `u${pais.id}`, tipo: 'ubicar', pais: pais.id, pregunta: `¿Dónde está ${pais.nombre}?` };
  if (modo === 'subregion') {
    const claves = Object.keys(SUBREGIONES);
    return { id: `s${pais.id}`, tipo: 'subregion', pais: pais.id, pregunta: `¿En qué parte de América está ${pais.nombre}?`, opciones: claves, correcta: claves.indexOf(pais.subregion) };
  }
  const capitales = lista.map((p) => p.capital);
  return { id: `c${pais.id}`, tipo: 'capital', pais: pais.id, pregunta: `¿Cuál es la capital de ${pais.nombre}?`, ...conDistractores(pais.capital, capitales, 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['ubicar', 'subregion', 'capital'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: id del país tocado (ubicar) o índice de la opción. */
export const evaluarRespuesta = (ronda, respuesta) => (ronda.tipo === 'ubicar' ? respuesta === ronda.pais : respuesta === ronda.correcta);

export function pistaRonda(ronda, respuesta) {
  const p = porId(ronda.pais);
  if (ronda.tipo === 'ubicar') {
    const t = porId(respuesta);
    return `Ese es ${t.nombre} (${SUBREGIONES[t.subregion]}). ${p.nombre} está en ${SUBREGIONES[p.subregion]}.`;
  }
  if (ronda.tipo === 'subregion') return 'Norteamérica: arriba. Centroamérica: la franja angosta. El Caribe: las islas. Sudamérica: abajo.';
  return 'Piensa en la ciudad más importante del país, o en la que tiene el gobierno.';
}

export function explicacionRonda(ronda) {
  const p = porId(ronda.pais);
  if (ronda.tipo === 'ubicar') return `${p.nombre} está en ${SUBREGIONES[p.subregion]} y su capital es ${p.capital}.`;
  if (ronda.tipo === 'subregion') return `${p.nombre} está en ${SUBREGIONES[p.subregion]}.`;
  return `La capital de ${p.nombre} es ${p.capital}.`;
}
