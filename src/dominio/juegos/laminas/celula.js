// Lámina «La célula»: una célula animal con sus partes principales.
import { crearLamina } from '../laminaLogica.js';
import { circulo, elipse } from './trazos.js';

const items = [
  { id: 'citoplasma', nombre: 'El citoplasma', dato: 'Es el gel donde flotan las demás partes de la célula' },
  { id: 'membrana', nombre: 'La membrana celular', dato: 'Rodea la célula y controla lo que entra y sale' },
  { id: 'nucleo', nombre: 'El núcleo', dato: 'Dirige la célula y guarda la información' },
  { id: 'reticulo', nombre: 'El retículo endoplasmático', dato: 'Fabrica y transporta sustancias dentro de la célula' },
  { id: 'golgi', nombre: 'El aparato de Golgi', dato: 'Empaqueta y envía las sustancias que fabrica la célula' },
  { id: 'mitocondrias', nombre: 'Las mitocondrias', plural: true, dato: 'Producen la energía que la célula necesita' },
  { id: 'lisosomas', nombre: 'Los lisosomas', plural: true, dato: 'Digieren lo que la célula ya no necesita' },
];

const dibujo = {
  ancho: 300, alto: 300, max: '22rem', fuente: 13,
  fondo: [], estructuras: [],
  partes: {
    citoplasma: {
      cx: 150, cy: 262, colores: ['#f7fee7', '#bef264'],
      principal: { d: circulo(150, 150, 127) },
      detalles: [],
    },
    membrana: {
      cx: 150, cy: 24, ey: 28, colores: ['#fdba74', '#ea580c'], borde: '#7c2d12',
      principal: { d: circulo(150, 150, 130), tubo: 8 },
      detalles: [],
    },
    nucleo: {
      cx: 140, cy: 130, ey: 172, colores: ['#c4b5fd', '#6d28d9'],
      principal: { d: circulo(140, 130, 44) },
      detalles: [
        { d: circulo(140, 126, 14), fill: '#4c1d95', color: '#2e1065', w: 1.2 },
        { d: 'M110 112q10-8 20 0M152 150q10 8 20 0M108 140q8 6 16 0', color: '#ddd6fe', w: 2 },
      ],
    },
    reticulo: {
      cx: 205, cy: 140, ey: 140, colores: ['#7dd3fc', '#0284c7'],
      principal: { d: 'M186 98C210 94 216 110 198 114C218 120 216 136 196 138C216 144 214 160 194 162C210 168 204 180 186 178', tubo: 7 },
      zona: { d: 'M186 98C210 94 216 110 198 114C218 120 216 136 196 138C216 144 214 160 194 162C210 168 204 180 186 178', w: 28 },
      detalles: [],
    },
    golgi: {
      cx: 106, cy: 203, ey: 203, colores: ['#f9a8d4', '#be185d'],
      principal: { d: 'M70 190C90 176 120 176 140 190M72 203C92 189 122 189 142 203M74 216C94 202 124 202 144 216', tubo: 7 },
      zona: { d: 'M70 196C90 182 120 182 140 196M74 212C94 198 124 198 144 212', w: 30 },
      detalles: [],
    },
    mitocondrias: {
      cx: 205, cy: 205, ey: 226, colores: ['#fdba74', '#dc2626'],
      principal: { d: elipse(205, 205, 26, 13) + elipse(205, 72, 26, 13) },
      zona: elipse(205, 205, 32, 20) + elipse(205, 72, 32, 20),
      detalles: [
        { d: 'M188 205q4-8 8 0q4 8 8 0q4-8 8 0q4 8 8 0q4-8 8 0', color: '#7f1d1d', w: 1.8 },
        { d: 'M188 72q4-8 8 0q4 8 8 0q4-8 8 0q4 8 8 0q4-8 8 0', color: '#7f1d1d', w: 1.8 },
      ],
    },
    lisosomas: {
      cx: 72, cy: 120, ey: 120, colores: ['#bbf7d0', '#16a34a'],
      principal: { d: circulo(72, 120, 9) + circulo(110, 60, 9) + circulo(60, 160, 8) },
      zona: circulo(72, 120, 18) + circulo(110, 60, 18) + circulo(60, 160, 18),
      detalles: [{ d: circulo(72, 120, 2.5) + circulo(110, 60, 2.5) + circulo(60, 160, 2.2), fill: '#14532d', color: 'none', w: 0 }],
    },
  },
};

const L = crearLamina({
  items,
  nombreUbicar: 'Ubicar partes',
  niveles: { facil: ['membrana', 'nucleo', 'citoplasma'], medio: ['membrana', 'nucleo', 'citoplasma', 'mitocondrias', 'golgi'] },
  nombresNivel: { facil: 'Fácil (3 partes)', medio: 'Medio (5 partes)', dificil: 'Difícil (las 7 partes)' },
  textos: {
    ubicar: (n, p) => `¿Dónde ${p ? 'están' : 'está'} ${n}?`,
    dato: (n, p) => `¿Para qué ${p ? 'sirven' : 'sirve'} ${n}?`,
    datoModo: '¿Para qué sirve cada parte?',
    pistaDato: () => 'Piensa en lo que necesita una célula para vivir: energía, protección, órdenes…',
    explicacion: (it) => `${it.nombre}: ${it.dato.charAt(0).toLowerCase()}${it.dato.slice(1)}.`,
  },
});

export const CELULA = { ...L, dibujo, prefijo: 'ce', etiqueta: 'Dibujo de una célula animal con sus partes', titulo: 'La célula', instruccion: 'Ubica las partes de la célula y descubre para qué sirve cada una.', color: '#7c3aed' };
export const problemasCelula = L.problemas;
