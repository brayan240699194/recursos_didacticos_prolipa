// Lógica pura de «Mapa del Ecuador»: las 24 provincias en un mapa esquemático (casillas ordenadas como en el país).
//   - ubicar:  «¿Dónde está Cotopaxi?» → tocar su casilla
//   - region:  ¿en qué región está? (Costa, Sierra, Oriente o Insular)
//   - capital: ¿cuál es su capital?

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Ubicar, región y capital', ubicar: 'Ubicar provincias', region: 'Reconocer la región', capital: 'Conocer las capitales' };
export const NIVELES = { facil: 'Fácil (10 provincias)', medio: 'Medio (18 provincias)', dificil: 'Difícil (las 24 provincias)' };
export const REGIONES = { costa: 'Costa', sierra: 'Sierra', oriente: 'Oriente', insular: 'Insular' };
export const COLOR_REGION = { costa: '#f59e0b', sierra: '#22c55e', oriente: '#06b6d4', insular: '#a855f7' };
export const COLUMNAS = 5;
export const FILAS = 7;

/** id, nombre, capital, región y posición (col, fila) en el mapa esquemático (el norte arriba y el oeste a la izquierda). */
export const PROVINCIAS = [
  { id: 'galapagos', nombre: 'Galápagos', capital: 'Puerto Baquerizo Moreno', region: 'insular', col: 0, fila: 0 },
  { id: 'carchi', nombre: 'Carchi', capital: 'Tulcán', region: 'sierra', col: 2, fila: 0 },
  { id: 'sucumbios', nombre: 'Sucumbíos', capital: 'Nueva Loja', region: 'oriente', col: 3, fila: 0 },
  { id: 'esmeraldas', nombre: 'Esmeraldas', capital: 'Esmeraldas', region: 'costa', col: 1, fila: 1 },
  { id: 'imbabura', nombre: 'Imbabura', capital: 'Ibarra', region: 'sierra', col: 2, fila: 1 },
  { id: 'orellana', nombre: 'Orellana', capital: 'Coca', region: 'oriente', col: 3, fila: 1 },
  { id: 'manabi', nombre: 'Manabí', capital: 'Portoviejo', region: 'costa', col: 0, fila: 2 },
  { id: 'santodomingo', nombre: 'Santo Domingo', capital: 'Santo Domingo', region: 'costa', col: 1, fila: 2 },
  { id: 'pichincha', nombre: 'Pichincha', capital: 'Quito', region: 'sierra', col: 2, fila: 2 },
  { id: 'napo', nombre: 'Napo', capital: 'Tena', region: 'oriente', col: 3, fila: 2 },
  { id: 'losrios', nombre: 'Los Ríos', capital: 'Babahoyo', region: 'costa', col: 1, fila: 3 },
  { id: 'cotopaxi', nombre: 'Cotopaxi', capital: 'Latacunga', region: 'sierra', col: 2, fila: 3 },
  { id: 'tungurahua', nombre: 'Tungurahua', capital: 'Ambato', region: 'sierra', col: 3, fila: 3 },
  { id: 'pastaza', nombre: 'Pastaza', capital: 'Puyo', region: 'oriente', col: 4, fila: 3 },
  { id: 'santaelena', nombre: 'Santa Elena', capital: 'Santa Elena', region: 'costa', col: 0, fila: 4 },
  { id: 'guayas', nombre: 'Guayas', capital: 'Guayaquil', region: 'costa', col: 1, fila: 4 },
  { id: 'bolivar', nombre: 'Bolívar', capital: 'Guaranda', region: 'sierra', col: 2, fila: 4 },
  { id: 'chimborazo', nombre: 'Chimborazo', capital: 'Riobamba', region: 'sierra', col: 3, fila: 4 },
  { id: 'morona', nombre: 'Morona Santiago', capital: 'Macas', region: 'oriente', col: 4, fila: 4 },
  { id: 'eloro', nombre: 'El Oro', capital: 'Machala', region: 'costa', col: 1, fila: 5 },
  { id: 'canar', nombre: 'Cañar', capital: 'Azogues', region: 'sierra', col: 2, fila: 5 },
  { id: 'azuay', nombre: 'Azuay', capital: 'Cuenca', region: 'sierra', col: 3, fila: 5 },
  { id: 'loja', nombre: 'Loja', capital: 'Loja', region: 'sierra', col: 2, fila: 6 },
  { id: 'zamora', nombre: 'Zamora Chinchipe', capital: 'Zamora', region: 'oriente', col: 3, fila: 6 },
];
export const porId = (id) => PROVINCIAS.find((p) => p.id === id);

const IDS_FACIL = ['pichincha', 'guayas', 'azuay', 'manabi', 'galapagos', 'loja', 'imbabura', 'tungurahua', 'sucumbios', 'eloro'];
const IDS_MEDIO = [...IDS_FACIL, 'esmeraldas', 'chimborazo', 'cotopaxi', 'carchi', 'santodomingo', 'losrios', 'napo', 'pastaza'];
export const provinciasDe = (nivel) => PROVINCIAS.filter((p) => (nivel === 'facil' ? IDS_FACIL : nivel === 'medio' ? IDS_MEDIO : PROVINCIAS.map((x) => x.id)).includes(p.id));

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad) };
}
export const problemasMapa = (actividad = {}) => problemasRondas(actividad);

export function generarRonda(modo, cfg, r = Math.random) {
  const lista = provinciasDe(cfg.nivel);
  const prov = elegir(lista, r);
  if (modo === 'ubicar') return { id: `u${prov.id}`, tipo: 'ubicar', prov: prov.id, pregunta: `¿Dónde está ${prov.nombre}?` };
  if (modo === 'region') {
    const claves = Object.keys(REGIONES);
    return { id: `r${prov.id}`, tipo: 'region', prov: prov.id, pregunta: `¿En qué región está ${prov.nombre}?`, opciones: claves, correcta: claves.indexOf(prov.region) };
  }
  const capitales = lista.map((p) => p.capital);
  return { id: `c${prov.id}`, tipo: 'capital', prov: prov.id, pregunta: `¿Cuál es la capital de ${prov.nombre}?`, ...conDistractores(prov.capital, capitales, 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['ubicar', 'region', 'capital'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: id de la provincia tocada (ubicar) o índice de la opción. */
export const evaluarRespuesta = (ronda, respuesta) => (ronda.tipo === 'ubicar' ? respuesta === ronda.prov : respuesta === ronda.correcta);

export function pistaRonda(ronda, respuesta) {
  const p = porId(ronda.prov);
  if (ronda.tipo === 'ubicar') {
    const t = porId(respuesta);
    return `Esa es ${t.nombre} (${REGIONES[t.region]}). ${p.nombre} está en la ${REGIONES[p.region]}.`;
  }
  if (ronda.tipo === 'region') return 'Costa: junto al mar. Sierra: en las montañas. Oriente: la selva. Insular: las islas.';
  return 'Piensa en las ciudades principales de la zona donde está la provincia.';
}

export function explicacionRonda(ronda) {
  const p = porId(ronda.prov);
  if (ronda.tipo === 'ubicar') return `${p.nombre} está en la región ${REGIONES[p.region]} y su capital es ${p.capital}.`;
  if (ronda.tipo === 'region') return `${p.nombre} está en la región ${REGIONES[p.region]}.`;
  return `La capital de ${p.nombre} es ${p.capital}.`;
}
