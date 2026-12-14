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


// Estilo infantil de «Pronunciación» (violeta + amarillo). Ocupa todo el ancho también en la vista previa del docente.
const ESTILOS_PRON = `
.tarjeta.ki-pron { background: linear-gradient(160deg, #ede9fe 0%, #fef9c3 60%, #f5f3ff 100%); border: 2px solid #c4b5fd; }
:root.oscuro .tarjeta.ki-pron { background: linear-gradient(160deg, #1e1636 0%, #261d33 60%, #18142a 100%); border-color: #5b21b6; }
.vista-completa .marco-texto > .tarjeta.ki-pron { max-width: none; }
.ki-pron > .mb-6 .etiqueta { color: #7c3aed; }
.ki-pron > .mb-6 > div { background: #7c3aed; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #5b21b6; animation: pr-baja .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-pron > .mb-6 > div p { color: #fff; font-weight: 800; font-size: 1.1rem; }
.ki-pron > .mb-6 > div button { background: #fff; color: #7c3aed; }
.ki-pron .ki-pr-frase { background: #fff; border: 2px solid #a78bfa; box-shadow: 0 11px 24px -9px #6d28d9; color: #1e1b4b; padding: clamp(1rem, 3vw, 2.5rem); animation: pr-pop .5s cubic-bezier(.34,1.56,.64,1) backwards; }
:root.oscuro .ki-pron .ki-pr-frase { background: #f5f3ff; border-color: #6d28d9; box-shadow: 0 11px 24px -9px #4c1d95; }
.ki-pron .ki-pr-frase > p:first-child[aria-hidden] { font-size: clamp(3rem, 7vw, 5.5rem); animation: pr-flota 3s ease-in-out infinite; }
.ki-pron .ki-pr-frase > p[lang] { font-size: clamp(1.9rem, 4.5vw, 3.6rem); }
.ki-pron .ki-pr-frase > p:last-child:not([lang]) { color: #6d28d9; font-weight: 800; }
.ki-pron .ki-pr-ctrl > button { --k: #0ea5e9; min-height: 3.25rem; padding-inline: 1.4rem; border: 2px solid var(--k); border-radius: 1.2rem; background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); color: var(--color-tinta); font-weight: 900; box-shadow: 0 9px 20px -7px color-mix(in srgb, var(--k) 75%, #000); }
.ki-pron .ki-pr-ctrl > button:nth-child(2) { --k: #22c55e; }
.ki-pron .ki-pr-ctrl > button:not(:disabled):active { transform: translateY(4px); box-shadow: none; }
.ki-pron .ki-pr-mic { background: linear-gradient(160deg, #a855f7, #db2777); border-color: #86198f; box-shadow: 0 0 0 8px color-mix(in srgb, #a855f7 22%, transparent); animation: pr-halo 2.2s ease-in-out infinite; }
.ki-pron .ki-pr-mic:not(:disabled):hover { filter: brightness(1.08); }
.ki-pron .ki-pr-mic.ki-grabando { background: #f43f5e; border-color: #be123c; animation: pr-graba 1s ease-in-out infinite; }
.ki-pron .ki-pr-sinmic { background: #fef9c3; border: 2px solid #facc15; box-shadow: 0 8px 18px -6px #ca8a04; }
.ki-pron .ki-pr-res { background: var(--color-superficie); border: 2px solid #fde047; box-shadow: 0 9px 20px -7px #facc15; animation: pr-pop .5s cubic-bezier(.34,1.56,.64,1) backwards; }
:root.oscuro .ki-pron .ki-pr-res { border-color: #a16207; box-shadow: 0 9px 20px -7px #713f12; }
@keyframes pr-pop { from { opacity: 0; transform: scale(.85) translateY(12px); } 70% { opacity: 1; transform: scale(1.02); } }
@keyframes pr-baja { from { opacity: 0; transform: translateY(-12px); } }
@keyframes pr-flota { 0%, 100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-8px) rotate(4deg); } }
@keyframes pr-halo { 0%, 100% { box-shadow: 0 0 0 6px color-mix(in srgb, #a855f7 25%, transparent); } 50% { box-shadow: 0 0 0 16px color-mix(in srgb, #a855f7 8%, transparent); } }
@keyframes pr-graba { 0%, 100% { box-shadow: 0 0 0 6px #f43f5e55; } 50% { box-shadow: 0 0 0 20px #f43f5e11; } }
@media (max-width: 640px) { .tarjeta.ki-pron { padding: .75rem; } }
@media (prefers-reduced-motion: reduce) { .ki-pron :is(.ki-pr-frase, .ki-pr-mic, .ki-pr-res, .mb-6 > div), .ki-pron .ki-pr-frase > p { animation: none; } }
`;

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
    <div className="tarjeta ki-pron">
      <style>{ESTILOS_PRON}</style>
      <Encabezado
        tipo={`🎤 Práctica oral · ${lang.startsWith('en') ? 'Inglés' : 'Español'} · ${i + 1}/${frases.length}`}
        instruccion={actividad.instruccion || 'Escucha y repite en voz alta.'}
      />

      {/* Frase objetivo */}
      <div key={`f-${i}`} className="ki-pr-frase rounded-3xl bg-linear-to-br from-marca-50 to-sky-50 p-5 text-center">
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
      <div className="ki-pr-ctrl mt-5 flex flex-wrap items-center justify-center gap-3">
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
            className={`ki-pr-mic ${rec.escuchando ? 'ki-grabando' : ''} flex size-28 items-center justify-center rounded-full border-b-8 text-5xl text-white transition active:translate-y-1 active:border-b-4 disabled:opacity-40 ${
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
        <div className="ki-pr-sinmic mt-6 rounded-2xl bg-amber-50 p-4 text-center">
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
        <div className="ki-pr-res mt-5 animate-entrar rounded-2xl bg-slate-50 p-4 text-center" aria-live="polite">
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
