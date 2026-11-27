import { useEffect, useMemo, useRef, useState } from 'react';
import Boton from '../../components/ui/Boton.jsx';
import { BarraProgreso } from '../../components/ui/Comunes.jsx';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition.js';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';
import { alinear, iniciosDePalabras, palabraEnCaracter, palabrasVisibles, tokenizar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { Preguntas } from '../lesson/activities/MultipleChoice.jsx';

// Karaoke de lectura:
//  🔊 Modo "Escuchar": la voz lee y cada palabra se ilumina (eventos onboundary; si el navegador
//     no los emite, se usa un temporizador estimado).
//  🎤 Modo "Leer yo": el niño lee en voz alta; el reconocimiento continuo avanza el resaltado
//     palabra por palabra y mide cuánto del texto se leyó correctamente.
const META_LECTURA = 0.6;

export default function KaraokeReader({ actividad, onComplete }) {
  const lang = actividad.idioma || 'es-EC';
  const visibles = useMemo(() => palabrasVisibles(actividad.texto), [actividad.texto]);
  const esperadas = useMemo(() => visibles.map((p) => tokenizar(p, lang).join('')), [visibles, lang]);
  const inicios = useMemo(() => iniciosDePalabras(visibles), [visibles]);

  const [modo, setModo] = useState(null); // 'escuchar' | 'leer' | null
  const [actual, setActual] = useState(-1);
  const [estados, setEstados] = useState([]);
  const [mejorLectura, setMejorLectura] = useState(0);
  const [escuchoCuento, setEscuchoCuento] = useState(false);
  const [fase, setFase] = useState('lectura'); // 'lectura' | 'preguntas'
  const temporizador = useRef(null);
  const huboBoundary = useRef(false);

  const tts = useSpeechSynthesis();
  const rec = useSpeechRecognition({ lang, continuous: true });

  // Seguimiento en vivo de la lectura del niño
  const { transcripcion, textoParcial, detener: detenerRec } = rec;
  useEffect(() => {
    if (modo !== 'leer' || !transcripcion) return;
    const { palabras, ultimaLeida, puntaje } = alinear(esperadas, tokenizar(transcripcion, lang));
    setEstados(palabras.map((p) => p.estado));
    setActual(Math.min(ultimaLeida + 1, visibles.length - 1));
    setMejorLectura((m) => Math.max(m, puntaje));
    if (ultimaLeida === visibles.length - 1 && textoParcial === '') {
      detenerRec();
      sonar('correcto');
    }
  }, [transcripcion, textoParcial, modo, esperadas, lang, visibles.length, detenerRec]);

  useEffect(() => () => clearInterval(temporizador.current), []);

  const escuchar = () => {
    rec.detener();
    clearInterval(temporizador.current);
    setModo('escuchar');
    setEstados([]);
    setActual(0);
    huboBoundary.current = false;
    // Respaldo si el navegador no emite eventos de palabra: avanza ~ 2.3 palabras/seg
    const inicio = Date.now();
    temporizador.current = setInterval(() => {
      if (huboBoundary.current) return clearInterval(temporizador.current);
      setActual(Math.min(visibles.length - 1, Math.floor(((Date.now() - inicio) / 1000) * 2.3)));
    }, 150);
    tts.hablar(actividad.texto, {
      lang,
      onPalabra: (c) => {
        huboBoundary.current = true;
        setActual(palabraEnCaracter(inicios, c));
      },
      onFin: () => {
        clearInterval(temporizador.current);
        setActual(-1);
        setModo(null);
        setEscuchoCuento(true);
      },
    });
  };

  const leer = () => {
    tts.cancelar();
    clearInterval(temporizador.current);
    setModo('leer');
    setEstados([]);
    setActual(0);
    rec.iniciar(() => setModo((m) => (m === 'leer' ? 'leido' : m)));
  };

  const sinVoz = !rec.soportado || ['not-allowed', 'network', 'audio-capture', 'service-not-allowed'].includes(rec.error?.codigo);
  const puedeSeguir = mejorLectura >= META_LECTURA || ((sinVoz || escuchoCuento) && modo !== 'leer');

  const terminarLectura = (resPreguntas) => {
    // Leer en voz alta vale el punto completo; solo escuchar vale medio punto.
    const lectura = sinVoz ? 1 : Math.max(escuchoCuento ? 0.5 : 0, Math.min(1, mejorLectura / META_LECTURA));
    const aciertos = lectura + (resPreguntas?.aciertos || 0);
    const total = 1 + (resPreguntas?.total || 0);
    onComplete({ aciertos, total, detalle: { porcentajeLeido: Math.round(mejorLectura * 100), preguntas: resPreguntas?.detalle } });
  };

  if (fase === 'preguntas')
    return (
      <div className="tarjeta">
        <Encabezado tipo="📖 Comprensión lectora" titulo={actividad.titulo} />
        <Preguntas preguntas={actividad.preguntas} onFin={terminarLectura} />
      </div>
    );

  return (
    <div className="tarjeta">
      <Encabezado tipo="📖 Karaoke de lectura" titulo={actividad.titulo} instruccion="Escucha el cuento y luego léelo tú en voz alta." />
      {actividad.imagen && (
        <p className="mb-4 text-center text-6xl" aria-hidden="true">
          {actividad.imagen}
        </p>
      )}

      <p className="rounded-3xl bg-amber-50 p-5 text-2xl leading-relaxed sm:text-3xl sm:leading-relaxed" lang={lang}>
        {visibles.map((p, k) => {
          const est = estados[k];
          let clase = 'text-tinta';
          if (modo === 'leer' || modo === 'leido') {
            if (est === 'ok') clase = 'text-emerald-700';
            else if (est === 'casi') clase = 'text-amber-600';
            else if (k < actual) clase = 'text-slate-400';
          }
          const resaltado = k === actual && (modo === 'escuchar' || modo === 'leer');
          return (
            <span key={k}>
              <span className={`rounded-lg px-0.5 transition-colors ${clase} ${resaltado ? 'bg-yellow-300 font-bold' : ''}`}>{p}</span>{' '}
            </span>
          );
        })}
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Boton variante="secundario" tamano="lg" onClick={modo === 'escuchar' ? () => { tts.cancelar(); setModo(null); setActual(-1); } : escuchar} disabled={!tts.soportado}>
          {modo === 'escuchar' ? '⏹️ Detener' : '🔊 Escuchar el cuento'}
        </Boton>
        {!sinVoz ? (
          <Boton variante={modo === 'leer' ? 'peligro' : 'primario'} tamano="lg" onClick={modo === 'leer' ? rec.detener : leer}>
            {modo === 'leer' ? '⏹️ Terminé de leer' : '🎤 Leer en voz alta'}
          </Boton>
        ) : (
          <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
            {rec.error?.mensaje || 'Tu navegador no puede escuchar tu voz.'} Lee el cuento en voz alta a tu profe o familia.
          </p>
        )}
      </div>

      {(modo === 'leer' || mejorLectura > 0) && !sinVoz && (
        <div className="mt-4" aria-live="polite">
          <BarraProgreso valor={mejorLectura} etiqueta="Porcentaje leído" />
          <p className="mt-1 text-sm text-slate-600">
            Leíste bien el {Math.round(mejorLectura * 100)} % del texto {mejorLectura >= META_LECTURA ? '🎉' : `(meta: ${META_LECTURA * 100} %)`}
          </p>
          {rec.enDispositivo && <p className="text-xs text-emerald-700">🔒 Reconocimiento en el dispositivo</p>}
        </div>
      )}

      <Boton
        className="mt-6 w-full"
        variante="exito"
        tamano="lg"
        disabled={!puedeSeguir}
        onClick={() => {
          tts.cancelar();
          rec.detener();
          if (actividad.preguntas?.length) setFase('preguntas');
          else terminarLectura(null);
        }}
      >
        {actividad.preguntas?.length ? 'Responder preguntas →' : 'Continuar'}
      </Boton>
      {!puedeSeguir && <p className="mt-2 text-center text-xs text-slate-500">Escucha el cuento completo o léelo en voz alta para continuar.</p>}
    </div>
  );
}
