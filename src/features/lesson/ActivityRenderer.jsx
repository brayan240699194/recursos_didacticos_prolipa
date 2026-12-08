import { lazy, Suspense } from 'react';
import Cargando from '../../ui/componentes/Cargando.jsx';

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
  linterna: lazy(() => import('../games/Linterna.jsx')),
  'zona-segura': lazy(() => import('../games/ZonaSegura.jsx')),
  kart: lazy(() => import('../games/KartRespuestas.jsx')),
  'dj-mezclas': lazy(() => import('../games/DjMezclas.jsx')),
  'oferta-relampago': lazy(() => import('../games/OfertaRelampago.jsx')),
  'stream-chat': lazy(() => import('../games/StreamChat.jsx')),
  emergencias: lazy(() => import('../games/CentralEmergencias.jsx')),
  'caja-fuerte': lazy(() => import('../games/CajaFuerte.jsx')),
  ritmo: lazy(() => import('../games/RitmoBeat.jsx')),
  'chat-misterio': lazy(() => import('../games/ChatMisterio.jsx')),
};

export const TIPOS_SOPORTADOS = Object.keys(TIPOS);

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
  linterna: 'Linterna en la oscuridad',
  'zona-segura': 'Zona segura',
  kart: 'Kart de respuestas',
  'dj-mezclas': 'DJ de mezclas',
  'oferta-relampago': 'Oferta relámpago',
  'stream-chat': 'Moderador del directo',
  emergencias: 'Central de emergencias',
  'caja-fuerte': 'Decodificador de caja fuerte',
  ritmo: 'Beat del saber',
  'chat-misterio': 'Chat de misterio',
};

// Juegos que ocupan la pantalla en «modo juego» (menos márgenes alrededor).
const JUEGOS = new Set([
  'globos', 'atrapar', 'sopa-letras', 'unir', 'camara-dedos', 'camara-globos', 'camara-clasificar',
  'carrera', 'desliza', 'ordenar', 'calculo-rapido', 'laberinto-sensor', 'sopla', 'sintonizador', 'esquiva-atrapa',
  'catapulta', 'pesca', 'alimenta', 'carrera-carriles', 'linterna', 'zona-segura', 'kart', 'dj-mezclas',
  'oferta-relampago', 'stream-chat', 'emergencias', 'caja-fuerte', 'ritmo', 'chat-misterio', 'robot',
  'opcion-multiple', 'clasificar', 'ordenar-palabras', 'patron', 'memoria', 'completar-letra', 'detective-ortografia', 'dictado', 'escucha',
]);
export const esJuego = (tipo) => JUEGOS.has(tipo);

export default function ActivityRenderer({ actividad, onComplete }) {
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
    <Suspense fallback={<Cargando texto="Preparando actividad…" />}>
      <div className={esJuego(actividad.tipo) ? 'modo-juego' : undefined}>
        <Componente actividad={actividad} onComplete={onComplete} />
      </div>
    </Suspense>
  );
}
