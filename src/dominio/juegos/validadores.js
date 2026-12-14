// Validadores de las actividades que generan sus ejercicios solas (los usan el panel y scripts/validate-curriculo.mjs).
// Cada uno recibe la actividad y devuelve una lista de problemas en lenguaje sencillo (vacía = OK).
// Estos tipos también tienen «plantilla jugable»: no necesitan preguntas escritas.

import { problemasFracciones } from './fraccionesLogica.js';
import { problemasReloj } from './relojLogica.js';
import { problemasDinero } from './dineroLogica.js';
import { problemasMedidas } from './medidasLogica.js';
import { problemasGeometria } from './geometriaLogica.js';
import { problemasRecta } from './rectaLogica.js';
import { problemasArreglos } from './arreglosLogica.js';
import { problemasGraficos } from './graficosLogica.js';
import { problemasSilabas } from './silabasLogica.js';
import { problemasAhorcado } from './ahorcadoLogica.js';
import { problemasOraciones } from './oracionesLogica.js';
import { problemasMapa } from './mapaLogica.js';
import { problemasTiempo } from './tiempoLogica.js';
import { problemasPartes } from './partesLogica.js';
import { problemasClasificar } from './clasificarLogica.js';
import { problemasCalendario } from './calendarioLogica.js';
import { problemasEmociones } from './emocionesLogica.js';
import { problemasIngles } from './inglesLogica.js';
import { problemasSudoku } from './sudokuLogica.js';
import { problemasSecuenciaPinza } from './secuenciaPinzaLogica.js';
import { problemasMapaAmerica } from './mapaAmericaLogica.js';
import { problemasPlanta } from './laminas/planta.js';
import { problemasSolar } from './laminas/solar.js';
import { problemasCelula } from './laminas/celula.js';
import { problemasCabeza } from './cabezaLogica.js';
import { problemasPlataformas } from './plataformasLogica.js';
import { problemasEscalada } from './escaladaLogica.js';
import { problemasBaldosas } from './baldosasLogica.js';
import { problemasSino } from './sinoLogica.js';
import { problemasBoca } from './bocaLogica.js';
import { problemasMirada } from './miradaLogica.js';
import { problemasPalmas } from './palmasLogica.js';
import { problemasDibujo } from './dibujoLogica.js';
import { problemasVozLaberinto } from './vozLaberintoLogica.js';
import { problemasFrancotirador } from './francotiradorLogica.js';
import { problemasPortales } from './portalesLogica.js';
// @nuevos-imports

export const PROBLEMAS_POR_TIPO = {
  fracciones: problemasFracciones,
  reloj: problemasReloj,
  dinero: problemasDinero,
  medidas: problemasMedidas,
  geometria: problemasGeometria,
  recta: problemasRecta,
  arreglos: problemasArreglos,
  graficos: problemasGraficos,
  silabas: problemasSilabas,
  ahorcado: problemasAhorcado,
  oraciones: problemasOraciones,
  mapa: problemasMapa,
  'mapa-america': problemasMapaAmerica,
  tiempo: problemasTiempo,
  partes: problemasPartes,
  clasificar: problemasClasificar,
  calendario: problemasCalendario,
  emociones: problemasEmociones,
  ingles: problemasIngles,
  sudoku: problemasSudoku,
  "camara-secuencia": problemasSecuenciaPinza,
  'planta-partes': problemasPlanta,
  'sistema-solar': problemasSolar,
  'celula-partes': problemasCelula,
  'camara-cabeza': problemasCabeza,
  'salta-responde': problemasPlataformas,
  'camara-escalada': problemasEscalada,
  'camara-baldosas': problemasBaldosas,
  'camara-sino': problemasSino,
  'camara-boca': problemasBoca,
  'camara-mirada': problemasMirada,
  'ritmo-palmas': problemasPalmas,
  'dibuja-figura': problemasDibujo,
  'voz-laberinto': problemasVozLaberinto,
  francotirador: problemasFrancotirador,
  'camara-portales': problemasPortales,
  // @nuevos-validadores
};
