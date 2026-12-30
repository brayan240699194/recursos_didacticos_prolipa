// Validadores de las actividades que generan sus ejercicios solas (los usan el panel y scripts/validate-curriculo.mjs).
// Cada uno recibe la actividad y devuelve una lista de problemas en lenguaje sencillo (vacía = OK).
// Estos tipos también tienen «plantilla jugable»: no necesitan preguntas escritas.

import { problemasAhorcado } from './ahorcadoLogica.js';
import { problemasPlataformas } from './plataformasLogica.js';
import { problemasEscalada } from './escaladaLogica.js';
import { problemasBaldosas } from './baldosasLogica.js';
import { problemasSino } from './sinoLogica.js';
import { problemasLaberinto } from './laberintoLogica.js';
import { problemasFrancotirador } from './francotiradorLogica.js';
import { problemasAgarra } from './agarraLogica.js';
// @nuevos-imports

export const PROBLEMAS_POR_TIPO = {
  ahorcado: problemasAhorcado,
  'salta-responde': problemasPlataformas,
  'camara-escalada': problemasEscalada,
  'camara-baldosas': problemasBaldosas,
  'camara-agarra': problemasAgarra,
  'camara-sino': problemasSino,
  // «laberinto» unió «Laberinto de voz» y «Laberinto de portales»: los ids antiguos son alias del mismo validador
  laberinto: problemasLaberinto,
  'voz-laberinto': problemasLaberinto,
  francotirador: problemasFrancotirador,
  'camara-portales': problemasLaberinto,
  // @nuevos-validadores
};
