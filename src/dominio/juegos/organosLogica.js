// Lógica pura de «Cuerpo humano»: nueve órganos dibujados en un cuerpo.
//   - ubicar:  «¿Dónde está el corazón?» → tocar el órgano en el dibujo
//   - funcion: ¿para qué sirve?
//   - sistema: ¿a qué sistema pertenece? (nervioso, respiratorio, circulatorio, digestivo o excretor)

import { conDistractores, elegir, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Ubicar, función y sistema', ubicar: 'Ubicar órganos', funcion: '¿Para qué sirve?', sistema: '¿A qué sistema pertenece?' };
export const NIVELES = { facil: 'Fácil (5 órganos)', medio: 'Medio (7 órganos)', dificil: 'Difícil (los 9 órganos)' };
export const SISTEMAS = { nervioso: 'Sistema nervioso', respiratorio: 'Sistema respiratorio', circulatorio: 'Sistema circulatorio', digestivo: 'Sistema digestivo', excretor: 'Sistema excretor' };

/** id (el mismo del dibujo), nombre con artículo, si es plural, función y sistema. */
export const ORGANOS = [
  { id: 'cerebro', nombre: 'El cerebro', funcion: 'Dirige el cuerpo: piensa, siente y da órdenes', sistema: 'nervioso' },
  { id: 'pulmones', nombre: 'Los pulmones', plural: true, funcion: 'Toman el oxígeno del aire que respiramos', sistema: 'respiratorio' },
  { id: 'corazon', nombre: 'El corazón', funcion: 'Bombea la sangre por todo el cuerpo', sistema: 'circulatorio' },
  { id: 'higado', nombre: 'El hígado', funcion: 'Limpia la sangre y ayuda a digerir las grasas', sistema: 'digestivo' },
  { id: 'estomago', nombre: 'El estómago', funcion: 'Mezcla y deshace los alimentos', sistema: 'digestivo' },
  { id: 'rinones', nombre: 'Los riñones', plural: true, funcion: 'Filtran la sangre y producen la orina', sistema: 'excretor' },
  { id: 'intestinodelgado', nombre: 'El intestino delgado', funcion: 'Absorbe los nutrientes de los alimentos', sistema: 'digestivo' },
  { id: 'intestinogrueso', nombre: 'El intestino grueso', funcion: 'Absorbe el agua y forma los desechos', sistema: 'digestivo' },
  { id: 'vejiga', nombre: 'La vejiga', funcion: 'Guarda la orina hasta que vamos al baño', sistema: 'excretor' },
];
export const porId = (id) => ORGANOS.find((o) => o.id === id);

const IDS_FACIL = ['cerebro', 'corazon', 'pulmones', 'estomago', 'higado'];
const IDS_MEDIO = [...IDS_FACIL, 'rinones', 'intestinodelgado'];
export const organosDe = (nivel) => {
  const ids = nivel === 'facil' ? IDS_FACIL : nivel === 'medio' ? IDS_MEDIO : null;
  return ids ? ORGANOS.filter((o) => ids.includes(o.id)) : ORGANOS;
};

const enMinuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad) };
}
export const problemasOrganos = (actividad = {}) => problemasRondas(actividad);

export function generarRonda(modo, cfg, r = Math.random) {
  const lista = organosDe(cfg.nivel);
  const o = elegir(lista, r);
  const n = enMinuscula(o.nombre);
  if (modo === 'ubicar') return { id: `u${o.id}`, tipo: 'ubicar', organo: o.id, pregunta: `¿Dónde ${o.plural ? 'están' : 'está'} ${n}?` };
  if (modo === 'sistema') {
    const claves = Object.keys(SISTEMAS);
    const opciones = conDistractores(o.sistema, claves, 3, String, r);
    return { id: `s${o.id}`, tipo: 'sistema', organo: o.id, pregunta: `¿A qué sistema ${o.plural ? 'pertenecen' : 'pertenece'} ${n}?`, ...opciones };
  }
  return { id: `f${o.id}`, tipo: 'funcion', organo: o.id, pregunta: `¿Para qué ${o.plural ? 'sirven' : 'sirve'} ${n}?`, ...conDistractores(o.funcion, lista.map((x) => x.funcion), 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['ubicar', 'funcion', 'sistema'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Respuesta: id del órgano tocado (ubicar) o índice de la opción. */
export const evaluarRespuesta = (ronda, respuesta) => (ronda.tipo === 'ubicar' ? respuesta === ronda.organo : respuesta === ronda.correcta);

export function pistaRonda(ronda, respuesta) {
  const o = porId(ronda.organo);
  if (ronda.tipo === 'ubicar') {
    const t = porId(respuesta);
    return `Ese es ${enMinuscula(t.nombre)}. ${o.nombre} ${o.plural ? 'están' : 'está'} en otra parte del cuerpo.`;
  }
  if (ronda.tipo === 'sistema') return 'Un sistema es un grupo de órganos que trabajan juntos: nervioso, respiratorio, circulatorio, digestivo y excretor.';
  return `Piensa en qué sistema ${o.plural ? 'están' : 'está'} ${enMinuscula(o.nombre)} y qué hace ese sistema.`;
}

export function explicacionRonda(ronda) {
  const o = porId(ronda.organo);
  const n = o.nombre;
  if (ronda.tipo === 'sistema') return `${n} ${o.plural ? 'forman' : 'forma'} parte del ${enMinuscula(SISTEMAS[o.sistema])}.`;
  return `${n}: ${enMinuscula(o.funcion)}. ${o.plural ? 'Forman' : 'Forma'} parte del ${enMinuscula(SISTEMAS[o.sistema])}.`;
}
