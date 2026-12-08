import { useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { Estrellas } from '../../ui/componentes/Comunes.jsx';
import { useSpeechRecognition } from '../../ui/hooks/useSpeechRecognition.js';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { evaluarPronunciacion, iniciosDePalabras, palabraEnCaracter, palabrasVisibles } from '../../dominio/comun/texto.js';
import { sonar } from '../../ui/sonido.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';

// ============================================================================
//  COMPONENTE B — Práctica oral "Soltar la lengua"
//  1. El niño escucha el modelo (speechSynthesis, voces locales del sistema).
//  2. Habla; la Web Speech API transcribe en tiempo real.
//  3. La transcripción se alinea palabra por palabra con la frase objetivo
//     (Levenshtein + programación dinámica en utils/text.js) → todo en el navegador.
//  4. Retroalimentación positiva por palabra: ✅ bien · 🟡 casi · ⚪ falta.
//  Diseño anti-miedo: sin "incorrecto" en rojo, máximo 3 intentos, siempre se puede avanzar,
//  y un "modo sin micrófono" cuando el navegador no soporta reconocimiento.
// ============================================================================

const MAX_INTENTOS = 3;

function mensajePara(puntaje, umbral) {
  if (puntaje >= 0.95) return { emoji: '🤩', texto: '¡Pronunciación excelente!' };
  if (puntaje >= umbral) return { emoji: '😄', texto: '¡Muy bien! Se te entendió perfecto.' };
  if (puntaje >= umbral * 0.6) return { emoji: '🙂', texto: '¡Casi! Escucha otra vez las palabras en amarillo.' };
  return { emoji: '💪', texto: '¡Tú puedes! Escucha el modelo y habla despacio y fuerte.' };
}

const ESTILO_PALABRA = {
  ok: 'bg-emerald-100 text-emerald-800 ring-emerald-300',
  casi: 'bg-amber-100 text-amber-800 ring-amber-300',
  falta: 'bg-slate-100 text-slate-400 ring-slate-200',
};

export default function SpeechPractice({ actividad, onComplete }) {
  const lang = actividad.idioma || 'es-EC';
  const umbral = actividad.umbral ?? 0.7;
  const frases = actividad.frases;

  const [i, setI] = useState(0);
  const [evaluacion, setEvaluacion] = useState(null);
  const [intentos, setIntentos] = useState(0);
  const [mejores, setMejores] = useState([]); // mejor puntaje por frase
  const [palabraTts, setPalabraTts] = useState(-1);
  const [modoManual, setModoManual] = useState(false);

  const rec = useSpeechRecognition({ lang });
  const tts = useSpeechSynthesis();
  const frase = frases[i];
  const visibles = palabrasVisibles(frase.texto);
  const sinMicrofono = !rec.soportado || modoManual || ['not-allowed', 'service-not-allowed', 'network', 'audio-capture'].includes(rec.error?.codigo);
  const superado = evaluacion && evaluacion.puntaje >= umbral;
  const puedeAvanzar = superado || intentos >= MAX_INTENTOS || (sinMicrofono && evaluacion);

  // Mapa: índice de carácter -> índice de palabra (para resaltar durante la lectura en voz alta)
  const inicios = iniciosDePalabras(visibles);

  const escucharModelo = (lento = false) => {
    rec.detener();
    setPalabraTts(0);
    tts.hablar(frase.texto, {
      lang,
      lento,
      onPalabra: (c) => setPalabraTts(palabraEnCaracter(inicios, c)),
      onFin: () => setPalabraTts(-1),
    });
  };

  const hablar = () => {
    tts.cancelar();
    setEvaluacion(null);
    rec.iniciar((transcripcion) => {
      if (!transcripcion) return; // no se escuchó nada: el hook ya muestra el aviso
      const r = evaluarPronunciacion(frase.texto, transcripcion, lang);
      setEvaluacion({ ...r, transcripcion });
      setIntentos((n) => n + 1);
      setMejores((m) => {
        const copia = [...m];
        copia[i] = Math.max(copia[i] ?? 0, r.puntaje);
        return copia;
      });
      sonar(r.puntaje >= umbral ? 'correcto' : 'paso');
    });
  };

  const autoevaluar = () => {
    // Modo sin micrófono: el niño practica en voz alta y confirma. Cuenta como práctica realizada.
    setEvaluacion({ puntaje: umbral, palabras: null, transcripcion: '', manual: true });
    setMejores((m) => {
      const copia = [...m];
      copia[i] = Math.max(copia[i] ?? 0, umbral);
      return copia;
    });
    sonar('correcto');
  };

  const siguiente = () => {
    const puntajes = [...mejores];
    puntajes[i] = puntajes[i] ?? 0;
    if (i + 1 < frases.length) {
      setI(i + 1);
      setEvaluacion(null);
      setIntentos(0);
      rec.reiniciar();
    } else {
      onComplete({
        aciertos: frases.filter((_, k) => (puntajes[k] ?? 0) >= umbral).length,
        total: frases.length,
        detalle: frases.map((f, k) => ({ frase: f.texto, puntaje: Math.round((puntajes[k] ?? 0) * 100) })),
      });
    }
  };

  const msg = evaluacion && mensajePara(evaluacion.puntaje, umbral);
  const estrellas = evaluacion ? (evaluacion.puntaje >= 0.95 ? 3 : evaluacion.puntaje >= umbral ? 2 : evaluacion.puntaje > 0.3 ? 1 : 0) : 0;

  return (
    <div className="tarjeta">
      <Encabezado
        tipo={`🎤 Práctica oral · ${lang.startsWith('en') ? 'Inglés' : 'Español'} · ${i + 1}/${frases.length}`}
        instruccion={actividad.instruccion || 'Escucha y repite en voz alta.'}
      />

      {/* Frase objetivo */}
      <div className="rounded-3xl bg-linear-to-br from-marca-50 to-sky-50 p-5 text-center">
        {frase.pista && <p className="mb-2 text-5xl" aria-hidden="true">{frase.pista}</p>}
        <p className="flex flex-wrap justify-center gap-2 text-3xl font-extrabold sm:text-4xl" lang={lang}>
          {visibles.map((p, k) => {
            const estado = evaluacion?.palabras?.[k]?.estado;
            return (
              <span
                key={k}
                className={`rounded-xl px-2 py-0.5 ring-2 transition ${
                  estado ? ESTILO_PALABRA[estado] : palabraTts === k ? 'bg-yellow-200 ring-yellow-300' : 'ring-transparent'
                }`}
              >
                {p}
              </span>
            );
          })}
        </p>
        {frase.traduccion && <p className="mt-3 text-slate-500">«{frase.traduccion}»</p>}
      </div>

      {/* Controles */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <Boton variante="secundario" onClick={() => escucharModelo(false)} disabled={!tts.soportado}>
          🔊 Escuchar
        </Boton>
        <Boton variante="secundario" onClick={() => escucharModelo(true)} disabled={!tts.soportado}>
          🐢 Lento
        </Boton>
      </div>

      {!sinMicrofono ? (
        <div className="mt-6 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={rec.escuchando ? rec.detener : hablar}
            disabled={puedeAvanzar && superado}
            aria-label={rec.escuchando ? 'Dejar de grabar' : 'Hablar ahora'}
            className={`flex size-28 items-center justify-center rounded-full border-b-8 text-5xl text-white transition active:translate-y-1 active:border-b-4 disabled:opacity-40 ${
              rec.escuchando ? 'animate-latido border-rose-700 bg-rose-500' : 'border-marca-800 bg-marca-600 hover:bg-marca-500'
            }`}
          >
            {rec.escuchando ? '⏹️' : '🎤'}
          </button>
          <p className="min-h-6 text-center font-semibold text-slate-600" aria-live="polite">
            {rec.escuchando ? (rec.transcripcion ? `«${rec.transcripcion}»` : 'Te escucho… ¡habla ahora!') : intentos === 0 ? 'Toca el micrófono y repite la frase' : ''}
          </p>
          {rec.enDispositivo && <span className="chip bg-emerald-100 text-emerald-700">🔒 Reconocimiento en el dispositivo (sin internet)</span>}
          {rec.error && rec.error.codigo === 'no-speech' && <p className="text-amber-700">{rec.error.mensaje}</p>}
        </div>
      ) : (
        <div className="mt-6 rounded-2xl bg-amber-50 p-4 text-center">
          <p className="font-semibold text-amber-900">
            {rec.error?.mensaje || (!rec.soportado ? 'Este navegador no puede escuchar tu voz (prueba con Chrome, Edge o Safari).' : 'Modo sin micrófono.')}
          </p>
          <p className="mt-1 text-sm text-amber-800">Escucha el modelo, repítelo en voz alta frente a tu profe o familia y toca el botón.</p>
          <Boton className="mt-3" variante="aviso" onClick={autoevaluar} disabled={Boolean(evaluacion)}>
            🗣️ ¡Lo dije en voz alta!
          </Boton>
        </div>
      )}

      {/* Resultado */}
      {evaluacion && !evaluacion.manual && (
        <div className="mt-5 animate-entrar rounded-2xl bg-slate-50 p-4 text-center" aria-live="polite">
          <p className="text-4xl" aria-hidden="true">{msg.emoji}</p>
          <p className="text-lg font-bold">{msg.texto}</p>
          <Estrellas cantidad={estrellas} />
          <p className="mt-1 text-sm text-slate-500">
            Entendí: «{evaluacion.transcripcion}» · {Math.round(evaluacion.puntaje * 100)} %
          </p>
          <p className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-slate-500">
            <span>🟩 bien dicho</span>
            <span>🟨 casi</span>
            <span>⬜ no se escuchó</span>
          </p>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        {!sinMicrofono && rec.soportado ? (
          <button type="button" className="text-sm font-semibold text-slate-500 underline" onClick={() => setModoManual(true)}>
            No tengo micrófono
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          {!puedeAvanzar && intentos > 0 && (
            <Boton variante="fantasma" onClick={siguiente}>
              Saltar
            </Boton>
          )}
          {puedeAvanzar && (
            <Boton variante="exito" onClick={siguiente} autoFocus>
              {i + 1 < frases.length ? 'Siguiente frase' : 'Continuar'}
            </Boton>
          )}
        </div>
      </div>
      {intentos > 0 && !superado && !sinMicrofono && (
        <p className="mt-2 text-right text-xs text-slate-400">
          Intento {intentos} de {MAX_INTENTOS}
        </p>
      )}
    </div>
  );
}
