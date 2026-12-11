import { useState } from 'react';
import { Eraser, Scissors } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar, EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, ayudaCortar, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/silabasLogica.js';

// Separar en sílabas: cortar una palabra tocando entre las letras, o contar sus sílabas.
// El docente puede escribir sus palabras (con guiones, «ma-ri-po-sa», o sin ellos: se separan solas).
// { tipo: "silabas", titulo?, instruccion?, modo?: "mixto"|"cortar"|"contar", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15, palabras?: ["mariposa", "ca-sa"] }

const COLORES = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ec4899', '#eab308'];
const W = 13; // ancho de cada letra en el dibujo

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
    <svg viewBox={`0 0 ${total + 8} 44`} className="mj-svg" role={onToggle ? 'group' : 'img'} aria-label={onToggle ? `La palabra ${ronda.palabra}: toca entre las letras para cortarla` : `La palabra ${ronda.palabra}`}>
      <style>{'.sil-zona{outline:none}.sil-zona:focus-visible{fill:rgba(148,163,184,.22)}'}</style>
      {letras.map((l, i) => (
        <text key={i} x={4 + i * W + W / 2} y="26" textAnchor="middle" fontSize="19" className="mj-txt" fill={colorear ? colorDe(i) : undefined} style={colorear ? { fill: colorDe(i) } : undefined}>{l}</text>
      ))}
      {Array.from({ length: n - 1 }, (_, g) => {
        const pos = g + 1;
        const on = cortes.includes(pos);
        const x = 4 + pos * W;
        return (
          <g key={pos}>
            {on && <line x1={x} y1="6" x2={x} y2="36" stroke={mostrarSilabas ? '#10b981' : '#ef4444'} strokeWidth="1.8" strokeLinecap="round" />}
            {!on && onToggle && <circle cx={x} cy="39" r="2.6" fill="var(--mj-suave)" opacity="0.85" />}
            {on && onToggle && <circle cx={x} cy="39" r="2.6" fill="#ef4444" />}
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
    <EscenaJuego ctx={ctx} escena={<Palabra ronda={ronda} cortes={cortes} onToggle={cortar && !ctx.resuelta ? alternar : undefined} mostrarSilabas={ctx.resuelta} />}
      ratio={(ronda.palabra.length * W + 8) / 44} max="36rem" ayuda={cortar ? ayudaCortar(ronda) : 'Di la palabra despacio, con palmadas.'}>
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
  );
}

export default function SilabasPalmas({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Scissors,
    color: '#db2777',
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
