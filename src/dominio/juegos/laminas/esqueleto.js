// Lámina «El esqueleto»: diez huesos principales.
import { crearLamina } from '../laminaLogica.js';
import { circulo } from './trazos.js';

const items = [
  { id: 'craneo', nombre: 'El cráneo', dato: 'Protege el cerebro', grupo: 'cabeza' },
  { id: 'columna', nombre: 'La columna vertebral', dato: 'Sostiene el cuerpo y protege la médula espinal', grupo: 'tronco' },
  { id: 'costillas', nombre: 'Las costillas', plural: true, dato: 'Protegen el corazón y los pulmones', grupo: 'tronco' },
  { id: 'esternon', nombre: 'El esternón', dato: 'Une las costillas por delante', grupo: 'tronco' },
  { id: 'pelvis', nombre: 'La pelvis', dato: 'Sostiene los órganos del abdomen y une el tronco con las piernas', grupo: 'tronco' },
  { id: 'humero', nombre: 'El húmero', dato: 'Es el hueso del brazo, entre el hombro y el codo', grupo: 'brazos' },
  { id: 'antebrazo', nombre: 'El radio y el cúbito', plural: true, dato: 'Forman el antebrazo, entre el codo y la muñeca', grupo: 'brazos' },
  { id: 'femur', nombre: 'El fémur', dato: 'Es el hueso más largo y fuerte del cuerpo', grupo: 'piernas' },
  { id: 'rotula', nombre: 'La rótula', dato: 'Protege la articulación de la rodilla', grupo: 'piernas' },
  { id: 'tibia', nombre: 'La tibia', dato: 'Es el hueso grueso de la pierna, entre la rodilla y el tobillo', grupo: 'piernas' },
];

const MARFIL = ['#fffbeb', '#d6c7a3'];
const BORDE = '#8a7a55';
// vértebras: pequeños bloques redondeados apilados
const vertebras = Array.from({ length: 13 }, (_, i) => {
  const y = 92 + i * 10.6;
  return `M139 ${y + 2}Q139 ${y} 141 ${y}H159Q161 ${y} 161 ${y + 2}V${y + 7}Q161 ${y + 9} 159 ${y + 9}H141Q139 ${y + 9} 139 ${y + 7}Z`;
}).join('');
const costilla = (y) => `M142 ${y}C118 ${y - 6} 100 ${y + 8} 102 ${y + 24}C104 ${y + 34} 122 ${y + 38} 146 ${y + 36}M158 ${y}C182 ${y - 6} 200 ${y + 8} 198 ${y + 24}C196 ${y + 34} 178 ${y + 38} 154 ${y + 36}`;
const costillas = [112, 124, 136, 148, 160].map(costilla).join('');
const dobles = (d1, d2) => `${d1}${d2}`;

const dibujo = {
  ancho: 300, alto: 520, max: '17rem', fuente: 13,
  fondo: [], estructuras: [],
  partes: {
    craneo: {
      cx: 150, cy: 40, ey: 28, colores: MARFIL, borde: BORDE,
      principal: { d: 'M150 10C176 10 190 28 188 50C187 62 180 70 172 74V86H128V74C120 70 113 62 112 50C110 28 124 10 150 10Z' },
      detalles: [
        { d: circulo(136, 46, 7), fill: '#3b2f1e', color: 'none', w: 0 },
        { d: circulo(164, 46, 7), fill: '#3b2f1e', color: 'none', w: 0 },
        { d: 'M150 56L145 67H155Z', fill: '#3b2f1e', color: 'none', w: 0 },
        { d: 'M134 80H166M142 76V86M150 76V86M158 76V86', color: BORDE, w: 1.6 },
      ],
    },
    columna: {
      cx: 150, cy: 160, ey: 220, colores: MARFIL, borde: BORDE,
      principal: { d: vertebras },
      zona: 'M134 90H166V232H134Z',
      detalles: [],
    },
    costillas: {
      cx: 150, cy: 150, ey: 196, colores: MARFIL, borde: BORDE,
      principal: { d: costillas, tubo: 5 },
      zona: 'M98 108H202V200H98Z',
      detalles: [],
    },
    esternon: {
      cx: 150, cy: 140, ey: 184, colores: MARFIL, borde: BORDE,
      principal: { d: 'M144 108H156V176L150 190L144 176Z' },
      zona: 'M138 106H162V192H138Z',
      detalles: [],
    },
    pelvis: {
      cx: 150, cy: 262, ey: 252, colores: MARFIL, borde: BORDE,
      principal: { d: 'M104 226C100 252 112 282 132 292C142 296 146 292 150 286C154 292 158 296 168 292C188 282 200 252 196 226C180 232 164 236 150 236C136 236 120 232 104 226Z' },
      detalles: [
        { d: 'M124 262a8 11 0 1 0 0.1 0Z', color: BORDE, w: 1.6, fill: '#3b2f1e' },
        { d: 'M176 262a8 11 0 1 0 0.1 0Z', color: BORDE, w: 1.6, fill: '#3b2f1e' },
      ],
    },
    humero: {
      cx: 90, cy: 160, ey: 160, colores: MARFIL, borde: BORDE,
      principal: { d: 'M98 114L80 196M202 114L220 196', tubo: 11 },
      zona: { d: 'M98 114L80 196M202 114L220 196', w: 26 },
      detalles: [{ d: 'M98 114C118 106 134 106 146 110M202 114C182 106 166 106 154 110', color: '#d6c7a3', w: 5 }],
    },
    antebrazo: {
      cx: 70, cy: 250, ey: 250, colores: MARFIL, borde: BORDE,
      principal: { d: dobles('M76 206L56 290M83 206L65 292', 'M224 206L244 290M217 206L235 292'), tubo: 6 },
      zona: { d: 'M76 206L58 292M224 206L242 292', w: 26 },
      detalles: [],
    },
    femur: {
      cx: 116, cy: 350, ey: 350, colores: MARFIL, borde: BORDE,
      principal: { d: 'M120 294L112 398M180 294L188 398', tubo: 14 },
      zona: { d: 'M120 294L112 398M180 294L188 398', w: 30 },
      detalles: [{ d: circulo(124, 294, 9) + circulo(176, 294, 9), fill: '#fffbeb', color: BORDE, w: 1.4 }],
    },
    rotula: {
      cx: 111, cy: 408, ey: 408, colores: MARFIL, borde: BORDE,
      principal: { d: circulo(111, 408, 9) + circulo(189, 408, 9) },
      zona: circulo(111, 408, 18) + circulo(189, 408, 18),
      detalles: [],
    },
    tibia: {
      cx: 108, cy: 460, ey: 460, colores: MARFIL, borde: BORDE,
      principal: { d: 'M111 420L106 504M189 420L194 504', tubo: 10 },
      zona: { d: 'M111 420L106 504M189 420L194 504', w: 26 },
      detalles: [{ d: 'M120 420L116 498M180 420L184 498', color: BORDE, w: 3 }],
    },
  },
};

const L = crearLamina({
  items,
  nombreUbicar: 'Ubicar huesos',
  grupos: { cabeza: 'Cabeza', tronco: 'Tronco', brazos: 'Brazos', piernas: 'Piernas' },
  niveles: { facil: ['craneo', 'columna', 'costillas', 'humero', 'femur'], medio: ['craneo', 'columna', 'costillas', 'humero', 'femur', 'pelvis', 'tibia'] },
  nombresNivel: { facil: 'Fácil (5 huesos)', medio: 'Medio (7 huesos)', dificil: 'Difícil (los 10 huesos)' },
  textos: {
    ubicar: (n, p) => `¿Dónde ${p ? 'están' : 'está'} ${n}?`,
    dato: (n) => `¿Qué frase describe a ${n}?`,
    grupo: (n, p) => `¿En qué parte del cuerpo ${p ? 'están' : 'está'} ${n}?`,
    datoModo: '¿Para qué sirve cada hueso?',
    grupoModo: '¿En qué parte del cuerpo está?',
    pistaGrupo: 'Piensa si está en la cabeza, en el tronco o en las extremidades.',
    explicacion: (it, g) => `${it.nombre}: ${it.dato.charAt(0).toLowerCase()}${it.dato.slice(1)}. ${it.plural ? 'Están' : 'Está'} en ${g[it.grupo] === 'Cabeza' ? 'la cabeza' : g[it.grupo] === 'Tronco' ? 'el tronco' : g[it.grupo] === 'Brazos' ? 'los brazos' : 'las piernas'}.`,
  },
});

export const ESQUELETO = { ...L, dibujo, prefijo: 'es', etiqueta: 'Dibujo de un esqueleto humano con sus huesos principales', titulo: 'El esqueleto', instruccion: 'Ubica los huesos del cuerpo y descubre para qué sirve cada uno.', color: '#78716c' };
export const problemasEsqueleto = L.problemas;
