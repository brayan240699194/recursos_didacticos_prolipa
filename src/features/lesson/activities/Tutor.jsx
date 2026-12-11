import { useCallback, useEffect, useRef, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { useSpeechSynthesis } from '../../../ui/hooks/useSpeechSynthesis.js';
import { cargarConfigIA, explicarRespuesta, iaConfigurada, pedirPista } from '../../../aplicacion/ia.js';
import { local } from '../../../aplicacion/almacenamiento.js';
import { frasesCortas } from '../../../dominio/comun/texto.js';
import TutorAvatar from './TutorAvatar.jsx';

const CLAVE = 'tutor:activo';

/** Preferencia "con tutor / sin tutor" (se recuerda en el equipo). */
export function useTutorActivo() {
  const [activo, setActivo] = useState(() => local.get(CLAVE, true));
  const cambiar = (v) => {
    setActivo(v);
    local.set(CLAVE, v);
  };
  return [activo, cambiar];
}

export function SelectorTutor({ activo, onChange }) {
  const op = (v, texto) => (
    <button
      type="button"
      role="radio"
      aria-checked={activo === v}
      onClick={() => onChange(v)}
      className={`rounded-full px-4 py-1.5 text-sm font-extrabold transition ${activo === v ? 'bg-marca-600 text-white shadow' : 'text-suave hover:bg-white'}`}
    >
      {texto}
    </button>
  );
  return (
    <div className="enfoque-oculto mb-4 flex flex-wrap items-center gap-3">
      <span className="text-sm font-bold text-suave">Modo del test:</span>
      <div role="radiogroup" aria-label="Modo del test" className="inline-flex gap-1 rounded-full bg-slate-100 p-1">
        {op(true, 'Con tutor')}
        {op(false, 'Sin tutor')}
      </div>
    </div>
  );
}

/**
 * Patito tutor: una franja compacta dentro de la actividad (no flota ni tapa las preguntas).
 * Antes de responder da pistas; al comprobar reacciona con una frase corta (la explicación
 * completa ya aparece debajo de las opciones). Los textos se acortan para que quepan en la franja.
 * Funciona sin IA (usa la pista de la pregunta) y mejora con IA si el docente la configuró.
 */
const MAX_TEXTO = 140;

export default function TutorAyuda({ pregunta, eleccion, verificado, lang = 'es-EC' }) {
  const tts = useSpeechSynthesis();
  const [iaOn, setIaOn] = useState(false);
  const [texto, setTexto] = useState('');
  const [cargando, setCargando] = useState(false);
  const [palabra, setPalabra] = useState(-1);
  const [pistas, setPistas] = useState(0);
  const ficha = useRef(0);
  const ttsRef = useRef(tts);
  ttsRef.current = tts;

  useEffect(() => {
    cargarConfigIA().then((c) => setIaOn(iaConfigurada(c)));
  }, []);

  const decir = useCallback(
    (t) => {
      const corto = frasesCortas(t, MAX_TEXTO);
      setTexto(corto);
      setPalabra(-1);
      if (!ttsRef.current.soportado) return;
      const inicios = [];
      let pos = 0;
      corto.split(/\s+/).forEach((w) => {
        inicios.push(pos);
        pos += w.length + 1;
      });
      ttsRef.current.hablar(corto, {
        lang,
        onPalabra: (c) => {
          let k = 0;
          while (k + 1 < inicios.length && inicios[k + 1] <= c) k++;
          setPalabra(k);
        },
        onFin: () => setPalabra(-1),
      });
    },
    [lang],
  );

  // Nueva pregunta: se reinicia el tutor.
  useEffect(() => {
    ficha.current++;
    ttsRef.current.cancelar();
    setPistas(0);
    setCargando(false);
    setPalabra(-1);
    setTexto('');
  }, [pregunta]);

  // Al comprobar: reacción corta (con IA, una explicación breve).
  useEffect(() => {
    if (!verificado || eleccion == null) return undefined;
    const mi = ++ficha.current;
    const ok = eleccion === pregunta.correcta;
    const base = ok ? '¡Muy bien! Lo pensaste con atención.' : `¡Casi! La respuesta es «${pregunta.opciones[pregunta.correcta]}». ¡Tú puedes!`;
    if (!iaOn) {
      decir(base);
      return () => ttsRef.current.cancelar();
    }
    setCargando(true);
    setTexto('');
    explicarRespuesta(pregunta, eleccion)
      .then((t) => mi === ficha.current && decir(t || base))
      .catch(() => mi === ficha.current && decir(base))
      .finally(() => mi === ficha.current && setCargando(false));
    return () => {
      ficha.current++;
      ttsRef.current.cancelar();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verificado]);

  const pista = async () => {
    const mi = ++ficha.current;
    const n = pistas + 1;
    setPistas(n);
    setCargando(true);
    const respaldo = pregunta.pista || 'Lee la pregunta otra vez con calma y descarta las opciones que no tengan sentido.';
    try {
      const t = iaOn ? await pedirPista(pregunta, n) : respaldo;
      if (mi === ficha.current) decir(t);
    } catch {
      if (mi === ficha.current) decir(respaldo);
    } finally {
      if (mi === ficha.current) setCargando(false);
    }
  };

  const ok = verificado && eleccion === pregunta.correcta;
  const estado = verificado ? (ok ? 'acierto' : 'error') : pistas > 0 ? 'pista' : 'esperando';
  const hablando = tts.hablando;
  const palabras = texto ? texto.split(/\s+/) : [];

  return (
    <div className="tutor-franja mb-4 flex min-h-[4.5rem] items-center gap-3 rounded-2xl border-2 border-marca-200 bg-marca-50 py-1.5 pr-2 pl-1.5" role="status" aria-live="polite">
      <div className="relative shrink-0">
        {hablando && <span className="tutor-anillo absolute inset-0 rounded-full border-2 border-[#7cc4ff]" />}
        <span className="relative flex size-12 items-center justify-center overflow-hidden rounded-full bg-gradient-to-b from-[#1d6fd8] to-[#0a3a7e] sm:size-16">
          <TutorAvatar estado={estado} hablando={hablando} size={60} className="translate-y-1" />
        </span>
      </div>
      <p className="line-clamp-4 min-w-0 flex-1 text-sm leading-snug font-semibold text-tinta sm:text-base">
        {cargando ? (
          <span className="text-suave">Pensando…</span>
        ) : texto ? (
          palabras.map((w, i) => (
            <span key={i} className={`rounded px-px transition-colors duration-150 ${i === palabra ? 'bg-[#ffd24a] text-[#1d2330]' : ''}`}>{w}{' '}</span>
          ))
        ) : (
          <span className="text-suave">{verificado ? '' : '¿Necesitas ayuda? Pídeme una pista.'}</span>
        )}
      </p>
      {texto && tts.soportado && (
        <button
          type="button"
          onClick={() => (hablando ? ttsRef.current.cancelar() : decir(texto))}
          aria-label={hablando ? 'Detener el audio' : 'Escuchar de nuevo'}
          title={hablando ? 'Detener' : 'Escuchar'}
          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-white sm:size-10 ${hablando ? 'bg-[#d94336] hover:bg-[#ff6b5e]' : 'bg-[#1d6fd8] hover:bg-[#0a3a7e]'}`}
        >
          {hablando ? <Square className="size-3.5 fill-current" /> : <Volume2 className="size-4" />}
        </button>
      )}
      {!verificado && (
        <button
          type="button"
          onClick={pista}
          disabled={cargando}
          className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#fbbf24] px-2.5 py-2 text-sm font-extrabold text-[#451a03] hover:bg-[#fcd34d] disabled:opacity-60 sm:px-4"
        >
          <span aria-hidden="true">💡</span>
          <span className="max-sm:sr-only">{pistas ? 'Otra pista' : 'Pista'}</span>
        </button>
      )}
    </div>
  );
}
