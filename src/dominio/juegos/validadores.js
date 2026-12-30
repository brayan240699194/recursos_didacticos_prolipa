// Validadores de las actividades que generan sus ejercicios solas (los usan el panel y scripts/validate-curriculo.mjs).
// Cada uno recibe la actividad y devuelve una lista de problemas en lenguaje sencillo (vacía = OK).
// Estos tipos también tienen «plantilla jugable»: no necesitan preguntas escritas.

import { problemasAhorcado } from './ahorcadoLogica.js';
import { problemasCabeza } from './cabezaLogica.js';
import { problemasPlataformas } from './plataformasLogica.js';
import { problemasEscalada } from './escaladaLogica.js';
import { problemasBaldosas } from './baldosasLogica.js';
import { problemasSino } from './sinoLogica.js';
import { problemasVozLaberinto } from './vozLaberintoLogica.js';
import { problemasFrancotirador } from './francotiradorLogica.js';
import { problemasPortales } from './portalesLogica.js';
import { problemasAgarra } from './agarraLogica.js';
// @nuevos-imports

export const PROBLEMAS_POR_TIPO = {
  ahorcado: problemasAhorcado,
  'camara-cabeza': problemasCabeza,
  'salta-responde': problemasPlataformas,
  'camara-escalada': problemasEscalada,
  'camara-baldosas': problemasBaldosas,
  'camara-agarra': problemasAgarra,
  'camara-sino': problemasSino,
  'voz-laberinto': problemasVozLaberinto,
  francotirador: problemasFrancotirador,
  'camara-portales': problemasPortales,
  // @nuevos-validadores
};
