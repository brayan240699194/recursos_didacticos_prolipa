import { useEffect, useMemo, useRef, useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BarraProgreso } from '../../ui/componentes/Comunes.jsx';
import { useSpeechRecognition } from '../../ui/hooks/useSpeechRecognition.js';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { alinear, dividirOraciones, iniciosDePalabras, lineaDeTiempo, palabraEnCaracter, palabraEnTiempo, palabrasVisibles, tokenizar } from '../../dominio/comun/texto.js';
import { sonar } from '../../ui/sonido.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { Preguntas } from '../lesson/activities/MultipleChoice.jsx';

// Karaoke de lectura:
//  🔊 Modo "Escuchar": la voz lee y cada palabra se ilumina (eventos onboundary; si el navegador
//     no los emite, se usa un temporizador estimado).
//  🎤 Modo "Leer yo": el niño lee en voz alta; el reconocimiento continuo avanza el resaltado
//     palabra por palabra y mide cuánto del texto se leyó correctamente.
const META_LECTURA = 0.6;


// Estilo infantil del karaoke (verde + amarillo): libro con borde de color, palabra actual que salta y botones con relieve.
const ESTILOS_KARAOKE = `
.tarjeta.ki-karaoke { background: linear-gradient(160deg, #dcfce7 0%, #fef9c3 60%, #f0fdf4 100%); border: 2px solid #86efac; }
.vista-completa .marco-texto > .tarjeta.ki-karaoke { max-width: none; }
.ki-karaoke > .mb-6 .etiqueta { color: #16a34a; }
.ki-karaoke > .mb-6 > div { background: #16a34a; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #166534; }
.ki-karaoke > .mb-6 > div p { color: #fff; font-weight: 800; }
.ki-karaoke > .mb-6 > div button { background: #fff; color: #16a34a; }
.ki-karaoke .ki-kr-libro { font-size: clamp(1.5rem, 2.6vw, 2.6rem); line-height: 1.7; }
:root.oscuro .tarjeta.ki-karaoke { background: linear-gradient(160deg, #0f2416 0%, #1f2a14 60%, #121e15 100%); border-color: #166534; }
.ki-karaoke .ki-kr-imagen { animation: kr-flota 3s ease-in-out infinite; }
.ki-karaoke .ki-kr-libro { background: #fffdf0; color: #1f2937; border: 2px solid #4ade80; box-shadow: 0 11px 24px -9px #15803d; }
:root.oscuro .ki-karaoke .ki-kr-libro { background: #f3f1e2; border-color: #15803d; box-shadow: 0 11px 24px -9px #14532d; }
.ki-karaoke .ki-kr-libro button { color: inherit; }
.ki-karaoke .ki-kr-actual { animation: kr-salta .35s cubic-bezier(.34,1.56,.64,1); box-shadow: 0 7px 16px -5px #ca8a04; }
.ki-karaoke .ki-kr-botones > button { --k: #0ea5e9; border: 2px solid var(--k); border-radius: 1.2rem; box-shadow: 0 9px 20px -7px color-mix(in srgb, var(--k) 75%, #000); font-weight: 900; }
.ki-karaoke .ki-kr-botones > button:nth-child(2) { --k: #a855f7; } .ki-karaoke .ki-kr-botones > button:nth-child(3) { --k: #16a34a; }
.ki-karaoke .ki-kr-botones > button:not(:disabled):active { transform: translateY(4px); box-shadow: none; }
@keyframes kr-salta { 0% { transform: scale(1) translateY(0); } 50% { transform: scale(1.15) translateY(-4px); } 100% { transform: scale(1.05); } }
@keyframes kr-flota { 0%, 100% { transform: translateY(0) rotate(-3deg); } 50% { transform: translateY(-6px) rotate(3deg); } }
@media (max-width: 640px) { .tarjeta.ki-karaoke { padding: .75rem; } .ki-karaoke .ki-kr-libro { padding: .9rem; } }
@media (prefers-reduced-motion: reduce) { .ki-karaoke :is(.ki-kr-imagen, .ki-kr-actual) { animation: none; } }
`;

export default function KaraokeReader({ actividad, onComplete }) {
  const lang = actividad.idioma || 'es-EC';
  const visibles = useMemo(() => palabrasVisibles(actividad.texto), [actividad.texto]);
  const esperadas = useMemo(() => visibles.map((p) => tokenizar(p, lang).join('')), [visibles, lang]);

  const [modo, setModo] = useState(null); // 'escuchar' | 'leer' | null
  const [actual, setActual] = useState(-1);
  const [estados, setEstados] = useState([]);
  const [mejorLectura, setMejorLectura] = useState(0);
  const [escuchoCuento, setEscuchoCuento] = useState(false);
  const [leyoGuiado, setLeyoGuiado] = useState(false);
  const [lento, setLento] = useState(false);
  const [leidasHasta, setLeidasHasta] = useState(-1); // palabras ya dichas/leídas (se quedan iluminadas)
  const ficha = useRef(0); // invalida cadenas de lectura canceladas
  const refPalabras = useRef([]);
  const [fase, setFase] = useState('lectura'); // 'lectura' | 'preguntas'
  const temporizador = useRef(null);

  const tts = useSpeechSynthesis();
  const rec = useSpeechRecognition({ lang, continuous: true });

  // Seguimiento en vivo de la lectura del niño
  const { transcripcion, textoParcial, detener: detenerRec } = rec;
  useEffect(() => {
    if (modo !== 'leer' || !transcripcion) return;
    const { palabras, ultimaLeida, puntaje } = alinear(esperadas, tokenizar(transcripcion, lang));
    setEstados(palabras.map((p) => p.estado));
    setActual(Math.min(ultimaLeida + 1, visibles.length - 1));
    setLeidasHasta(ultimaLeida);
    setMejorLectura((m) => Math.max(m, puntaje));
    if (ultimaLeida === visibles.length - 1 && textoParcial === '') {
      detenerRec();
      sonar('correcto');
    }
  }, [transcripcion, textoParcial, modo, esperadas, lang, visibles.length, detenerRec]);

  useEffect(() => () => {
    ficha.current++;
    clearInterval(temporizador.current);
  }, []);

  // La palabra actual siempre queda a la vista (textos largos)
  useEffect(() => {
    if (actual >= 0) refPalabras.current[actual]?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [actual]);

  const detenerTodo = () => {
    ficha.current++;
    clearInterval(temporizador.current);
    tts.cancelar();
  };

  /** Voz que lee por oraciones (más fiable que un texto largo) y resalta cada palabra. */
  const escuchar = (desde = 0) => {
    rec.detener();
    detenerTodo();
    const mi = ficha.current;
    setModo('escuchar');
    setEstados([]);
    setActual(desde);
    setLeidasHasta(desde - 1);
    const oraciones = dividirOraciones(visibles, desde);
    const palabrasPorSeg = lento ? 1.4 : 2.1;

    const decir = (n) => {
      if (mi !== ficha.current) return;
      if (n >= oraciones.length) {
        setActual(-1);
        setLeidasHasta(visibles.length - 1);
        setModo(null);
        setEscuchoCuento(true);
        return;
      }
      const { desde: d, hasta: h } = oraciones[n];
      const trozo = visibles.slice(d, h + 1);
      const inicioTrozo = iniciosDePalabras(trozo);
      const { inicios: tiempos } = lineaDeTiempo(trozo, palabrasPorSeg);
      let hayBoundary = false;
      const t0 = Date.now();
      setActual(d);
      clearInterval(temporizador.current);
      // Estimación mientras no lleguen eventos de palabra reales
      temporizador.current = setInterval(() => {
        if (hayBoundary || mi !== ficha.current) return;
        const k = Math.min(trozo.length - 1, palabraEnTiempo(tiempos, (Date.now() - t0) / 1000));
        setActual(d + k);
        setLeidasHasta(d + k - 1);
      }, 100);
      tts.hablar(trozo.join(' '), {
        lang,
        lento,
        onPalabra: (c) => {
          if (mi !== ficha.current) return;
          hayBoundary = true;
          const k = palabraEnCaracter(inicioTrozo, c);
          setActual(d + k);
          setLeidasHasta(d + k - 1);
        },
        onFin: () => {
          clearInterval(temporizador.current);
          if (mi !== ficha.current) return;
          setLeidasHasta(h);
          decir(n + 1);
        },
      });
    };
    decir(0);
  };

  /** Resaltador "sigue el ritmo": el niño lee en voz alta al compás del marcador. */
  const guiar = (ritmo = 1.7, desde = 0) => {
    rec.detener();
    detenerTodo();
    const mi = ficha.current;
    setModo('guiar');
    setEstados([]);
    const { inicios, total } = lineaDeTiempo(visibles.slice(desde), ritmo);
    const t0 = Date.now();
    setActual(desde);
    setLeidasHasta(desde - 1);
    temporizador.current = setInterval(() => {
      if (mi !== ficha.current) return;
      const t = (Date.now() - t0) / 1000;
      if (t >= total + 0.8) {
        clearInterval(temporizador.current);
        setActual(-1);
        setLeidasHasta(visibles.length - 1);
        setModo(null);
        setLeyoGuiado(true);
        sonar('correcto');
        return;
      }
      const k = desde + palabraEnTiempo(inicios, t);
      setActual(k);
      setLeidasHasta(k - 1);
    }, 80);
  };

  const parar = () => {
    detenerTodo();
    setModo(null);
    setActual(-1);
  };

  const leer = () => {
    detenerTodo();
    setLeidasHasta(-1);
    setModo('leer');
    setEstados([]);
    setActual(0);
    rec.iniciar(() => setModo((m) => (m === 'leer' ? 'leido' : m)));
  };

  const sinVoz = !rec.soportado || ['not-allowed', 'network', 'audio-capture', 'service-not-allowed'].includes(rec.error?.codigo);
  const puedeSeguir = mejorLectura >= META_LECTURA || ((sinVoz || escuchoCuento || leyoGuiado) && modo !== 'leer');

  const terminarLectura = (resPreguntas) => {
    // Leer en voz alta vale el punto completo; solo escuchar vale medio punto.
    const lectura = sinVoz ? 1 : Math.max(escuchoCuento ? 0.5 : 0, leyoGuiado ? 0.8 : 0, Math.min(1, mejorLectura / META_LECTURA));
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
    <div className="tarjeta ki-karaoke">
      <style>{ESTILOS_KARAOKE}</style>
      <Encabezado tipo="📖 Karaoke de lectura" titulo={actividad.titulo} instruccion="Escucha el cuento, síguelo con el marcador y luego léelo tú en voz alta." />
      {actividad.imagen && (
        <p className="ki-kr-imagen mb-4 text-center text-6xl" aria-hidden="true">
          {actividad.imagen}
        </p>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full bg-yellow-300 px-3 py-1 font-bold">palabra actual</span>
        <span className="rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-800">ya leída</span>
        <label className="ml-auto flex items-center gap-2 font-bold text-suave">
          <input type="checkbox" checked={lento} onChange={(e) => setLento(e.target.checked)} disabled={modo === 'escuchar' || modo === 'guiar'} />
          🐢 Más lento
        </label>
      </div>

      <p className="ki-kr-libro max-h-[50vh] overflow-y-auto rounded-3xl bg-amber-50 p-5 text-2xl leading-relaxed sm:text-3xl sm:leading-relaxed" lang={lang}>
        {visibles.map((p, k) => {
          const est = estados[k];
          const activoModo = modo === 'escuchar' || modo === 'leer' || modo === 'guiar';
          let clase = 'text-tinta';
          if (modo === 'leer' || modo === 'leido') {
            if (est === 'ok') clase = 'bg-emerald-100 text-emerald-800';
            else if (est === 'casi') clase = 'bg-amber-100 text-amber-700';
            else if (k < actual) clase = 'text-slate-400 underline decoration-rose-300';
          } else if ((activoModo || escuchoCuento || leyoGuiado) && k <= leidasHasta) clase = 'bg-emerald-100 text-emerald-800';
          const resaltado = k === actual && activoModo;
          return (
            <span key={k}>
              <button
                type="button"
                ref={(el) => {
                  refPalabras.current[k] = el;
                }}
                title="Toca para escuchar desde aquí"
                disabled={modo === 'leer' || !tts.soportado}
                onClick={() => escuchar(k)}
                className={`rounded-lg px-1 text-left align-baseline transition-colors ${clase} ${resaltado ? 'ki-kr-actual scale-105 bg-yellow-300 font-bold text-tinta shadow' : ''}`}
              >
                {p}
              </button>{' '}
            </span>
          );
        })}
      </p>

      {(modo === 'escuchar' || modo === 'guiar') && (
        <BarraProgreso className="mt-3" valor={(leidasHasta + 1) / visibles.length} etiqueta="Avance de la lectura" />
      )}
      {modo === 'leer' && rec.transcripcion && (
        <p className="mt-3 rounded-xl bg-slate-50 p-2 text-sm text-slate-600" aria-live="polite">
          🎧 Te escucho: «{rec.transcripcion}»
        </p>
      )}

      <div className="ki-kr-botones mt-5 grid gap-3 sm:grid-cols-3">
        <Boton variante="secundario" tamano="lg" onClick={modo === 'escuchar' ? parar : () => escuchar(0)} disabled={!tts.soportado || modo === 'leer' || modo === 'guiar'}>
          {modo === 'escuchar' ? '⏹️ Detener' : '🔊 Escuchar'}
        </Boton>
        <Boton variante="secundario" tamano="lg" onClick={modo === 'guiar' ? parar : () => guiar(lento ? 1.2 : 1.7)} disabled={modo === 'leer' || modo === 'escuchar'}>
          {modo === 'guiar' ? '⏹️ Detener' : '👆 Leer con guía'}
        </Boton>
        {!sinVoz ? (
          <Boton variante={modo === 'leer' ? 'peligro' : 'primario'} tamano="lg" onClick={modo === 'leer' ? rec.detener : leer} disabled={modo === 'escuchar' || modo === 'guiar'}>
            {modo === 'leer' ? '⏹️ Terminé de leer' : '🎤 Leer yo solo'}
          </Boton>
        ) : (
          <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
            {rec.error?.mensaje || 'Este navegador no puede escuchar tu voz.'} Usa «Leer con guía» y lee en voz alta.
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
          detenerTodo();
          rec.detener();
          if (actividad.preguntas?.length) setFase('preguntas');
          else terminarLectura(null);
        }}
      >
        {actividad.preguntas?.length ? 'Responder preguntas →' : 'Continuar'}
      </Boton>
      {!puedeSeguir && <p className="mt-2 text-center text-xs text-slate-500">Escucha el cuento completo, léelo con guía o léelo tú solo para continuar.</p>}
    </div>
  );
}
