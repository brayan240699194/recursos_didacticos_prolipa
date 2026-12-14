import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Clock, Keyboard, Minus, Plus, X } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { AvanceAuto, FinJuego, InicioJuego, Marcador, msAvance } from './comun.jsx';
import {
  INTENTOS_RONDA,
  MODOS,
  anguloHorario,
  anguloMinutero,
  clave,
  configDe,
  evaluarRespuesta,
  explicacionRonda,
  generarPartida,
  horaInicial,
  moverHora,
  moverMinutos,
  nombreHora,
  pasoMinutos,
  pistaRonda,
  puntosReloj,
} from '../../dominio/juegos/relojLogica.js';

// El reloj
// Aprender la hora con un reloj de manecillas. Los ejercicios se generan solos; el docente elige el modo y el nivel.
//   - leer:  reloj con una hora → «¿qué hora marca?» (opciones digitales)
//   - poner: se pide una hora → el niño mueve las manecillas con los botones (hora y minutos)
// Cada ronda da 2 intentos: tras el primer error hay una pista; tras el segundo se muestra la respuesta y se explica.
// Los aciertos cuentan al primer intento. Diseño: reloj grande a la izquierda y botones a la derecha (celular: debajo), sin scroll.
//
// { tipo: "reloj", titulo?, instruccion?, modo?: "mixto"|"leer"|"poner",
//   nivel?: "hora"|"media"|"cuartos"|"cinco"|"minuto", rondas?: 3..15 }

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

const textoVoz = (r) => (r.tipo === 'poner' ? `Pon el reloj en ${nombreHora(r.hora)}` : r.pregunta);

/** Hora digital grande («3:30»). */
const Digital = ({ hora, className = '' }) => <span className={`rl-digital ${className}`} aria-label={nombreHora(hora)}>{clave(hora)}</span>;

function Reloj({ hora, celebra }) {
  return (
    <svg viewBox="0 0 100 100" className={`rl-reloj ${celebra ? 'rl-celebra' : ''}`} role="img" aria-label={`Reloj: ${nombreHora(hora)}`}>
      <circle cx="50" cy="50" r="47" className="rl-cara" />
      {Array.from({ length: 60 }, (_, i) => {
        const g = (i * 6 * Math.PI) / 180;
        const grande = i % 5 === 0;
        const r1 = grande ? 40.5 : 43;
        return <line key={i} x1={50 + 45 * Math.sin(g)} y1={50 - 45 * Math.cos(g)} x2={50 + r1 * Math.sin(g)} y2={50 - r1 * Math.cos(g)} className={grande ? 'rl-marca-g' : 'rl-marca'} />;
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const n = i + 1;
        const g = (n * 30 * Math.PI) / 180;
        return <text key={n} x={50 + 33 * Math.sin(g)} y={50 - 33 * Math.cos(g)} className="rl-num" textAnchor="middle" dominantBaseline="central">{n}</text>;
      })}
      <line x1="50" y1="50" x2="50" y2="26" className="rl-horario" style={{ transform: `rotate(${anguloHorario(hora)}deg)` }} />
      <line x1="50" y1="54" x2="50" y2="12" className="rl-minutero" style={{ transform: `rotate(${anguloMinutero(hora)}deg)` }} />
      <circle cx="50" cy="50" r="3" className="rl-centro" />
    </svg>
  );
}

export default function ElReloj({ actividad, onComplete }) {
  const cfg = useMemo(() => configDe(actividad), [actividad]);
  const tactil = useMemo(esTactil, []);
  const paso = pasoMinutos(cfg.nivel);

  const [fase, setFase] = useState('inicio');
  const [partida, setPartida] = useState(0);
  const rondas = useMemo(() => generarPartida(cfg), [cfg, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [intento, setIntento] = useState(1);
  const [estado, setEstado] = useState('responder');
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [puesta, setPuesta] = useState({ h: 12, m: 0 }); // poner: la hora que marcan las manecillas
  const [probadas, setProbadas] = useState([]);
  const [revelada, setRevelada] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const botonSeguir = useRef(null);

  const ronda = rondas[i];

  useEffect(() => {
    if (fase !== 'juego' || !ronda) return;
    setIntento(1);
    setEstado('responder');
    setPuesta(horaInicial(ronda.hora, cfg.nivel));
    setProbadas([]);
    setRevelada(false);
    setAviso(null);
    setResultado(null);
  }, [fase, i, partida]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (estado !== 'resuelta') return undefined;
    const t = setTimeout(() => botonSeguir.current?.focus({ preventScroll: true }), 40);
    return () => clearTimeout(t);
  }, [estado]);

  const ganar = () => {
    const nuevaRacha = racha + 1;
    const p = puntosReloj({ intento, racha: nuevaRacha });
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
    if (ronda.tipo === 'leer') setProbadas((p) => [...p, valor]);
    if (intento < INTENTOS_RONDA) {
      setIntento((n) => n + 1);
      setAviso(pistaRonda(ronda, valor));
      return;
    }
    setFallos((f) => f + 1);
    setRevelada(true);
    if (ronda.tipo === 'poner') setPuesta(ronda.hora);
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
    if (estado === 'responder' && !probadas.includes(k)) responder(k);
  };

  const mover = (que, d) => {
    if (estado !== 'responder') return;
    sonar('click');
    setAviso(null);
    setPuesta((p) => (que === 'h' ? moverHora(p, d) : moverMinutos(p, d, paso)));
  };

  const siguiente = () => {
    if (estado !== 'resuelta') return;
    if (i + 1 >= rondas.length) return setFase('fin');
    setI(i + 1);
  };

  // Teclado: 1-4 eligen · ↑↓ horas · ←→ minutos · Enter comprueba o avanza
  useEffect(() => {
    if (fase !== 'juego' || !ronda) return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, button, a')) return;
      if (/^[1-4]$/.test(e.key) && estado === 'responder' && ronda.tipo === 'leer') {
        const k = Number(e.key) - 1;
        if (k < ronda.opciones.length) {
          e.preventDefault();
          elegir(k);
        }
      } else if (ronda.tipo === 'poner' && estado === 'responder' && e.key.startsWith('Arrow')) {
        e.preventDefault();
        if (e.key === 'ArrowUp') mover('h', 1);
        else if (e.key === 'ArrowDown') mover('h', -1);
        else if (e.key === 'ArrowRight') mover('m', 1);
        else mover('m', -1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (estado === 'resuelta') siguiente();
        else if (ronda.tipo === 'poner') responder(puesta);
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
        icono={Clock}
        titulo={actividad.titulo || 'El reloj'}
        instruccion={actividad.instruccion || 'Aprende a leer la hora y a poner el reloj.'}
        color="#0891b2"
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
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { puntos, mejorRacha, fallos, modo: cfg.modo, nivel: cfg.nivel } })}
      />
    );

  if (!ronda) return null;
  const resuelta = estado === 'resuelta';
  const ultima = i + 1 >= rondas.length;
  const poner = ronda.tipo === 'poner';
  const horaReloj = poner ? puesta : ronda.hora;
  const estadoOpcion = (k) => (resuelta && k === ronda.correcta && (revelada || resultado?.ok) ? 'rl-bien' : probadas.includes(k) ? 'rl-mal' : '');

  const control = (que, etiqueta) => (
    <div className="rl-control">
      <span className="rl-control-t">{etiqueta}</span>
      <button type="button" onClick={() => mover(que, -1)} aria-label={`Menos ${etiqueta.toLowerCase()}`} className="rl-mas"><Minus className="size-6" aria-hidden="true" /></button>
      <button type="button" onClick={() => mover(que, 1)} aria-label={`Más ${etiqueta.toLowerCase()}`} className="rl-mas"><Plus className="size-6" aria-hidden="true" /></button>
    </div>
  );

  return (
    <div className="tarjeta rl" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <div className="rl-marcador [&>div]:mb-2!">
        <Marcador puntos={puntos} combo={racha} progreso={`${i + 1}/${rondas.length}`} />
      </div>

      <div className="rl-pregunta flex items-center gap-2 rounded-2xl px-2.5 py-1.5">
        <BotonEscuchar texto={textoVoz(ronda)} etiqueta="Escuchar la pregunta" />
        {ronda.tipo === 'poner' ? (
          <p className="rl-cinta flex-1 text-lg font-black sm:text-xl">
            Pon el reloj en <Digital hora={ronda.hora} className="rl-cinta-hora" />
          </p>
        ) : (
          <p className="flex-1 text-lg font-black sm:text-xl">{ronda.pregunta}</p>
        )}
        <span className="text-sm font-extrabold text-suave tabular-nums" aria-label={`Intento ${intento} de ${INTENTOS_RONDA}`}>
          Intento {Math.min(intento, INTENTOS_RONDA)}/{INTENTOS_RONDA}
        </span>
      </div>

      <div className="rl-escena">
        <div className="rl-lado">
          <div className="escenario" style={{ '--ratio': 1, '--max': '30rem' }}>
            <div className="rl-figura"><Reloj hora={horaReloj} celebra={resuelta && resultado?.ok} /></div>
          </div>
        </div>

        <div className="rl-panel">
          {resuelta ? (
            <div className="rl-entra flex flex-col gap-2">
              <p role="status" aria-live="assertive" className={`flex items-center justify-center gap-2 text-center text-base leading-tight font-black ${resultado.ok ? 'rl-verde' : 'rl-rojo'}`}>
                {resultado.ok ? <Check className="size-6 shrink-0" aria-hidden="true" /> : <X className="size-6 shrink-0" aria-hidden="true" />} {resultado.texto}
              </p>
              <p className="rl-explica rounded-xl p-2 text-center text-sm font-bold">💡 {resultado.explicacion}</p>
              <AvanceAuto ref={botonSeguir} ultima={ultima} ms={msAvance(resultado.explicacion)} onAvanzar={siguiente} />
            </div>
          ) : (
            <>
              <p role="status" aria-live="assertive" className={`rl-estado font-black ${poner ? 'rl-estado-poner' : ''} ${aviso ? 'rl-rojo' : 'text-suave'}`}>
                {aviso || (poner ? '' : 'La manecilla corta es la hora; la larga, los minutos.')}
              </p>

              {!poner && (
                <div className="rl-opciones">
                  {ronda.opciones.map((o, k) => (
                    <button key={clave(o)} type="button" onClick={() => elegir(k)} disabled={probadas.includes(k)} aria-label={`Opción ${k + 1}: ${nombreHora(o)}`} className={`rl-opcion ${estadoOpcion(k)}`}>
                      {!tactil && <span className="rl-tecla" aria-hidden="true">{k + 1}</span>}
                      <Digital hora={o} />
                    </button>
                  ))}
                </div>
              )}

              {poner && (
                <>
                  <div className="rl-tu">
                    <span>Tu reloj marca</span>
                    <Digital hora={puesta} />
                  </div>
                  <div className="rl-controles">
                    {control('h', 'Hora')}
                    {paso > 0 && control('m', 'Minutos')}
                  </div>
                  <Boton tamano="lg" variante="exito" onClick={() => responder(puesta)} className="w-full">✓ Comprobar</Boton>
                </>
              )}

              {!tactil && (
                <p className="rl-pista flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
                  <Keyboard className="size-4" aria-hidden="true" /> {poner ? '↑↓ horas · ←→ minutos · Enter comprueba' : `Teclas 1 a ${ronda.opciones.length}`}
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
.rl { --rl-lienzo: #ecfeff; --rl-borde: #67e8f9; --rl-pregunta: #ecfeff; --rl-cara: #ffffff; --rl-tinta: #0f172a; --rl-marca: #64748b; --rl-verde: #047857; --rl-rojo: #b91c1c; --rl-tarjeta: #ffffff; --rl-explica: #fef3c7; --rl-horario: #0e7490; --rl-minutero: #ea580c; }
:root.oscuro .rl { --rl-lienzo: #131f22; --rl-borde: #1f6f7d; --rl-pregunta: #16262a; --rl-cara: #1c2a2e; --rl-tinta: #f1f5f9; --rl-marca: #94a3b8; --rl-verde: #6ee7b7; --rl-rojo: #fca5a5; --rl-tarjeta: #1a2528; --rl-explica: #3a2f12; --rl-horario: #22d3ee; --rl-minutero: #fb923c; }
.rl-pregunta { background: var(--rl-pregunta); }
.rl-verde { color: var(--rl-verde); } .rl-rojo { color: var(--rl-rojo); }
.rl-explica { background: var(--rl-explica); }
.rl button:focus-visible { outline: 3px solid #0891b2; outline-offset: 2px; }

.rl-figura { padding: .25rem; border: 2px solid var(--rl-borde); border-radius: 1.5rem; background: var(--rl-lienzo); }
.rl-reloj { display: block; width: 100%; height: auto; }
.rl-cara { fill: var(--rl-cara); stroke: var(--rl-tinta); stroke-width: 2.4; }
.rl-marca { stroke: var(--rl-marca); stroke-width: .5; } .rl-marca-g { stroke: var(--rl-tinta); stroke-width: 1.2; stroke-linecap: round; }
.rl-num { fill: var(--rl-tinta); font-size: 9px; font-weight: 900; font-family: inherit; }
.rl-horario, .rl-minutero { transform-origin: 50px 50px; stroke-linecap: round; transition: transform .35s ease; }
.rl-horario { stroke: var(--rl-horario); stroke-width: 4.6; } .rl-minutero { stroke: var(--rl-minutero); stroke-width: 2.8; }
.rl-centro { fill: var(--rl-tinta); }
.rl-celebra { animation: rl-pop .5s ease-out; }

.rl-digital { font-weight: 900; font-size: 2.2rem; line-height: 1; font-variant-numeric: tabular-nums; letter-spacing: .02em; }

.rl-panel { display: flex; flex-direction: column; gap: .5rem; }
.rl-estado { display: flex; align-items: center; justify-content: center; min-height: 3rem; text-align: center; font-size: 1rem; line-height: 1.2; }
.rl-opciones { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
.rl-opcion { position: relative; display: flex; align-items: center; justify-content: center; min-height: 4.6rem; padding: .35rem; border: 2px solid var(--rl-borde); border-radius: 1rem; background: var(--rl-tarjeta); color: inherit; transition: transform .12s, border-color .12s; }
.rl-opcion:not(:disabled):hover { transform: translateY(-2px); border-color: #0891b2; }
.rl-bien { border-color: #10b981 !important; box-shadow: 0 0 0 3px #10b98155; }
.rl-mal { opacity: .55; border-color: #f43f5e; text-decoration: line-through; }
.rl-tecla { position: absolute; top: .25rem; left: .3rem; display: flex; align-items: center; justify-content: center; width: 1.3rem; height: 1.3rem; border-radius: .4rem; background: #0f172a; color: #fff; font-size: .72rem; font-weight: 900; }
.rl-objetivo { display: flex; align-items: center; justify-content: center; gap: 1rem; padding: .5rem; border: 2px solid var(--rl-borde); border-radius: 1rem; background: var(--rl-tarjeta); }
.rl-controles { display: flex; gap: .5rem; }
.rl-controles > * { flex: 1; }
.rl-control { display: grid; grid-template-columns: 1fr 1fr; align-items: center; gap: .3rem; font-weight: 900; }
.rl-control-t { grid-column: 1 / -1; text-align: center; font-size: .85rem; line-height: 1; }
.rl-mas { display: flex; align-items: center; justify-content: center; height: 2.8rem; border: 2px solid var(--rl-borde); border-radius: .9rem; background: var(--rl-tarjeta); color: inherit; transition: transform .12s, border-color .12s; }
.rl-mas:not(:disabled):hover { border-color: #0891b2; } .rl-mas:active { transform: scale(.94); }
.rl-pista { display: none; }

/* Disposición: igual que «Fracciones» (celular vertical: reloj arriba y botones debajo; ancho o celular horizontal: lado a lado) */
.rl-escena { --reservado: 33rem; display: flex; flex-direction: column; gap: .5rem; margin-top: .5rem; }
.rl-lado { min-width: 0; flex: 1; }
.rl-escena .escenario { max-width: max(9rem, min(var(--max, 30rem), calc((100dvh - var(--reservado)) * var(--ratio, 1)))); }
@media (min-width: 768px), (orientation: landscape) and (max-height: 520px) {
  .rl-escena { --reservado: 17.5rem; flex-direction: row; align-items: center; gap: 1rem; }
  .rl-panel { width: 17rem; flex-shrink: 0; }
}
@media (min-width: 768px) and (min-height: 521px) {
  /* Pantallas anchas: dos columnas en toda la tarjeta. El dibujo a la izquierda con todo el alto libre
     (--alto-libre, de useEscenarioLibre) y a la derecha el marcador, la pregunta y las respuestas. */
  .rl:has(> .rl-escena) { display: grid; grid-template-columns: auto minmax(17rem, 24rem); grid-template-rows: repeat(7, auto) 1fr; justify-content: center; column-gap: 2rem; }
  .rl:has(> .rl-escena) > * { grid-column: 2; min-width: 0; }
  .rl > .rl-escena { display: contents; }
  .rl > .rl-escena > .rl-lado { grid-column: 1; grid-row: 1 / span 8; align-self: center; }
  .rl > .rl-escena > .rl-panel { width: auto; align-self: start; margin-top: .5rem; }
  .rl > .rl-escena .escenario { width: min(calc((var(--alto-libre, calc(100dvh - 12rem)) - 1rem) * var(--ratio, 1)), calc(100vw - 34rem)); max-width: none; margin: 0; }
  .rl-estado { min-height: 4rem; font-size: 1.1rem; }
  .rl-pista { display: flex; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) {
  .rl-escena { --reservado: 15rem; }
  .rl-marcador { display: none; }
  .rl-pregunta { padding-block: .1rem; }
  .rl-panel { gap: .35rem; }
  .rl-estado { min-height: 1.25rem; font-size: .85rem; }
  .rl-opcion { min-height: 3rem; }
  .rl-opciones { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .3rem; }
  .rl-opciones .rl-tecla { display: none; }
  .rl-opciones .rl-digital { font-size: 1.15rem; }
  .rl-objetivo { padding: .2rem; gap: .6rem; } .rl-objetivo .rl-digital { font-size: 1.5rem; }
  .rl-controles { gap: .3rem; }
  .rl-control-t { font-size: .75rem; }
  .rl-objetivo p { display: none; }
  .rl-mas { height: 2rem; }
  .rl-objetivo .rl-digital { font-size: 1.3rem; }
  .rl-estado { min-height: 1rem; }
  .rl-panel > button { min-height: 2.4rem !important; }
  .rl-panel > button { min-height: 2.6rem !important; }
}
/* Tema infantil: turquesa «tiempo» + naranja sol. Reloj con marco de color, botones tipo juego. */
.tarjeta.rl { --rl-cara: #fffbeb; --rl-horario: #0369a1; --rl-minutero: #ea580c; background: linear-gradient(160deg, #ecfeff 0%, #fefce8 60%, #fff7ed 100%); border: 2px solid #99f6e4; }
:root.oscuro .tarjeta.rl { background: linear-gradient(160deg, #10282b 0%, #262515 70%, #2a2118 100%); border-color: #0f766e; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.rl { background: linear-gradient(160deg, #ecfeff 0%, #fefce8 60%, #fff7ed 100%) !important; border: 2px solid #99f6e4 !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.rl { background: linear-gradient(160deg, #10282b 0%, #262515 70%, #2a2118 100%) !important; border-color: #0f766e !important; }
.rl .rl-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.tarjeta.rl .rl-pregunta { background: #0f766e; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #0f766e; }
.rl .rl-pregunta span { color: #ccfbf1; }
.rl .rl-pregunta button { background: #fff; color: #0d9488; }
.tarjeta.rl .rl-figura { background-color: #fff; background-image: radial-gradient(#99f6e4 1.6px, transparent 1.6px); background-size: 20px 20px; border: 2px solid #2dd4bf; box-shadow: 0 11px 24px -9px #14b8a6; }
:root.oscuro .tarjeta.rl .rl-figura { background-color: #1a2528; background-image: radial-gradient(#1f4f52 1.6px, transparent 1.6px); border-color: #0f766e; box-shadow: 0 11px 24px -9px #115e59; }
.tarjeta.rl .rl-cara { stroke: #0d9488; stroke-width: 3.6; }
:root.oscuro .tarjeta.rl .rl-cara { stroke: #2dd4bf; }
.tarjeta.rl .rl-num { font-size: 10px; }
.tarjeta.rl .rl-horario { stroke-width: 5.4; } .tarjeta.rl .rl-minutero { stroke-width: 3.4; }
.rl .rl-centro { fill: #f97316; stroke: #fff; stroke-width: 1.2; }
.tarjeta.rl .rl-panel, .vista-completa .ajuste-caja > .modo-juego > .rl .rl-panel { background: #fff; border: 2px solid #fdba74; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #fb923c; padding: .75rem; }
:root.oscuro .tarjeta.rl .rl-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .rl .rl-panel { background: #23262b; border-color: #9a3412; box-shadow: 0 9px 20px -7px #7c2d12; }
.rl .rl-estado:not(.rl-rojo) { color: #0f766e; }
:root.oscuro .rl .rl-estado:not(.rl-rojo) { color: #5eead4; }
.rl .rl-opcion { --k: #0d9488; border-color: var(--k); border-width: 2px; border-radius: 1.25rem; background: color-mix(in srgb, var(--k) 14%, var(--rl-tarjeta)); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
.rl .rl-opcion:nth-child(4n+2) { --k: #f97316; } .rl .rl-opcion:nth-child(4n+3) { --k: #8b5cf6; } .rl .rl-opcion:nth-child(4n+4) { --k: #ec4899; }
.rl .rl-opcion:not(:disabled):hover { transform: translateY(-3px); background: color-mix(in srgb, var(--k) 26%, var(--rl-tarjeta)); border-color: var(--k); }
.rl .rl-opcion:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.rl .rl-opcion.rl-bien { background: #15803d; border-color: #15803d !important; box-shadow: 0 8px 18px -6px #15803d; color: #fff; }
.rl .rl-opcion.rl-mal { opacity: .45; box-shadow: none; }
.rl .rl-digital { font-size: 2.5rem; }
.rl .rl-estado-poner { min-height: 2.4rem; } .rl .rl-estado-poner:empty { display: none; }
/* La hora que hay que poner va dentro de la cinta, en una pastilla blanca bien visible */
.rl .rl-cinta { display: flex; align-items: center; flex-wrap: wrap; gap: .2rem .55rem; }
.rl .rl-cinta .rl-cinta-hora { font-size: 2.1rem; padding: .1rem .65rem; border-radius: .9rem; background: #fff; color: #ea580c; box-shadow: 0 7px 16px -5px #fdba74; }
.rl .rl-tu { display: flex; align-items: center; justify-content: center; gap: .6rem; padding: .3rem .6rem; border: 2px solid #99f6e4; border-radius: 1rem; background: #f0fdfa; font-weight: 900; color: #0f766e; }
.rl .rl-tu .rl-digital { font-size: 1.7rem; color: #0f766e; }
:root.oscuro .rl .rl-tu { background: #10282b; border-color: #0f766e; color: #5eead4; } :root.oscuro .rl .rl-tu .rl-digital { color: #5eead4; }
.rl .rl-mas { --k: #0d9488; border-width: 2px; border-radius: 1rem; height: 3.2rem; box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); border-color: var(--k); background: color-mix(in srgb, var(--k) 16%, var(--rl-tarjeta)); }
/* Hora = azul como la manecilla corta; Minutos = naranja como la larga */
.rl .rl-controles > :nth-child(1) { --k: var(--rl-horario); } .rl .rl-controles > :nth-child(2) { --k: var(--rl-minutero); }
.rl .rl-controles .rl-control-t { color: var(--k); font-size: 1.1rem; }
.rl .rl-controles .rl-mas { height: 3.6rem; }
.rl .rl-mas:not(:disabled):hover { border-color: var(--k); } .rl .rl-mas:active { transform: translateY(2px); box-shadow: none; }
.rl .rl-panel > button { font-size: 1.3rem; }
@media (max-width: 640px) {
  .tarjeta.rl { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .tarjeta.rl { border-radius: 0; border-width: 0 !important; }
  .tarjeta.rl .rl-figura { padding: 0; border-width: 2px; }
  .tarjeta.rl .rl-panel { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .rl .rl-tu { padding: .1rem .4rem; font-size: .75rem; } .rl .rl-tu .rl-digital { font-size: 1.2rem; } .rl .rl-opcion, .rl .rl-mas { box-shadow: none; } .rl .rl-digital { font-size: 1.3rem; } }
@keyframes rl-pop { 0% { transform: scale(1) } 40% { transform: scale(1.05) } 100% { transform: scale(1) } }
@keyframes rl-entra { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
.rl-entra { animation: rl-entra .25s ease-out; }
@media (prefers-reduced-motion: reduce) { .rl-celebra, .rl-entra, .rl-opcion, .rl-mas, .rl-horario, .rl-minutero { animation: none; transition: none; } }
`;
