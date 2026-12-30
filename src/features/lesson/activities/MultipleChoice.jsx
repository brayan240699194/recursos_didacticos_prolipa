import { lazy, Suspense, useMemo, useState } from 'react';
import { Check, ListChecks, X } from 'lucide-react';
import { BotonEscuchar } from '../../../ui/componentes/Comunes.jsx';
import { sonar } from '../../../ui/sonido.js';
import { AvanceAuto, FinJuego, InicioJuego } from '../../games/comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from '../../games/Estandar.jsx';
import { enBoton, esTactil, useTeclado, vibrar } from './arcade.jsx';
import { letraOpcion, teclaAOpcion, vidasDe } from '../../../dominio/lecciones/arcadeLogica.js';
import { animoPorSeguidas, seguidasTras } from '../../../dominio/comun/animo.js';
import { revelarCorrecta } from '../../../dominio/comun/modoEvaluacion.js';
const TestVision = lazy(() => import('../../camara/TestVision.jsx'));

// «Opción múltiple» sobrio, a todo el alto y ancho: una línea de progreso, la pregunta en una franja azul Prolipa y las respuestas
// como botones grandes (≥ 44 px). Cada opción lleva su letra y una forma geométrica además del color, para no depender solo del color.
// Los estilos viajan con `Preguntas` porque también la usan lectura, escucha y test de visión (por eso todo cuelga de `.omq`).
const ESTILOS_OM = `
.tarjeta.ki-om, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-om { display: flex; flex-direction: column; padding: clamp(.5rem, 1.6vmin, 1rem); background: #f6f9ff !important; border: 0 !important; box-shadow: none; max-width: none; }
.ajuste-caja > .modo-juego > .tarjeta.ki-om { height: 100%; min-height: 0; }
:root.oscuro .tarjeta.ki-om, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-om { background: #171b24 !important; }
.omq { --std-color: #1d4ed8; --omq-azul: #1d4ed8; --omq-azul2: #1e3a8a; flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: .65rem; width: 100%; }
.omq-preg { flex: none; min-height: 4.25rem; padding: .5rem .75rem .5rem .5rem; border-radius: 1.1rem; }
.omq-preg h2 { font-size: clamp(1.15rem, 2.2vmin + .75rem, 2rem); line-height: 1.25; overflow-wrap: anywhere; text-wrap: auto; }
.omq-ops { flex: 1 1 0; min-height: 0; display: grid; gap: .6rem; grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(3.5rem, 9rem); align-content: center; }
.omq-op { --k: #4f46e5; position: relative; display: flex; align-items: center; gap: .65rem; min-width: 0; padding: .4rem .9rem .4rem .5rem; text-align: left; font-weight: 700; font-size: clamp(1rem, 1.6vmin + .65rem, 1.5rem); line-height: 1.2; color: var(--color-tinta); background: var(--color-superficie); border: 2px solid var(--color-borde); border-radius: 1rem; cursor: pointer; transition: border-color .12s, background-color .15s, opacity .15s; -webkit-tap-highlight-color: transparent; }
.omq-op:nth-child(4n+2) { --k: #0f766e; } .omq-op:nth-child(4n+3) { --k: #c2410c; } .omq-op:nth-child(4n+4) { --k: #be185d; }
.omq-op:not(:disabled):hover { border-color: var(--k); }
.omq-op:not(:disabled):active { background: color-mix(in srgb, var(--k) 10%, var(--color-superficie)); }
.omq-op:focus-visible { outline: 3px solid var(--omq-azul); outline-offset: 2px; }
.omq-op:disabled { cursor: default; }
.omq-op > .omq-letra { flex: none; display: grid; place-items: center; width: clamp(2.2rem, 5.2vmin, 2.9rem); aspect-ratio: 1; border-radius: .8rem; background: var(--k); color: #fff; font-weight: 900; font-size: 1.05rem; }
.omq-op > .omq-forma { flex: none; width: 1.15rem; height: 1.15rem; color: var(--k); }
.omq-op > .omq-texto { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.omq-op.omq-bien { background: #047857; border-color: #047857; color: #fff; opacity: 1; }
.omq-op.omq-bien > .omq-letra { background: #fff; color: #047857; }
.omq-op.omq-bien > .omq-forma { color: #fff; }
.omq-op.omq-mala { background: #fff1f2; border-color: #e11d48; color: #881337; }
.omq-op.omq-mala > .omq-letra { background: #e11d48; }
.omq-op.omq-mala > .omq-forma { color: #e11d48; }
:root.oscuro .omq-op.omq-mala { background: #3a0f1c; color: #fecdd3; }
.omq-op.omq-revela { border: 3px solid #059669; background: color-mix(in srgb, #059669 8%, var(--color-superficie)); opacity: 1; animation: omq-pulso 1.1s ease-in-out 2; }
.omq-op.omq-revela > .omq-letra { background: #059669; }
.omq-op.omq-revela > .omq-forma { color: #059669; }
.omq-op.omq-apagada { opacity: .45; }
.omq-pie { flex: none; min-height: 2.75rem; display: flex; flex-direction: column; justify-content: flex-end; }
.omq-fb { display: flex; flex-direction: column; gap: .1rem; padding: .45rem .8rem; border-radius: .9rem; font-weight: 800; line-height: 1.25; }
.omq-fb small { font-weight: 600; font-size: .9rem; opacity: .9; }
.omq-fb.omq-si { background: #d1fae5; color: #065f46; }
.omq-fb.omq-no { background: #ffe4e6; color: #881337; }
:root.oscuro .omq-fb.omq-si { background: #0b2a20; color: #a7f3d0; } :root.oscuro .omq-fb.omq-no { background: #3a0f1c; color: #fecdd3; }
.omq-pie .avance-auto { padding-block: .45rem 0; }
.omq-pie .avance-auto-barra { height: .3rem; box-shadow: none; }
@keyframes omq-tiembla { 20% { transform: translateX(-6px); } 40% { transform: translateX(5px); } 60% { transform: translateX(-3px); } 80% { transform: translateX(2px); } }
@keyframes omq-pulso { 50% { box-shadow: 0 0 0 5px rgb(5 150 105 / .28); } }
.omq-op.omq-mala { animation: omq-tiembla .35s ease-in-out; }
@media (min-width: 640px) and (min-height: 521px) {
  .omq { gap: .9rem; }
  .omq-ops { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: minmax(4.5rem, 7rem); gap: .75rem; }
}
/* Pantalla horizontal (celular, tableta o PC): la pregunta a la izquierda y las respuestas a la derecha, a todo el alto y el ancho. */
@media (orientation: landscape) and (min-width: 700px) {
  .tarjeta.ki-om { padding: clamp(.4rem, 1.6vh, 1rem) clamp(.6rem, 1.8vw, 1.5rem); }
  .omq { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); grid-template-rows: auto minmax(0, 1fr) auto; grid-template-areas: "cab cab" "preg ops" "pie ops"; gap: clamp(.4rem, 1.8vh, 1rem) clamp(.75rem, 2vw, 1.75rem); }
  .omq .std-fila { grid-area: cab; } .omq-preg { grid-area: preg; min-height: 0; align-self: stretch; padding: clamp(.75rem, 3vh, 2rem) clamp(.9rem, 2.4vw, 2.2rem); }
  .omq-ops { grid-area: ops; grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(2.75rem, 7.5rem); align-content: center; gap: clamp(.3rem, 1.6vh, .9rem); }
  .omq-pie { grid-area: pie; min-height: 2.4rem; }
  .omq-preg h2 { font-size: clamp(1rem, 4.4vh, 2.4rem); } .omq-op { font-size: clamp(.95rem, 3.6vh, 1.6rem); padding-block: .2rem; } .omq-op > .omq-letra { width: clamp(1.85rem, 6.4vh, 3rem); border-radius: .6rem; font-size: clamp(.95rem, 3vh, 1.4rem); }
}
/* Animación propia: opciones que entran en cascada, correcta que salta con destello, las otras se desvanecen, incorrecta que se sacude y se apaga. */
@keyframes omq-entra { from { opacity: 0; transform: translateX(-14px) scale(.97); } }
@keyframes omq-salta { 0% { transform: scale(1); } 30% { transform: translateY(-9px) scale(1.04); } 55% { transform: translateY(0) scale(.98); } 78% { transform: translateY(-3px) scale(1.01); } 100% { transform: none; } }
@keyframes omq-destello { from { transform: translateX(-130%) skewX(-18deg); } to { transform: translateX(130%) skewX(-18deg); } }
@keyframes omq-sello { 0% { transform: scale(.2) rotate(-40deg); } 60% { transform: scale(1.3) rotate(8deg); } 100% { transform: none; } }
@keyframes omq-apaga { to { opacity: .4; transform: scale(.97); filter: grayscale(.6); } }
@keyframes omq-sacude { 0% { transform: none; } 15% { transform: translateX(-9px) rotate(-1.2deg); } 35% { transform: translateX(8px) rotate(1deg); } 55% { transform: translateX(-5px); } 75% { transform: translateX(3px); } 100% { transform: scale(.98); } }
.omq-ops > .omq-op { animation: omq-entra .38s cubic-bezier(.2,.8,.3,1) backwards; }
.omq-ops > .omq-op:nth-child(2) { animation-delay: .06s; } .omq-ops > .omq-op:nth-child(3) { animation-delay: .12s; } .omq-ops > .omq-op:nth-child(4) { animation-delay: .18s; }
.omq-op.omq-bien, .omq-op.omq-revela { overflow: hidden; animation: omq-salta .6s cubic-bezier(.3,1.4,.5,1); }
.omq-op.omq-bien::after, .omq-op.omq-revela::after { content: ''; position: absolute; inset: 0; width: 45%; background: linear-gradient(100deg, transparent, rgb(255 255 255 / .55), transparent); pointer-events: none; animation: omq-destello .7s ease-out .1s backwards; }
.omq-op.omq-revela { animation: omq-salta .6s cubic-bezier(.3,1.4,.5,1) .15s backwards, omq-pulso 1.1s ease-in-out .75s 2; }
.omq-op.omq-bien > .omq-letra, .omq-op.omq-revela > .omq-letra, .omq-op.omq-mala > .omq-letra { animation: omq-sello .45s cubic-bezier(.3,1.5,.5,1) .08s backwards; }
.omq-op.omq-mala { animation: omq-sacude .45s ease-in-out forwards; }
.omq-op.omq-apagada { animation: omq-apaga .4s ease-out .1s forwards; }
@media (prefers-reduced-motion: reduce) { .omq-op, .omq-op::after, .omq-op > .omq-letra { animation: none !important; transition: none; } .omq-op.omq-apagada { opacity: .45; } }
`;

/** Forma geométrica de la opción k (triángulo, rombo, círculo, cuadrado): acompaña al color para distinguir las opciones sin depender de él. */
const FORMAS = [
  <polygon key="t" points="10,2.5 18,17 2,17" />,
  <polygon key="r" points="10,1.5 18.5,10 10,18.5 1.5,10" />,
  <circle key="c" cx="10" cy="10" r="8" />,
  <rect key="q" x="2.5" y="2.5" width="15" height="15" rx="1.5" />,
];
function Forma({ k }) {
  return (
    <svg className="omq-forma" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" focusable="false">
      {FORMAS[k % FORMAS.length]}
    </svg>
  );
}

/**
 * Preguntas de opción múltiple con retroalimentación inmediata y (opcional) vidas. La nota es solo aciertos/total.
 * Se usa sola (tipo "opcion-multiple") o embebida en lectura, escucha y simuladores.
 * onFin({ aciertos, total, detalle: [{ pregunta, elegida, correcta }], sinVidas })
 * Tocar una opción responde (también teclas 1-4 / A-D); Enter o la barra de avance pasan a la siguiente.
 * Tras un fallo, la opción correcta queda marcada con borde verde; la franja de resultado solo trae la explicación del docente.
 * Al acertar 3 seguidas la franja dice una frase corta de ánimo (el conteo es interno y no se muestra).
 * La ayuda de cómo se responde y las teclas viven en la portada (o en la franja «Cómo se responde» de la plataforma), no aquí.
 */
export function Preguntas({ preguntas, onFin, lang = 'es-EC', vidas: maxVidas = null }) {
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [verificado, setVerificado] = useState(false);
  const [detalle, setDetalle] = useState([]);
  const [vidas, setVidas] = useState(maxVidas);
  const [seguidas, setSeguidas] = useState(0);
  const p = preguntas[i];
  const correcta = eleccion === p.correcta;
  const conVidas = maxVidas != null;
  const sinVidas = conVidas && vidas <= 0;
  const animo = verificado && correcta ? animoPorSeguidas(seguidas) : '';

  const responder = (k) => {
    if (verificado || k == null || k < 0 || k >= p.opciones.length) return;
    const ok = k === p.correcta;
    setEleccion(k);
    setVerificado(true);
    setSeguidas((s) => seguidasTras(s, ok));
    setDetalle((d) => [...d, { pregunta: p.pregunta, elegida: p.opciones[k], correcta: ok }]);
    if (ok) {
      sonar('correcto');
      vibrar([30, 30, 60]);
    } else {
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      if (conVidas) setVidas((v) => v - 1);
    }
  };

  const siguiente = () => {
    if (!verificado) return;
    if (sinVidas || i + 1 >= preguntas.length) {
      onFin({
        aciertos: detalle.filter((d) => d.correcta).length,
        total: preguntas.length,
        detalle,
        sinVidas,
      });
      return;
    }
    setI(i + 1);
    setEleccion(null);
    setVerificado(false);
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
  // En una evaluación, al fallar no se marca la correcta ni se muestra la explicación (la delata).
  const ver = revelarCorrecta();
  const titulo = correcta ? animo || '¡Correcto!' : sinVidas ? 'Sin vidas' : '';
  const explicacion = correcta || ver ? p.explicacion || '' : '';

  return (
    <div className="omq">
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS_OM}</style>

      <FilaEstandar hechas={i} total={preguntas.length} vidas={conVidas ? Math.max(0, vidas) : undefined} maxVidas={maxVidas ?? undefined} />

      <div key={`p-${i}`} className="std-pregunta omq-preg">
        <BotonEscuchar texto={`${p.pregunta}. ${p.opciones.join('. ')}`} lang={lang} etiqueta="Escuchar pregunta" className="std-oir" />
        <h2>
          <span className="sr-only">
            Pregunta {i + 1} de {preguntas.length}:{' '}
          </span>
          {p.pregunta}
        </h2>
      </div>

      <div className="omq-ops" role="group" aria-label={`Opciones: ${p.pregunta}`}>
        {p.opciones.map((op, k) => {
          const esCorrecta = k === p.correcta && (correcta || ver || !verificado);
          const esElegida = eleccion === k;
          let estado = '';
          if (verificado && esCorrecta) estado = correcta ? 'omq-bien' : 'omq-revela';
          else if (verificado && esElegida) estado = 'omq-mala';
          else if (verificado) estado = 'omq-apagada';
          return (
            <button
              key={`${i}-${k}`}
              type="button"
              disabled={verificado}
              onClick={() => responder(k)}
              aria-keyshortcuts={k < maxTeclas ? `${k + 1} ${letraOpcion(k)}` : undefined}
              aria-label={`${letraOpcion(k)}: ${op}${verificado && esCorrecta ? ' (respuesta correcta)' : ''}${verificado && esElegida && !correcta ? ' (tu respuesta)' : ''}`}
              className={`omq-op ${estado}`}
            >
              <span className="omq-letra" aria-hidden="true">
                {verificado && esCorrecta ? <Check className="size-5" strokeWidth={3} /> : verificado && esElegida ? <X className="size-5" strokeWidth={3} /> : letraOpcion(k)}
              </span>
              <Forma k={k} />
              <span className="omq-texto">{op}</span>
            </button>
          );
        })}
      </div>

      <div className="omq-pie">
        {verificado && (
          <>
            {titulo || explicacion ? (
              <div role="status" aria-live="assertive" className={`omq-fb ${correcta ? 'omq-si' : 'omq-no'}`}>
                {titulo && <span>{titulo}</span>}
                {explicacion && <small>{explicacion}</small>}
              </div>
            ) : (
              <p role="status" aria-live="assertive" className="sr-only">
                {ver ? `Incorrecta. La respuesta correcta es ${p.opciones[p.correcta]}.` : 'Respuesta registrada.'}
              </p>
            )}
            <AvanceAuto ultima={sinVidas || i + 1 >= preguntas.length} ms={correcta ? 2000 : 3000} onAvanzar={siguiente} />
          </>
        )}
      </div>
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

  const maxOp = Math.min(4, Math.max(2, ...preguntas.map((q) => q.opciones?.length || 0)));

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={ListChecks}
        titulo={actividad.titulo || 'Preguntas'}
        instruccion={actividad.instruccion || 'Lee cada pregunta y toca la respuesta correcta.'}
        color="#4f46e5"
        reglas={[maxVidas ? `${maxVidas} vidas` : 'Sin vidas', `${preguntas.length} preguntas`, ...(tactil ? [] : [`Teclas 1-${maxOp} o A-${letraOpcion(maxOp - 1)} · Enter pasa a la siguiente`])]}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin' && res)
    return (
      <FinJuego
        aciertos={res.aciertos}
        total={res.total}
        mensaje={res.sinVidas ? 'Te quedaste sin vidas' : undefined}
        onRepetir={() => {
          setRes(null);
          setPartida((n) => n + 1);
          setFase('juego');
        }}
        onContinuar={() =>
          onComplete({
            aciertos: res.aciertos,
            total: res.total,
            detalle: { preguntas: res.detalle, sinVidas: res.sinVidas },
          })
        }
      />
    );

  return (
    <div className="tarjeta ki-om">
      <Preguntas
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
