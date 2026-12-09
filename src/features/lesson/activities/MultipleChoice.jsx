import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ListChecks } from 'lucide-react';
import Boton from '../../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../../ui/componentes/Comunes.jsx';
import Confetti from '../../../ui/componentes/Confetti.jsx';
import { sonar } from '../../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from '../../games/comun.jsx';
import { AvisoJuego, AyudasJuego, BarraBonus, EstilosArcade, PuntosFlotantes, enBoton, esTactil, prefiereReducido, useTeclado, vibrar } from './arcade.jsx';
import { OBJETIVO_RAPIDEZ, letraOpcion, mediaSegundos, puntosAcierto, teclaAOpcion, vidasDe } from '../../../dominio/lecciones/arcadeLogica.js';
const TestVision = lazy(() => import('../../camara/TestVision.jsx'));
import TutorAyuda, { SelectorTutor, useTutorActivo } from './Tutor.jsx';

// Color de la insignia de cada opción (tonos 600: no se invierten en modo oscuro; texto blanco ≥ 4.5:1).
const COLORES = ['bg-violet-600', 'bg-blue-600', 'bg-pink-600', 'bg-slate-600'];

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
      setAviso({ tipo: 'ok', texto: `¡Correcto! +${pts}${nueva > 1 ? ` · racha de ${nueva}` : ''}` });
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

      <div key={`p-${i}`} className="arc-entra mb-4 flex items-start gap-2">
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
          let estilo = 'border-borde bg-superficie hover:border-marca-400 hover:bg-marca-50 active:scale-[.98]';
          if (verificado && k === p.correcta) estilo = `border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-300 ${eleccion === k ? 'arc-acierto' : ''}`;
          else if (verificado && eleccion === k) estilo = 'arc-tiembla border-rose-500 bg-rose-50 text-rose-900';
          else if (verificado) estilo = 'border-borde bg-superficie opacity-60';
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
              {verificado && eleccion === k && correcta && <PuntosFlotantes key={`g-${i}`} texto={`+${ganados}`} />}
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
            <Boton variante={correcta ? 'exito' : sinVidas ? 'peligro' : 'primario'} onClick={siguiente} autoFocus>
              {sinVidas || i + 1 >= preguntas.length ? 'Ver resultado' : 'Continuar'}
            </Boton>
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
    <div className="tarjeta">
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
