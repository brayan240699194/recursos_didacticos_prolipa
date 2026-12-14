import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ListChecks } from 'lucide-react';
import Boton from '../../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../../ui/componentes/Comunes.jsx';
import Confetti from '../../../ui/componentes/Confetti.jsx';
import { sonar } from '../../../ui/sonido.js';
import { AvanceAuto, FinJuego, InicioJuego, Marcador } from '../../games/comun.jsx';
import { AvisoJuego, AyudasJuego, BarraBonus, EstilosArcade, PuntosFlotantes, enBoton, esTactil, prefiereReducido, useTeclado, vibrar } from './arcade.jsx';
import { OBJETIVO_RAPIDEZ, letraOpcion, mediaSegundos, puntosAcierto, teclaAOpcion, vidasDe } from '../../../dominio/lecciones/arcadeLogica.js';
const TestVision = lazy(() => import('../../camara/TestVision.jsx'));
import TutorAyuda, { SelectorTutor, useTutorActivo } from './Tutor.jsx';

// Color de la insignia de cada opción (tonos 600: no se invierten en modo oscuro; texto blanco ≥ 4.5:1).
const COLORES = ['bg-violet-600', 'bg-blue-600', 'bg-pink-600', 'bg-slate-600'];

// Estilo infantil de «Opción múltiple» (índigo + amarillo): cinta de la pregunta, respuestas de colores que se hunden.
const ESTILOS_OM = `
.tarjeta.ki-om, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-om { background: linear-gradient(160deg, #e0e7ff 0%, #fef9c3 60%, #eef2ff 100%) !important; border: 2px solid #a5b4fc !important; }
:root.oscuro .tarjeta.ki-om, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-om { background: linear-gradient(160deg, #161a3a 0%, #211d36 60%, #14162a 100%) !important; border-color: #3730a3 !important; }
.ki-om span.tabular-nums.font-extrabold { background: #fff; color: #3730a3; box-shadow: inset 0 0 0 2px #c7d2fe; border-radius: 999px; padding: .05rem .6rem; font-weight: 900; }
.ki-om .chip { background: #fff; color: #3730a3; box-shadow: inset 0 0 0 2px #c7d2fe; font-weight: 900; }
.ki-om .ki-om-preg { align-items: center; background: #4f46e5; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #3730a3; padding: .6rem .8rem; }
.ki-om .ki-om-preg p { color: #fff; }
.ki-om .ki-om-preg button { background: #fff; color: #4f46e5; border-color: transparent; }
.ki-om .ki-om-op { --k: #ef4444; border: 2px solid var(--k); background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); color: var(--color-tinta); font-weight: 800; box-shadow: 0 9px 20px -7px color-mix(in srgb, var(--k) 75%, #000); transition: transform .12s, box-shadow .12s, opacity .2s; }
.ki-om .ki-om-op:nth-child(4n+2) { --k: #3b82f6; } .ki-om .ki-om-op:nth-child(4n+3) { --k: #22c55e; } .ki-om .ki-om-op:nth-child(4n+4) { --k: #f59e0b; }
.ki-om .ki-om-op > span:first-child { background: var(--k); box-shadow: 0 2px 0 color-mix(in srgb, var(--k) 70%, #000); }
.ki-om .ki-om-op:not(:disabled):hover { transform: translateY(-3px); background: color-mix(in srgb, var(--k) 24%, var(--color-superficie)); }
.ki-om .ki-om-op:not(:disabled):active { transform: translateY(4px); box-shadow: none; }
.ki-om .ki-om-op.ki-ok { --k: #16a34a; background: #15803d; border-color: #15803d; color: #fff; box-shadow: 0 9px 20px -7px #15803d; opacity: 1; }
.ki-om .ki-om-op.ki-mal { --k: #e11d48; background: #ffe4e6; border-color: #e11d48; color: #881337; }
:root.oscuro .ki-om .ki-om-op.ki-mal { background: #4c0519; color: #fecdd3; }
.ki-om .ki-om-op.ki-apagada { opacity: .4; box-shadow: none; }
@keyframes om-pop { from { opacity: 0; transform: scale(.8) translateY(12px); } 70% { opacity: 1; transform: scale(1.04); } }
@keyframes om-baja { from { opacity: 0; transform: translateY(-14px) scale(.97); } }
.ki-om .ki-om-op.arc-entra:not(.ki-ok, .ki-mal) { animation: om-pop .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-om .ki-om-preg.arc-entra { animation: om-baja .45s cubic-bezier(.34,1.56,.64,1) backwards; }
@media (max-width: 640px) { .modo-juego > .tarjeta.ki-om { padding: .5rem; border-width: 2px !important; } }
@media (prefers-reduced-motion: reduce) { .ki-om .ki-om-op.arc-entra, .ki-om .ki-om-preg.arc-entra { animation: none; } }
`;

/**
 * Preguntas de opción múltiple con retroalimentación inmediata, puntos, racha y (opcional) vidas.
 * Se usa sola (tipo "opcion-multiple") o embebida en lectura, escucha y simuladores.
 * onFin({ aciertos, total, detalle: [{ pregunta, elegida, correcta }], puntos, mejorRacha, sinVidas, tiempoMedio })
 * Tocar una opción responde (también teclas 1-4 / A-D); Enter o «Continuar» pasa a la siguiente.
 */
export function Preguntas({ preguntas, onFin, lang = 'es-EC', vidas: maxVidas = null, tutor = true }) {
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [verificado, setVerificado] = useState(false);
  const [detalle, setDetalle] = useState([]);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [ganados, setGanados] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const [tutorElegido, setConTutor] = useTutorActivo();
  // El docente puede apagar el patito en la actividad (`tutor: false`); si no, elige el estudiante.
  const conTutor = tutor && tutorElegido;
  // Tras responder, lleva la retroalimentación al centro para que se vea el botón «Continuar».
  const zonaRespuesta = useRef(null);
  useEffect(() => {
    if (!verificado || !conTutor) return;
    const t = setTimeout(() => zonaRespuesta.current?.scrollIntoView({ block: 'center', behavior: prefiereReducido() ? 'auto' : 'smooth' }), 80);
    return () => clearTimeout(t);
  }, [verificado, conTutor]);
  const inicio = useRef(performance.now());
  const tiempos = useRef([]);
  const p = preguntas[i];
  const correcta = eleccion === p.correcta;
  const conVidas = maxVidas != null;
  const sinVidas = conVidas && vidas <= 0;

  const responder = (k) => {
    if (verificado || k == null || k < 0 || k >= p.opciones.length) return;
    const ms = performance.now() - inicio.current;
    const ok = k === p.correcta;
    setEleccion(k);
    setVerificado(true);
    setDetalle((d) => [...d, { pregunta: p.pregunta, elegida: p.opciones[k], correcta: ok }]);
    if (ok) {
      const nueva = racha + 1;
      const pts = puntosAcierto({ ms, racha: nueva });
      tiempos.current.push(ms);
      setRacha(nueva);
      setMejorRacha((m) => Math.max(m, nueva));
      setPuntos((x) => x + pts);
      setGanados(pts);
      if (nueva % 3 === 0 || i + 1 === preguntas.length) setConfeti((c) => c + 1);
      sonar(nueva > 2 ? 'racha' : 'correcto');
      vibrar([30, 30, 60]);
      setAviso({ tipo: 'ok', texto: `¡Correcto!${nueva > 1 ? ` · racha de ${nueva}` : ''}` });
    } else {
      setRacha(0);
      setGanados(0);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      if (conVidas) {
        const v = vidas - 1;
        setVidas(v);
        setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : '¡Casi! Sigue intentando 💪' });
      } else setAviso({ tipo: 'mal', texto: '¡Casi! ¡La próxima sale! 💪' });
    }
  };

  const siguiente = () => {
    if (!verificado) return;
    if (sinVidas || i + 1 >= preguntas.length) {
      onFin({
        aciertos: detalle.filter((d) => d.correcta).length,
        total: preguntas.length,
        detalle,
        puntos,
        mejorRacha,
        sinVidas,
        tiempoMedio: mediaSegundos(tiempos.current),
      });
      return;
    }
    setI(i + 1);
    setEleccion(null);
    setVerificado(false);
    setAviso(null);
    setGanados(0);
    inicio.current = performance.now();
  };

  useTeclado((e) => {
    if (!verificado) {
      const k = teclaAOpcion(e.key, p.opciones.length);
      if (k >= 0) {
        e.preventDefault();
        responder(k);
      }
    } else if (e.key === 'Enter' && !enBoton(e)) {
      e.preventDefault();
      siguiente();
    }
  });

  const maxTeclas = Math.min(p.opciones.length, 9);

  return (
    <div>
      <EstilosArcade />
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={conVidas ? vidas : null} maxVidas={maxVidas || 3} combo={racha} progreso={`${i + 1}/${preguntas.length}`} />
      {preguntas.length <= 20 && (
        <ol className="mb-3 flex flex-wrap gap-1.5" aria-label="Progreso de preguntas">
          {preguntas.map((_, k) => {
            const d = detalle[k];
            return (
              <li
                key={k}
                className={`h-2 flex-1 rounded-full transition-colors ${d ? (d.correcta ? 'bg-emerald-500' : 'bg-rose-500') : k === i ? 'bg-marca-400' : 'bg-slate-200'}`}
                aria-label={`Pregunta ${k + 1}: ${d ? (d.correcta ? 'correcta' : 'incorrecta') : k === i ? 'actual' : 'pendiente'}`}
              />
            );
          })}
        </ol>
      )}
      <BarraBonus duracion={OBJETIVO_RAPIDEZ} reinicio={i} activo={!verificado} reducido={reducido} />
      {tutor && <SelectorTutor activo={conTutor} onChange={setConTutor} />}
      {conTutor && <TutorAyuda pregunta={p} eleccion={eleccion} verificado={verificado} lang={lang} />}

      <div key={`p-${i}`} className="ki-om-preg arc-entra mb-4 flex items-start gap-2">
        <BotonEscuchar texto={`${p.pregunta}. ${p.opciones.join('. ')}`} lang={lang} etiqueta="Escuchar pregunta" />
        <p className="text-xl leading-snug font-bold sm:text-2xl">
          <span className="sr-only">
            Pregunta {i + 1} de {preguntas.length}:{' '}
          </span>
          {p.pregunta}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label={`Opciones: ${p.pregunta}`}>
        {p.opciones.map((op, k) => {
          // `ki-…`: marcas para el tema infantil (solo tienen estilo dentro de `.ki-om`, la tarjeta de «Opción múltiple»).
          let estilo = 'ki-om-op border-borde bg-superficie hover:border-marca-400 hover:bg-marca-50 active:scale-[.98]';
          if (verificado && k === p.correcta) estilo = `ki-om-op ki-ok border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-300 ${eleccion === k ? 'arc-acierto' : ''}`;
          else if (verificado && eleccion === k) estilo = 'ki-om-op ki-mal arc-tiembla border-rose-500 bg-rose-50 text-rose-900';
          else if (verificado) estilo = 'ki-om-op ki-apagada border-borde bg-superficie opacity-60';
          return (
            <button
              key={`${i}-${k}`}
              type="button"
              disabled={verificado}
              onClick={() => responder(k)}
              aria-keyshortcuts={k < maxTeclas ? `${k + 1} ${letraOpcion(k)}` : undefined}
              aria-label={`${letraOpcion(k)}: ${op}${verificado && k === p.correcta ? ' (respuesta correcta)' : ''}${verificado && eleccion === k && !correcta ? ' (tu respuesta)' : ''}`}
              className={`arc-boton arc-entra relative flex min-h-16 items-center gap-3 rounded-2xl border-2 border-b-4 p-4 text-left text-lg font-semibold transition disabled:cursor-default ${estilo}`}
              style={{ animationDelay: reducido ? undefined : `${k * 50}ms` }}
            >
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-base font-black text-[#ffffff] ${COLORES[k % COLORES.length]}`} aria-hidden="true">
                {verificado && k === p.correcta ? '✓' : verificado && eleccion === k ? '✗' : letraOpcion(k)}
              </span>
              <span className="flex-1 break-words">{op}</span>
              {!tactil && !verificado && k < maxTeclas && (
                <kbd className="hidden rounded-md border border-borde px-1.5 text-xs font-bold text-suave sm:inline" aria-hidden="true">
                  {k + 1}
                </kbd>
              )}
              {verificado && eleccion === k && correcta && <PuntosFlotantes key={`g-${i}`} texto="¡Bien!" />}
            </button>
          );
        })}
      </div>

      <div ref={zonaRespuesta} className="scroll-mb-8">
      {verificado ? (
        <Retroalimentacion
          tipo={correcta ? 'ok' : 'error'}
          titulo={correcta ? aviso?.texto || '¡Correcto!' : `La respuesta era: ${p.opciones[p.correcta]}`}
          accion={
            <AvanceAuto ultima={sinVidas || i + 1 >= preguntas.length} ms={correcta ? 2400 : 3800} onAvanzar={siguiente} />
          }
        >
          {!correcta && aviso?.texto && <p className="font-black">{aviso.texto}</p>}
          {p.explicacion && <p>{p.explicacion}</p>}
        </Retroalimentacion>
      ) : (
        <AvisoJuego aviso={null} porDefecto={tactil ? 'Toca la respuesta correcta.' : 'Haz clic en la respuesta o usa las teclas.'} />
      )}
      </div>
      <AyudasJuego racha={racha} tactil={tactil} teclas={verificado ? 'Enter para continuar' : `Teclas 1-${maxTeclas} o A-${letraOpcion(maxTeclas - 1)}`} />

    </div>
  );
}

export default function MultipleChoice({ actividad, onComplete }) {
  if (actividad.vision)
    return (
      <Suspense fallback={<div className="tarjeta">Preparando…</div>}>
        <TestVision actividad={actividad} onComplete={onComplete} />
      </Suspense>
    );
  return <PreguntasArcade actividad={actividad} onComplete={onComplete} />;
}

function PreguntasArcade({ actividad, onComplete }) {
  const tactil = useMemo(esTactil, []);
  const maxVidas = vidasDe(actividad);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [res, setRes] = useState(null);
  const [partida, setPartida] = useState(0);
  const preguntas = actividad.preguntas || [];

  if (!preguntas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={ListChecks}
        titulo={actividad.titulo || 'Preguntas'}
        instruccion={actividad.instruccion || 'Lee cada pregunta y toca la respuesta correcta. ¡Responde rápido para ganar más puntos!'}
        color="#4f46e5"
        reglas={[maxVidas ? `${maxVidas} vidas` : 'Sin vidas', `${preguntas.length} preguntas`, 'Rápido y en racha = más puntos', ...(tactil ? [] : ['Teclas 1-4 / A-D'])]}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin' && res)
    return (
      <FinJuego
        aciertos={res.aciertos}
        total={res.total}
        puntos={res.puntos}
        mensaje={res.sinVidas ? 'Te quedaste sin vidas' : res.mejorRacha > 2 ? `¡Racha máxima de ${res.mejorRacha}!` : undefined}
        onRepetir={() => {
          setRes(null);
          setPartida((n) => n + 1);
          setFase('juego');
        }}
        onContinuar={() =>
          onComplete({
            aciertos: res.aciertos,
            total: res.total,
            detalle: { preguntas: res.detalle, puntos: res.puntos, mejorRacha: res.mejorRacha, sinVidas: res.sinVidas, tiempoMedio: res.tiempoMedio },
          })
        }
      />
    );

  return (
    <div className="tarjeta ki-om">
      <style>{ESTILOS_OM}</style>
      <Preguntas
        tutor={actividad.tutor !== false}
        key={partida}
        preguntas={preguntas}
        lang={actividad.idioma}
        vidas={maxVidas}
        onFin={(r) => {
          setRes(r);
          setFase('fin');
        }}
      />
    </div>
  );
}
