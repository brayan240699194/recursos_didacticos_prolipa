import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flag } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { fraccionPista, msLectura } from '../../dominio/juegos/carreraLogica.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';

// Carrera de preguntas: tu marcador avanza con cada respuesta correcta; el rival avanza solo con el tiempo.
// Llega primero a la meta. (Mismo formato de preguntas que "opcion-multiple".)
// - Cuenta regresiva 3-2-1 antes de salir.
// - 3 vidas: cada respuesta equivocada quita una (evita contestar al azar a toda velocidad).
// - El rival espera mientras se lee la pregunta (`msLectura`), cuando se pulsa «Escuchar» y mientras se muestra una corrección:
//   el niño que lee despacio no pierde sin fallar. Su avance es continuo (barra clara, sin parpadeos).
// - Al acertar 3 veces seguidas, una frase corta de ánimo junto al marcador (el contador es interno).
// - La puntuación es solo aciertos / total (ganar la carrera da todos los aciertos).
// { tipo: "carrera", titulo, instruccion?, rival?: 8 (segundos que tarda el rival en avanzar), preguntas: [...] }
//
// Diseño (pantalla completa): la tarjeta es solo el tablero. Pista con dos carriles (barras de avance) + pregunta + respuestas, sin
// textos de ayuda (las teclas A–D o 1–4 las dice la franja «Cómo se responde»). En horizontal, la pista y la pregunta van a la
// izquierda y las respuestas, grandes, a la derecha; en vertical van apiladas y las respuestas se reparten el alto que sobra.
const COLORES_OP = ['#dc2626', '#2563eb', '#d97706', '#15803d'];
const LETRAS = ['A', 'B', 'C', 'D'];

function teclaAOpcion(tecla, n) {
  const t = String(tecla || '').toLowerCase();
  let k = -1;
  if (/^[1-4]$/.test(t)) k = Number(t) - 1;
  else if (/^[a-d]$/.test(t)) k = t.charCodeAt(0) - 97;
  return k >= 0 && k < n ? k : -1;
}

/** Carril de avance: una barra que se llena hasta el marcador; la del rival avanza sin saltos. */
function Carril({ nombre, fraccion, clase, ms, lider }) {
  return (
    <div className={`rc-carril ${clase}${lider ? ' rc-lider' : ''}`}>
      <span className="rc-nombre">{nombre}</span>
      <div className="rc-via" role="progressbar" aria-label={nombre} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fraccion * 100)} style={{ '--ms': `${ms}ms` }}>
        <span className="rc-relleno" style={{ width: `calc(var(--rc-v) + (100% - var(--rc-v)) * ${fraccion})` }} />
        <span className="rc-marca" style={{ left: `calc((100% - var(--rc-v)) * ${fraccion})` }}>
          <span key={fraccion} className="rc-impulso" />
        </span>
      </div>
      <Flag className="rc-meta" aria-hidden="true" />
    </div>
  );
}

export default function Race({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const total = actividad.preguntas.length;
  const segRival = actividad.rival ?? 8;
  const [fase, setFase] = useState('inicio');
  const [etapa, setEtapa] = useState('cuenta'); // cuenta | jugar
  const [cuenta, setCuenta] = useState(3);
  const [partida, setPartida] = useState(0);
  const preguntas = useMemo(() => mezclar(actividad.preguntas), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [yo, setYo] = useState(0);
  const [rival, setRival] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [aviso, setAviso] = useState(null); // { tipo, texto }: solo el cierre de la carrera
  const [seguidas, setSeguidas] = useState(0);
  const [animo, setAnimo] = useState('');
  const p = preguntas[i % total];
  // Las opciones se barajan en cada pregunta (la correcta no siempre queda en el mismo lugar)
  const opciones = useMemo(() => mezclar(p.opciones.map((texto, k) => ({ texto, k }))), [p, i]);
  const pausaRival = useRef(false); // corrección en pantalla
  const esperaHasta = useRef(0); // lectura o escucha de la pregunta (marca de tiempo)
  const timers = useRef(new Set());
  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Cuenta regresiva 3-2-1-¡Ya!
  useEffect(() => {
    if (fase !== 'juego' || etapa !== 'cuenta') return undefined;
    if (cuenta <= 0) {
      sonar('luz');
      setEtapa('jugar');
      return undefined;
    }
    sonar('paso');
    const t = setTimeout(() => setCuenta((c) => c - 1), 700);
    return () => clearTimeout(t);
  }, [fase, etapa, cuenta]);

  // Cada pregunta nueva da tiempo de lectura al estudiante: el rival espera
  useEffect(() => {
    if (fase === 'juego' && etapa === 'jugar') esperaHasta.current = performance.now() + msLectura(p.pregunta);
  }, [fase, etapa, i, p]);
  const escuchando = () => {
    esperaHasta.current = Math.max(esperaHasta.current, performance.now() + msLectura(p.pregunta));
  };

  // El rival avanza con el tiempo, en pasos pequeños (se detiene al leer, al escuchar, con una corrección o con la pestaña oculta)
  const msPaso = (segRival * 1000) / 4;
  useEffect(() => {
    if (fase !== 'juego' || etapa !== 'jugar') return undefined;
    const id = setInterval(() => {
      if (document.hidden || pausaRival.current || performance.now() < esperaHasta.current) return;
      setRival((r) => r + 0.25);
    }, msPaso);
    return () => clearInterval(id);
  }, [fase, etapa, msPaso, partida]);

  const terminado = yo >= total || rival >= total || vidas <= 0;
  useEffect(() => {
    if (fase === 'juego' && terminado) {
      setAviso(yo >= total ? { tipo: 'ok', texto: '¡Meta!' } : vidas <= 0 ? { tipo: 'mal', texto: '¡Se acabaron las vidas!' } : { tipo: 'mal', texto: 'El rival llegó a la meta' });
      const t = setTimeout(() => setFase('fin'), 900);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [terminado, fase]); // eslint-disable-line react-hooks/exhaustive-deps

  const responder = (k) => {
    if (eleccion !== null || fase !== 'juego' || etapa !== 'jugar' || terminado) return;
    setEleccion(k);
    const ok = k === p.correcta;
    const seg = seguidasTras(seguidas, ok);
    setSeguidas(seg);
    if (ok) {
      const frase = animoPorSeguidas(seg);
      setAnimo(frase);
      sonar('whoosh'); sonar('moneda');
      esperar(() => sonar('correcto'), 100);
      vibrar(40);
      setYo((y) => y + 1);
      setAciertos((a) => a + 1);
      esperar(() => {
        setEleccion(null);
        setAnimo('');
        setI((n) => n + 1);
      }, frase ? 1000 : 550);
    } else {
      sonar('incorrecto');
      vibrar([90, 50, 90]);
      setFallos((f) => f + 1);
      const v = vidas - 1;
      setVidas(v);
      pausaRival.current = true;
      if (v > 0)
        esperar(() => {
          pausaRival.current = false;
          setEleccion(null);
          setI((n) => n + 1);
        }, p.explicacion ? 2600 : 1600);
    }
  };

  // Teclado: 1-4 / A-D
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      const pos = teclaAOpcion(e.key, opciones.length);
      if (pos < 0) return;
      e.preventDefault();
      responder(opciones[pos].k);
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    setCuenta(3);
    setEtapa('cuenta');
    setFase('juego');
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    pausaRival.current = false;
    setI(0);
    setYo(0);
    setRival(0);
    setVidas(maxVidas);
    setAciertos(0);
    setFallos(0);
    setEleccion(null);
    setAviso(null);
    setSeguidas(0);
    setAnimo('');
    setPartida((n) => n + 1);
    empezar();
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Flag}
        titulo={actividad.titulo || 'Carrera de preguntas'}
        instruccion={actividad.instruccion || 'Cada respuesta correcta te acerca a la meta. Llega antes que el rival. Toca la respuesta o pulsa su tecla (A–D o 1–4).'}
        color="#c2410c"
        reglas={[`${total} pasos hasta la meta`, `El rival avanza cada ${segRival} s`, `${maxVidas} vidas`, 'Teclas A–D o 1–4']}
        onJugar={empezar}
      />
    );

  if (fase === 'fin') {
    const gane = yo >= total;
    return (
      <FinJuego
        aciertos={gane ? total : Math.min(aciertos, total)}
        total={total}
        mensaje={gane ? '¡Ganaste la carrera!' : vidas <= 0 ? 'Se acabaron las vidas. Puedes intentarlo de nuevo.' : 'El rival llegó primero. Puedes intentarlo de nuevo.'}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos: gane ? total : Math.min(aciertos, total), total, detalle: { gane, fallos, vidas } })
        }
      />
    );
  }

  const mostrar = eleccion !== null;

  return (
    <div className="tarjeta rc">
      <h2 className="sr-only">{actividad.titulo || 'Carrera de preguntas'}</h2>
      <div className="rc-grid">
        <section className="rc-circuito" aria-label={`Vas en el paso ${yo} de ${total}`}>
          <div className="rc-hud">
            <FilaEstandar hechas={yo} total={total} vidas={vidas} maxVidas={maxVidas} etiqueta={`Vas en el paso ${yo} de ${total}`}>
              <span className="rc-animo" role="status" aria-live="polite">
                {animo}
              </span>
            </FilaEstandar>
          </div>
          <Carril nombre="Tú" fraccion={fraccionPista(yo, total)} clase="rc-yo" ms={700} lider={yo > rival} />
          <Carril nombre="Rival" fraccion={fraccionPista(rival, total)} clase="rc-robot" ms={msPaso} lider={rival > yo} />
        </section>

        <section className="std-pregunta rc-pregunta">
          <span className="inline-flex" onClickCapture={escuchando}>
            <BotonEscuchar texto={p.pregunta} lang={actividad.idioma} etiqueta="Escuchar pregunta" className="std-oir" />
          </span>
          <h2 key={i} className="rc-texto rc-entra">
            {p.pregunta}
          </h2>
          {mostrar && eleccion !== p.correcta && p.explicacion && revelarCorrecta() && <p className="rc-explica rc-entra">{p.explicacion}</p>}
        </section>

        <div className="rc-opciones" role="group" aria-label="Respuestas">
          {opciones.map(({ texto: op, k }, pos) => {
            const elegida = eleccion === k;
            const bien = k === p.correcta && (elegida || revelarCorrecta());
            return (
              <button
                key={`${i}-${k}`}
                type="button"
                onClick={() => responder(k)}
                disabled={mostrar || etapa !== 'jugar'}
                aria-label={`${LETRAS[pos]}: ${op}`}
                className={`rc-op ${mostrar && !bien ? 'rc-apaga' : ''} ${mostrar && bien ? 'rc-bien' : ''} ${elegida && !bien ? 'rc-mal' : ''}`}
                style={{ '--k': COLORES_OP[pos % COLORES_OP.length] }}
              >
                <span className="rc-icono" aria-hidden="true">
                  {mostrar && bien ? <Check strokeWidth={3.5} /> : LETRAS[pos]}
                </span>
                <span className="rc-op-texto">{op}</span>
              </button>
            );
          })}
        </div>

        {etapa === 'cuenta' && (
          <div className="rc-cuenta-caja" aria-live="assertive">
            <span key={cuenta} className="rc-cuenta">
              {cuenta > 0 ? cuenta : '¡Ya!'}
            </span>
          </div>
        )}
        {aviso && (
          <p role="status" aria-live="assertive" className={`rc-toast ${aviso.tipo === 'ok' ? 'rc-toast-ok' : 'rc-toast-mal'}`}>
            {aviso.texto}
          </p>
        )}
      </div>
      <style>{CSS_ESTANDAR}</style>
      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Tarjeta: llena el alto libre; el tablero es lo único que se ve (en la vista previa y en la evaluación queda transparente). */
.modo-juego > .tarjeta.rc { --alto-juego: calc(100dvh - 7.5rem); height: var(--alto-juego) !important; min-height: 0 !important; display: flex !important; flex-direction: column; justify-content: stretch !important; overflow: hidden; padding: .45rem; border-radius: 1.6rem; }
.ajuste-caja > .modo-juego > .tarjeta.rc { height: 100% !important; }
@media (orientation: landscape) and (max-height: 500px) { .modo-juego > .tarjeta.rc { --alto-juego: calc(100dvh - 3.5rem); } }
.tarjeta.rc { --std-color: #c2410c; background: #fff7ed; border: 2px solid #fed7aa; }
:root.oscuro .tarjeta.rc { background: #1f1a17; border-color: #9a3412; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.rc { background: transparent !important; border: 0 !important; max-width: none !important; padding: .25rem; }

.rc-grid { position: relative; flex: 1; min-height: 0; display: grid; gap: .55rem; container-type: size; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto minmax(0, 1fr); grid-template-areas: "pista" "pregunta" "opciones"; }
@media (orientation: landscape) and (min-width: 600px) {
  .rc-grid { grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); grid-template-areas: "pista opciones" "pregunta opciones"; gap: .6rem .8rem; }
}

/* Pista: dos carriles */
.rc-circuito { grid-area: pista; display: flex; flex-direction: column; gap: .4rem; padding: .5rem .6rem .6rem; border-radius: 1.4rem; background: #ffffffcc; box-shadow: inset 0 0 0 2px #fed7aa; }
:root.oscuro .rc-circuito { background: #ffffff0d; box-shadow: inset 0 0 0 2px #9a3412; }
.rc-hud { flex: none; }
.rc-animo { flex: 1; min-width: 0; text-align: center; font-weight: 900; font-size: .95rem; color: #047857; min-height: 1.4em; }
:root.oscuro .rc-animo { color: #6ee7b7; }
.rc-carril { --rc-v: clamp(1.9rem, 8cqh, 2.6rem); position: relative; display: flex; align-items: center; gap: .5rem; height: calc(var(--rc-v) + .3rem); }
.rc-nombre { flex: none; width: 3rem; font-size: .9rem; font-weight: 900; color: #475569; }
:root.oscuro .rc-nombre { color: #cbd5e1; }
.rc-via { position: relative; flex: 1; height: 100%; margin-left: 3px; border-radius: 999px; background: #e2e8f0; box-shadow: inset 0 0 0 2px #cbd5e1; }
:root.oscuro .rc-via { background: #273449; box-shadow: inset 0 0 0 2px #334155; }
.rc-relleno { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 999px; transition: width var(--ms, .7s) linear; }
.rc-marca { position: absolute; top: 0; width: var(--rc-v); height: 100%; border-radius: 50%; background: #ffffff; box-shadow: 0 0 0 3px var(--rc-c); transition: left var(--ms, .7s) linear; }
.rc-yo { --rc-c: #c2410c; }
.rc-robot { --rc-c: #475569; }
.rc-yo .rc-relleno { background: #c2410c; }
.rc-robot .rc-relleno { background: #475569; }
:root.oscuro .rc-robot .rc-relleno { background: #94a3b8; }
:root.oscuro .rc-robot { --rc-c: #94a3b8; }
.rc-meta { flex: none; width: 1.4rem; height: 1.4rem; color: #0f172a; }
:root.oscuro .rc-meta { color: #f1f5f9; }

/* Pregunta */
.rc-pregunta { grid-area: pregunta; flex-wrap: wrap; align-content: center; padding: .5rem .7rem .5rem .5rem; border-radius: 1.4rem; }
.rc-pregunta .rc-texto { flex: 1 1 10rem; margin: 0; font-weight: 800; line-height: 1.25; text-wrap: auto; font-size: clamp(1.1rem, min(5cqw, 3.4cqh + 2cqw), 2.1rem); }
.rc-explica { flex-basis: 100%; margin: 0; border-radius: .9rem; background: #ffffff; color: #7c2d12; padding: .4rem .7rem; font-size: clamp(.85rem, 2.6cqw, 1.05rem); font-weight: 700; line-height: 1.3; }
@media (orientation: landscape) and (min-width: 600px) { .rc-pregunta .rc-texto { font-size: clamp(1.3rem, min(3.8cqw, 9cqh), 2.9rem); } }

/* Respuestas: se reparten todo el alto que sobra */
.rc-opciones { grid-area: opciones; min-height: 0; display: grid; gap: .55rem; grid-template-columns: minmax(0, 1fr); grid-auto-rows: minmax(3.4rem, 1fr); }
@media (min-width: 560px) { .rc-opciones { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
@media (orientation: landscape) and (min-width: 600px) { .rc-opciones { grid-template-columns: minmax(0, 1fr); } }
@media (orientation: landscape) and (min-width: 1100px) and (min-height: 480px) { .rc-opciones { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
.rc-op { --k: #2563eb; position: relative; display: flex; align-items: center; gap: .7rem; min-height: 3.4rem; padding: .4rem .8rem; border-radius: 1.2rem; text-align: left; cursor: pointer; color: var(--color-tinta, #0f172a);
  background: linear-gradient(160deg, color-mix(in srgb, var(--k) 10%, #ffffff), #ffffff); border: 2px solid color-mix(in srgb, var(--k) 45%, transparent); transition: transform .15s, box-shadow .15s, opacity .2s, border-color .15s; }
:root.oscuro .rc-op { background: linear-gradient(160deg, color-mix(in srgb, var(--k) 18%, #1f2937), #1f2937); color: #f1f5f9; }
.rc-op:not(:disabled):hover { transform: translateY(-2px); border-color: var(--k); }
.rc-op:not(:disabled):active { transform: translateY(1px) scale(.98); box-shadow: none; }
.rc-op:disabled { cursor: default; }
.rc-icono { flex: none; display: grid; place-items: center; width: clamp(2rem, 9cqh, 2.8rem); aspect-ratio: 1; border-radius: 50%; background: var(--k); color: #ffffff; font-weight: 900; font-size: 1.05rem; }
.rc-icono svg { width: 62%; height: 62%; }
.rc-op-texto { flex: 1; font-weight: 800; line-height: 1.2; overflow-wrap: anywhere; font-size: clamp(1rem, min(4.4cqw, 4.4cqh), 1.5rem); }
@media (orientation: landscape) and (min-width: 600px) { .rc-op-texto { font-size: clamp(1.05rem, min(2.6cqw, 6cqh), 1.7rem); } }
.rc-op.rc-bien { background: linear-gradient(150deg, #059669, #047857); border-color: #047857; color: #ffffff; opacity: 1; }
.rc-op.rc-bien .rc-icono { background: #ffffff33; }
.rc-op.rc-mal { background: linear-gradient(150deg, #fecdd3, #fda4af); border-color: #e11d48; color: #881337; animation: rc-temblor .4s ease-in-out; opacity: 1; }
:root.oscuro .rc-op.rc-mal { background: linear-gradient(150deg, #4c0519, #881337); color: #ffe4e6; }
.rc-op.rc-apaga:not(.rc-mal) { opacity: .4; box-shadow: none; }
@keyframes rc-temblor { 0%, 100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 75% { transform: translateX(6px) } }
@keyframes rc-entra { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
.rc-entra { animation: rc-entra .25s ease-out; }

/* Cuenta regresiva y cierre */
.rc-cuenta-caja { position: absolute; inset: 0; z-index: 5; display: grid; place-items: center; border-radius: 1.4rem; background: #0f172a66; }
.rc-cuenta { font-size: clamp(4rem, 30cqmin, 9rem); font-weight: 900; color: #ffffff; animation: rc-cuenta .7s ease-out; }
@keyframes rc-cuenta { 0% { transform: scale(2); opacity: 0 } 30% { transform: scale(1); opacity: 1 } 100% { transform: scale(.9); opacity: .9 } }
.rc-toast { position: absolute; z-index: 6; left: 50%; top: 50%; translate: -50% -50%; margin: 0; padding: .6rem 1.4rem; border-radius: 999px; font-weight: 900; font-size: clamp(1.1rem, 5cqw, 1.9rem); background: #ffffff; box-shadow: 0 0 0 2px #e2e8f0; animation: rc-entra .25s ease-out; }
.rc-toast-ok { color: #047857; }
.rc-toast-mal { color: #b91c1c; }
@media (max-width: 640px) { .tarjeta.rc { padding: .3rem; } }
/* Pista viva: rayas de carretera que corren, estela brillante, aro de impulso al avanzar, bandera que ondea y correcta que salta con destello. */
@keyframes rc-rayas { to { transform: translateX(-2.4rem); } }
@keyframes rc-brillo { from { transform: translateX(-120%); } to { transform: translateX(260%); } }
@keyframes rc-aro { 0% { transform: scale(.7); opacity: .85; } 100% { transform: scale(2.6); opacity: 0; } }
@keyframes rc-bote { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }
@keyframes rc-ondea { 0%, 100% { transform: rotate(-6deg); } 50% { transform: rotate(8deg); } }
@keyframes rc-lidera { 0%, 100% { box-shadow: 0 0 0 3px var(--rc-c), 0 0 0 3px transparent; } 50% { box-shadow: 0 0 0 3px var(--rc-c), 0 0 0 9px color-mix(in srgb, var(--rc-c) 28%, transparent); } }
@keyframes rc-salta-bien { 0% { transform: scale(1); } 35% { transform: translateY(-9px) scale(1.05); } 70% { transform: translateY(0) scale(.98); } 100% { transform: none; } }
@keyframes rc-destello { from { transform: translateX(-130%) skewX(-18deg); } to { transform: translateX(130%) skewX(-18deg); } }
.rc-via { overflow: hidden; }
.rc-via::before { content: ''; position: absolute; top: 46%; left: 0; width: calc(100% + 2.4rem); height: 3px; background: repeating-linear-gradient(90deg, #94a3b8 0 1.2rem, transparent 1.2rem 2.4rem); opacity: .55; animation: rc-rayas .7s linear infinite; }
.rc-robot .rc-via::before { animation-duration: 1.3s; }
.rc-relleno { overflow: hidden; }
.rc-relleno::after { content: ''; position: absolute; inset: 0; width: 40%; background: linear-gradient(90deg, transparent, rgb(255 255 255 / .55), transparent); animation: rc-brillo 1.6s ease-in-out infinite; }
.rc-marca { animation: rc-bote .5s ease-in-out infinite; }
.rc-marca .rc-impulso { position: absolute; inset: 0; border-radius: 50%; border: 3px solid var(--rc-c); pointer-events: none; animation: rc-aro .6s ease-out forwards; }
.rc-via { overflow: visible; } .rc-via::before { clip-path: inset(0 round 999px); }
.rc-meta { transform-origin: 20% 90%; animation: rc-ondea 1.2s ease-in-out infinite; }
.rc-lider .rc-marca { animation: rc-bote .5s ease-in-out infinite, rc-lidera 1.2s ease-in-out infinite; }
.rc-op.rc-bien { overflow: hidden; animation: rc-salta-bien .55s cubic-bezier(.3,1.4,.5,1); }
.rc-op.rc-bien::after { content: ''; position: absolute; inset: 0; width: 45%; background: linear-gradient(100deg, transparent, rgb(255 255 255 / .5), transparent); pointer-events: none; animation: rc-destello .7s ease-out .1s backwards; }
.rc-op { animation: rc-entra .3s ease-out backwards; }
.rc-op:nth-child(2) { animation-delay: .05s; } .rc-op:nth-child(3) { animation-delay: .1s; } .rc-op:nth-child(4) { animation-delay: .15s; }
.rc-op.rc-mal { animation: rc-temblor .4s ease-in-out; }
@media (prefers-reduced-motion: reduce) {
  .rc-via::before, .rc-relleno::after, .rc-marca, .rc-impulso, .rc-meta, .rc-op, .rc-op::after { animation: none !important; }
  .rc-cuenta, .rc-mal, .rc-entra, .rc-toast { animation: none; }
  .rc-relleno, .rc-marca { transition: none; }
}
`;
