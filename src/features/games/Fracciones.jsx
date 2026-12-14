import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Equal, Eraser, Keyboard, Pizza, X } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { AvanceAuto, FinJuego, InicioJuego, Marcador, msAvance } from './comun.jsx';
import {
  INTENTOS_RONDA,
  MODOS,
  clave,
  configDe,
  evaluarRespuesta,
  explicacionRonda,
  generarPartida,
  nombreFraccion,
  partesPintadas,
  pistaRonda,
  puntosFraccion,
} from '../../dominio/juegos/fraccionesLogica.js';

// Fracciones
// Aprender fracciones con figuras (pizza y barra). Los ejercicios se generan solos; el docente elige el modo,
// la figura y hasta qué denominador llegar (o escribe las fracciones que quiere practicar).
//   - leer:     figura con partes pintadas → «¿qué fracción está pintada?» (opciones)
//   - pintar:   se pide una fracción → el niño pinta esas partes
//   - comparar: dos figuras → ¿cuál es mayor?, o «son iguales»
// Cada ronda da 2 intentos: tras el primer error hay una pista; tras el segundo se muestra la respuesta.
// Al terminar cada ronda se explica con las palabras y la figura. Los aciertos cuentan al primer intento.
// Diseño: figura grande a la izquierda y opciones/botones a la derecha (en celulares, debajo), sin scroll.
//
// { tipo: "fracciones", titulo?, instruccion?, modo?: "mixto"|"leer"|"pintar"|"comparar",
//   figura?: "mixta"|"pizza"|"barra", maxDenominador?: 3..12, rondas?: 3..15, fracciones?: ["1/2", "3/4"] }

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

const textoVoz = (r) => (r.tipo === 'pintar' ? `Pinta ${nombreFraccion(r)}` : r.pregunta);

/** Fracción escrita en vertical: número de arriba, raya y número de abajo. */
function Frac({ num, den, className = '' }) {
  return (
    <span className={`fr-frac ${className}`} aria-label={nombreFraccion({ num, den })}>
      <span>{num}</span>
      <span className="fr-raya" aria-hidden="true" />
      <span>{den}</span>
    </span>
  );
}

const sector = (i, n, r = 46, cx = 50, cy = 50) => {
  const ang = (k) => ((-90 + (360 * k) / n) * Math.PI) / 180;
  const p = (a) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M${cx} ${cy} L${p(ang(i))} A${r} ${r} 0 ${360 / n > 180 ? 1 : 0} 1 ${p(ang(i + 1))} Z`;
};

/**
 * Figura dividida en `den` partes iguales. `pintadas` es un número (las primeras) o una lista de true/false.
 * Con `onToggle` las partes se pueden tocar (también con Enter o espacio).
 */
function Figura({ figura, den, pintadas, onToggle, estado = '' }) {
  const on = (i) => (Array.isArray(pintadas) ? !!pintadas[i] : i < pintadas);
  const partes = Array.from({ length: den }, (_, i) => i);
  const props = (i) =>
    onToggle
      ? {
          role: 'button',
          tabIndex: 0,
          'aria-label': `Parte ${i + 1} de ${den}, ${on(i) ? 'pintada' : 'sin pintar'}`,
          'aria-pressed': on(i),
          onClick: () => onToggle(i),
          onKeyDown: (e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              onToggle(i);
            }
          },
          className: `fr-parte ${on(i) ? 'fr-on' : 'fr-off'}`,
        }
      : { className: on(i) ? 'fr-on' : 'fr-off' };
  return figura === 'pizza' ? (
    <svg viewBox="0 0 100 100" className={`fr-fig fr-pizza ${estado}`} role={onToggle ? 'group' : 'img'} aria-label={onToggle ? 'La pizza: toca las partes para pintarlas' : `Pizza dividida en ${den} partes, ${pintadas} pintadas`}>
      <circle cx="50" cy="50" r="48.5" className="fr-borde" />
      {partes.map((i) => (
        <path key={i} d={sector(i, den)} {...props(i)} />
      ))}
    </svg>
  ) : (
    <svg viewBox="0 0 100 34" className={`fr-fig fr-barra ${estado}`} role={onToggle ? 'group' : 'img'} aria-label={onToggle ? 'La barra: toca las partes para pintarlas' : `Barra dividida en ${den} partes, ${pintadas} pintadas`}>
      {partes.map((i) => (
        <rect key={i} x={(i * 96) / den + 2} y="3" width={96 / den} height="28" {...props(i)} />
      ))}
      <rect x="2" y="3" width="96" height="28" rx="1.5" className="fr-borde" />
    </svg>
  );
}

export default function Fracciones({ actividad, onComplete }) {
  const cfg = useMemo(() => configDe(actividad), [actividad]);
  const tactil = useMemo(esTactil, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [partida, setPartida] = useState(0);
  const rondas = useMemo(() => generarPartida(cfg), [cfg, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [intento, setIntento] = useState(1);
  const [estado, setEstado] = useState('responder'); // responder | resuelta
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [seleccion, setSeleccion] = useState([]); // pintar: true/false por parte
  const [probadas, setProbadas] = useState([]); // opciones ya probadas y equivocadas
  const [revelada, setRevelada] = useState(false); // se muestra la respuesta correcta
  const [aviso, setAviso] = useState(null); // pista tras el primer error
  const [resultado, setResultado] = useState(null); // { ok, texto, explicacion }
  const [confeti, setConfeti] = useState(0);
  const botonSeguir = useRef(null);

  const ronda = rondas[i];

  // Cada ronda nueva empieza limpia
  useEffect(() => {
    if (fase !== 'juego' || !ronda) return;
    setIntento(1);
    setEstado('responder');
    setSeleccion(Array.from({ length: ronda.den || 0 }, () => false));
    setProbadas([]);
    setRevelada(false);
    setAviso(null);
    setResultado(null);
  }, [fase, i, partida]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al resolverse, el foco va a «Siguiente» (Enter avanza)
  useEffect(() => {
    if (estado !== 'resuelta') return undefined;
    const t = setTimeout(() => botonSeguir.current?.focus({ preventScroll: true }), 40);
    return () => clearTimeout(t);
  }, [estado]);

  const ganar = () => {
    const nuevaRacha = racha + 1;
    const p = puntosFraccion({ intento, racha: nuevaRacha });
    setPuntos((x) => x + p.total);
    if (intento === 1) setAciertos((a) => a + 1);
    setRacha(nuevaRacha);
    setMejorRacha((m) => Math.max(m, nuevaRacha));
    if (nuevaRacha >= 3 && nuevaRacha % 3 === 0) setConfeti((c) => c + 1);
    sonar('correcto');
    vibrar([30, 30, 60]);
    setAviso(null);
    setResultado({ ok: true, texto: `¡Correcto!${nuevaRacha > 1 ? ` · ${nuevaRacha} seguidas` : ''}`, explicacion: explicacionRonda(ronda) });
    setEstado('resuelta');
  };

  const fallar = (valor) => {
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setRacha(0);
    if (ronda.tipo !== 'pintar') setProbadas((p) => [...p, valor]);
    if (intento < INTENTOS_RONDA) {
      setIntento((n) => n + 1);
      setAviso(pistaRonda(ronda, valor));
      return;
    }
    setFallos((f) => f + 1);
    setRevelada(true);
    if (ronda.tipo === 'pintar') setSeleccion(Array.from({ length: ronda.den }, (_, k) => k < ronda.num));
    setAviso(null);
    setResultado({ ok: false, texto: 'Esta vez no salió, ¡mira cómo era!', explicacion: explicacionRonda(ronda) });
    setEstado('resuelta');
  };

  const responder = (valor) => {
    if (estado !== 'responder') return;
    if (evaluarRespuesta(ronda, valor)) ganar();
    else fallar(valor);
  };

  const elegir = (k) => {
    if (estado !== 'responder' || probadas.includes(k)) return;
    responder(k);
  };

  const alternar = (k) => {
    if (estado !== 'responder') return;
    sonar('click');
    setAviso(null);
    setSeleccion((s) => s.map((v, j) => (j === k ? !v : v)));
  };

  const borrar = () => {
    if (estado !== 'responder') return;
    sonar('click');
    setAviso(null);
    setSeleccion((s) => s.map(() => false));
  };

  const siguiente = () => {
    if (estado !== 'resuelta') return;
    if (i + 1 >= rondas.length) return setFase('fin');
    setI(i + 1);
  };

  // Teclado: 1-4 eligen opción · Enter comprueba (pintar) o avanza
  useEffect(() => {
    if (fase !== 'juego' || !ronda) return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, button, a, [role="button"]')) return;
      if (/^[1-4]$/.test(e.key) && estado === 'responder' && ronda.tipo !== 'pintar') {
        const k = Number(e.key) - 1;
        if (k < (ronda.tipo === 'leer' ? ronda.opciones.length : 3)) {
          e.preventDefault();
          elegir(k);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (estado === 'resuelta') siguiente();
        else if (ronda.tipo === 'pintar' && partesPintadas(seleccion) > 0) responder(seleccion);
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const reiniciar = () => {
    setI(0);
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
        icono={Pizza}
        titulo={actividad.titulo || 'Fracciones'}
        instruccion={actividad.instruccion || 'Mira las figuras: lee, pinta y compara fracciones.'}
        color="#ea580c"
        reglas={[`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]]}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={aciertos === rondas.length ? `¡Todas bien!${mejorRacha > 2 ? ` Mejor racha: ${mejorRacha}.` : ''}` : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, fallos, modo: cfg.modo } })}
      />
    );

  if (!ronda) return null;
  const ultima = i + 1 >= rondas.length;
  const resuelta = estado === 'resuelta';
  const comparando = ronda.tipo === 'comparar';
  const ratio = comparando ? (ronda.figura === 'pizza' ? 1.5 : 1.1) : ronda.figura === 'pizza' ? 1 : 2.4;

  const estadoOpcion = (k) => (revelada && k === ronda.correcta ? 'fr-bien' : resuelta && k === ronda.correcta && resultado?.ok ? 'fr-bien' : probadas.includes(k) ? 'fr-mal' : '');
  const etiquetaClave = (k) => (tactil ? null : <span className="fr-tecla" aria-hidden="true">{k + 1}</span>);

  return (
    <div className="tarjeta fr" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <div className="fr-marcador [&>div]:mb-2!">
        <Marcador puntos={puntos} combo={racha} progreso={`${i + 1}/${rondas.length}`} />
      </div>

      <div className="fr-pregunta flex items-center gap-2 rounded-2xl px-2.5 py-1.5">
        <BotonEscuchar texto={textoVoz(ronda)} etiqueta="Escuchar la pregunta" />
        <p className="flex-1 text-lg font-black sm:text-xl">{ronda.pregunta}</p>
        <span className="text-sm font-extrabold text-suave tabular-nums" aria-label={`Intento ${intento} de ${INTENTOS_RONDA}`}>
          Intento {Math.min(intento, INTENTOS_RONDA)}/{INTENTOS_RONDA}
        </span>
      </div>

      <div className="fr-escena">
        {/* Escenario: la figura (o las dos figuras a comparar). Llena el espacio sin pasar del alto de la pantalla */}
        <div className="fr-lado">
          <div className="escenario" style={{ '--ratio': ratio, '--max': comparando ? '44rem' : ronda.figura === 'pizza' ? '30rem' : '40rem' }}>
            {comparando ? (
              <div className={`fr-comparar ${ronda.figura === 'pizza' ? 'fr-lado-a-lado' : ''}`}>
                {[ronda.a, ronda.b].map((f, k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => elegir(k)}
                    disabled={resuelta || probadas.includes(k)}
                    aria-label={`Opción ${k + 1}: ${nombreFraccion(f)}`}
                    className={`fr-carta ${estadoOpcion(k)} ${ronda.figura === 'barra' ? 'fr-carta-barra' : ''}`}
                  >
                    {etiquetaClave(k)}
                    <Figura figura={ronda.figura} den={f.den} pintadas={f.num} />
                    <Frac num={f.num} den={f.den} className="fr-frac-m" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="fr-figura">
                <Figura
                  figura={ronda.figura}
                  den={ronda.den}
                  pintadas={ronda.tipo === 'pintar' ? seleccion : ronda.num}
                  onToggle={ronda.tipo === 'pintar' && !resuelta ? alternar : undefined}
                  estado={resuelta && resultado?.ok ? 'fr-celebra' : ''}
                />
              </div>
            )}
          </div>
        </div>

        <div className="fr-panel">
          {resuelta ? (
            <div className="fr-entra flex flex-col gap-2">
              <p role="status" aria-live="assertive" className={`flex items-center justify-center gap-2 text-center text-base leading-tight font-black ${resultado.ok ? 'fr-verde' : 'fr-rojo'}`}>
                {resultado.ok ? <Check className="size-6 shrink-0" aria-hidden="true" /> : <X className="size-6 shrink-0" aria-hidden="true" />} {resultado.texto}
              </p>
              <p className="fr-explica rounded-xl p-2 text-center text-sm font-bold">💡 {resultado.explicacion}</p>
              <AvanceAuto ref={botonSeguir} ultima={ultima} ms={msAvance(resultado.explicacion)} onAvanzar={siguiente} />
            </div>
          ) : (
            <>
              <p role="status" aria-live="assertive" className={`fr-estado font-black ${aviso ? 'fr-rojo' : 'text-suave'}`}>
                {aviso || (
                  <span className="fr-ayuda">
                    <span>{ronda.tipo === 'pintar' ? 'Toca las partes para pintarlas' : comparando ? 'Mira cuánto está pintado' : 'Cuenta las partes de la figura'}</span>
                    <span className="fr-ayuda-op">{ronda.tipo === 'pintar' ? `${ronda.num} de ${ronda.den} partes` : comparando ? 'Toca la figura más grande' : 'pintadas ÷ total'}</span>
                  </span>
                )}
              </p>

              {ronda.tipo === 'leer' && (
                <div className="fr-opciones">
                  {ronda.opciones.map((o, k) => (
                    <button key={clave(o)} type="button" onClick={() => elegir(k)} disabled={probadas.includes(k)} aria-label={`Opción ${k + 1}: ${nombreFraccion(o)}`} className={`fr-opcion ${estadoOpcion(k)}`}>
                      {etiquetaClave(k)}
                      <Frac num={o.num} den={o.den} />
                    </button>
                  ))}
                </div>
              )}

              {ronda.tipo === 'pintar' && (
                <>
                  <div className="fr-objetivo">
                    <Frac num={ronda.num} den={ronda.den} />
                    <div className="text-left leading-tight">
                      <p className="text-base font-black">{nombreFraccion(ronda)}</p>
                      <p className="text-sm font-bold text-suave tabular-nums">Pintadas: {partesPintadas(seleccion)} de {ronda.den}</p>
                    </div>
                  </div>
                  <div className="fr-botones">
                    <Boton tamano="lg" variante="exito" onClick={() => responder(seleccion)} disabled={partesPintadas(seleccion) === 0} className="w-full">
                      ✓ Comprobar
                    </Boton>
                    <Boton tamano="sm" variante="secundario" onClick={borrar} disabled={partesPintadas(seleccion) === 0} className="min-h-12! w-full">
                      <Eraser className="size-5" aria-hidden="true" /> Borrar
                    </Boton>
                  </div>
                </>
              )}

              {comparando && (
                <button type="button" onClick={() => elegir(2)} disabled={probadas.includes(2)} className={`fr-opcion fr-iguales ${estadoOpcion(2)}`}>
                  {etiquetaClave(2)}
                  <Equal className="size-6" aria-hidden="true" /> Son iguales
                </button>
              )}

              {!tactil && (
                <p className="fr-pista flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
                  <Keyboard className="size-4" aria-hidden="true" /> {ronda.tipo === 'pintar' ? 'Tab y Espacio pintan · Enter comprueba' : 'Teclas 1 a ' + (comparando ? 3 : ronda.opciones.length)}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Tema infantil: ámbar «pizza» + celeste/violeta. */
.tarjeta.fr { background: linear-gradient(160deg, #fffbeb 0%, #fff7ed 55%, #f5f3ff 100%); border: 3px solid #fde68a; }
:root.oscuro .tarjeta.fr { background: linear-gradient(160deg, #35290f 0%, #2d2016 60%, #241d3a 100%); border-color: #b45309; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.fr { background: linear-gradient(160deg, #fffbeb 0%, #fff7ed 55%, #f5f3ff 100%) !important; border: 3px solid #fde68a !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.fr { background: linear-gradient(160deg, #35290f 0%, #2d2016 60%, #241d3a 100%) !important; border-color: #b45309 !important; }
.fr-marcador .chip { background: #fde047; color: #713f12; border: 2px solid #facc15; font-weight: 900; }
.fr .fr-pregunta { background: #d97706; color: #fff; border-radius: 1.25rem; box-shadow: 0 4px 0 #b45309; }
.fr .fr-pregunta span { color: #fef3c7; } .fr .fr-pregunta button { background: #fff; color: #d97706; }
.fr .fr-figura { background-color: #fffdf0; background-image: radial-gradient(#fde68a 1.6px, transparent 1.6px); background-size: 20px 20px; border: 4px solid #fbbf24; box-shadow: 0 7px 0 #f59e0b; }
:root.oscuro .fr .fr-figura { background-color: #e8e6d6; background-image: radial-gradient(#d6d0a8 1.6px, transparent 1.6px); border-color: #d97706; box-shadow: 0 7px 0 #92400e; }
.fr .fr-panel { background: #fff; border: 3px solid #c4b5fd; border-radius: 1.5rem; box-shadow: 0 5px 0 #8b5cf6; padding: .75rem; }
:root.oscuro .fr .fr-panel { background: #23262b; border-color: #6d28d9; box-shadow: 0 5px 0 #4c1d95; }
.fr .fr-estado:not(.fr-rojo) { color: #b45309; } :root.oscuro .fr .fr-estado:not(.fr-rojo) { color: #fcd34d; }
.fr-ayuda { display: flex; flex-direction: column; align-items: center; gap: .15rem; line-height: 1.15; font-weight: 900; }
.fr-ayuda-op { font-size: 1.15em; padding: 0 .75rem; border-radius: .75rem; background: #fef3c7; color: #92400e; }
:root.oscuro .fr-ayuda-op { background: #4a3512; color: #fcd34d; }
.fr .fr-opcion, .fr .fr-carta { --k: #d97706; border-color: var(--k); border-width: 3px; border-radius: 1.25rem; background: color-mix(in srgb, var(--k) 12%, var(--fr-tarjeta)); box-shadow: 0 4px 0 color-mix(in srgb, var(--k) 70%, transparent); }
.fr .fr-opcion:nth-child(4n+2), .fr .fr-carta:nth-child(4n+2) { --k: #8b5cf6; } .fr .fr-opcion:nth-child(4n+3) { --k: #0ea5e9; } .fr .fr-opcion:nth-child(4n+4) { --k: #ec4899; }
.fr .fr-opcion:not(:disabled):hover, .fr .fr-carta:not(:disabled):hover { background: color-mix(in srgb, var(--k) 24%, var(--fr-tarjeta)); border-color: var(--k); }
.fr .fr-opcion:not(:disabled):active, .fr .fr-carta:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.fr .fr-opcion.fr-bien, .fr .fr-carta.fr-bien { background: #22c55e; border-color: #15803d !important; box-shadow: 0 4px 0 #15803d; color: #fff; }
.fr .fr-opcion.fr-mal, .fr .fr-carta.fr-mal { opacity: .45; box-shadow: none; }
.fr .fr-objetivo { border: 3px solid #fcd34d; background: #fffbeb; border-radius: 1.25rem; }
:root.oscuro .fr .fr-objetivo { background: #3a2f12; border-color: #b45309; }
.fr-pizza .fr-on { fill: #f97316; } .fr-barra .fr-on { fill: #14b8a6; }
.fr-pizza .fr-off, .fr-barra .fr-off { fill: #fef3c7; }
.fr .fr-fig { --fr-linea: #92400e; }
@media (max-width: 640px) {
  .tarjeta.fr { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .tarjeta.fr { border-radius: 0; border-width: 0 !important; }
  .fr .fr-figura { padding: 0; border-width: 3px; }
  .fr .fr-panel { padding: .4rem; gap: .35rem; }
  /* Celular: todo más compacto para que la figura tenga lugar y no se amontone con la consigna. */
  .fr .fr-pregunta { padding-block: .3rem; }
  .fr .fr-pregunta p { font-size: 1rem; line-height: 1.15; }
  .fr-marcador { margin-bottom: -.25rem; }
  .fr .fr-estado { min-height: 0; font-size: .9rem; }
  .fr .fr-ayuda > span:first-child { display: none; }
  .fr .fr-opcion { min-height: 3.4rem; }
  .fr .fr-opciones { gap: .4rem; }
  .fr .fr-opciones .fr-frac { font-size: 1.5rem; }
  .fr .fr-objetivo { padding: .25rem; gap: .6rem; }
  .fr .fr-objetivo .fr-frac { font-size: 1.5rem; }
  .fr .fr-iguales { min-height: 2.6rem; }
  .fr .fr-carta { padding: .3rem; gap: .2rem; }
  .fr .fr-frac-m { font-size: 1.3rem; }
  .fr .fr-botones { grid-template-columns: 1.4fr 1fr; }
  .fr .fr-botones button { min-height: 2.8rem !important; }
  .modo-juego .fr > .fr-escena > .fr-lado { min-height: 7rem; }
}
.fr { --fr-lienzo: #fff7ed; --fr-borde: #fdba74; --fr-pregunta: #fff7ed; --fr-off: #fff1dc; --fr-linea: #c2410c; --fr-verde: #047857; --fr-rojo: #b91c1c; --fr-tarjeta: #ffffff; --fr-explica: #fef3c7; }
:root.oscuro .fr { --fr-lienzo: #231a14; --fr-borde: #7c4a25; --fr-pregunta: #2d2016; --fr-off: #3a2a1c; --fr-linea: #fb923c; --fr-verde: #6ee7b7; --fr-rojo: #fca5a5; --fr-tarjeta: #2a2018; --fr-explica: #3a2f12; }
.fr-pregunta { background: var(--fr-pregunta); }
.fr-verde { color: var(--fr-verde); }
.fr-rojo { color: var(--fr-rojo); }
.fr-explica { background: var(--fr-explica); }
.fr button:focus-visible, .fr .fr-parte:focus-visible { outline: 3px solid #ea580c; outline-offset: 2px; }

/* Figuras */
.fr-fig { display: block; width: 100%; height: auto; overflow: visible; }
.fr-pizza .fr-on { fill: #f59e0b; } .fr-barra .fr-on { fill: #14b8a6; }
.fr-off { fill: var(--fr-off); }
.fr-pizza path, .fr-barra rect:not(.fr-borde) { stroke: var(--fr-linea); stroke-width: 1.1; stroke-linejoin: round; }
.fr-borde { fill: none; stroke: var(--fr-linea); stroke-width: 1.6; }
.fr-pizza .fr-borde { stroke-width: 2.4; }
.fr-parte { cursor: pointer; transition: fill .12s, transform .12s; transform-box: fill-box; transform-origin: center; }
.fr-parte:hover { filter: brightness(.96); }
.fr-parte:active { transform: scale(.97); }
.fr-figura { padding: .25rem; border: 2px solid var(--fr-borde); border-radius: 1.5rem; background: var(--fr-lienzo); }
.fr-celebra { animation: fr-pop .5s ease-out; }

/* Fracción en vertical */
.fr-frac { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; min-width: 2.6rem; font-weight: 900; font-size: 2.1rem; line-height: 1.05; font-variant-numeric: tabular-nums; }
.fr-frac-m { font-size: 1.7rem; }
.fr-raya { display: block; align-self: stretch; height: 4px; margin: .12rem 0; border-radius: 2px; background: currentColor; }

/* Comparar */
.fr-comparar { display: grid; grid-template-columns: 1fr; gap: .5rem; }
.fr-comparar.fr-lado-a-lado { grid-template-columns: 1fr 1fr; gap: .75rem; }
.fr-carta { position: relative; display: flex; flex-direction: column; align-items: center; gap: .35rem; padding: .6rem; border: 2px solid var(--fr-borde); border-radius: 1.25rem; background: var(--fr-tarjeta); color: inherit; transition: transform .12s, border-color .12s; }
.fr-carta-barra { flex-direction: row; justify-content: space-between; gap: 1rem; }
.fr-carta-barra .fr-fig { flex: 1; }
.fr-carta:not(:disabled):hover { transform: translateY(-2px); border-color: #ea580c; }
.fr-carta:disabled { cursor: default; }

/* Opciones */
.fr-panel { display: flex; flex-direction: column; gap: .5rem; }
.fr-estado { display: flex; align-items: center; justify-content: center; min-height: 3rem; text-align: center; font-size: 1rem; line-height: 1.2; }
.fr-opciones { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
.fr-opcion { position: relative; display: flex; align-items: center; justify-content: center; gap: .5rem; min-height: 4.6rem; padding: .35rem; border: 2px solid var(--fr-borde); border-radius: 1rem; background: var(--fr-tarjeta); color: inherit; font-weight: 900; transition: transform .12s, border-color .12s; }
.fr-opcion:not(:disabled):hover { transform: translateY(-2px); border-color: #ea580c; }
.fr-iguales { min-height: 3rem; font-size: 1.05rem; }
.fr-bien { border-color: #10b981 !important; box-shadow: 0 0 0 3px #10b98155; }
.fr-mal { opacity: .55; border-color: #f43f5e; text-decoration: line-through; }
.fr-tecla { position: absolute; top: .25rem; left: .3rem; display: flex; align-items: center; justify-content: center; width: 1.3rem; height: 1.3rem; border-radius: .4rem; background: #0f172a; color: #fff; font-size: .72rem; font-weight: 900; }
.fr-objetivo { display: flex; align-items: center; justify-content: center; gap: 1rem; padding: .5rem; border: 2px solid var(--fr-borde); border-radius: 1rem; background: var(--fr-tarjeta); }
.fr-botones { display: grid; grid-template-columns: 1fr; gap: .5rem; }
.fr-pista { display: none; }

/* Disposición. Por defecto (celular en vertical): escenario arriba y opciones debajo.
   «Ancho» (768 px o más, o celular en horizontal): escenario a la izquierda y panel a la derecha.
   «Bajo» (poco alto): más compacto. --reservado = alto que ocupa el resto de la pantalla. */
.fr-escena { --reservado: 31.5rem; display: flex; flex-direction: column; gap: .5rem; margin-top: .5rem; }
.fr-lado { min-width: 0; flex: 1; }
.fr-escena .escenario { max-width: max(9rem, min(var(--max, 36rem), calc((100dvh - var(--reservado)) * var(--ratio, 1)))); }
@media (min-width: 768px), (orientation: landscape) and (max-height: 520px) {
  .fr-escena { --reservado: 17.5rem; flex-direction: row; align-items: center; gap: 1rem; }
  .fr-panel { width: 17rem; flex-shrink: 0; }
}
@media (min-width: 768px) and (min-height: 521px) {
  /* Pantallas anchas: dos columnas en toda la tarjeta. El dibujo a la izquierda con todo el alto libre
     (--alto-libre, de useEscenarioLibre) y a la derecha el marcador, la pregunta y las respuestas. */
  .fr:has(> .fr-escena) { display: grid; grid-template-columns: minmax(17rem, 26rem) minmax(0, 1fr); grid-template-rows: auto auto; align-content: center; column-gap: 1.5rem; }
  .fr:has(> .fr-escena) > * { grid-column: 1; min-width: 0; }
  .fr > .fr-escena { display: contents; }
  .fr > .fr-escena > .fr-lado { grid-column: 2; grid-row: 1 / span 8; align-self: start; }
  .fr > .fr-escena > .fr-panel { width: auto; grid-row: 3 / span 6; align-self: stretch; justify-content: center; margin-top: .5rem; }
  /* El dibujo (o las dos figuras) ocupa todo el ancho y el alto libre; la figura se centra y escala dentro. */
  .modo-juego .fr > .fr-escena > .fr-lado { height: calc(var(--alto-libre, calc(100dvh - 12rem)) - 1rem); }
  .modo-juego .fr > .fr-escena > .fr-lado .escenario { width: 100%; height: 100%; max-width: none; aspect-ratio: auto; margin: 0; }
  .fr .escenario > .fr-figura, .fr .escenario > .fr-comparar { height: 100%; }
  .fr .fr-figura { display: flex; align-items: center; justify-content: center; }
  .fr .fr-figura > .fr-fig { height: 100%; width: 100%; }
  .fr .fr-comparar { align-content: center; }
  .fr-estado { min-height: 4rem; font-size: 1.1rem; }
  .fr-pista { display: flex; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) {
  .fr-escena { --reservado: 15rem; }
  .fr-pregunta { padding-block: .1rem; }
  .fr-objetivo .fr-frac { font-size: 1.3rem; }
  .fr-carta { padding: .35rem; gap: .15rem; }
  .fr-frac-m { font-size: 1.25rem; }
  .fr-marcador { display: none; }
  .fr-estado { min-height: 1.25rem; font-size: .85rem; }
  .fr-panel { gap: .35rem; }
  .fr-opcion { min-height: 3rem; }
  .fr-opciones { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .3rem; }
  .fr-opciones .fr-tecla { display: none; }
  .fr-opciones .fr-frac { font-size: 1.25rem; min-width: 0; }
  .fr-iguales { min-height: 2.5rem; }
  .fr-frac { font-size: 1.4rem; }
  .fr-objetivo { padding: .25rem; gap: .6rem; }
  .fr-botones { grid-template-columns: 1.4fr 1fr; }
  .fr-botones button { min-height: 2.75rem !important; }
}
@keyframes fr-pop { 0% { transform: scale(1) } 40% { transform: scale(1.06) } 100% { transform: scale(1) } }
@keyframes fr-entra { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
.fr-entra { animation: fr-entra .25s ease-out; }
@media (prefers-reduced-motion: reduce) { .fr-celebra, .fr-entra, .fr-parte, .fr-carta, .fr-opcion { animation: none; transition: none; } }
`;
