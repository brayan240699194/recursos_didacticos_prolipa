import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Keyboard, Minus, Plus, X } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { AvanceAuto, FinJuego, InicioJuego, Marcador, msAvance } from './comun.jsx';
import { CSS_ESTANDAR, FilaEstandar } from './Estandar.jsx';
import { INTENTOS_RONDA, puntosRonda } from '../../dominio/juegos/rondasComun.js';
import { animoPorSeguidas } from '../../dominio/comun/animo.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';

// Marco común de los juegos «de rondas». Se ocupa de todo lo que se repite:
//   inicio → rondas (2 intentos, pista tras el primer error, explicación al terminar) → resultados,
//   marcador, teclado (Enter avanza) y un diseño sin scroll:
//   escenario a la izquierda y controles a la derecha (celular vertical: uno debajo del otro).
//
// Cada juego solo aporta (objeto `juego`):
//   icono, color, titulo, instruccion, reglas?: [textos]     → pantalla de inicio
//   generar(): rondas                                         → las rondas de la partida (se llama al empezar y al repetir)
//   Ronda: componente({ ronda, ctx })                         → dibuja una ronda con <EscenaJuego>
//   evaluar(ronda, respuesta) → bool · pista?(ronda, respuesta) → texto · explicacion(ronda) → texto
//   pregunta(ronda) → texto · voz?(ronda) → texto leído en voz alta · lang? ('es-EC')
//   correcta?(ronda) → valor de la respuesta buena (para marcarla al terminar) · detalle?: datos extra del intento
//   clase?: clase CSS extra para la tarjeta (un juego puede ponerse su propio tema de colores)
//   estilos?: texto CSS del tema del juego (se inyecta dentro de la tarjeta; p. ej. `cssRondasInfantil` de marcoInfantil.js)
//   avance?: [base, porLetra] en ms: cuánto tarda en pasar sola a la siguiente ronda (por defecto 2600 y 40 por letra de la explicación)
//
// ctx (lo recibe `Ronda`): resuelta, ok, revelada, intento, aviso, probadas, correcta, tactil,
//   responder(valor)  → evalúa; si falla da pista o, al 2.º error, muestra la respuesta
//   terminar(ok)      → cierra la ronda sin usar `evaluar` (juegos con su propia regla, como el ahorcado)
//   resultado / siguiente / ultima / botonSeguir → los usa <EscenaJuego> para la tarjeta de resultado

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

const INICIAL = { intento: 1, probadas: [], revelada: false, aviso: null, resultado: null };

export default function MarcoRondas({ juego, onComplete }) {
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState(juego.empezar ? 'juego' : 'inicio');
  const [partida, setPartida] = useState(0);
  const rondas = useMemo(() => juego.generar(), [partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [s, setS] = useState(INICIAL);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const botonSeguir = useRef(null);

  const ronda = rondas[i];
  const resuelta = !!s.resultado;
  const ultima = i + 1 >= rondas.length;

  useEffect(() => {
    if (!resuelta) return undefined;
    const t = setTimeout(() => botonSeguir.current?.focus({ preventScroll: true }), 40);
    return () => clearTimeout(t);
  }, [resuelta, i]);

  const ganar = () => {
    const nuevaRacha = racha + 1;
    const p = puntosRonda({ intento: s.intento, racha: nuevaRacha });
    setPuntos((x) => x + p.total);
    if (s.intento === 1) setAciertos((a) => a + 1);
    setRacha(nuevaRacha);
    setMejorRacha((m) => Math.max(m, nuevaRacha));
    sonar('correcto');
    vibrar([30, 30, 60]);
    setS((x) => ({ ...x, aviso: null, resultado: { ok: true, texto: animoPorSeguidas(nuevaRacha) || '¡Correcto!', explicacion: juego.explicacion(ronda) } }));
  };

  const perder = () => {
    setFallos((f) => f + 1);
    // En evaluación no se muestra cómo era (ni la explicación que lo delata).
    const ver = revelarCorrecta();
    setS((x) => ({ ...x, aviso: null, revelada: ver, resultado: { ok: false, texto: ver ? 'Esta vez no salió, ¡mira cómo era!' : 'Esta vez no salió. ¡Sigue adelante!', explicacion: ver ? juego.explicacion(ronda) : '' } }));
  };

  const responder = (valor) => {
    if (resuelta) return;
    if (juego.evaluar(ronda, valor)) return ganar();
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setRacha(0);
    if (s.intento < INTENTOS_RONDA) setS((x) => ({ ...x, intento: x.intento + 1, probadas: [...x.probadas, valor], aviso: (revelarCorrecta() && juego.pista?.(ronda, valor)) || 'Casi. ¡Inténtalo otra vez!' }));
    else {
      setS((x) => ({ ...x, probadas: [...x.probadas, valor] }));
      perder();
    }
  };

  const terminar = (ok) => {
    if (resuelta) return;
    if (ok) return ganar();
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setRacha(0);
    perder();
  };

  const siguiente = () => {
    if (!resuelta) return;
    if (ultima) return setFase('fin');
    setS(INICIAL);
    setI(i + 1);
  };

  // Enter avanza cuando la ronda ya terminó
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, button, a')) return;
      if (resuelta) {
        e.preventDefault();
        siguiente();
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const reiniciar = () => {
    setI(0);
    setS(INICIAL);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setFallos(0);
    setPartida((n) => n + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={juego.icono}
        titulo={juego.titulo}
        instruccion={juego.instruccion}
        color={juego.color}
        reglas={juego.reglas || [`${juego.cantidad ?? rondas.length} rondas`, `${INTENTOS_RONDA} intentos por ronda`]}
        extra={juego.extraInicio}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={aciertos === rondas.length ? '¡Todas bien!' : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, fallos, ...(juego.detalle || {}) } })}
      />
    );

  if (!ronda) return <p className="tarjeta text-center font-bold text-suave">Esta actividad no tiene ejercicios para jugar.</p>;

  const Ronda = juego.Ronda;
  const ctx = {
    resuelta,
    ok: !!s.resultado?.ok,
    revelada: s.revelada,
    intento: s.intento,
    aviso: s.aviso,
    probadas: s.probadas,
    correcta: juego.correcta?.(ronda),
    tactil,
    responder,
    terminar,
    resultado: s.resultado,
    siguiente,
    ultima,
    botonSeguir,
    avance: juego.avance,
  };

  return (
    <div className={`tarjeta mj ${juego.clase || ''}`} style={{ '--mj-acento': juego.color, ...(juego.estandar ? { '--std-color': juego.estandar } : null) }} key={partida}>
      {juego.estandar ? (
        // Estándar visual de las plantillas (opt-in con `juego.estandar` = color): avance en segmentos y cinta de pregunta con parlante a la izquierda.
        <>
          <style>{CSS_ESTANDAR}</style>
          <div className="mj-fila-std">
            <FilaEstandar hechas={i} total={rondas.length} etiqueta={`Ejercicio ${i + 1} de ${rondas.length}`} />
          </div>
          <div className="std-pregunta mj-pregunta-std">
            <BotonEscuchar texto={juego.voz ? juego.voz(ronda) : juego.pregunta(ronda)} lang={juego.lang || 'es-EC'} etiqueta="Escuchar la pregunta" className="std-oir" />
            <h2>{juego.pregunta(ronda)}</h2>
            {!juego.sinIntentos && (
              <span className="mj-intento-std tabular-nums" aria-label={`Intento ${s.intento} de ${INTENTOS_RONDA}`}>
                Intento {Math.min(s.intento, INTENTOS_RONDA)}/{INTENTOS_RONDA}
              </span>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="mj-marcador [&>div]:mb-2!">
            <Marcador puntos={puntos} combo={racha} progreso={`${i + 1}/${rondas.length}`} />
          </div>

          <div className="mj-pregunta flex items-center gap-2 rounded-2xl px-2.5 py-1.5">
            <BotonEscuchar texto={juego.voz ? juego.voz(ronda) : juego.pregunta(ronda)} lang={juego.lang || 'es-EC'} etiqueta="Escuchar la pregunta" />
            <p className="flex-1 text-lg font-black sm:text-xl">{juego.pregunta(ronda)}</p>
            {!juego.sinIntentos && (
              <span className="text-sm font-extrabold text-suave tabular-nums" aria-label={`Intento ${s.intento} de ${INTENTOS_RONDA}`}>
                Intento {Math.min(s.intento, INTENTOS_RONDA)}/{INTENTOS_RONDA}
              </span>
            )}
          </div>
        </>
      )}

      <Ronda key={`${partida}-${i}`} ronda={ronda} ctx={ctx} />

      <style>{ESTILOS}</style>
      {juego.estilos && <style>{juego.estilos}</style>}
    </div>
  );
}

/**
 * Disposición de una ronda: `escena` (el dibujo) a la izquierda y los controles (`children`) a la derecha.
 * `ratio` = ancho / alto del dibujo; `max` = ancho máximo del dibujo; `ayuda` = texto bajo el dibujo mientras se responde.
 * `marco={false}` quita el recuadro del dibujo. `alto` (0, 1 o 2) = qué tan alto es el panel de controles: más alto → dibujo más chico para no hacer scroll.
 */
export function EscenaJuego({ ctx, escena, ratio = 1, max = '30rem', ayuda, marco = true, alto = 0, children }) {
  const r = ctx.resultado;
  const lado = useRef(null);
  useEscalaHtml(lado);
  return (
    <div className={`mj-escena ${alto ? `mj-e${alto}` : ''}`}>
      <div className="mj-lado" ref={lado}>
        <div className="escenario" style={{ '--ratio': ratio, '--max': max }}>
          <div className={`${marco ? 'mj-figura' : ''} ${ctx.ok ? 'mj-celebra' : ''}`}>{escena}</div>
        </div>
      </div>
      <div className="mj-panel">
        {ctx.resuelta ? (
          <div className="mj-entra flex flex-col gap-2">
            <p role="status" aria-live="assertive" className={`flex items-center justify-center gap-2 text-center text-base leading-tight font-black ${r.ok ? 'mj-verde' : 'mj-rojo'}`}>
              {r.ok ? <Check className="size-6 shrink-0" aria-hidden="true" /> : <X className="size-6 shrink-0" aria-hidden="true" />} {r.texto}
            </p>
            {r.explicacion ? <p className="mj-explica rounded-xl p-2 text-center text-sm font-bold">{r.explicacion}</p> : null}
            <AvanceAuto ref={ctx.botonSeguir} ultima={ctx.ultima} ms={msAvance(r.explicacion, ctx.avance?.[0], ctx.avance?.[1])} onAvanzar={ctx.siguiente} />
          </div>
        ) : (
          <>
            <p role="status" aria-live="assertive" className={`mj-estado font-black ${ctx.aviso ? 'mj-rojo' : 'text-suave'}`}>
              {ctx.aviso || ayuda}
            </p>
            {children}
          </>
        )}
      </div>
    </div>
  );
}

const MEDIA_ANCHA = '(min-width: 768px) and (min-height: 521px)';
const ZOOM_MAX = 1.9;

/**
 * Pantallas anchas: las escenas hechas con HTML (tarjetas de texto, sudoku, tableros) no crecen solas como
 * un SVG. Se mide su tamaño natural y se agrandan con `zoom` hasta llenar el espacio libre a la izquierda
 * (sin scroll). Las escenas SVG (.mj-svg) ya se ajustan por CSS y no se tocan.
 */
function useEscalaHtml(ref) {
  useEffect(() => {
    const lado = ref.current;
    if (!lado || typeof ResizeObserver === 'undefined' || !window.matchMedia) return undefined;
    const ancha = window.matchMedia(MEDIA_ANCHA);
    let cuadro = 0;
    const ajustar = () => {
      cuadro = 0;
      const tarjeta = lado.closest('.mj');
      const html = !lado.querySelector('.mj-svg, .mj-llena'); // .mj-llena = escena HTML que ya se adapta sola (unidades cq)
      lado.classList.toggle('mj-html', html);
      if (!ancha.matches || !html || !tarjeta) {
        if (lado.style.zoom) lado.style.zoom = '';
        return;
      }
      const z = parseFloat(lado.style.zoom) || 1;
      const r = lado.getBoundingClientRect();
      const natW = r.width / z;
      const natH = r.height / z;
      if (!natW || !natH) return;
      const t = tarjeta.getBoundingClientRect();
      const panel = tarjeta.querySelector('.mj-panel')?.getBoundingClientRect();
      const dispW = (panel ? panel.left - 32 : t.right - 24) - (t.left + 24); // 2rem de separación con el panel
      const dispH = window.innerHeight - t.top - 24 * 2 - 16;
      const nuevo = Math.max(1, Math.min(ZOOM_MAX, dispW / natW, dispH / natH));
      if (Math.abs(nuevo - z) > 0.03) lado.style.zoom = nuevo.toFixed(3);
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(ajustar);
    };
    const ro = new ResizeObserver(pedir);
    ro.observe(lado);
    window.addEventListener('resize', pedir);
    ancha.addEventListener?.('change', pedir);
    pedir();
    return () => {
      cancelAnimationFrame(cuadro);
      ro.disconnect();
      window.removeEventListener('resize', pedir);
      ancha.removeEventListener?.('change', pedir);
    };
  }, [ref]);
}

/**
 * Botones de respuesta. `items`: [{ contenido, aria, valor? }] (valor = lo que recibe `responder`; por defecto, el índice).
 * Las teclas 1–9 eligen en computadoras. `columnas` (por defecto 2) y `compacto` (opciones largas de texto).
 */
export function Opciones({ ctx, items, columnas = 2, texto = false }) {
  const valorDe = (it, k) => it.valor ?? k;
  useEffect(() => {
    if (ctx.resuelta) return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, button, a, [role="button"]') || !/^[1-9]$/.test(e.key)) return;
      const k = Number(e.key) - 1;
      if (k >= items.length || ctx.probadas.includes(valorDe(items[k], k))) return;
      e.preventDefault();
      ctx.responder(valorDe(items[k], k));
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });
  return (
    <div className={`mj-opciones ${texto ? 'mj-opciones-texto' : ''}`} style={{ '--mj-cols': columnas }}>
      {items.map((it, k) => {
        const v = valorDe(it, k);
        const mala = ctx.probadas.includes(v);
        const buena = ctx.resuelta && ctx.correcta !== undefined && (ctx.revelada || ctx.ok) && v === ctx.correcta;
        return (
          <button key={k} type="button" disabled={mala} onClick={() => ctx.responder(v)} aria-label={it.aria} className={`mj-opcion ${buena ? 'mj-bien' : ''} ${mala ? 'mj-mal' : ''}`}>
            {!ctx.tactil && <span className="mj-tecla" aria-hidden="true">{k + 1}</span>}
            {it.contenido}
          </button>
        );
      })}
    </div>
  );
}

/** Pareja de botones − / + con su título (para subir y bajar un valor). */
export function Paso({ etiqueta, onMenos, onMas, deshabilitado = false }) {
  return (
    <div className="mj-paso">
      <span className="mj-paso-t">{etiqueta}</span>
      <button type="button" onClick={onMenos} disabled={deshabilitado} aria-label={`Menos ${etiqueta.toLowerCase()}`} className="mj-mas"><Minus className="size-6" aria-hidden="true" /></button>
      <button type="button" onClick={onMas} disabled={deshabilitado} aria-label={`Más ${etiqueta.toLowerCase()}`} className="mj-mas"><Plus className="size-6" aria-hidden="true" /></button>
    </div>
  );
}

/** Botón verde «Comprobar» a todo el ancho. */
export const Comprobar = ({ onClick, deshabilitado = false, texto = 'Comprobar' }) => (
  <Boton tamano="lg" variante="exito" onClick={onClick} disabled={deshabilitado} className="w-full">{texto}</Boton>
);

/** Recuadro con el valor grande que se está armando (hora, dinero, número…). */
export const Marcado = ({ children, nota }) => (
  <div className="mj-objetivo">
    <span className="mj-grande">{children}</span>
    {nota && <p className="mj-nota text-sm leading-tight font-bold text-suave">{nota}</p>}
  </div>
);

/** Pista de teclado (solo en computadoras). */
export const PistaTeclado = ({ ctx, children }) => (ctx.tactil ? null : (
  <p className="mj-pista flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
    <Keyboard className="size-4" aria-hidden="true" /> {children}
  </p>
));

const ESTILOS = `
.mj { --mj-lienzo: #f8fafc; --mj-borde: #cbd5e1; --mj-pregunta: #f1f5f9; --mj-tarjeta: #ffffff; --mj-tinta: #0f172a; --mj-suave: #64748b; --mj-verde: #047857; --mj-rojo: #b91c1c; --mj-explica: #fef3c7; --mj-off: #e2e8f0; }
:root.oscuro .mj { --mj-lienzo: #1b1d21; --mj-borde: #3b4048; --mj-pregunta: #23262b; --mj-tarjeta: #23262b; --mj-tinta: #f1f5f9; --mj-suave: #94a3b8; --mj-verde: #6ee7b7; --mj-rojo: #fca5a5; --mj-explica: #3a2f12; --mj-off: #32363d; }
.mj-pregunta { background: var(--mj-pregunta); }
.mj-fila-std { margin-bottom: .45rem; }
.mj-pregunta-std { margin-bottom: .1rem; }
.mj-pregunta-std h2 { font-size: clamp(1.05rem, 3.4dvh, 1.6rem); text-wrap: auto; }
.mj-intento-std { flex: none; font-size: .875rem; font-weight: 800; color: #fff; opacity: .9; }
.mj-verde { color: var(--mj-verde); } .mj-rojo { color: var(--mj-rojo); }
.mj-explica { background: var(--mj-explica); }
.mj button:focus-visible, .mj [role="button"]:focus-visible { outline: 3px solid var(--mj-acento, #2563eb); outline-offset: 2px; }
.mj-figura { padding: .25rem; border: 2px solid var(--mj-borde); border-radius: 1.5rem; background: var(--mj-lienzo); }
.mj-celebra { animation: mj-pop .5s ease-out; }
/* Tarjeta de texto de las escenas sin dibujo: llena el recuadro y sus letras escalan con él (unidades cq*). */
.modo-juego .mj-figura { container-type: size; }
.mj-card { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2cqmin; width: 100%; height: 100%; min-height: 9rem; padding: 3cqmin; text-align: center; border-radius: inherit; background: radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--mj-acento, #2563eb) 10%, transparent), transparent 70%); }
.mj-card > * { max-width: 100%; word-break: break-word; }
.mj svg { display: block; max-width: 100%; }
.mj-svg { width: 100%; height: auto; }
.mj-txt { fill: var(--mj-tinta); font-weight: 900; font-family: inherit; }
.mj-tinta { color: var(--mj-tinta); }

.mj-panel { display: flex; flex-direction: column; gap: .5rem; }
.mj-estado { display: flex; align-items: center; justify-content: center; min-height: 3rem; text-align: center; font-size: 1rem; line-height: 1.2; }
.mj-opciones { display: grid; grid-template-columns: repeat(var(--mj-cols, 2), minmax(0, 1fr)); gap: .5rem; }
.mj-opcion { position: relative; display: flex; align-items: center; justify-content: center; gap: .4rem; min-height: 4.2rem; padding: .35rem .5rem; border: 2px solid var(--mj-borde); border-radius: 1rem; background: var(--mj-tarjeta); color: inherit; font-weight: 900; font-size: 1.35rem; line-height: 1.1; transition: transform .12s, border-color .12s; }
.mj-opciones-texto .mj-opcion { min-height: 3.2rem; font-size: 1rem; }
.mj-opcion:not(:disabled):hover { transform: translateY(-2px); border-color: var(--mj-acento); }
.mj-bien { border-color: #10b981 !important; box-shadow: 0 0 0 3px #10b98155; }
.mj-mal { opacity: .55; border-color: #f43f5e; text-decoration: line-through; }
.mj-tecla { position: absolute; top: .2rem; left: .25rem; display: flex; align-items: center; justify-content: center; width: 1.2rem; height: 1.2rem; border-radius: .4rem; background: #0f172a; color: #fff; font-size: .7rem; font-weight: 900; }
.mj-objetivo { display: flex; align-items: center; justify-content: center; gap: 1rem; padding: .5rem; border: 2px solid var(--mj-borde); border-radius: 1rem; background: var(--mj-tarjeta); }
.mj-grande { font-weight: 900; font-size: 2rem; line-height: 1; font-variant-numeric: tabular-nums; }
.mj-pasos { display: flex; gap: .5rem; flex-wrap: wrap; } .mj-pasos > * { flex: 1; min-width: 7rem; }
.mj-paso { display: grid; grid-template-columns: 1fr 1fr; align-items: center; gap: .3rem; font-weight: 900; }
.mj-paso-t { grid-column: 1 / -1; text-align: center; font-size: .85rem; line-height: 1; }
.mj-mas { display: flex; align-items: center; justify-content: center; height: 2.8rem; border: 2px solid var(--mj-borde); border-radius: .9rem; background: var(--mj-tarjeta); color: inherit; transition: transform .12s, border-color .12s; }
.mj-mas:not(:disabled):hover { border-color: var(--mj-acento); } .mj-mas:active { transform: scale(.94); } .mj-mas:disabled { opacity: .4; }
.mj-pista { display: none; }

/* Disposición. Celular vertical: escenario arriba y controles debajo.
   «Ancho» (768 px o más, o celular horizontal): escenario a la izquierda y panel a la derecha.
   «Bajo» (poco alto): más compacto. --reservado = alto que ocupa el resto de la pantalla. */
.mj-escena { --reservado: 31.5rem; display: flex; flex-direction: column; gap: .5rem; margin-top: .5rem; }
.mj-lado { min-width: 0; flex: 1; }
.mj-escena .escenario { max-width: max(9rem, min(var(--max, 30rem), calc((100dvh - var(--reservado)) * var(--ratio, 1)))); }
@media (min-width: 768px), (orientation: landscape) and (max-height: 520px) {
  .mj-escena { --reservado: 17.5rem; flex-direction: row-reverse; align-items: center; gap: 1rem; }
  .mj-panel { width: 17rem; flex-shrink: 0; }
}
@media (min-width: 768px) and (min-height: 521px) {
  /* Pantallas anchas: dos columnas en toda la tarjeta. El dibujo a la derecha con todo el alto libre
     (--alto-libre, de useEscenarioLibre) y a la izquierda el marcador, la pregunta y las respuestas. */
  .mj:has(> .mj-escena) { display: grid; grid-template-columns: minmax(17rem, 26rem) minmax(0, 1fr); grid-template-rows: auto auto; align-content: center; column-gap: 1.5rem; }
  .mj:has(> .mj-escena) > * { grid-column: 1; min-width: 0; }
  .mj > .mj-escena { display: contents; }
  .mj > .mj-escena > .mj-lado { grid-column: 2; grid-row: 1 / span 8; align-self: start; }
  .mj > .mj-escena > .mj-panel { width: auto; grid-row: 3 / span 6; align-self: stretch; justify-content: center; margin-top: .5rem; }
  .mj > .mj-escena .escenario { width: min(calc((var(--alto-libre, calc(100dvh - 12rem)) - 1rem) * var(--ratio, 1)), calc(100vw - 34rem)); max-width: none; margin: 0; }
  /* El dibujo ocupa todo el ancho y el alto libre; el contenido se centra y se escala dentro (excepto las escenas HTML). */
  .modo-juego .mj > .mj-escena > .mj-lado:not(.mj-html) { height: calc(var(--alto-libre, calc(100dvh - 12rem)) - 1rem); }
  .modo-juego .mj > .mj-escena > .mj-lado:not(.mj-html) .escenario { width: 100%; height: 100%; max-width: none; aspect-ratio: auto; }
  /* Escenas HTML: ancho de diseño (--max); useEscalaHtml las agranda con zoom. */
  .mj > .mj-escena > .mj-html .escenario { width: var(--max, 30rem); }
  .mj-estado { min-height: 4rem; font-size: 1.1rem; }
  .mj-pista { display: flex; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) {
  .mj-escena { --reservado: 15rem; }
  .mj-marcador { display: none; }
  .mj-pregunta { padding-block: .1rem; }
  .mj-panel { gap: .35rem; }
  .mj-estado { min-height: 1rem; font-size: .85rem; }
  .mj-opciones { gap: .3rem; }
  .mj-opcion { min-height: 2.6rem; font-size: 1.1rem; padding: .2rem; }
  .mj-opciones-texto .mj-opcion { min-height: 2.3rem; font-size: .85rem; }
  .mj-tecla { display: none; }
  .mj-objetivo { padding: .2rem; gap: .6rem; } .mj-grande { font-size: 1.4rem; } .mj-nota { display: none; }
  .mj-paso-t { font-size: .75rem; } .mj-mas { height: 2rem; }
  .mj-panel > button { min-height: 2.4rem !important; }
}
/* Paneles de controles más altos (alto = 1 o 2): reservan más espacio vertical */
.mj-e1 { --reservado: 35rem; } .mj-e2 { --reservado: 38.5rem; }
@media (min-width: 768px), (orientation: landscape) and (max-height: 520px) { .mj-e1, .mj-e2 { --reservado: 17.5rem; } }
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .mj-e1 { --reservado: 17rem; } .mj-e2 { --reservado: 20.5rem; } }
@keyframes mj-pop { 0% { transform: scale(1) } 40% { transform: scale(1.04) } 100% { transform: scale(1) } }
@keyframes mj-entra { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
.mj-entra { animation: mj-entra .25s ease-out; }
@media (prefers-reduced-motion: reduce) { .mj-celebra, .mj-entra, .mj-opcion, .mj-mas { animation: none; transition: none; } }
`;
