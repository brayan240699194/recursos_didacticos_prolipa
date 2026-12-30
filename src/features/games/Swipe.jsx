import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Hand, X } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { AvanceAuto, FinJuego, InicioJuego, msAvance } from './comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { BotonCambiarModo } from '../camara/Escenario.jsx';
import { aplicarRespuesta, decisionArrastre, estadoInicial, mensajeAnimo, umbralArrastre } from '../../dominio/juegos/deslizaLogica.js';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';

// ¿Verdadero o falso? Arrastra la tarjeta hacia el portal verde (verdadero, →) o hacia el rojo (falso, ←);
// también con los botones-portal o las flechas del teclado.
// { tipo: "desliza", titulo, instruccion?, afirmaciones: [{ texto, verdadero: true|false, explicacion? }] }
// 3 vidas: cada error quita una. La puntuación es solo aciertos / total.
// El arrastre mueve la tarjeta con transform directo en el DOM (refs) y los portales leen la
// variable CSS --p de la escena: nada se vuelve a renderizar mientras el dedo se mueve.
//
// Diseño (pantalla completa): la escena llena todo el espacio. En horizontal los portales son dos paneles grandes a los lados
// de la tarjeta (son los botones Falso / Verdadero); en vertical, una fila de dos botones bajo la tarjeta. El marcador
// (tarjeta N/total y vidas) va dentro de la escena, en una sola línea. La tarjeta lleva el botón de escuchar el texto.
// Al acertar 3 veces seguidas, el resultado dice una frase corta de ánimo (el contador es interno).
// En pantallas angostas un deslizamiento corto basta (`umbralArrastre`).
const LANZAR_MS = 340;
const AUTO_MS = 1100;

const portalesLaterales = () => typeof window !== 'undefined' && !!window.matchMedia?.('(orientation: landscape) and (min-width: 600px)').matches;
const limitar = (v) => Math.max(-1, Math.min(1, v));

export default function Swipe({ actividad, onComplete, volver }) {
  const maxVidas = vidasJuego(actividad, 3);
  const [partida, setPartida] = useState(0);
  const cartas = useMemo(() => mezclar(actividad.afirmaciones), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = cartas.length;
  const [fase, setFase] = useState(volver ? 'juego' : 'inicio'); // con «volver» (mando elegido) no hay portada propia
  const [i, setI] = useState(0);
  const [st, setSt] = useState(() => estadoInicial(maxVidas));
  const [lanzando, setLanzando] = useState(false);
  const [resultado, setResultado] = useState(null); // { ok, carta, mensaje: { frase, resto }, sinVidas }

  const escenaRef = useRef(null);
  const arenaRef = useRef(null);
  const cartaRef = useRef(null); // envoltorio que se arrastra
  const portalIzq = useRef(null);
  const portalDer = useRef(null);
  const bloqueo = useRef(false); // evita decidir dos veces (tecla repetida, doble toque)
  const timers = useRef([]);
  const carta = cartas[i];

  const programar = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const reiniciarClase = (el, clase) => {
    if (!el) return;
    el.classList.remove(clase);
    void el.offsetWidth; // fuerza reflujo para repetir la animación
    el.classList.add(clase);
  };

  // ---- Movimiento directo en el DOM (sin setState por cuadro) ----
  const fijarP = (p) => escenaRef.current?.style.setProperty('--p', String(p));
  const umbral = () => umbralArrastre(arenaRef.current?.offsetWidth);
  const mover = (d) => {
    const c = cartaRef.current;
    if (!c) return;
    c.style.transition = 'none';
    c.style.transform = `translate3d(${d}px,0,0) rotate(${d / 18}deg)`;
    fijarP(limitar(d / umbral()).toFixed(3));
  };
  const soltar = () => {
    const c = cartaRef.current;
    if (c) {
      c.style.transition = 'transform .28s cubic-bezier(.2,.9,.3,1.3)';
      c.style.transform = '';
    }
    fijarP(0);
  };
  const lanzar = (dir) => {
    const c = cartaRef.current;
    const ancho = arenaRef.current?.offsetWidth || 400;
    const alto = arenaRef.current?.offsetHeight || 300;
    const abajo = !portalesLaterales(); // en vertical los portales están debajo de la escena
    if (c) {
      c.style.transition = `transform ${LANZAR_MS}ms cubic-bezier(.45,0,.9,.55), opacity ${LANZAR_MS}ms ease-in`;
      c.style.transform = `translate3d(${dir * ancho * (abajo ? 0.42 : 0.56)}px,${abajo ? alto * 0.5 : -6}px,0) rotate(${dir * 38}deg) scale(.2)`;
      c.style.opacity = '0';
    }
    fijarP(dir);
    // Rastro de color tras la tarjeta y golpe en el portal de destino.
    const a = arenaRef.current;
    if (a) {
      a.classList.remove('swp-v-izq', 'swp-v-der');
      void a.offsetWidth;
      a.classList.add(dir > 0 ? 'swp-v-der' : 'swp-v-izq');
    }
    reiniciarClase((dir > 0 ? portalDer : portalIzq).current, 'swp-golpe');
  };

  const decidir = (verdadero) => {
    if (!carta || bloqueo.current || fase !== 'juego') return;
    bloqueo.current = true;
    const ok = verdadero === carta.verdadero;
    const { estado, evento } = aplicarRespuesta(st, ok);
    const dir = verdadero ? 1 : -1;
    lanzar(dir);
    sonar('whoosh');
    sonar(ok ? 'correcto' : 'incorrecto');
    vibrar(ok ? 40 : [90, 50, 90]);
    if (!ok) reiniciarClase(arenaRef.current, 'swp-sacude');
    setSt(estado);
    setLanzando(true);
    programar(() => {
      fijarP(0);
      setLanzando(false);
      // En una evaluación, al fallar no se dice «Era verdadero/falso» ni se muestra la explicación (delatan la respuesta).
      const oculta = !ok && !revelarCorrecta();
      const mensaje = mensajeAnimo(ok, carta.verdadero, i, estado.seguidas);
      setResultado({ ok, carta: oculta ? { ...carta, explicacion: '' } : carta, mensaje: oculta ? { ...mensaje, resto: 'Respuesta registrada' } : mensaje, sinVidas: evento.sinVidas });
    }, LANZAR_MS);
  };

  const siguiente = () => {
    if (!resultado) return;
    const fin = resultado.sinVidas || i + 1 >= total;
    setResultado(null);
    bloqueo.current = false;
    if (fin) setFase('fin');
    else setI(i + 1);
  };

  // Sin explicación: avanza sola.
  useEffect(() => {
    if (!resultado || resultado.carta.explicacion) return undefined;
    const t = setTimeout(siguiente, AUTO_MS);
    return () => clearTimeout(t);
  }, [resultado]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (resultado && (e.key === 'Enter' || e.key === ' ')) {
        if (e.target.closest?.('button, a')) return; // el botón «Siguiente» ya lo maneja
        e.preventDefault();
        siguiente();
      } else if (!resultado && e.key === 'ArrowRight') {
        e.preventDefault();
        decidir(true);
      } else if (!resultado && e.key === 'ArrowLeft') {
        e.preventDefault();
        decidir(false);
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  // Arrastre horizontal: pasa el umbral o lánzala con un golpe rápido.
  const bindCarta = useDrag(
    ({ event, active, xy: [x], initial: [x0], swipe: [sx] }) => {
      if (bloqueo.current) return;
      const d = x - x0; // distancia real desde el contacto
      if (active) return mover(d);
      if (event.type === 'pointercancel') return soltar();
      const dec = decisionArrastre(d, sx, umbral());
      if (dec === null) soltar();
      else decidir(dec);
    },
    {
      enabled: fase === 'juego' && !resultado,
      axis: 'x',
      filterTaps: true,
      pointer: { capture: true, keys: false },
      swipe: { distance: 28, velocity: 0.45 },
    },
  );

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    bloqueo.current = false;
    setI(0);
    setSt(estadoInicial(maxVidas));
    setResultado(null);
    setLanzando(false);
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Hand}
        titulo={actividad.titulo || '¿Verdadero o falso?'}
        instruccion={actividad.instruccion || 'Lanza la tarjeta al portal verde si es verdadero y al portal rojo si es falso. Arrástrala, toca los botones o usa las flechas ← y →.'}
        color="#0f766e"
        reglas={[`${total} tarjetas`, `${maxVidas} vidas`, 'Arrastra o toca los botones', '← Falso · → Verdadero']}
        onJugar={reiniciar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={st.aciertos}
        total={total}
        mensaje={st.vidas <= 0 ? '¡Buen esfuerzo! Sigue practicando.' : undefined}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos: st.aciertos,
            total,
            detalle: { fallos: st.fallos, vidasRestantes: st.vidas, respondidas: st.respondidas },
          })
        }
      />
    );

  const bloqueado = lanzando || !!resultado;
  const aviso = resultado
    ? `${resultado.mensaje.frase} ${resultado.mensaje.resto}.${resultado.carta.explicacion ? ` ${resultado.carta.explicacion}` : ''}`
    : '';

  return (
    <div className="tarjeta swp">
      <h2 className="sr-only">{actividad.titulo || '¿Verdadero o falso?'}</h2>
      <div ref={escenaRef} className="swp-escena" style={{ '--p': 0 }} role="group" aria-label="Arrastra la tarjeta: a la izquierda es falso, a la derecha es verdadero.">
        <Portal lado="izq" ref={portalIzq} onClick={() => decidir(false)} disabled={bloqueado} />
        <div ref={arenaRef} className="swp-arena @container">
          <span className="swp-estela" aria-hidden="true" />
          {/* Marcador estándar: avance en segmentos y corazones */}
          <div className="swp-hud">
            <FilaEstandar hechas={i} total={total} vidas={st.vidas} maxVidas={maxVidas} etiqueta={`Tarjeta ${i + 1} de ${total}`}>
              {volver && <BotonCambiarModo onConfirmar={volver} compacto />}
            </FilaEstandar>
          </div>

          {/* Carta */}
          <div className="swp-mesa">
            <div className="swp-pila">
              {resultado ? (
                <Resultado resultado={resultado} final={resultado.sinVidas || i + 1 >= total} onSiguiente={siguiente} />
              ) : (
                carta && (
                  <div key={`${partida}-${i}`} ref={cartaRef} className="swp-arrastre" {...bindCarta()}>
                    <Carta texto={carta.texto} />
                  </div>
                )
              )}
            </div>
          </div>
        </div>
        <Portal lado="der" ref={portalDer} onClick={() => decidir(true)} disabled={bloqueado} />
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {aviso}
      </p>
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
    </div>
  );
}

/** Portal: botón Falso (izquierda) o Verdadero (derecha). Se enciende al arrastrar hacia él (--p → --q). */
const Portal = memo(function Portal({ lado, ref, onClick, disabled }) {
  const der = lado === 'der';
  const Icono = der ? Check : X;
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`swp-portal ${der ? 'swp-portal-der' : 'swp-portal-izq'}`}
      aria-label={der ? 'Verdadero' : 'Falso'}
    >
      <span className="swp-p-icono" aria-hidden="true">
        <Icono strokeWidth={3.5} />
      </span>
      <span className="swp-p-texto">{der ? 'Verdadero' : 'Falso'}</span>
    </button>
  );
});

const Carta = memo(function Carta({ texto }) {
  return (
    <div className="swp-carta">
      <span className="swp-sello swp-sello-falso" aria-hidden="true">
        FALSO
      </span>
      <span className="swp-sello swp-sello-verdadero" aria-hidden="true">
        VERDADERO
      </span>
      <span className="swp-oir" onPointerDown={(e) => e.stopPropagation()}>
        <BotonEscuchar texto={texto} etiqueta="Escuchar la afirmación" className="std-oir" />
      </span>
      <p className="swp-texto">{texto}</p>
    </div>
  );
});

function Resultado({ resultado, final, onSiguiente }) {
  const { ok, mensaje: { frase, resto }, carta } = resultado;
  const Icono = ok ? Check : X;
  return (
    <div className={`swp-resultado ${ok ? 'swp-res-ok' : 'swp-res-animo'}`}>
      <span className="swp-res-icono" aria-hidden="true">
        <Icono strokeWidth={3.5} />
      </span>
      <p className="swp-res-frase">{frase}</p>
      <p className="swp-res-resto">{resto}</p>
      {carta.explicacion ? (
        <>
          <p className="swp-res-explica">{carta.explicacion}</p>
          <AvanceAuto ultima={final} ms={msAvance(carta.explicacion)} onAvanzar={onSiguiente} className="swp-res-avance" />
        </>
      ) : (
        <span className="swp-auto" aria-hidden="true" />
      )}
    </div>
  );
}

const ESTILOS = `
/* Tarjeta: llena el alto libre; la escena es lo único que se ve (en la vista previa y en la evaluación queda transparente). */
.modo-juego > .tarjeta.swp { --alto-juego: calc(100dvh - 7.5rem); height: var(--alto-juego) !important; min-height: 0 !important; display: flex !important; flex-direction: column; justify-content: stretch !important; overflow: hidden; padding: .4rem; border-radius: 1.6rem; }
.ajuste-caja > .modo-juego > .tarjeta.swp { height: 100% !important; }
@media (orientation: landscape) and (max-height: 500px) { .modo-juego > .tarjeta.swp { --alto-juego: calc(100dvh - 3.5rem); } }
.tarjeta.swp { --std-color: #0f766e; background: linear-gradient(160deg, #eff6ff 0%, #f5f3ff 60%, #fdf2f8 100%); border: 2px solid #dbeafe; }
:root.oscuro .tarjeta.swp { background: linear-gradient(160deg, #101a2c 0%, #1a1730 60%, #241421 100%); border-color: #1e3a6b; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.swp { background: transparent !important; border: 0 !important; max-width: none !important; padding: .25rem; }

.swp-escena { flex: 1; min-height: 0; display: grid; gap: .5rem; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) auto; grid-template-areas: "arena arena" "izq der";
  --ql: clamp(0, calc(var(--p, 0) * -1), 1); --qr: clamp(0, var(--p, 0), 1); }
@media (orientation: landscape) and (min-width: 600px) {
  .swp-escena { grid-template-columns: clamp(5.5rem, 16%, 13rem) minmax(0, 1fr) clamp(5.5rem, 16%, 13rem); grid-template-rows: minmax(0, 1fr); grid-template-areas: "izq arena der"; gap: .6rem; }
}

/* Escena central: cielo claro y suave de la plataforma, con un resplandor rojo o verde según hacia dónde arrastras */
.swp-arena { grid-area: arena; position: relative; min-height: 0; overflow: hidden; container-type: size; border-radius: 1.5rem; color: #0f172a; user-select: none; background: linear-gradient(160deg, #e8f1ff 0%, #f6faff 55%, #eaf2ff 100%); box-shadow: inset 0 0 0 2px #cfe1ff, 0 18px 40px -26px #1a76fa; }
:root.oscuro .swp-arena { color: #f1f5f9; background: linear-gradient(160deg, #18243a 0%, #1c2336 55%, #1a2034 100%); box-shadow: inset 0 0 0 2px #27406b, 0 18px 40px -26px #000; }
/* Resplandor rojo / verde: dos capas fijas cuya opacidad sigue al arrastre (solo se compone, no se repinta el fondo) */
.swp-arena::before, .swp-arena::after { content: ''; position: absolute; inset: 0; pointer-events: none; will-change: opacity; }
.swp-arena::before { background: radial-gradient(70% 90% at 0% 50%, rgb(244 63 94 / .3), transparent 70%); opacity: var(--ql); }
.swp-arena::after { background: radial-gradient(70% 90% at 100% 50%, rgb(16 185 129 / .3), transparent 70%); opacity: var(--qr); }

.swp-hud { position: absolute; z-index: 30; left: .6rem; right: .6rem; top: .5rem; pointer-events: none; }

/* Mesa y carta */
.swp-mesa { position: absolute; inset: 3rem 0 .6rem; display: flex; align-items: center; justify-content: center; padding-inline: .6rem; }
.swp-pila { position: relative; width: min(48rem, 100%); height: min(100%, 30rem); }
.swp-arrastre { position: absolute; inset: 0; will-change: transform; cursor: grab; touch-action: none; }
.swp-arrastre:active { cursor: grabbing; }
.swp-carta { position: absolute; inset: 0; display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: clamp(.6rem, 3cqw, 1.4rem); padding: clamp(.9rem, 5cqh, 2rem) clamp(.8rem, 4cqw, 2.4rem) clamp(.9rem, 5cqh, 2rem) clamp(.7rem, 3cqw, 1.6rem); text-align: center; border-radius: 1.6rem; background: var(--std-color); color: #ffffff; box-shadow: 0 22px 40px -22px var(--std-color); animation: swp-volteo .4s cubic-bezier(.2,.8,.3,1.2) both; }
@keyframes swp-volteo { 0% { transform: translateY(18px) rotate(-5deg) scale(.9); opacity: 0 } 60% { transform: translateY(-4px) rotate(1.5deg) scale(1.02); opacity: 1 } 100% { transform: none; opacity: 1 } }
.swp-oir { flex: none; display: inline-flex; }
.swp-texto { flex: 1; min-width: 0; margin: 0; color: #fff; overflow-wrap: anywhere; font-weight: 800; line-height: 1.28; text-wrap: balance; font-size: clamp(1.3rem, min(6.6cqw, 8cqh), 2.8rem); }
.swp-sello { position: absolute; top: 1rem; border-radius: .6rem; border: 3px solid; background: #ffffff; padding: 0 .45em; font-weight: 900; font-size: clamp(.8rem, 3.2cqw, 1.3rem); pointer-events: none; }
.swp-sello-falso { left: 1rem; rotate: -10deg; border-color: #e11d48; color: #be123c; opacity: clamp(0, calc(var(--p, 0) * -1.2), 1); }
.swp-sello-verdadero { right: 1rem; rotate: 10deg; border-color: #10b981; color: #047857; opacity: clamp(0, calc(var(--p, 0) * 1.2), 1); }

/* Resultado: la propia tarjeta cambia de color */
.swp-resultado { position: absolute; inset: 0; z-index: 5; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .3rem; padding: 1rem; overflow-y: auto; text-align: center; border-radius: 1.6rem; color: #ffffff; animation: swp-res .35s cubic-bezier(.2,.8,.3,1.3) both; container-type: inline-size; }
.swp-res-ok { background: linear-gradient(150deg, #059669, #047857); box-shadow: 0 22px 40px -22px #047857; }
.swp-res-animo { background: linear-gradient(150deg, #4f46e5, #4338ca); box-shadow: 0 22px 40px -22px #4338ca; }
@keyframes swp-res { 0% { opacity: 0; transform: scale(.85) } 100% { opacity: 1; transform: none } }
.swp-res-icono { display: grid; place-items: center; width: clamp(3rem, 18cqw, 5rem); aspect-ratio: 1; border-radius: 50%; background: rgb(255 255 255 / .22); }
.swp-res-icono svg { width: 60%; height: 60%; }
.swp-res-frase { margin: 0; font-weight: 900; line-height: 1.1; font-size: clamp(1.6rem, 10cqw, 3rem); }
.swp-res-resto { margin: 0; font-weight: 800; font-size: clamp(1.05rem, 5.4cqw, 1.7rem); opacity: .95; }
.swp-res-explica { margin: .5rem 0 0; max-width: 36rem; border-radius: 1rem; background: #ffffff; color: #0f172a; padding: .55rem .9rem; font-weight: 700; line-height: 1.3; font-size: clamp(.9rem, 3.6cqw, 1.15rem); }
.swp-res-avance { max-width: 16rem; margin-top: .25rem; }
.swp-res-avance .avance-auto-barra { background: #ffffff; box-shadow: none; }
.swp-auto { display: block; height: 5px; width: 50%; margin-top: .6rem; border-radius: 999px; background: rgb(255 255 255 / .9); transform-origin: left; animation: swp-auto ${AUTO_MS}ms linear forwards; }
@keyframes swp-auto { from { transform: scaleX(0) } to { transform: scaleX(1) } }

/* Portales (botones Falso / Verdadero): tintados, se llenan de color al arrastrar la tarjeta hacia ellos */
.swp-portal { position: relative; overflow: hidden; isolation: isolate; display: flex; align-items: center; justify-content: center; gap: .6rem; min-height: clamp(4.25rem, 11dvh, 5.5rem); border-radius: 1.4rem; font-weight: 900; font-size: 1.3rem; cursor: pointer; transition: transform .12s, opacity .2s;
  background: var(--sup); border: 2px solid var(--borde); box-shadow: 0 14px 26px -18px var(--k); color: var(--k7); }
.swp-portal::before { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(160deg, var(--k), var(--k7)); opacity: var(--q); will-change: opacity; }
.swp-portal-izq { grid-area: izq; --k: #f43f5e; --k7: #be123c; --borde: #fecdd3; --sup: #fff1f2; --q: var(--ql); }
.swp-portal-der { grid-area: der; --k: #10b981; --k7: #047857; --borde: #a7f3d0; --sup: #ecfdf5; --q: var(--qr); }
:root.oscuro .swp-portal-izq { --sup: #2a1620; --borde: #7f1d3a; --k7: #fda4af; }
:root.oscuro .swp-portal-der { --sup: #10261f; --borde: #0f5f47; --k7: #6ee7b7; }
.swp-portal { color: color-mix(in srgb, #ffffff calc(var(--q) * 120%), var(--k7)); }
.swp-p-icono { display: grid; place-items: center; width: 2.5rem; height: 2.5rem; border-radius: 50%; background: color-mix(in srgb, var(--k) 18%, transparent); transform: scale(calc(1 + var(--q) * .25)); transition: transform .1s ease-out; }
.swp-p-icono svg { width: 70%; height: 70%; }
.swp-portal:hover:not(:disabled) { transform: translateY(-2px); }
.swp-portal:active:not(:disabled) { transform: translateY(1px) scale(.98); }
.swp-portal:disabled { opacity: .55; cursor: default; }
.swp-portal:focus-visible { outline: 3px solid #1a76fa; outline-offset: 2px; }
@media (orientation: landscape) and (min-width: 600px) {
  .swp-portal { flex-direction: column; gap: .5rem; font-size: clamp(.95rem, 2.2vw, 1.5rem); }
  .swp-p-icono { width: clamp(2.6rem, 40%, 5rem); height: auto; aspect-ratio: 1; }
}
@media (orientation: landscape) and (max-height: 500px) { .swp-p-texto { font-size: .95rem; } }

.swp-sacude { animation: swp-sacude .4s ease-in-out; }
@keyframes swp-sacude { 0%, 100% { transform: none } 20% { transform: translateX(-8px) } 40% { transform: translateX(7px) } 60% { transform: translateX(-5px) } 80% { transform: translateX(3px) } }

/* Vuelo: estela de color hacia el portal, golpe en el portal, icono del resultado que rebota (verdadero) o se mece (falso). */
.swp-estela { position: absolute; z-index: 2; top: 50%; height: clamp(1.4rem, 14cqh, 3.2rem); width: 62%; margin-top: calc(clamp(1.4rem, 14cqh, 3.2rem) / -2); border-radius: 999px; opacity: 0; pointer-events: none; }
.swp-v-izq .swp-estela { left: 0; transform-origin: right center; background: linear-gradient(270deg, rgb(244 63 94 / .55), transparent); animation: swp-estela .5s ease-out; }
.swp-v-der .swp-estela { right: 0; transform-origin: left center; background: linear-gradient(90deg, rgb(16 185 129 / .55), transparent); animation: swp-estela .5s ease-out; }
@keyframes swp-estela { 0% { opacity: 0; transform: scaleX(.1); } 30% { opacity: 1; } 100% { opacity: 0; transform: scaleX(1); } }
.swp-golpe { animation: swp-golpe .5s cubic-bezier(.3,1.5,.5,1) .15s; }
@keyframes swp-golpe { 0% { transform: scale(1); } 35% { transform: scale(1.1); box-shadow: 0 0 0 10px color-mix(in srgb, var(--k) 35%, transparent); } 100% { transform: none; box-shadow: 0 14px 26px -18px var(--k); } }
.swp-res-ok .swp-res-icono { animation: swp-sello .55s cubic-bezier(.3,1.6,.5,1) .1s backwards; }
.swp-res-animo .swp-res-icono { animation: swp-mece .7s ease-in-out .1s; }
@keyframes swp-sello { 0% { transform: scale(.2) rotate(-60deg); } 100% { transform: none; } }
@keyframes swp-mece { 0%, 100% { transform: rotate(0); } 25% { transform: rotate(-14deg); } 55% { transform: rotate(11deg); } 80% { transform: rotate(-5deg); } }
@media (max-width: 640px) { .tarjeta.swp { padding: .3rem; } }
@media (orientation: landscape) and (max-height: 500px) { .swp-hud { top: .35rem; } .swp-mesa { inset: 2.3rem 0 .4rem; } .swp-pila { height: 100%; } .swp-texto { font-size: clamp(1.1rem, min(5cqw, 11cqh), 1.9rem); } .swp-escena { grid-template-columns: clamp(4.5rem, 13%, 9rem) minmax(0, 1fr) clamp(4.5rem, 13%, 9rem); } }

@media (prefers-reduced-motion: reduce) {
  .swp-carta, .swp-sacude, .swp-resultado, .swp-estela, .swp-golpe, .swp-res-icono { animation: none !important; }
}
`;
