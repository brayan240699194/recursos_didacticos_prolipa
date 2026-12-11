import { lazy, Suspense, useRef } from 'react';
import Cargando from '../../ui/componentes/Cargando.jsx';
import { useEscenarioLibre } from '../../ui/hooks/useEscenarioLibre.js';
import AjusteAPantalla from '../../ui/componentes/AjusteAPantalla.jsx';

// Registro de tipos de actividad → componente. Para agregar un tipo nuevo:
//  1) crea el componente con props { actividad, onComplete({ aciertos, total, detalle }) }
//  2) regístralo aquí   3) agrégalo al validador scripts/validate-curriculo.mjs
// Cada uno se carga bajo demanda (code-splitting) para no penalizar equipos lentos.
const TIPOS = {
  'lectura-karaoke': lazy(() => import('../reading/KaraokeReader.jsx')),
  pronunciacion: lazy(() => import('../reading/SpeechPractice.jsx')),
  escucha: lazy(() => import('../reading/ListeningQuiz.jsx')),
  'opcion-multiple': lazy(() => import('./activities/MultipleChoice.jsx')),
  clasificar: lazy(() => import('./activities/Classify.jsx')),
  'ordenar-palabras': lazy(() => import('./activities/WordOrder.jsx')),
  robot: lazy(() => import('../robotics/LogicGame.jsx')),
  simulador: lazy(() => import('../science/Simulator.jsx')),
  senas: lazy(() => import('../signs/SignLanguage.jsx')),
  patron: lazy(() => import('./activities/Pattern.jsx')),
  memoria: lazy(() => import('./activities/Memory.jsx')),
  respiracion: lazy(() => import('../topics/Breathing.jsx')),
  dictado: lazy(() => import('../spelling/Dictation.jsx')),
  'completar-letra': lazy(() => import('../spelling/FillLetter.jsx')),
  'detective-ortografia': lazy(() => import('../spelling/DetectiveOrtografia.jsx')),
  // Minijuegos dinámicos
  globos: lazy(() => import('../games/BalloonPop.jsx')),
  atrapar: lazy(() => import('../games/WordRain.jsx')),
  'sopa-letras': lazy(() => import('../games/WordSearch.jsx')),
  unir: lazy(() => import('../games/ConnectPairs.jsx')),
  // Visión artificial: juegos con cámara (manos) con alternativa táctil
  'camara-dedos': lazy(() => import('../camara/CuentaDedos.jsx')),
  'camara-globos': lazy(() => import('../camara/GlobosCamara.jsx')),
  'camara-clasificar': lazy(() => import('../camara/ClasificarPinza.jsx')),
  // Juegos para Básica Superior y Bachillerato
  carrera: lazy(() => import('../games/Race.jsx')),
  desliza: lazy(() => import('../games/Swipe.jsx')),
  ordenar: lazy(() => import('../games/Sequence.jsx')),
  'calculo-rapido': lazy(() => import('../games/MentalMath.jsx')),
  // Juego sensorial: giroscopio + acelerómetro, con teclado/arrastre como alternativa
  'laberinto-sensor': lazy(() => import('../games/SensorMaze.jsx')),
  // Juegos sensoriales y de destreza (micrófono, dial, giroscopio, resortera, pesca, arrastre)
  sopla: lazy(() => import('../games/SoplaAvanza.jsx')),
  sintonizador: lazy(() => import('../games/Sintonizador.jsx')),
  'esquiva-atrapa': lazy(() => import('../games/EsquivaAtrapa.jsx')),
  catapulta: lazy(() => import('../games/Catapulta.jsx')),
  pesca: lazy(() => import('../games/Pesca.jsx')),
  alimenta: lazy(() => import('../games/AlimentaMonstruo.jsx')),
  'carrera-carriles': lazy(() => import('../games/CarreraCarriles.jsx')),
  'zona-segura': lazy(() => import('../games/ZonaSegura.jsx')),
  kart: lazy(() => import('../games/KartRespuestas.jsx')),
  'dj-mezclas': lazy(() => import('../games/DjMezclas.jsx')),
  'oferta-relampago': lazy(() => import('../games/OfertaRelampago.jsx')),
  'stream-chat': lazy(() => import('../games/StreamChat.jsx')),
  'caja-fuerte': lazy(() => import('../games/CajaFuerte.jsx')),
  ritmo: lazy(() => import('../games/RitmoBeat.jsx')),
  'chat-misterio': lazy(() => import('../games/ChatMisterio.jsx')),
  'trazar-letras': lazy(() => import('../games/TrazarLetras.jsx')),
  fracciones: lazy(() => import('../games/Fracciones.jsx')),
  reloj: lazy(() => import('../games/ElReloj.jsx')),
  'dinero': lazy(() => import('../games/DineroVueltos.jsx')),
  'medidas': lazy(() => import('../games/BalanzaMedidas.jsx')),
  'geometria': lazy(() => import('../games/FigurasSimetria.jsx')),
  'recta': lazy(() => import('../games/RectaNumerica.jsx')),
  'arreglos': lazy(() => import('../games/ArreglosMultiplicacion.jsx')),
  'graficos': lazy(() => import('../games/GraficosBarras.jsx')),
  'silabas': lazy(() => import('../games/SilabasPalmas.jsx')),
  'ahorcado': lazy(() => import('../games/AdivinaPalabra.jsx')),
  'oraciones': lazy(() => import('../games/ArmarOraciones.jsx')),
  'sinonimos': lazy(() => import('../games/SinonimosAntonimos.jsx')),
  'alfabeto': lazy(() => import('../games/LetraDibujo.jsx')),
  'ciclos': lazy(() => import('../games/CiclosProcesos.jsx')),
  'mapa': lazy(() => import('../games/MapaEcuador.jsx')),
  'mapa-america': lazy(() => import('../games/MapaAmerica.jsx')),
  'cuerpo-organos': lazy(() => import('../games/CuerpoOrganos.jsx')),
  'tiempo': lazy(() => import('../games/LineaTiempo.jsx')),
  'partes': lazy(() => import('../games/PartesFunciones.jsx')),
  'clasificar': lazy(() => import('../games/Clasificacion.jsx')),
  'calendario': lazy(() => import('../games/Calendario.jsx')),
  'emociones': lazy(() => import('../games/Emociones.jsx')),
  'ingles': lazy(() => import('../games/InglesImagenes.jsx')),
  'sudoku': lazy(() => import('../games/SudokuMini.jsx')),
  'camara-secuencia': lazy(() => import('../games/../camara/OrdenarSecuenciaPinza.jsx')),
  'camara-escalada': lazy(() => import('../camara/EscaladaConocimiento.jsx')),
  'camara-baldosas': lazy(() => import('../camara/BaldosasGigantes.jsx')),
  'planta-partes': lazy(() => import('../games/PlantaPartes.jsx')),
  'sistema-solar': lazy(() => import('../games/SistemaSolar.jsx')),
  'esqueleto-huesos': lazy(() => import('../games/EsqueletoHuesos.jsx')),
  'celula-partes': lazy(() => import('../games/CelulaPartes.jsx')),
  'camara-cabeza': lazy(() => import('../camara/CabezaResponde.jsx')),
  'salta-responde': lazy(() => import('../games/SaltaResponde.jsx')),
  'camara-sino': lazy(() => import('../camara/SiNoCabeza.jsx')),
  'camara-boca': lazy(() => import('../camara/ComeRespuesta.jsx')),
  'camara-mirada': lazy(() => import('../camara/EligeMirada.jsx')),
  'ritmo-palmas': lazy(() => import('../games/CofrePalmas.jsx')),
  'dibuja-figura': lazy(() => import('../games/DibujaFigura.jsx')),
  'voz-laberinto': lazy(() => import('../games/VozLaberinto.jsx')),
  francotirador: lazy(() => import('../games/Francotirador.jsx')),
  'camara-portales': lazy(() => import('../camara/LaberintoPortales.jsx')),
  // @nuevos-tipos
};

export const NOMBRES_TIPO = {
  'lectura-karaoke': 'Lectura en voz alta',
  pronunciacion: 'Práctica oral',
  escucha: 'Comprensión auditiva',
  'opcion-multiple': 'Preguntas',
  clasificar: 'Clasificar',
  'ordenar-palabras': 'Ordenar palabras',
  robot: 'Programa al robot',
  simulador: 'Simulador',
  senas: 'Señas con cámara',
  patron: 'Patrones',
  memoria: 'Memoria',
  respiracion: 'Respiración guiada',
  dictado: 'Dictado',
  'completar-letra': 'Completa la letra',
  'detective-ortografia': 'Detective de ortografía',
  globos: 'Explota el globo',
  atrapar: 'Lluvia de palabras',
  'sopa-letras': 'Sopa de letras',
  unir: 'Conecta parejas',
  'camara-dedos': 'Cámara: cuenta con tus dedos',
  'camara-globos': 'Cámara: revienta los globos',
  'camara-clasificar': 'Cámara: clasifica con la pinza',
  carrera: 'Carrera de preguntas',
  desliza: '¿Verdadero o falso?',
  ordenar: 'Ordena la secuencia',
  'calculo-rapido': 'Cálculo relámpago',
  'laberinto-sensor': 'Fútbol del saber (inclina y agita)',
  sopla: 'Sopla y navega (micrófono)',
  sintonizador: 'Sintoniza la radio (dial)',
  'esquiva-atrapa': 'Atrapa en el espacio (inclina)',
  catapulta: 'Lanza y acierta (resortera)',
  pesca: 'Pesca submarina',
  alimenta: 'Alimenta al monstruo',
  'carrera-carriles': 'Carrera de obstáculos (carriles)',
  'zona-segura': 'Zona segura',
  kart: 'Kart de respuestas',
  'dj-mezclas': 'DJ de mezclas',
  'oferta-relampago': 'Oferta relámpago',
  'stream-chat': 'Moderador del directo',
  'caja-fuerte': 'Decodificador de caja fuerte',
  ritmo: 'Beat del saber',
  'chat-misterio': 'Chat de misterio',
  'trazar-letras': 'Trazar letras',
  fracciones: 'Fracciones',
  reloj: 'El reloj',
  'dinero': 'Dinero y vueltos',
  'medidas': 'Balanza y medidas',
  'geometria': 'Figuras y simetría',
  'recta': 'Recta numérica',
  'arreglos': 'Multiplicación con arreglos',
  'graficos': 'Gráficos de barras',
  'silabas': 'Separar en sílabas',
  'ahorcado': 'Adivina la palabra',
  'oraciones': 'Armar oraciones',
  'sinonimos': 'Sinónimos y antónimos',
  'alfabeto': 'Letra y dibujo',
  'ciclos': 'Ciclos y procesos',
  'mapa': 'Mapa del Ecuador',
  'mapa-america': 'Mapa de América',
  'cuerpo-organos': 'Cuerpo humano',
  'tiempo': 'Línea de tiempo',
  'partes': 'Partes y funciones',
  'clasificar': 'Clasificación',
  'calendario': 'Calendario',
  'emociones': 'Emociones',
  'ingles': 'Inglés con imágenes',
  'sudoku': 'Sudoku mini',
  'camara-secuencia': 'Cámara: ordena la secuencia con la pinza',
  'camara-escalada': 'Cámara: escalada del conocimiento',
  'camara-baldosas': 'Cámara: dispara la respuesta',
  'planta-partes': 'La planta',
  'sistema-solar': 'Sistema solar',
  'esqueleto-huesos': 'El esqueleto',
  'celula-partes': 'La célula',
  'camara-cabeza': 'Cámara: apunta con la nariz',
  'salta-responde': 'Salta y responde',
  'camara-sino': 'Cámara: sí o no con la cabeza',
  'camara-boca': 'Cámara: come la respuesta',
  'camara-mirada': 'Cámara: elige con la mirada',
  'ritmo-palmas': 'Cofre de las palmas',
  'dibuja-figura': 'Dibuja y colorea',
  'voz-laberinto': 'Voz: laberinto de voz',
  francotirador: 'Francotirador de respuestas',
  'camara-portales': 'Cámara: laberinto de portales',
  // @nuevos-nombres
};

// Juegos que ocupan la pantalla en «modo juego» (menos márgenes alrededor).
const JUEGOS = new Set([
  'globos', 'atrapar', 'sopa-letras', 'unir', 'camara-dedos', 'camara-globos', 'camara-clasificar',
  'carrera', 'desliza', 'ordenar', 'calculo-rapido', 'laberinto-sensor', 'sopla', 'sintonizador', 'esquiva-atrapa',
  'catapulta', 'pesca', 'alimenta', 'carrera-carriles', 'zona-segura', 'kart', 'dj-mezclas',
  'oferta-relampago', 'stream-chat', 'caja-fuerte', 'ritmo', 'chat-misterio', 'robot',
  'opcion-multiple', 'clasificar', 'ordenar-palabras', 'patron', 'memoria', 'completar-letra', 'detective-ortografia', 'dictado', 'escucha', 'trazar-letras', 'fracciones', 'reloj',
  'dinero',
  'medidas',
  'geometria',
  'recta',
  'arreglos',
  'graficos',
  'silabas',
  'ahorcado',
  'oraciones',
  'sinonimos',
  'alfabeto',
  'ciclos',
  'mapa',
  'mapa-america',
  'cuerpo-organos',
  'tiempo',
  'partes',
  'clasificar',
  'calendario',
  'emociones',
  'ingles',
  'sudoku',
  'camara-secuencia',
  'camara-escalada',
  'camara-baldosas',
  'planta-partes',
  'sistema-solar',
  'esqueleto-huesos',
  'celula-partes',
  'camara-cabeza',
  'salta-responde',
  'camara-sino',
  'camara-boca',
  'camara-mirada',
  'ritmo-palmas',
  'dibuja-figura',
  'voz-laberinto',
  'francotirador',
  'camara-portales',
  // @nuevos-juegos
]);
export const esJuego = (tipo) => JUEGOS.has(tipo);
/** Como `esJuego`, pero con la actividad entera: los simuladores (tiendita, circuito, ciclo del agua, fracciones) también es un juego a pantalla completa. */
export const esJuegoDe = (act) => JUEGOS.has(act?.tipo) || act?.tipo === 'simulador';

export default function ActivityRenderer({ actividad, onComplete, ajustar = false }) {
  const marco = useRef(null);
  useEscenarioLibre(marco); // los juegos llenan la pantalla (ver .escenario en index.css)
  const Componente = TIPOS[actividad.tipo];
  if (!Componente)
    return (
      <div className="tarjeta text-center">
        <p className="font-bold">Tipo de actividad desconocido: «{actividad.tipo}»</p>
        <button type="button" className="mt-3 font-extrabold text-marca-700 underline" onClick={() => onComplete({ aciertos: 1, total: 1 })}>
          Saltar
        </button>
      </div>
    );
  return (
    <div ref={marco} data-ajustar={ajustar ? '' : undefined} className={ajustar ? 'relative h-full' : esJuegoDe(actividad) ? 'modo-juego' : 'marco-texto'}>
      <Suspense fallback={<Cargando texto="Preparando actividad…" />}>
        {ajustar && esJuegoDe(actividad) ? (
          // Vista previa del panel: el juego se reduce hasta caber en su recuadro.
          <AjusteAPantalla>
            <div className="modo-juego">
              <Componente actividad={actividad} onComplete={onComplete} />
            </div>
          </AjusteAPantalla>
        ) : (
          <Componente actividad={actividad} onComplete={onComplete} />
        )}
      </Suspense>
    </div>
  );
}
