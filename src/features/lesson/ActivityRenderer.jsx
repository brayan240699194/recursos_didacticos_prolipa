import { lazy, Suspense, useRef } from 'react';
import Cargando from '../../ui/componentes/Cargando.jsx';
import { useEscenarioLibre } from '../../ui/hooks/useEscenarioLibre.js';
import AjusteAPantalla from '../../ui/componentes/AjusteAPantalla.jsx';
import { PuntajeJuego } from '../games/comun.jsx';
import { puntajeMaxDe } from '../../dominio/progreso/puntaje.js';

// Registro de tipos de actividad → componente. Para agregar un tipo nuevo:
//  1) crea el componente con props { actividad, onComplete({ aciertos, total, detalle }) }
//  2) regístralo aquí   3) agrégalo al validador scripts/validate-curriculo.mjs
// Cada uno se carga bajo demanda (code-splitting) para no penalizar equipos lentos.
const TIPOS = {
  'opcion-multiple': lazy(() => import('./activities/MultipleChoice.jsx')),
  memoria: lazy(() => import('./activities/Memory.jsx')),
  // Minijuegos dinámicos
  'sopa-letras': lazy(() => import('../games/WordSearch.jsx')),
  unir: lazy(() => import('../games/ConnectPairs.jsx')),
  // Visión artificial: juegos con cámara (manos) con alternativa táctil
  'camara-globos': lazy(() => import('../camara/GlobosCamara.jsx')),
  // Juegos para Básica Superior y Bachillerato
  carrera: lazy(() => import('../games/Race.jsx')),
  desliza: lazy(() => import('../games/VerdaderoFalso.jsx')),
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
  ritmo: lazy(() => import('../games/RitmoBeat.jsx')),
  'chat-misterio': lazy(() => import('../games/ChatMisterio.jsx')),
  'ahorcado': lazy(() => import('../games/AdivinaPalabra.jsx')),
  'camara-escalada': lazy(() => import('../camara/EscaladaConocimiento.jsx')),
  'camara-baldosas': lazy(() => import('../camara/BaldosasGigantes.jsx')),
  'camara-agarra': lazy(() => import('../camara/AgarraRespuesta.jsx')),
  'salta-responde': lazy(() => import('../games/SaltaResponde.jsx')),
  'camara-sino': lazy(() => import('../games/VerdaderoFalso.jsx')),
  // «Laberinto» une voz, gesto y táctil; los ids antiguos son alias del mismo componente
  laberinto: lazy(() => import('../games/Laberinto.jsx')),
  'voz-laberinto': lazy(() => import('../games/Laberinto.jsx')),
  francotirador: lazy(() => import('../games/Francotirador.jsx')),
  'camara-portales': lazy(() => import('../games/Laberinto.jsx')),
  // @nuevos-tipos
};

export const NOMBRES_TIPO = {
  'opcion-multiple': 'Preguntas',
  memoria: 'Memoria',
  'sopa-letras': 'Sopa de letras',
  unir: 'Conecta parejas',
  'camara-globos': 'Cámara: revienta los globos',
  carrera: 'Carrera de preguntas',
  desliza: '¿Verdadero o falso?',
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
  ritmo: 'Beat del saber',
  'chat-misterio': 'Chat de misterio',
  'ahorcado': 'El ahorcado',
  'camara-escalada': 'Cámara: escalada del conocimiento',
  'camara-baldosas': 'Cámara: dispara la respuesta',
  'camara-agarra': 'Cámara: agarra la respuesta con la pinza',
  'salta-responde': 'Salta y responde',
  'camara-sino': '¿Verdadero o falso?',
  laberinto: 'Laberinto',
  'voz-laberinto': 'Laberinto',
  francotirador: 'Francotirador de respuestas',
  'camara-portales': 'Laberinto',
  // @nuevos-nombres
};

// Juegos que ocupan la pantalla en «modo juego» (menos márgenes alrededor).
const JUEGOS = new Set([
  'sopa-letras', 'unir', 'camara-globos',
  'carrera', 'desliza', 'laberinto-sensor', 'sopla', 'sintonizador', 'esquiva-atrapa',
  'catapulta', 'pesca', 'alimenta', 'carrera-carriles', 'zona-segura', 'kart', 'dj-mezclas',
  'oferta-relampago', 'stream-chat', 'ritmo', 'chat-misterio',
  'opcion-multiple', 'memoria',
  'ahorcado',
  'camara-escalada',
  'camara-baldosas',
  'camara-agarra',
  'salta-responde',
  'camara-sino',
  'laberinto',
  'voz-laberinto',
  'francotirador',
  'camara-portales',
  // @nuevos-juegos
]);
export const esJuego = (tipo) => JUEGOS.has(tipo);
/** Como `esJuego`, pero con la actividad entera. */
export const esJuegoDe = (act) => JUEGOS.has(act?.tipo);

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
      {/* Todos los juegos muestran su puntaje en la escala del docente (máximo 10). */}
      <PuntajeJuego.Provider value={puntajeMaxDe(actividad)}>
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
      </PuntajeJuego.Provider>
    </div>
  );
}
