import { useState } from 'react';
import { Eraser, Scissors } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar, EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, ayudaCortar, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/silabasLogica.js';

// Separar en sílabas: cortar una palabra tocando entre las letras, o contar sus sílabas.
// El docente puede escribir sus palabras (con guiones, «ma-ri-po-sa», o sin ellos: se separan solas).
// { tipo: "silabas", titulo?, instruccion?, modo?: "mixto"|"cortar"|"contar", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15, palabras?: ["mariposa", "ca-sa"] }

const COLORES = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ec4899', '#eab308'];
const W = 12; // ancho de cada letra en el dibujo (más justo = letras más grandes en el celular)

function Palabra({ ronda, cortes, onToggle, mostrarSilabas }) {
  const letras = [...ronda.palabra];
  const n = letras.length;
  // color de cada letra según su sílaba: con los cortes que el niño va poniendo (y los correctos al terminar)
  const colorDe = (i) => {
    let s = 0;
    for (const c of cortes) if (i >= c) s++;
    return COLORES[s % COLORES.length];
  };
  const colorear = mostrarSilabas || (onToggle && cortes.length > 0);
  const total = n * W;
  return (
    <svg viewBox={`0 0 ${total + 4} 44`} className="mj-svg" role={onToggle ? 'group' : 'img'} aria-label={onToggle ? `La palabra ${ronda.palabra}: toca entre las letras para cortarla` : `La palabra ${ronda.palabra}`}>
      <style>{'.sil-zona{outline:none}.sil-zona:hover{fill:rgba(251,191,36,.28)}.sil-zona:focus-visible{fill:rgba(251,191,36,.4)}'}</style>
      {letras.map((l, i) => (
        <text key={i} x={2 + i * W + W / 2} y="26" textAnchor="middle" fontSize="20" className="mj-txt" fill={colorear ? colorDe(i) : undefined} style={colorear ? { fill: colorDe(i) } : undefined}>{l}</text>
      ))}
      {Array.from({ length: n - 1 }, (_, g) => {
        const pos = g + 1;
        const on = cortes.includes(pos);
        const x = 2 + pos * W;
        return (
          <g key={pos}>
            {on && <line x1={x} y1="5" x2={x} y2="35" stroke={mostrarSilabas ? '#16a34a' : '#ef4444'} strokeWidth="2" strokeLinecap="round" strokeDasharray={mostrarSilabas ? undefined : '3.2 2.6'} />}
            {!on && onToggle && <circle cx={x} cy="39" r="3" fill="#fbbf24" stroke="#f97316" strokeWidth="1" />}
            {on && onToggle && <circle cx={x} cy="39" r="3" fill="#ef4444" stroke="#fff" strokeWidth="1" />}
            {onToggle && <rect x={x - W / 2} y="0" width={W} height="44" fill="transparent" role="button" tabIndex={0} className="sil-zona" style={{ cursor: 'pointer' }}
              aria-label={`${on ? 'Quitar' : 'Poner'} un corte después de la letra ${pos}`}
              onClick={() => onToggle(pos)}
              onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onToggle(pos); } }} />}
          </g>
        );
      })}
    </svg>
  );
}

function Ronda({ ronda, ctx }) {
  const [mios, setMios] = useState([]);
  const cortar = ronda.tipo === 'cortar';
  const alternar = (pos) => setMios((m) => (m.includes(pos) ? m.filter((x) => x !== pos) : [...m, pos]));
  const cortes = cortar ? (ctx.revelada || ctx.ok ? ronda.cortes : mios) : ctx.resuelta ? ronda.cortes : [];
  return (
    <>
    <style>{ESTILOS}</style>
    <EscenaJuego ctx={ctx} escena={<Palabra ronda={ronda} cortes={cortes} onToggle={cortar && !ctx.resuelta ? alternar : undefined} mostrarSilabas={ctx.resuelta} />}
      ratio={(ronda.palabra.length * W + 4) / 44} max="36rem" ayuda={cortar ? ayudaCortar(ronda) : 'Di la palabra despacio, con palmadas.'}>
      {cortar ? (
        <>
          <Comprobar onClick={() => ctx.responder(mios)} />
          <Boton tamano="sm" variante="secundario" onClick={() => setMios([])} disabled={!mios.length} className="min-h-12! w-full"><Eraser className="size-5" aria-hidden="true" /> Borrar cortes</Boton>
          <PistaTeclado ctx={ctx}>Tab y Espacio cortan · Enter comprueba</PistaTeclado>
        </>
      ) : (
        <>
          <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
        </>
      )}
    </EscenaJuego>
    </>
  );
}

// Tema infantil del juego: rosa «tijera» + amarillo sol + celeste, con bordes gruesos y sombras tipo botón.
const ESTILOS = `
.mj.mj-silabas { background: linear-gradient(160deg, #fff7ed 0%, #fdf2f8 55%, #eff6ff 100%); border: 2px solid #fbcfe8; }
:root.oscuro .mj.mj-silabas { background: linear-gradient(160deg, #2b1f24 0%, #271d2e 55%, #1b2331 100%); border-color: #6b2c4d; }
.mj-silabas .mj-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.mj.mj-silabas .mj-pregunta { background: #be185d; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #9d174d; }
.mj-silabas .mj-pregunta span { color: #fce7f3; }
.mj-silabas .mj-pregunta button { background: #fff; color: #db2777; }
.mj.mj-silabas .mj-figura { background-color: #fff; background-image: radial-gradient(#fbcfe8 1.6px, transparent 1.6px); background-size: 20px 20px; border: 2px solid #f9a8d4; box-shadow: 0 11px 24px -9px #f472b6; }
:root.oscuro .mj.mj-silabas .mj-figura { background-color: #23262b; background-image: radial-gradient(#4a2a3c 1.6px, transparent 1.6px); border-color: #be185d; box-shadow: 0 11px 24px -9px #831843; }
.mj-silabas .mj-txt { fill: #1d4ed8; paint-order: stroke; stroke: #dbeafe; stroke-width: .6px; }
:root.oscuro .mj-silabas .mj-txt { fill: #93c5fd; stroke: none; }
.vista-completa .ajuste-caja > .modo-juego .mj-silabas .mj-panel, .mj.mj-silabas .mj-panel { background: #fff; border: 2px solid #7dd3fc; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #38bdf8; padding: .75rem; }
:root.oscuro .mj.mj-silabas .mj-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego .mj-silabas .mj-panel { background: #23262b; border-color: #0e7490; box-shadow: 0 9px 20px -7px #155e75; }
.mj-silabas .mj-estado:not(.mj-rojo) { color: #be185d; }
:root.oscuro .mj-silabas .mj-estado:not(.mj-rojo) { color: #f9a8d4; }
.mj-silabas .mj-panel > button:first-of-type { font-size: 1.3rem; }
@media (max-width: 640px) {
  /* Celular: menos marcos para que la palabra use casi todo el ancho */
  .mj.mj-silabas { padding: .5rem; border-width: 2px; }
  .mj.mj-silabas .mj-figura { padding: 0; border-width: 2px; border-radius: 1.25rem; }
  .mj.mj-silabas .mj-panel { padding: .5rem; }
}
.mj-silabas .mj-opcion { border-width: 2px; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #f9a8d4; }
.mj-silabas .mj-opcion:not(:disabled):hover { border-color: #db2777; background: #fdf2f8; }
`;

export default function SilabasPalmas({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Scissors,
    color: '#db2777',
    clase: 'mj-silabas',
    titulo: actividad.titulo || 'Separar en sílabas',
    instruccion: actividad.instruccion || 'Corta las palabras en sílabas y cuenta cuántas tienen.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    voz: (r) => (r.tipo === 'cortar' ? `Corta en sílabas la palabra ${r.palabra}` : `¿Cuántas sílabas tiene la palabra ${r.palabra}?`),
    correcta: (r) => (r.tipo === 'contar' ? r.correcta : undefined),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
