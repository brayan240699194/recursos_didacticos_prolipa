import { useCallback, useEffect, useRef, useState } from 'react';
import { Lightbulb, Volume2, VolumeX } from 'lucide-react';
import { guardarVoz, useSpeechSynthesis, vocesDisponibles, vozGuardada } from '../../../hooks/useSpeechSynthesis.js';
import { cargarConfigIA, explicarRespuesta, iaConfigurada, pedirPista } from '../../../services/ia.js';
import { local } from '../../../services/storage.js';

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
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <span className="text-sm font-bold text-suave">Modo del test:</span>
      <div role="radiogroup" aria-label="Modo del test" className="inline-flex gap-1 rounded-full bg-slate-100 p-1">
        {op(true, '🤖 Con tutor')}
        {op(false, 'Sin tutor')}
      </div>
    </div>
  );
}

/** Robot sonriente; la boca se mueve mientras habla. */
function Robot({ hablando, animo }) {
  return (
    <svg viewBox="0 0 80 80" className={`size-16 shrink-0 ${hablando ? 'animate-pulse' : ''}`} aria-hidden="true">
      <line x1="40" y1="6" x2="40" y2="15" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
      <circle cx="40" cy="6" r="4" fill={animo === 'error' ? '#f59e0b' : animo === 'ok' ? '#10b981' : '#6366f1'} />
      <rect x="12" y="15" width="56" height="48" rx="16" fill="#e0e7ff" stroke="#6366f1" strokeWidth="3" />
      <circle cx="28" cy="35" r="7" fill="#fff" stroke="#6366f1" strokeWidth="2" />
      <circle cx="52" cy="35" r="7" fill="#fff" stroke="#6366f1" strokeWidth="2" />
      <circle cx="28" cy={animo === 'error' ? 37 : 35} r="3" fill="#1e1b4b" />
      <circle cx="52" cy={animo === 'error' ? 37 : 35} r="3" fill="#1e1b4b" />
      {hablando ? (
        <ellipse cx="40" cy="52" rx="8" ry="5" fill="#1e1b4b" />
      ) : animo === 'error' ? (
        <path d="M31 54 Q40 48 49 54" fill="none" stroke="#1e1b4b" strokeWidth="3" strokeLinecap="round" />
      ) : (
        <path d="M31 50 Q40 58 49 50" fill="none" stroke="#1e1b4b" strokeWidth="3" strokeLinecap="round" />
      )}
    </svg>
  );
}

/**
 * Tutor que acompaña el test: da pistas antes de responder y explica después,
 * hablando con subtítulos palabra por palabra. Funciona sin IA (usa la explicación
 * de la pregunta) y mejora con IA si el admin configuró la clave.
 */
export default function TutorAyuda({ pregunta, eleccion, verificado, lang = 'es-EC' }) {
  const tts = useSpeechSynthesis();
  const [iaOn, setIaOn] = useState(false);
  const [texto, setTexto] = useState('');
  const [cargando, setCargando] = useState(false);
  const [palabra, setPalabra] = useState(-1);
  const [mudo, setMudo] = useState(false);
  const [pistas, setPistas] = useState(0);
  const [voces, setVoces] = useState([]);
  const [vozSel, setVozSel] = useState(() => vozGuardada(lang));
  const ficha = useRef(0);
  const ttsRef = useRef(tts);
  ttsRef.current = tts;

  useEffect(() => {
    const cargar = () => setVoces(vocesDisponibles(lang));
    cargar();
    window.speechSynthesis?.addEventListener?.('voiceschanged', cargar);
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', cargar);
  }, [lang]);

  useEffect(() => {
    cargarConfigIA().then((c) => setIaOn(iaConfigurada(c)));
  }, []);

  const decir = useCallback(
    (t, silencio = mudo) => {
      setTexto(t);
      setPalabra(-1);
      if (silencio || !ttsRef.current.soportado) return;
      const palabras = t.split(/\s+/);
      const inicios = [];
      let pos = 0;
      palabras.forEach((w) => {
        inicios.push(pos);
        pos += w.length + 1;
      });
      ttsRef.current.hablar(t, {
        lang,
        onPalabra: (c) => {
          let k = 0;
          while (k + 1 < inicios.length && inicios[k + 1] <= c) k++;
          setPalabra(k);
        },
        onFin: () => setPalabra(-1),
      });
    },
    [lang, mudo],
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

  // Al comprobar: el tutor reacciona.
  useEffect(() => {
    if (!verificado || eleccion == null) return undefined;
    const mi = ++ficha.current;
    const ok = eleccion === pregunta.correcta;
    const base = ok
      ? `¡Muy bien! ${pregunta.explicacion || 'Esa es la respuesta correcta.'}`
      : `No te preocupes, así se aprende. ${pregunta.explicacion || `La respuesta correcta era ${pregunta.opciones[pregunta.correcta]}.`}`;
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
    try {
      const t = iaOn ? await pedirPista(pregunta, n) : pregunta.pista || 'Lee la pregunta otra vez con calma y descarta las opciones que no tengan sentido.';
      if (mi === ficha.current) decir(t);
    } catch {
      if (mi === ficha.current) decir(pregunta.pista || 'Lee la pregunta otra vez con calma y descarta las opciones que no tengan sentido.');
    } finally {
      if (mi === ficha.current) setCargando(false);
    }
  };

  const ok = verificado && eleccion === pregunta.correcta;
  const animo = verificado ? (ok ? 'ok' : 'error') : 'normal';
  const palabras = texto ? texto.split(/\s+/) : [];

  return (
    <aside
      aria-label="Tutor"
      className="sticky bottom-3 z-10 mt-6 flex items-start gap-3 rounded-3xl border-2 border-marca-200 bg-white/95 p-3 shadow-xl backdrop-blur"
    >
      <Robot hablando={tts.hablando} animo={animo} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-black text-marca-700">Tutor{iaOn ? ' IA' : ''}</p>
          {iaOn && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">IA activa</span>}
          <span className="ml-auto flex gap-1">
            {!verificado && (
              <button type="button" onClick={pista} disabled={cargando} className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-800 hover:bg-amber-200 disabled:opacity-50">
                <Lightbulb className="size-3.5" />
                {pistas ? 'Otra pista' : 'Dame una pista'}
              </button>
            )}
            {voces.length > 1 && (
              <select
                aria-label="Voz del tutor"
                value={vozSel || voces[0].name}
                onChange={(e) => {
                  setVozSel(e.target.value);
                  guardarVoz(lang, e.target.value);
                  decir('Hola, así sueno ahora. ¿Te gusta mi voz?');
                }}
                className="max-w-36 rounded-full bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600"
              >
                {voces.map((v) => <option key={v.voiceURI} value={v.name}>{v.name.replace(/^Microsoft |^Google /, '').slice(0, 28)}</option>)}
              </select>
            )}
            <button
              type="button"
              aria-label={mudo ? 'Activar voz del tutor' : 'Silenciar al tutor'}
              onClick={() => {
                if (!mudo) ttsRef.current.cancelar();
                setMudo(!mudo);
              }}
              className="rounded-full bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200"
            >
              {mudo ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          </span>
        </div>
        <p className="mt-1 min-h-6 text-sm leading-relaxed font-semibold text-tinta" aria-live="polite">
          {cargando ? (
            <span className="text-suave">Pensando…</span>
          ) : texto ? (
            palabras.map((w, k) => (
              <span key={k} className={k === palabra ? 'rounded bg-yellow-300 px-0.5 font-black' : k < palabra ? 'text-emerald-700' : ''}>
                {w}{' '}
              </span>
            ))
          ) : (
            <span className="text-suave">{verificado ? '' : 'Lee con calma. Si te atascas, pídeme una pista.'}</span>
          )}
        </p>
      </div>
    </aside>
  );
}
