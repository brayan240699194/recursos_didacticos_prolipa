import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Square, Volume2, X } from 'lucide-react';
import { useSpeechSynthesis } from '../../../ui/hooks/useSpeechSynthesis.js';
import { cargarConfigIA, explicarRespuesta, iaConfigurada, pedirPista } from '../../../aplicacion/ia.js';
import { local } from '../../../adaptadores/local/almacenamiento.js';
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
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <span className="text-sm font-bold text-suave">Modo del test:</span>
      <div role="radiogroup" aria-label="Modo del test" className="inline-flex gap-1 rounded-full bg-slate-100 p-1">
        {op(true, 'Con tutor')}
        {op(false, 'Sin tutor')}
      </div>
    </div>
  );
}

/**
 * Patito tutor: guía compacto en la esquina. Da pistas antes de responder y, al comprobar,
 * reacciona y explica en voz alta por qué la respuesta es correcta o incorrecta.
 * Funciona sin IA (usa las explicaciones de la pregunta) y mejora con IA si el admin la configuró.
 */
export default function TutorAyuda({ pregunta, eleccion, verificado, lang = 'es-EC' }) {
  const tts = useSpeechSynthesis();
  const [iaOn, setIaOn] = useState(false);
  const [texto, setTexto] = useState('');
  const [cargando, setCargando] = useState(false);
  const [palabra, setPalabra] = useState(-1);
  const [pistas, setPistas] = useState(0);
  const [minimizado, setMinimizado] = useState(() => local.get('tutor:minimizado', false));
  const [globoVisible, setGloboVisible] = useState(true);
  const [movil, setMovil] = useState(false);
  const ficha = useRef(0);
  const ttsRef = useRef(tts);
  ttsRef.current = tts;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const f = () => setMovil(mq.matches);
    f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);

  // En escritorio se reserva una columna a la derecha: el globo no tapa las preguntas.
  useEffect(() => {
    if (movil || minimizado) return undefined;
    const b = document.body;
    const previo = b.style.paddingRight;
    b.style.paddingRight = '320px';
    return () => { b.style.paddingRight = previo; };
  }, [movil, minimizado]);

  useEffect(() => {
    cargarConfigIA().then((c) => setIaOn(iaConfigurada(c)));
  }, []);

  const cambiarMinimizado = (v) => {
    setMinimizado(v);
    local.set('tutor:minimizado', v);
    if (v) ttsRef.current.cancelar();
  };

  const decir = useCallback(
    (t) => {
      setTexto(t);
      setPalabra(-1);
      setGloboVisible(true);
      if (!ttsRef.current.soportado) return;
      const inicios = [];
      let pos = 0;
      t.split(/\s+/).forEach((w) => {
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

  // Al comprobar: el tutor reacciona y explica el porqué.
  useEffect(() => {
    if (!verificado || eleccion == null) return undefined;
    const mi = ++ficha.current;
    const ok = eleccion === pregunta.correcta;
    const correcta = pregunta.opciones[pregunta.correcta];
    const elegida = pregunta.opciones[eleccion];
    const base = ok
      ? `¡Muy bien! La respuesta es «${correcta}». ${pregunta.explicacion || 'Lo pensaste con mucha atención.'}`
      : `¡Ánimo, casi! Elegiste «${elegida}», pero la respuesta correcta es «${correcta}». ${pregunta.explicacion || 'Lee la pregunta otra vez y verás por qué.'}`;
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
    setGloboVisible(true);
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
  const hayGlobo = globoVisible && !minimizado && (cargando || texto);

  const globo = hayGlobo && (
    <div className="pointer-events-auto relative mb-3 w-[min(18.5rem,calc(100vw-1.5rem))] animate-pop rounded-2xl border-2 border-[#3fa9f5] bg-[#fffdf5] p-3 pr-2.5 text-[#1d2330] shadow-[0_14px_36px_-10px_rgba(0,0,0,.55)]" role="status" aria-live="polite">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[10px] font-extrabold tracking-[0.14em] text-[#0a3a7e] uppercase">
          {estado === 'pista' ? '💡 Pista' : estado === 'acierto' ? '🎉 ¡Correcto!' : estado === 'error' ? '💪 Sigue intentando' : 'Tutor'}
          {iaOn && ' · IA'}
        </span>
        <span className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => (hablando ? ttsRef.current.cancelar() : texto && decir(texto))}
            disabled={!texto || !tts.soportado}
            aria-label={hablando ? 'Detener el audio' : 'Escuchar de nuevo'}
            title={hablando ? 'Detener' : 'Escuchar'}
            className={`flex size-8 items-center justify-center rounded-full text-white disabled:opacity-40 ${hablando ? 'bg-[#d94336] hover:bg-[#ff6b5e]' : 'bg-[#1d6fd8] hover:bg-[#0a3a7e]'}`}
          >
            {hablando ? <Square className="size-3.5 fill-current" /> : <Volume2 className="size-4" />}
          </button>
          <button type="button" onClick={() => setGloboVisible(false)} aria-label="Cerrar el globo" className="flex size-8 items-center justify-center rounded-full text-[#475569] hover:bg-[#e2e8f0]">
            <X className="size-4" />
          </button>
        </span>
      </div>
      <p className="max-h-40 overflow-y-auto text-[15px] leading-snug font-semibold">
        {cargando ? (
          <span className="text-[#475569]">Pensando…</span>
        ) : (
          palabras.map((w, i) => (
            <span key={i} className={`rounded px-px transition-colors duration-150 ${i === palabra ? 'bg-[#ffd24a]' : ''}`}>{w}{' '}</span>
          ))
        )}
      </p>
      {/* colita del globo hacia el patito */}
      <span className="absolute -bottom-[9px] right-9 size-4 rotate-45 border-r-2 border-b-2 border-[#3fa9f5] bg-[#fffdf5]" aria-hidden="true" />
    </div>
  );

  const flotante = (
    <div className="pointer-events-none fixed right-3 bottom-4 z-40 flex flex-col items-end sm:right-5">
      {minimizado ? (
        <button
          type="button"
          onClick={() => cambiarMinimizado(false)}
          className="pointer-events-auto flex size-16 items-center justify-center overflow-hidden rounded-full border-2 border-[#3fa9f5] bg-gradient-to-b from-[#1d6fd8] to-[#0a3a7e] shadow-xl focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Mostrar al patito tutor"
          title="Mostrar al tutor"
        >
          <TutorAvatar estado="esperando" size={60} className="translate-y-1.5" />
        </button>
      ) : (
        <>
          {globo}
          <div className="pointer-events-auto flex flex-col items-center gap-1.5">
            <div className="relative">
              {hablando && <span className="tutor-anillo absolute inset-0 rounded-full border-2 border-[#7cc4ff]" />}
              <button
                type="button"
                onClick={() => (texto ? setGloboVisible((v) => !v) : undefined)}
                className="relative flex size-[92px] items-center justify-center overflow-hidden rounded-full border-2 border-[#3fa9f5] bg-gradient-to-b from-[#1d6fd8] to-[#0a3a7e] shadow-xl sm:size-[104px]"
                aria-label="Patito tutor"
              >
                <TutorAvatar estado={estado} hablando={hablando} size={movil ? 88 : 100} className="translate-y-1.5" />
              </button>
              <button
                type="button"
                onClick={() => cambiarMinimizado(true)}
                aria-label="Ocultar al tutor"
                title="Ocultar (hacerlo pequeño)"
                className="absolute -top-1 -right-1 flex size-8 items-center justify-center rounded-full bg-[#0f172a] text-white shadow-lg ring-2 ring-white hover:bg-[#334155]"
              >
                <ChevronDown className="size-4" />
              </button>
            </div>
            {!verificado && (
              <button
                type="button"
                onClick={pista}
                disabled={cargando}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#fbbf24] px-4 py-2 text-sm font-extrabold text-[#451a03] shadow-lg hover:bg-[#fcd34d] disabled:opacity-60"
              >
                <span aria-hidden="true">💡</span> {pistas ? 'Otra pista' : 'Dame una pista'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      <div className={minimizado ? 'h-20' : 'h-52 lg:h-28'} aria-hidden="true" />
      {createPortal(flotante, document.body)}
    </>
  );
}
