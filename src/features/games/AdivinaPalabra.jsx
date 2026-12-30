import { useEffect, useRef, useState } from 'react';
import { Type } from 'lucide-react';
import MarcoRondas, { EscenaJuego } from './MarcoRondas.jsx';
import { sonar } from '../../ui/sonido.js';
import { ALFABETO, MAX_ERRORES, casilleros, configDe, erroresDe, explicacionRonda, generarPartida, normalizar, probarLetra } from '../../dominio/juegos/ahorcadoLogica.js';
import { revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';

// Adivina la palabra (ahorcado con globos): cada error revienta un globo de un ramo atado a un regalo; con 6 errores
// se pierde la ronda (el regalo cae). Las tildes no cuentan. El docente puede escribir sus palabras, con una pista opcional
// («gato: animal que maúlla»). La pista es la consigna (la cinta azul); el cómo se juega vive en la portada / franja de ayuda.
// { tipo: "ahorcado", titulo?, instruccion?, nivel?: "facil"|"medio"|"dificil", rondas?: 3..15, palabras?: ["gato: animal que maúlla"] }

// Globos del ramo (de izquierda a derecha). El primero en reventar es el de la derecha.
const VOCALES = new Set([...'AEIOU']);
const COLORES = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];
const ATADO = { x: 60, y: 75 }; // donde se juntan los hilos (sobre el regalo)
const GLOBOS = COLORES.map((color, i) => {
  const a = ((-50 + i * 20) * Math.PI) / 180; // abanico de -50° a 50°
  const largo = i === 0 || i === 5 ? 50 : i === 1 || i === 4 ? 54 : 58;
  return { color, x: ATADO.x + largo * Math.sin(a), y: ATADO.y - largo * Math.cos(a) - 3 };
});
const GLOBO = 'M0 -12.5 C8.5 -12.5 11.5 -4 9.2 3 C7.6 8 3.4 11.2 0 12.6 C-3.4 11.2 -7.6 8 -9.2 3 C-11.5 -4 -8.5 -12.5 0 -12.5 Z';
const ESQUIRLAS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ dx: Math.round(Math.cos((k / 8) * Math.PI * 2) * 15), dy: Math.round(Math.sin((k / 8) * Math.PI * 2) * 15) }));

function Escena({ ronda, usadas, perdio }) {
  const errores = erroresDe(ronda.palabra, usadas);
  const cas = casilleros(ronda.palabra, usadas, perdio && revelarCorrecta());
  const restan = MAX_ERRORES - errores;
  const estado = cas.map((c) => (c.visible ? c.letra : 'espacio')).join(', ');
  return (
    <div className="ad-escena">
      <svg viewBox="0 0 120 90" className="mj-svg ad-svg" role="img" aria-label={`${restan} globos de ${MAX_ERRORES}.`} preserveAspectRatio="xMidYMax meet">
        <defs>
          {GLOBOS.map((g, i) => (
            <radialGradient key={i} id={`ad-g${i}`} cx="34%" cy="28%" r="80%">
              <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${g.color} 55%, #fff)` }} />
              <stop offset="0.45" stopColor={g.color} />
              <stop offset="1" style={{ stopColor: `color-mix(in srgb, ${g.color} 72%, #000)` }} />
            </radialGradient>
          ))}
          <linearGradient id="ad-regalo" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#3b8bff" />
            <stop offset="1" stopColor="#1257c9" />
          </linearGradient>
        </defs>
        <g className={perdio ? 'ad-cae' : ''}>
          <g key={`regalo-${errores}`} className={errores ? 'ad-sacude' : ''} transform={`translate(${ATADO.x} ${ATADO.y})`}>
            <rect x="-9" y="-1" width="18" height="14" rx="2.6" fill="url(#ad-regalo)" />
            <rect x="-10.4" y="-3.4" width="20.8" height="5" rx="2" fill="#2f78f0" />
            <rect x="-1.7" y="-3.4" width="3.4" height="16.4" fill="#fde68a" />
            <path d="M0 -3.4 C-5 -9 -9 -4.5 -3 -3.4 M0 -3.4 C5 -9 9 -4.5 3 -3.4" fill="none" stroke="#fde68a" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        </g>
        <g className="ad-racimo">
          {GLOBOS.map((g, i) => {
            const vivo = i < restan; // revienta primero el de la derecha
            return (
              <g key={i}>
                {vivo && <path d={`M${g.x} ${g.y + 14.6} Q${(g.x + ATADO.x) / 2 + (g.x < ATADO.x ? -3 : 3)} ${(g.y + ATADO.y) / 2 + 14} ${ATADO.x} ${ATADO.y - 2}`} fill="none" stroke="#64748b" strokeWidth=".55" opacity=".75" />}
                {vivo ? (
                  <g transform={`translate(${g.x.toFixed(2)} ${g.y.toFixed(2)})`}>
                    <g className="ad-bambolea" style={{ animationDelay: `${-i * 0.45}s` }}>
                      <path d={GLOBO} fill={`url(#ad-g${i})`} />
                      <path d="M-1.8 12.2 L0 15 L1.8 12.2 Z" fill={`color-mix(in srgb, ${g.color} 78%, #000)`} />
                      <ellipse cx="-4" cy="-5.2" rx="1.7" ry="3.2" fill="#fff" opacity=".55" transform="rotate(24 -4 -5.2)" />
                    </g>
                  </g>
                ) : i === restan ? (
                  <g transform={`translate(${g.x.toFixed(2)} ${g.y.toFixed(2)})`} aria-hidden="true">
                    <circle r="11" fill="none" stroke={g.color} strokeWidth="1.4" className="ad-onda" />
                    {ESQUIRLAS.map((e, k) => (
                      <circle key={k} r="1.4" fill={g.color} className="ad-esquirla" style={{ '--dx': `${e.dx}px`, '--dy': `${e.dy}px` }} />
                    ))}
                  </g>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="ad-palabra" style={{ '--n': cas.length }} role="img" aria-label={`Palabra de ${cas.length} letras: ${estado}`}>
        {cas.map((c, i) => (
          <span key={i} className={`ad-casilla ${c.visible ? 'ad-ver' : ''} ${c.visible && !usadas.includes(normalizar(c.letra)) ? 'ad-falta' : ''}`} aria-hidden="true">
            {c.visible ? c.letra : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  const [usadas, setUsadas] = useState([]);
  const perdio = ctx.resuelta && !ctx.ok;

  const probar = (letra) => {
    if (ctx.resuelta) return;
    const r = probarLetra(ronda.palabra, usadas, letra);
    if (r.estado === 'repetida') return;
    setUsadas(r.usadas);
    if (r.estado === 'gano') ctx.terminar(true);
    else if (r.estado === 'perdio') ctx.terminar(false);
    else sonar(r.estado === 'acierto' ? 'click' : 'incorrecto');
  };

  // Un solo oyente de teclado por ronda (lee siempre la versión más reciente de `probar`).
  const teclado = useRef(probar);
  teclado.current = probar;
  useEffect(() => {
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select') || e.key.length !== 1) return;
      const l = normalizar(e.key);
      if (ALFABETO.includes(l)) teclado.current(l);
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  }, []);

  const esta = new Set([...ronda.palabra].map(normalizar));
  return (
    <>
      {/* Fuera de EscenaJuego: los hijos del panel no se montan al calificar y la escena perdería su estilo. */}
      <style>{ESTILOS}</style>
      <EscenaJuego ctx={ctx} escena={<Escena ronda={ronda} usadas={usadas} perdio={perdio} />} ratio={1.15} max="44rem" alto={1}>
        <div className="ad-teclas" role="group" aria-label="Letras">
          {ALFABETO.map((l) => {
            const usada = usadas.includes(l);
            const buena = usada && esta.has(l);
            return (
              <button key={l} type="button" disabled={usada || ctx.resuelta} onClick={() => probar(l)} className={`ad-tecla ${VOCALES.has(l) ? 'ad-vocal' : ''} ${usada ? (buena ? 'ad-bien' : 'ad-mal') : ''}`}>
                {l}
              </button>
            );
          })}
        </div>
      </EscenaJuego>
    </>
  );
}

// Cielo limpio (sin nubes): degradado celeste, globos con volumen, palabra en casillas grandes y letras blancas teñidas de azul Prolipa.
const ESTILOS = `
.mj.mj-ahorcado { background: #f6f9ff; border: 0; box-shadow: none; }
:root.oscuro .mj.mj-ahorcado { background: #171b24; }
.vista-completa .ajuste-caja > .modo-juego > .mj.mj-ahorcado { background: #f6f9ff !important; border: 0 !important; max-width: none; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .mj.mj-ahorcado { background: #171b24 !important; }
.mj.mj-ahorcado .mj-figura { padding: 0; overflow: hidden; border: 0; border-radius: 1.6rem; background: linear-gradient(#bfe0ff 0%, #e6f3ff 100%); box-shadow: none; }
:root.oscuro .mj.mj-ahorcado .mj-figura { background: linear-gradient(#16264a 0%, #171c2c 100%); }
.vista-completa .ajuste-caja > .modo-juego .mj-ahorcado .mj-panel, .mj.mj-ahorcado .mj-panel { background: transparent; border: 0; box-shadow: none; padding: 0; gap: .5rem; }
.mj-ahorcado .mj-estado:empty { display: none; }
.mj-ahorcado .mj-estado { min-height: 0; }
.mj-ahorcado .mj-estado:not(.mj-rojo) { color: #15803d; }
:root.oscuro .mj-ahorcado .mj-estado:not(.mj-rojo) { color: #93c5fd; }
/* Escena: ramo de globos arriba y la palabra abajo */
.ad-escena { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: clamp(.25rem, 1.5cqh, 1rem); padding: clamp(.3rem, 2cqmin, 1rem); min-height: 12rem; }
.ad-svg { flex: 1 1 0; min-height: 0; width: 100%; height: auto; overflow: visible; }
.ad-onda { transform-box: fill-box; transform-origin: center; animation: ad-onda .5s ease-out forwards; }
.ad-esquirla { animation: ad-vuela .55s ease-out forwards; }
@keyframes ad-onda { from { transform: scale(.35); opacity: 1; } to { transform: scale(1.5); opacity: 0; } }
@keyframes ad-vuela { from { transform: translate(0, 0) scale(1); opacity: 1; } to { transform: translate(var(--dx), var(--dy)) scale(.2); opacity: 0; } }
.ad-cae { animation: ad-cae .9s cubic-bezier(.5, 0, 1, .6) forwards; }
@keyframes ad-cae { to { transform: translateY(18px) rotate(14deg); } }
.ad-palabra { flex: none; width: 100%; max-width: 40rem; display: flex; justify-content: center; gap: clamp(.15rem, .8cqw, .5rem); container-type: inline-size; padding-inline: .25rem; }
.ad-casilla { flex: 1 1 0; min-width: 0; max-width: 3.6rem; height: clamp(2.3rem, calc(118cqw / max(var(--n), 6)), 4.4rem); display: grid; place-items: center; border-radius: .8rem; background: rgb(255 255 255 / .88); border-bottom: 4px solid #86efac; color: #15803d; font-weight: 900; font-size: clamp(1.05rem, calc(80cqw / max(var(--n), 6)), 2.6rem); line-height: 1; transition: background-color .2s, border-color .2s; }
:root.oscuro .ad-casilla { background: rgb(255 255 255 / .09); border-bottom-color: #3b5a97; color: #bfdbfe; }
.ad-casilla.ad-ver { border-bottom-color: #16a34a; }
.ad-casilla.ad-falta { color: #be123c; border-bottom-color: #f43f5e; }
:root.oscuro .ad-casilla.ad-falta { color: #fda4af; }
/* Teclado: siempre 7 columnas; en vertical las teclas son altas y llenan el espacio libre. Las vocales llevan un tono un poco distinto. */
.ad-teclas { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .4rem; }
.ad-tecla { height: clamp(2.75rem, 8.4dvh, 4.4rem); border: 2px solid #bbf7d0; border-radius: .8rem; background: #fff; color: #15803d; font-weight: 900; font-size: clamp(1.15rem, 3dvh, 1.6rem); cursor: pointer; transition: border-color .1s, background-color .15s; -webkit-tap-highlight-color: transparent; }
.ad-tecla.ad-vocal { background: #dcfce7; border-color: #86efac; }
:root.oscuro .ad-tecla { background: #23262b; border-color: #34405c; color: #bfdbfe; }
:root.oscuro .ad-tecla.ad-vocal { background: #2b3550; border-color: #46598a; }
.ad-tecla:not(:disabled):hover { border-color: #16a34a; }
.ad-tecla:not(:disabled):active { background: #bbf7d0; }
.ad-tecla.ad-bien { background: #047857; border-color: #047857; color: #fff; opacity: 1; }
.ad-tecla.ad-mal { background: transparent; border-color: transparent; color: #94a3b8; opacity: .55; text-decoration: line-through; }
@media (min-width: 768px) and (min-height: 521px) {
  /* Pantalla ancha: columna izquierda (consigna y letras) y el cielo a todo el alto a la derecha. */
  .mj.mj-ahorcado:has(> .mj-escena) { grid-template-columns: minmax(24rem, 42%) minmax(0, 1fr); grid-template-rows: auto auto minmax(0, 1fr); align-content: stretch; column-gap: 1.25rem; }
  .modo-juego .mj.mj-ahorcado > .mj-escena > .mj-lado:not(.mj-html) { grid-column: 2; grid-row: 1 / -1; align-self: stretch; height: auto; }
  .mj.mj-ahorcado > .mj-escena > .mj-panel { grid-column: 1; grid-row: 3; align-self: center; margin-top: 0; }
  .ad-teclas { grid-template-columns: repeat(7, minmax(0, 1fr)); gap: clamp(.3rem, 1.2dvh, .7rem); }
  .ad-tecla { height: clamp(2.75rem, 10dvh, 5rem); font-size: clamp(1.1rem, 3.4dvh, 1.8rem); }
}
@media (max-width: 640px) {
  .mj.mj-ahorcado { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) {
  .mj.mj-ahorcado .mj-panel { width: min(28rem, 60vw); }
  .ad-teclas { grid-template-columns: repeat(9, minmax(0, 1fr)); gap: .25rem; }
  .ad-tecla { height: 2.75rem; font-size: 1.05rem; border-radius: .6rem; }
}
/* Globos que flotan y se bambolean, regalo que se sacude con cada error, letras que caen en su casilla y teclas que rebotan o se apagan. */
.ad-racimo { animation: ad-flota 3.2s ease-in-out infinite; }
.ad-bambolea { transform-box: fill-box; transform-origin: 50% 100%; animation: ad-bambolea 2.6s ease-in-out infinite; }
.ad-sacude { animation: ad-sacude .5s ease-in-out; }
.ad-casilla.ad-ver { animation: ad-letra .5s cubic-bezier(.3,1.5,.5,1); }
.ad-tecla.ad-bien { animation: ad-pop .4s cubic-bezier(.3,1.6,.5,1); }
.ad-tecla.ad-mal { animation: ad-nope .4s ease-in-out; }
@keyframes ad-flota { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-1.6px); } }
@keyframes ad-bambolea { 0%, 100% { transform: rotate(-3.5deg); } 50% { transform: rotate(3.5deg); } }
@keyframes ad-sacude { 0%, 100% { transform: translate(60px, 75px) rotate(0); } 20% { transform: translate(60px, 75px) rotate(-7deg); } 45% { transform: translate(60px, 75px) rotate(6deg); } 70% { transform: translate(60px, 75px) rotate(-3deg); } }
@keyframes ad-letra { 0% { transform: translateY(-70%) scale(1.5); opacity: 0; } 60% { transform: translateY(6%) scale(.92); opacity: 1; } 100% { transform: none; } }
@keyframes ad-pop { 0% { transform: scale(1); } 40% { transform: scale(1.25); } 100% { transform: none; } }
@keyframes ad-nope { 0%, 100% { transform: none; } 25% { transform: translateX(-5px) rotate(-4deg); } 75% { transform: translateX(5px) rotate(4deg); } }
@media (prefers-reduced-motion: reduce) { .ad-racimo, .ad-bambolea, .ad-sacude, .ad-casilla, .ad-tecla { animation: none !important; } .ad-cae, .ad-onda, .ad-esquirla { animation: none; } .ad-cae { transform: translateY(18px); } .ad-onda, .ad-esquirla { opacity: 0; } }
`;

export default function AdivinaPalabra({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Type,
    color: '#15803d',
    estandar: '#15803d',
    clase: 'mj-ahorcado',
    titulo: actividad.titulo || 'El ahorcado',
    instruccion: actividad.instruccion || 'Adivina la palabra letra por letra. Cada error revienta un globo; con teclado, escribe las letras.',
    reglas: [`${cfg.rondas} palabras`, `${MAX_ERRORES} globos por palabra`, 'Toca las letras o escríbelas con el teclado'],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: () => false,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pista,
    voz: (r) => `Adivina la palabra. Pista: ${r.pista}`,
    sinIntentos: true,
    detalle: { nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
