// Lámina «La planta»: raíz, tallo, hojas, flor y fruto.
import { crearLamina } from '../laminaLogica.js';
import { circulo, petalos } from './trazos.js';

const items = [
  { id: 'raiz', nombre: 'La raíz', dato: 'Sujeta la planta y absorbe agua y sales del suelo', grupo: 'subterranea' },
  { id: 'tallo', nombre: 'El tallo', dato: 'Sostiene la planta y lleva el agua a las hojas', grupo: 'aerea' },
  { id: 'hojas', nombre: 'Las hojas', plural: true, dato: 'Fabrican el alimento de la planta con la luz del sol', grupo: 'aerea' },
  { id: 'flor', nombre: 'La flor', dato: 'Produce las semillas para que nazcan nuevas plantas', grupo: 'aerea' },
  { id: 'fruto', nombre: 'El fruto', dato: 'Protege las semillas y ayuda a esparcirlas', grupo: 'aerea' },
];

const dibujo = {
  ancho: 300, alto: 420, max: '17rem', fuente: 15,
  degradados: [{ id: 'suelo', de: '#a16207', a: '#6b3a12' }],
  fondo: [
    { d: 'M0 0H300V270H0Z', fill: '#e0f2fe' },
    { d: circulo(258, 40, 22), fill: '#fde047' },
    { d: 'M0 270H300V420H0Z', fill: '@suelo' },
    { d: 'M0 270H300', stroke: '#4d7c0f', w: 5 },
  ],
  estructuras: [],
  partes: {
    raiz: {
      cx: 150, cy: 340, colores: ['#e7c08a', '#8a5a2b'],
      principal: { d: 'M145 270C145 320 141 366 148 398C150 404 152 404 152 398C159 366 155 320 155 270Z' },
      zona: 'M104 272H196V408H104Z',
      detalles: [{ d: 'M148 296C132 302 122 314 114 330M148 322C134 328 128 340 124 356M152 304C168 310 178 322 186 338M152 332C166 338 172 348 176 362M149 366C142 374 138 382 134 390', color: '#8a5a2b', w: 3 }],
    },
    tallo: {
      cx: 150, cy: 200, colores: ['#86efac', '#15803d'],
      principal: { d: 'M144 270C144 230 146 150 148 104L154 104C156 150 158 230 156 270Z' },
      zona: 'M134 100H166V270H134Z',
      detalles: [{ d: 'M156 226C176 222 190 226 194 238', color: '#15803d', w: 3 }],
    },
    hojas: {
      cx: 150, cy: 188, ey: 204, colores: ['#bbf7d0', '#16a34a'],
      principal: { d: 'M148 232C124 236 94 228 66 190C98 180 134 192 148 216ZM152 190C176 194 206 186 234 148C202 138 164 150 152 174ZM148 160C130 162 112 154 96 132C116 126 140 134 148 148Z' },
      detalles: [{ d: 'M148 232L70 192M152 190L230 150M148 160L98 134', color: '#14532d', w: 1.6 }],
    },
    flor: {
      cx: 151, cy: 80, colores: ['#fbcfe8', '#ec4899'],
      principal: { d: petalos(151, 80, 5, 19, 14) },
      detalles: [{ d: circulo(151, 80, 10), color: '#a16207', w: 1.5, fill: '#facc15' }],
    },
    fruto: {
      cx: 200, cy: 256, colores: ['#fca5a5', '#dc2626'],
      principal: { d: circulo(200, 256, 17) },
      detalles: [
        { d: 'M191 247A9 9 0 0 1 199 241', color: 'rgba(255,255,255,.85)', w: 2.6 },
        { d: 'M193 241L200 236L207 241', color: '#15803d', w: 3 },
      ],
    },
  },
};

const L = crearLamina({
  items,
  grupos: { aerea: 'Sobre la tierra', subterranea: 'Bajo la tierra' },
  niveles: { facil: ['raiz', 'tallo', 'hojas'], medio: ['raiz', 'tallo', 'hojas', 'flor'] },
  nombresNivel: { facil: 'Fácil (3 partes)', medio: 'Medio (4 partes)', dificil: 'Difícil (las 5 partes)' },
  textos: {
    ubicar: (n, p) => `¿Dónde ${p ? 'están' : 'está'} ${n}?`,
    dato: (n) => `¿Qué frase describe a ${n}?`,
    grupo: (n, p) => `¿Dónde ${p ? 'están' : 'está'} ${n}: sobre la tierra o bajo la tierra?`,
    datoModo: '¿Para qué sirve cada parte?',
    grupoModo: '¿Sobre o bajo la tierra?',
    pistaGrupo: 'Mira el dibujo: la línea verde es el suelo.',
    explicacion: (it, g) => `${it.nombre}: ${it.dato.charAt(0).toLowerCase()}${it.dato.slice(1)}. ${it.plural ? 'Están' : 'Está'} ${g[it.grupo].toLowerCase()}.`,
  },
});

export const PLANTA = { ...L, dibujo, prefijo: 'pl', etiqueta: 'Dibujo de una planta con raíz, tallo, hojas, flor y fruto', titulo: 'La planta', instruccion: 'Ubica las partes de la planta y descubre para qué sirve cada una.', color: '#15803d' };
export const problemasPlanta = L.problemas;
