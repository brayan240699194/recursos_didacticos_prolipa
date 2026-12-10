// Lámina «Sistema solar»: el Sol y los ocho planetas (no está a escala).
import { crearLamina } from '../laminaLogica.js';
import { circulo, elipse } from './trazos.js';

const items = [
  { id: 'sol', nombre: 'El Sol', dato: 'Es una estrella: da luz y calor a todos los planetas', grupo: 'estrella' },
  { id: 'mercurio', nombre: 'Mercurio', dato: 'Es el planeta más cercano al Sol', grupo: 'rocoso' },
  { id: 'venus', nombre: 'Venus', dato: 'Es el planeta más caliente', grupo: 'rocoso' },
  { id: 'tierra', nombre: 'La Tierra', dato: 'Es el único planeta donde sabemos que hay vida', grupo: 'rocoso' },
  { id: 'marte', nombre: 'Marte', dato: 'Se le llama «el planeta rojo»', grupo: 'rocoso' },
  { id: 'jupiter', nombre: 'Júpiter', dato: 'Es el planeta más grande', grupo: 'gaseoso' },
  { id: 'saturno', nombre: 'Saturno', dato: 'Tiene anillos muy visibles', grupo: 'gaseoso' },
  { id: 'urano', nombre: 'Urano', dato: 'Gira «acostado» sobre su costado', grupo: 'helado' },
  { id: 'neptuno', nombre: 'Neptuno', dato: 'Es el planeta más lejano al Sol', grupo: 'helado' },
];

const Y = 130;
const planeta = (id, cx, r, colores, detalles = []) => ({
  cx, cy: Y, ey: Y + r + 14, colores,
  principal: { d: circulo(cx, Y, r) },
  zona: circulo(cx, Y, Math.max(r + 8, 17)),
  detalles,
});
const estrellas = Array.from({ length: 46 }, (_, i) => {
  const x = Math.round(((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 590) + 5;
  const y = Math.round(((Math.sin(i * 78.233) * 12345.678) % 1 + 1) % 1 * 250) + 5;
  return `M${x} ${y}h.1`;
}).join('');

const dibujo = {
  ancho: 600, alto: 260, max: '36rem', fuente: 16,
  fondo: [
    { d: 'M0 0H600V260H0Z', fill: '#0b1026' },
    { d: estrellas, stroke: '#e2e8f0', w: 2, },
  ],
  estructuras: [{ d: 'M0 130H600', color: '#475569', w: 1, dash: '3 7' }],
  partes: {
    sol: {
      cx: 40, cy: Y, ey: Y + 40, colores: ['#fef08a', '#f97316'],
      principal: { d: circulo(8, Y, 76) },
      detalles: [{ d: circulo(8, Y, 76), color: 'rgba(253,224,71,.35)', w: 8 }],
    },
    mercurio: planeta('mercurio', 118, 7, ['#d1d5db', '#6b7280']),
    venus: planeta('venus', 158, 12, ['#fde68a', '#d97706']),
    tierra: planeta('tierra', 208, 13, ['#93c5fd', '#1d4ed8'], [
      { d: 'M201 124C205 119 210 121 211 126C208 131 203 131 201 124Z', fill: '#22c55e', color: 'none', w: 0 },
      { d: 'M210 135C213 133 217 136 215 140C212 141 209 139 210 135Z', fill: '#22c55e', color: 'none', w: 0 },
    ]),
    marte: planeta('marte', 254, 9, ['#fdba74', '#c2410c']),
    jupiter: planeta('jupiter', 332, 32, ['#fed7aa', '#b45309'], [
      { d: 'M306 116H358M303 130H361M308 144H356', color: 'rgba(120,53,15,.55)', w: 4 },
      { d: 'M338 138a6 4 0 1 0 12 0a6 4 0 1 0 -12 0Z', fill: '#b91c1c', color: 'none', w: 0 },
    ]),
    saturno: {
      ...planeta('saturno', 434, 24, ['#fef3c7', '#ca8a04']),
      zona: elipse(434, Y, 54, 24),
      detalles: [{ d: elipse(434, Y, 50, 12), color: '#fcd34d', w: 3 }, { d: elipse(434, Y, 41, 9), color: 'rgba(252,211,77,.55)', w: 2 }],
    },
    urano: planeta('urano', 514, 17, ['#a5f3fc', '#0e7490'], [{ d: elipse(514, Y, 3, 26), color: 'rgba(207,250,254,.8)', w: 2 }]),
    neptuno: planeta('neptuno', 570, 16, ['#93c5fd', '#1e3a8a']),
  },
};

const L = crearLamina({
  items,
  nombreUbicar: 'Ubicar astros',
  grupos: { estrella: 'Estrella', rocoso: 'Planeta rocoso', gaseoso: 'Gigante gaseoso', helado: 'Gigante helado' },
  niveles: { facil: ['sol', 'tierra', 'marte', 'jupiter', 'saturno'], medio: ['sol', 'mercurio', 'venus', 'tierra', 'marte', 'jupiter', 'saturno'] },
  nombresNivel: { facil: 'Fácil (5 astros)', medio: 'Medio (7 astros)', dificil: 'Difícil (los 9 astros)' },
  textos: {
    ubicar: (n) => `¿Dónde está ${n}?`,
    dato: (n) => `¿Qué frase describe a ${n}?`,
    grupo: (n) => `¿Qué tipo de astro es ${n}?`,
    datoModo: '¿Qué sabes de cada uno?',
    grupoModo: '¿Qué tipo de astro es?',
    pistaGrupo: 'Los cuatro primeros planetas son rocosos; los dos siguientes, gigantes de gas; los dos últimos, gigantes de hielo.',
    explicacion: (it, g) => `${it.nombre}: ${it.dato.charAt(0).toLowerCase()}${it.dato.slice(1)}. Tipo de astro: ${g[it.grupo].toLowerCase()}.`,
  },
});

export const SOLAR = { ...L, dibujo, prefijo: 'so', etiqueta: 'El Sol y los ocho planetas del sistema solar, en orden desde el Sol', titulo: 'Sistema solar', instruccion: 'Ubica el Sol y los planetas, y descubre qué hace especial a cada uno.', color: '#c2410c' };
export const problemasSolar = L.problemas;
