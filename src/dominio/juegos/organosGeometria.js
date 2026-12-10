// Lámina del cuerpo humano (vista de frente, cabeza y tronco) en un lienzo de 300 × 380.
// Dibujada a mano. Cada órgano tiene su contorno `principal` (lo que se toca y se resalta), dos colores para su degradado
// y `detalles` que lo hacen reconocible (surcos del cerebro, bronquios, vasos del corazón, vesícula, asas del intestino…).
// `ESTRUCTURAS` son partes que no se preguntan (costillas, tráquea, diafragma, uréteres…) y dan contexto.
export const ANCHO_CUERPO = 300;
export const ALTO_CUERPO = 380;

export const SILUETA = {
  cabeza: 'M150 8C170 8 182 26 182 46C182 70 168 86 150 86C132 86 118 70 118 46C118 26 130 8 150 8Z',
  cuerpo: 'M136 80H164V98C182 100 204 104 218 112C234 120 242 140 244 170L250 260C252 280 254 300 254 330L252 380H98L96 380H48L46 330C46 300 48 280 50 260L56 170C58 140 66 120 82 112C96 104 118 100 136 98Z',
};

export const ESTRUCTURAS = [
  // clavículas y esternón
  { d: 'M150 112C130 107 108 108 90 117M150 112C170 107 192 108 210 117M150 112V196', color: '#d3a982', w: 2.4 },
  // costillas
  { d: 'M150 128C126 126 108 134 98 156M150 146C126 144 106 152 97 176M150 164C128 162 108 170 98 194M150 182C132 180 114 186 106 204', color: '#d3a982', w: 2 },
  { d: 'M150 128C174 126 192 134 202 156M150 146C174 144 194 152 203 176M150 164C172 162 192 170 202 194M150 182C168 180 186 186 194 204', color: '#d3a982', w: 2 },
  // tráquea
  { d: 'M150 90V132', color: '#b8c4d4', w: 8 },
  // diafragma
  { d: 'M100 214C126 200 174 200 200 214', color: '#a8553a', w: 3 },
  // esófago (debajo del diafragma, hacia el estómago)
  { d: 'M152 204V216C152 221 158 222 166 222', color: '#e2a0a0', w: 5 },
  // uréteres (de los riñones a la vejiga)
  { d: 'M117 282C124 302 140 312 146 318M183 282C176 302 160 312 154 318', color: '#d4a017', w: 2.2 },
];

export const ORGANOS_DIBUJO = {
  cerebro: {
    cx: 150, cy: 42, colores: ['#f8d7e6', '#d98ab0'],
    principal: { d: 'M150 16C130 14 120 30 123 46C125 58 134 66 146 66H156C166 66 175 58 177 46C180 30 170 14 150 16Z' },
    detalles: [
      { d: 'M150 18V44', color: '#a8527a', w: 1.8 },
      { d: 'M129 38C135 28 143 29 147 37M153 37C157 29 165 28 171 36', color: '#a8527a', w: 1.8 },
      { d: 'M127 50C135 42 141 44 146 51M154 51C159 43 166 42 173 49', color: '#a8527a', w: 1.8 },
      { d: 'M135 61C141 55 148 57 150 62M150 62C153 57 160 55 166 60', color: '#a8527a', w: 1.8 },
      { d: 'M150 66V84', color: '#e9a9c6', w: 6 },
    ],
  },
  pulmones: {
    cx: 150, cy: 150, colores: ['#fecdd3', '#f0728f'],
    principal: { d: 'M144 122C128 116 108 126 102 152C98 176 100 200 106 208C118 214 138 208 144 196C146 170 146 140 144 122ZM156 122C172 116 192 126 198 152C202 176 200 198 194 206C182 212 168 210 160 202C170 194 172 186 166 176C158 166 156 150 156 122Z' },
    detalles: [
      { d: 'M150 130L142 140L128 148L118 162M142 140L138 158M128 148L124 136M150 130L158 140L172 148L182 162M158 140L162 156M172 148L176 136', color: 'rgba(255,255,255,.85)', w: 2.2 },
    ],
  },
  corazon: {
    cx: 150, cy: 184, colores: ['#fca5a5', '#b91c1c'],
    principal: { d: 'M148 206C132 192 126 176 132 164C138 154 148 156 150 164C152 154 164 150 170 160C176 172 168 190 148 206Z' },
    detalles: [
      { d: 'M146 160C146 146 160 140 168 152', color: '#dc2626', w: 7 },
      { d: 'M138 160C136 150 138 138 142 128', color: '#3b82f6', w: 5 },
      { d: 'M140 172C148 182 156 180 162 170', color: '#7f1d1d', w: 1.6 },
    ],
  },
  higado: {
    cx: 128, cy: 228, colores: ['#c2410c', '#7c2d12'],
    principal: { d: 'M100 218C120 210 160 212 168 220C166 238 140 248 118 244C106 240 98 230 100 218Z' },
    detalles: [
      { d: 'M134 215C132 226 134 236 138 242', color: '#fdba74', w: 1.4 },
      { d: 'M139 242C135 247 140 253 145 248C147 244 143 240 139 242Z', color: '#365314', w: 1.2, fill: '#84cc16' },
    ],
  },
  estomago: {
    cx: 182, cy: 238, colores: ['#fdba9a', '#e8643c'],
    principal: { d: 'M164 218C184 212 202 222 200 242C198 260 178 264 168 254C164 248 172 242 176 238C178 232 170 230 164 228Z' },
    detalles: [
      { d: 'M172 222C186 220 194 230 192 244M178 238C186 240 190 248 186 256', color: '#fff1e6', w: 1.6 },
    ],
  },
  rinones: {
    cx: 150, cy: 268, colores: ['#e2866a', '#9a3412'],
    principal: { d: 'M110 250C98 252 96 270 104 282C110 288 118 284 116 276C112 270 112 262 118 258C120 252 116 248 110 250ZM190 250C202 252 204 270 196 282C190 288 182 284 184 276C188 270 188 262 182 258C180 252 184 248 190 250Z' },
    detalles: [
      { d: 'M116 262C120 266 120 272 117 278M184 262C180 266 180 272 183 278', color: '#fde0d2', w: 1.4 },
    ],
  },
  intestinogrueso: {
    cx: 150, cy: 256, colores: ['#fcd34d', '#d97706'],
    principal: { d: 'M126 304V262Q126 254 134 254H166Q174 254 174 262V296Q174 306 164 306Q156 306 154 298', tubo: 11 },
    detalles: [],
  },
  intestinodelgado: {
    cx: 150, cy: 283, colores: ['#fcc6b4', '#e8836b'],
    principal: { d: 'M134 268Q134 265 137 265H163Q166 265 166 268V300Q166 303 163 303H137Q134 303 134 300Z' },
    detalles: [
      { d: 'M137 271H163M163 271C169 275 169 279 163 281H137C131 283 131 287 137 289H163C169 291 169 295 163 297H139', color: '#b4533c', w: 3.2 },
    ],
  },
  vejiga: {
    cx: 150, cy: 328, colores: ['#fde68a', '#d99a0b'],
    principal: { d: 'M142 316H158C162 328 156 340 150 340C144 340 138 328 142 316Z' },
    detalles: [],
  },
};
