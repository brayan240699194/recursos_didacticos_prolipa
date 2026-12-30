import { Suspense, lazy, useEffect, useState } from 'react';
import { Camera, Compass, Hand, Mic } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import { precargarManos } from '../signs/useHandTracking.js';
import { enModoEvaluacion, publicarAyuda } from '../../dominio/comun/modoEvaluacion.js';
import { VIDAS_LABERINTO, configLaberinto } from '../../dominio/juegos/laberintoLogica.js';
import { personajeDe } from '../../dominio/juegos/vozLaberintoLogica.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// «Laberinto»: une «Laberinto de voz» y «Laberinto de portales». El estudiante guía a un personaje por un laberinto con
// llaves-pregunta, una puerta y (si el docente quiere) portales, y ELIGE EL MANDO al empezar: voz, gesto (la mano frente a la cámara)
// o táctil (flechas en la pantalla). «Cambiar modo» vuelve a esta pantalla. Los ids antiguos `voz-laberinto` y `camara-portales`
// abren este mismo componente y solo sugieren su mando de siempre.
// { tipo: "laberinto", titulo, instruccion?, mando?: "voz" | "gesto" | "tactil" (sugerido), nivel?: "facil" | "medio" | "dificil" | "experto",
//   laberintos?: 1 a 5, llaves?: 0 a 5, portales?: 0 a 3 (parejas), personaje?, personajeImagen?, respuestas?: "numeros" | "letras" | "opcion",
//   preguntas?: [{ pregunta, opciones, correcta }] (una por llave: laberintos × llaves) }
// Chocar con una pared no quita vidas: solo una respuesta incorrecta.

const JuegoCruceta = lazy(() => import('./VozLaberinto.jsx').then((m) => ({ default: m.JuegoCruceta })));
const JuegoGesto = lazy(() => import('../camara/LaberintoPortales.jsx').then((m) => ({ default: m.JuegoGesto })));

const COLOR = '#0f766e';
const hayVoz = () => typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
const hayCamara = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

function ElegirMando({ actividad, sugerido, onElegir }) {
  const evaluando = enModoEvaluacion();
  const cfg = configLaberinto(actividad);
  const quien = personajeDe(cfg).nombre.toLowerCase();
  const maxVidas = vidasJuego(actividad, VIDAS_LABERINTO);
  const voz = hayVoz();
  const camara = hayCamara();
  const instruccion = actividad.instruccion || (cfg.llaves > 0 ? `Guía a ${quien} para recoger las llaves respondiendo y salir por la puerta.` : `Guía a ${quien} hasta la puerta.`);
  const reglas = [
    cfg.llaves > 0 ? `${cfg.llaves === 1 ? '1 llave' : `${cfg.llaves} llaves`} por laberinto${cfg.portales > 0 ? ' · portales en parejas' : ''}` : cfg.portales > 0 ? 'Llega a la puerta · portales en parejas' : 'Llega a la puerta',
    cfg.llaves > 0 ? `${maxVidas} vidas: solo las quita una respuesta incorrecta` : 'Chocar con una pared no quita vidas',
  ];

  // Prepara el reconocimiento de manos mientras se elige (en un momento libre).
  useEffect(() => {
    if (!camara) return undefined;
    const pedir = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
    const cancelar = window.cancelIdleCallback || clearTimeout;
    const id = pedir(() => precargarManos());
    return () => cancelar(id);
  }, [camara]);

  // En una evaluación la instrucción va arriba, en la franja «Cómo se responde» de la plataforma.
  const claveReglas = JSON.stringify(reglas);
  useEffect(() => {
    if (enModoEvaluacion()) publicarAyuda({ titulo: actividad?.titulo, instruccion, reglas: JSON.parse(claveReglas) });
  }, [actividad?.titulo, instruccion, claveReglas]);

  const opciones = [
    { id: 'voz', Icono: Mic, titulo: 'Con la voz', detalle: 'Di izquierda, derecha, arriba o abajo', ok: voz, aviso: 'Este navegador no entiende la voz.' },
    { id: 'gesto', Icono: Camera, titulo: 'Con un gesto', detalle: 'Cierra el puño frente a la cámara para caminar', ok: camara, aviso: 'No hay cámara disponible (se necesita HTTPS o localhost).' },
    { id: 'tactil', Icono: Hand, titulo: 'Tocando', detalle: 'Flechas en la pantalla', ok: true, aviso: '' },
  ];
  // El mando sugerido va primero y resaltado; si no se puede usar, el primero disponible.
  const principal = opciones.find((o) => o.id === sugerido && o.ok)?.id || (evaluando ? null : opciones.find((o) => o.ok)?.id);

  return (
    <div className="tarjeta intro-camara text-center">
      <div className="ic-izq">
        <span className="mx-auto flex size-20 items-center justify-center rounded-3xl text-white shadow-lg" style={{ background: COLOR }}>
          <Compass className="size-10" aria-hidden="true" />
        </span>
        {evaluando ? (
          <h2 className="mt-4 text-2xl font-black">¿Cómo quieres moverte?</h2>
        ) : (
          <>
            <p className="etiqueta mt-4">Laberinto</p>
            <h2 className="mt-1 text-3xl font-black">{actividad.titulo || 'Laberinto'}</h2>
            <div className="mx-auto mt-3 flex max-w-md items-center justify-center gap-2">
              <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
              <p className="text-lg font-bold text-suave">{instruccion}</p>
            </div>
          </>
        )}
        {!evaluando && (
          <ul className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2">
            {reglas.map((r) => (
              <li key={r} className="chip bg-slate-100 text-suave">{r}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="ic-der">
        <p className="mx-auto mt-5 max-w-md text-base font-black">Elige cómo moverte</p>
        <div className="mx-auto mt-3 grid max-w-md gap-3">
          {opciones.map(({ id, Icono, titulo, detalle, ok, aviso }) => (
            <div key={id}>
              <Boton tamano="lg" variante={id === principal ? 'primario' : 'secundario'} onClick={() => { sonar('correcto'); onElegir(id); }} disabled={!ok} autoFocus={id === principal} className="w-full">
                <Icono className="size-5" aria-hidden="true" /> {titulo}
              </Boton>
              <p className="mt-1 text-sm font-semibold text-suave">{ok ? detalle : aviso}</p>
            </div>
          ))}
        </div>
        {!evaluando && camara && (
          <p className="mx-auto mt-4 max-w-md text-sm font-semibold text-suave">La cámara y el micrófono se usan solo en tu dispositivo: no se guarda ni se envía nada.</p>
        )}
      </div>
    </div>
  );
}

export default function Laberinto({ actividad, onComplete }) {
  const [mando, setMando] = useState(null); // null (eligiendo) | 'voz' | 'gesto' | 'tactil'
  const [partida, setPartida] = useState(0);
  const sugerido = configLaberinto(actividad).mando;
  if (!mando) return <ElegirMando actividad={actividad} sugerido={sugerido} onElegir={setMando} />;
  const comun = { actividad, onComplete, onRepetir: () => setPartida((x) => x + 1), volver: () => setMando(null) };
  return (
    <Suspense fallback={null}>
      {mando === 'gesto' ? <JuegoGesto key={`g-${partida}`} {...comun} camara pasarATocar={() => setMando('tactil')} /> : <JuegoCruceta key={`${mando}-${partida}`} {...comun} mando={mando} />}
    </Suspense>
  );
}
