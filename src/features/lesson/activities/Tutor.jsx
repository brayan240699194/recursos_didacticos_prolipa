import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GripHorizontal, Lightbulb, Maximize2, Minimize2, Square, Volume2, VolumeX } from 'lucide-react';
import { guardarVoz, useSpeechSynthesis, vocesDisponibles, vozGuardada } from '../../../hooks/useSpeechSynthesis.js';
import { cargarConfigIA, explicarRespuesta, iaConfigurada, pedirPista } from '../../../services/ia.js';
import { local } from '../../../services/storage.js';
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
  const [expandido, setExpandido] = useState(false);
  const [movil, setMovil] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const arrastre = useRef(null);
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
    const mq = window.matchMedia('(max-width: 1023px)');
    const f = () => setMovil(mq.matches);
    f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);

  // En escritorio se reserva una columna a la derecha para la ventana del tutor: no tapa las preguntas.
  useEffect(() => {
    if (movil) return undefined;
    const b = document.body;
    const previo = b.style.paddingRight;
    b.style.paddingRight = '320px';
    return () => { b.style.paddingRight = previo; };
  }, [movil]);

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
  const hablando = tts.hablando;
  const palabras = texto ? texto.split(/\s+/) : [];
  const compacto = movil && !expandido;
  const estado = hablando ? 'El tutor está hablando…' : mudo ? 'Voz silenciada' : !tts.soportado ? 'Voz no disponible' : cargando ? 'Pensando…' : 'Te escucho';

  // Subtítulos por bloques cortos que avanzan con la voz.
  const porPagina = movil ? 10 : 18;
  const actual = Math.max(0, palabra);
  const pagina = Math.floor(actual / porPagina);
  const inicio = pagina * porPagina;
  const bloque = palabras.slice(inicio, inicio + porPagina);
  const paginas = Math.max(1, Math.ceil(palabras.length / porPagina));

  const empezar = (e) => {
    if (e.target.closest('button,select')) return;
    arrastre.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sintético */ }
  };
  const mover = (e) => {
    if (!arrastre.current) return;
    const nx = e.clientX - arrastre.current.x;
    const ny = e.clientY - arrastre.current.y;
    setPos({ x: Math.max(-window.innerWidth + 120, Math.min(0, nx)), y: Math.max(-window.innerHeight + 220, Math.min(40, ny)) });
  };
  const soltar = () => { arrastre.current = null; };

  const botonPista = !verificado && (
    <button type="button" onClick={pista} disabled={cargando} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#fbbf24] px-3 py-1.5 text-xs font-extrabold text-[#451a03] shadow hover:bg-[#fcd34d] disabled:opacity-50">
      <Lightbulb className="size-3.5" aria-hidden="true" />
      {pistas ? 'Otra pista' : 'Dame una pista'}
    </button>
  );

  const flotante = (
    <>
      <div className="pointer-events-none fixed right-3 bottom-[92px] z-40 sm:right-6 lg:right-8" style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }}>
        {compacto ? (
          <div className="pointer-events-auto relative touch-none select-none" onPointerDown={empezar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
            {hablando && <span className="tutor-anillo absolute inset-0 rounded-full border-2 border-[#7cc4ff]" />}
            <button
              type="button"
              onClick={() => setExpandido(true)}
              className="relative flex size-[72px] items-center justify-center overflow-hidden rounded-full border-2 border-[#3fa9f5] bg-gradient-to-b from-[#1d6fd8] to-[#0a3a7e] shadow-xl focus-visible:ring-2 focus-visible:ring-white"
              aria-label="Abrir la ventana del tutor"
            >
              <TutorAvatar hablando={hablando} animo={animo} size={66} className="translate-y-1.5" />
            </button>
            {hablando && (
              <button type="button" onClick={() => ttsRef.current.cancelar()} aria-label="Detener la voz del tutor" className="absolute -top-1.5 -left-1.5 flex size-8 items-center justify-center rounded-full bg-[#d94336] text-white shadow-lg ring-2 ring-white">
                <Square className="size-3.5 fill-current" />
              </button>
            )}
          </div>
        ) : (
          <aside
            aria-label="Ventana del tutor"
            onPointerDown={empezar}
            onPointerMove={mover}
            onPointerUp={soltar}
            onPointerCancel={soltar}
            className={`pointer-events-auto relative ${movil ? 'w-64' : 'w-[280px]'} cursor-grab touch-none overflow-hidden rounded-3xl border-2 border-[#3fa9f5]/70 bg-[#0a3a7e]/90 shadow-[0_18px_50px_-12px_rgba(0,0,0,.7),0_0_0_4px_rgba(63,169,245,.12)] backdrop-blur-md select-none active:cursor-grabbing`}
          >
            <div className="flex items-center justify-between px-3 pt-2.5">
              <GripHorizontal className="size-4 text-white/40" aria-hidden="true" />
              <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#bfe3ff]">
                {iaOn ? 'Tutor IA' : 'Tutor'}
                <span className="relative flex size-3">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#3fa9f5] opacity-60" />
                  <span className="relative inline-flex size-3 rounded-full bg-[#3fa9f5] ring-2 ring-[#0a3a7e]" />
                </span>
              </span>
            </div>
            <div className="relative mx-2.5 mt-1.5 flex items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-b from-[#1d6fd8] to-[#0a3a7e]">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(93,184,255,.25),transparent_65%)]" />
              {hablando && <span className="tutor-anillo absolute rounded-full border-2 border-[#7cc4ff]/50" style={{ width: 120, height: 120 }} />}
              <TutorAvatar hablando={hablando} animo={animo} size={expandido || movil ? 168 : 128} className="relative py-1" />
            </div>
            <div className="mt-2 flex justify-center px-2">
              <span className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-xs font-semibold ${hablando ? 'bg-[#3fa9f5] text-white' : 'bg-white/10 text-white/80'}`} aria-live="polite">
                {hablando ? <Volume2 className="size-3 shrink-0" aria-hidden="true" /> : <span className="size-1.5 shrink-0 rounded-full bg-[#34d399]" aria-hidden="true" />}
                <span className="truncate">{estado}</span>
              </span>
            </div>
            {voces.length > 1 && (
              <div className="px-3 pt-2">
                <select
                  aria-label="Voz del tutor"
                  value={vozSel || voces[0].name}
                  onChange={(e) => {
                    setVozSel(e.target.value);
                    guardarVoz(lang, e.target.value);
                    decir('Hola, así sueno ahora. ¿Te gusta mi voz?');
                  }}
                  className="w-full rounded-full bg-white/10 px-2 py-1 text-xs font-bold text-white"
                >
                  {voces.map((v) => <option key={v.voiceURI} value={v.name} className="text-[#0f172a]">{v.name.replace(/^Microsoft |^Google /, '').slice(0, 34)}</option>)}
                </select>
              </div>
            )}
            <div className="flex items-center justify-center gap-3 px-3 pt-2.5 pb-3">
              <button type="button" onClick={() => ttsRef.current.cancelar()} disabled={!hablando} aria-label="Detener la voz del tutor" title="Detener audio" className="flex size-9 items-center justify-center rounded-full bg-[#d94336] text-white shadow-lg hover:bg-[#ff6b5e] disabled:opacity-40">
                <Square className="size-4 fill-current" />
              </button>
              <button
                type="button"
                aria-label={mudo ? 'Activar voz del tutor' : 'Silenciar al tutor'}
                title={mudo ? 'Activar voz' : 'Silenciar'}
                onClick={() => { if (!mudo) ttsRef.current.cancelar(); setMudo(!mudo); }}
                className="flex size-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                {mudo ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              </button>
              <button type="button" onClick={() => (movil ? setExpandido(false) : setExpandido(!expandido))} aria-label={movil || expandido ? 'Minimizar ventana del tutor' : 'Agrandar ventana del tutor'} className="flex size-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25">
                {movil || expandido ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Subtítulos acoplados abajo, por bloques cortos */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40">
        <div className="pointer-events-auto border-t border-white/10 bg-[#0b1622]/92 px-3 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_-10px_rgba(0,0,0,.6)] backdrop-blur-md sm:px-6 lg:pr-[336px]" role="status">
          <p className="sr-only" aria-live="polite">{texto}</p>
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            <div className="min-w-0 flex-1" aria-hidden="true">
              <div className="mb-0.5 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold tracking-[0.16em] text-[#7cc4ff] uppercase">{iaOn ? 'Tutor IA' : 'Tutor'}</span>
                {paginas > 1 && (
                  <span className="flex gap-1">
                    {Array.from({ length: paginas }, (_, i) => <span key={i} className={`h-1 w-3 rounded-full ${i <= pagina ? 'bg-[#7cc4ff]' : 'bg-white/20'}`} />)}
                  </span>
                )}
              </div>
              <p className="line-clamp-2 min-h-[2.5em] text-[15px] leading-tight font-semibold text-white sm:text-base">
                {cargando ? (
                  <span className="text-white/60">Pensando…</span>
                ) : bloque.length ? (
                  bloque.map((w, i) => {
                    const g = inicio + i;
                    return <span key={g} className={`transition-[opacity,color] duration-150 ${palabra < 0 || g <= palabra ? 'opacity-100' : 'opacity-30'} ${g === palabra ? 'text-[#ffd24a]' : ''}`}>{w}{' '}</span>;
                  })
                ) : (
                  <span className="text-white/60">{verificado ? '' : 'Lee con calma. Si te atascas, pídeme una pista.'}</span>
                )}
              </p>
            </div>
            {botonPista}
          </div>
        </div>
      </div>
    </>
  );

  return (
    <>
      <div className="h-28" aria-hidden="true" />
      {createPortal(flotante, document.body)}
    </>
  );
}
