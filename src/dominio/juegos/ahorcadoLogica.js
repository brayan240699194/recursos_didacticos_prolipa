// Lógica pura de «Adivina la palabra» (ahorcado en versión amable: cada error revienta un globo).
// Se adivina una palabra letra por letra; con MAX_ERRORES errores se pierde la ronda.
// Las tildes no cuentan: «a» descubre «á». El docente puede escribir sus palabras, con una pista opcional: «gato: animal que maúlla».

import { opcionDe, problemasRondas, rondasDe } from './rondasComun.js';
import { mezclar } from '../comun/utilidades.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MAX_ERRORES = 6;
export const MAX_LETRAS = 14;
export const ALFABETO = [...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'];
export const NIVELES = { facil: 'Fácil (palabras cortas)', medio: 'Medio', dificil: 'Difícil (palabras largas)' };

export const BANCO = {
  facil: [['gato', 'Un animal que maúlla'], ['sol', 'Brilla en el cielo de día'], ['luna', 'Sale de noche'], ['casa', 'Donde vivimos'], ['pato', 'Un ave que nada'], ['mesa', 'Comemos sobre ella'], ['rosa', 'Una flor'], ['libro', 'Tiene páginas para leer'], ['perro', 'Un animal que ladra'], ['agua', 'Sirve para beber'], ['pan', 'Se come en el desayuno'], ['nube', 'Flota en el cielo']],
  medio: [['escuela', 'Donde aprendemos'], ['ventana', 'Por ella entra la luz'], ['guitarra', 'Instrumento de cuerdas'], ['mariposa', 'Insecto con alas de colores'], ['naranja', 'Una fruta cítrica'], ['amarillo', 'Un color'], ['tortuga', 'Animal lento con caparazón'], ['cuaderno', 'Sirve para escribir'], ['bicicleta', 'Tiene dos ruedas y pedales'], ['jirafa', 'Animal de cuello muy largo'], ['plátano', 'Fruta amarilla, muy común en Ecuador'], ['cóndor', 'Ave grande de los Andes']],
  dificil: [['elefante', 'El animal terrestre más grande'], ['computadora', 'Sirve para trabajar y jugar'], ['chimborazo', 'El volcán más alto del Ecuador'], ['murciélago', 'Mamífero que vuela de noche'], ['astronauta', 'Viaja al espacio'], ['hipopótamo', 'Animal grande que vive en los ríos'], ['biblioteca', 'Lugar lleno de libros'], ['geografía', 'Estudia la Tierra'], ['rinoceronte', 'Tiene un cuerno en la nariz'], ['refrigeradora', 'Mantiene fríos los alimentos'], ['galápagos', 'Islas famosas por sus tortugas gigantes']],
};

/** Una letra sin tilde y en mayúscula (la Ñ se conserva). */
export const normalizar = (c) => (c === 'ñ' || c === 'Ñ' ? 'Ñ' : c.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase());

/** «gato: animal que maúlla» → { palabra: 'gato', pista: 'animal que maúlla' }; null si no sirve. */
export function parsearPalabra(texto) {
  const [p, ...resto] = String(texto ?? '').split(':');
  const palabra = p.trim().toLowerCase();
  if (!/^[a-záéíóúüñ]{2,14}$/.test(palabra)) return null;
  return { palabra, pista: resto.join(':').trim() || `Tiene ${palabra.length} letras` };
}

export function palabrasDe(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const t of Array.isArray(actividad.palabras) ? actividad.palabras : []) {
    const p = parsearPalabra(t);
    if (p && !vistas.has(p.palabra)) { vistas.add(p.palabra); out.push(p); }
  }
  return out;
}

export function configDe(actividad = {}) {
  return { nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad), propias: palabrasDe(actividad) };
}

export function problemasAhorcado(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  for (const t of Array.isArray(actividad.palabras) ? actividad.palabras : []) {
    if (String(t ?? '').trim() && !parsearPalabra(t)) out.push(`«${String(t).trim()}» no se puede usar (una sola palabra, solo letras, de 2 a ${MAX_LETRAS}; la pista va después de dos puntos, como gato: animal que maúlla)`);
  }
  return out;
}

export function generarPartida(cfg, r = Math.random) {
  const lista = cfg.propias.length ? cfg.propias : BANCO[cfg.nivel].map(([palabra, pista]) => ({ palabra, pista }));
  const orden = mezclar(lista, r);
  return Array.from({ length: cfg.rondas }, (_, k) => ({ id: `${orden[k % orden.length].palabra}${k}`, tipo: 'palabra', ...orden[k % orden.length], pregunta: 'Adivina la palabra' }));
}

// ---------------------------------------------------------------- partida de una palabra

/** Letras (normalizadas) que ya se probaron: `usadas` es un arreglo. */
export const letrasDeLaPalabra = (palabra) => new Set([...palabra].map(normalizar));
export const erroresDe = (palabra, usadas) => usadas.filter((u) => !letrasDeLaPalabra(palabra).has(u)).length;
/** [{ letra, visible }] para dibujar los casilleros. */
export const casilleros = (palabra, usadas, todo = false) => [...palabra].map((c) => ({ letra: c.toUpperCase(), visible: todo || usadas.includes(normalizar(c)) }));
export const completa = (palabra, usadas) => [...palabra].every((c) => usadas.includes(normalizar(c)));
export const perdida = (palabra, usadas) => erroresDe(palabra, usadas) >= MAX_ERRORES;

/** Agrega una letra (si no estaba): devuelve las nuevas usadas y qué pasó. */
export function probarLetra(palabra, usadas, letra) {
  const l = normalizar(letra);
  if (!ALFABETO.includes(l) || usadas.includes(l)) return { usadas, estado: 'repetida' };
  const nuevas = [...usadas, l];
  return { usadas: nuevas, estado: completa(palabra, nuevas) ? 'gano' : perdida(palabra, nuevas) ? 'perdio' : letrasDeLaPalabra(palabra).has(l) ? 'acierto' : 'error' };
}

export const explicacionRonda = (ronda) => `La palabra era «${ronda.palabra}» (${ronda.pista.toLowerCase()}).`;
export const pistaRonda = () => '';
