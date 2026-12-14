import { useEffect, useState } from 'react';
import { Type } from 'lucide-react';
import MarcoRondas, { EscenaJuego } from './MarcoRondas.jsx';
import { sonar } from '../../ui/sonido.js';
import { ALFABETO, MAX_ERRORES, casilleros, configDe, erroresDe, explicacionRonda, generarPartida, normalizar, probarLetra } from '../../dominio/juegos/ahorcadoLogica.js';

// Adivina la palabra (ahorcado en versión amable): cada error revienta un globo; con 6 errores se pierde la ronda.
// Las tildes no cuentan. El docente puede escribir sus palabras, con una pista opcional («gato: animal que maúlla»).
// { tipo: "ahorcado", titulo?, instruccion?, nivel?: "facil"|"medio"|"dificil", rondas?: 3..15, palabras?: ["gato: animal que maúlla"] }

const COLORES = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];

function Tablero({ ronda, usadas, perdio }) {
  const errores = erroresDe(ronda.palabra, usadas);
  const cas = casilleros(ronda.palabra, usadas, perdio);
  const restan = MAX_ERRORES - errores;
  const w = Math.min(15, 114 / cas.length); // ancho de cada casilla
  const h = Math.min(w * 1.25, 19);
  const x0 = (120 - w * cas.length) / 2;
  return (
    <svg viewBox="0 0 120 80" className="mj-svg" role="img" aria-label={`${restan} globos de ${MAX_ERRORES}. La palabra tiene ${cas.length} letras.`}>
      {COLORES.map((c, i) => {
        const x = 17 + i * 17.2;
        const vivo = i >= errores;
        return (
          <g key={i} opacity={vivo ? 1 : 0.2} style={{ transition: 'opacity .3s' }}>
            <ellipse cx={x} cy="17" rx="8" ry="10.5" fill={vivo ? c : 'none'} stroke={vivo ? '#ffffffcc' : c} strokeWidth={vivo ? 1.3 : 1} strokeDasharray={vivo ? undefined : '2 1.5'} />
            {vivo && <ellipse cx={x - 2.6} cy="12.5" rx="1.6" ry="2.6" fill="#ffffffaa" />}
            {vivo && <path d={`M${x} 27.5 q-2.4 5 0 10`} stroke="#475569" strokeWidth="1" fill="none" />}
          </g>
        );
      })}
      <text x="60" y="46" textAnchor="middle" fontSize="6.4" className="mj-txt">{restan} {restan === 1 ? 'globo' : 'globos'}</text>
      {cas.map((c, i) => {
        const x = x0 + i * w;
        return (
          <g key={i}>
            <rect x={x + 0.8} y={58 - h / 2 + 4} width={w - 1.6} height={h} rx="2.2" fill="var(--mj-tarjeta)" stroke={c.visible ? '#2563eb' : '#60a5fa'} strokeWidth="1.5" />
            {c.visible && <text x={x + w / 2} y={58 + 4.4} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(w * 0.85, 13)} className="mj-txt" style={{ fill: usadas.includes(normalizar(c.letra)) ? '#1d4ed8' : '#ef4444' }}>{c.letra}</text>}
          </g>
        );
      })}
    </svg>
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

  useEffect(() => {
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select') || e.key.length !== 1) return;
      const l = normalizar(e.key);
      if (ALFABETO.includes(l)) probar(l);
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const esta = new Set([...ronda.palabra].map(normalizar));
  return (
    <>
      {/* Fuera de EscenaJuego: los hijos del panel no se montan al calificar y la escena perdería su estilo. */}
      <style>{ESTILOS}</style>
      <style>{'.ad-teclas{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:.3rem}.ad-tecla{height:clamp(2.3rem,6.2dvh,3.6rem);border:2px solid var(--mj-borde);border-radius:.8rem;background:var(--mj-tarjeta);color:inherit;font-weight:900;font-size:clamp(1rem,2.6dvh,1.4rem);transition:transform .1s,border-color .1s}.ad-tecla:not(:disabled):hover{border-color:var(--mj-acento)}.ad-tecla:active{transform:scale(.94)}.ad-bien{background:#10b98133;border-color:#10b981;color:var(--mj-verde)}.ad-mal{opacity:.3;text-decoration:line-through}@media (min-width:768px) and (min-height:521px){.ad-teclas{gap:.4rem}}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.ad-teclas{grid-template-columns:repeat(14,minmax(0,1fr));gap:.15rem}.ad-tecla{height:1.9rem;font-size:.7rem;border-radius:.4rem;border-width:1px}}'}</style>
      <EscenaJuego ctx={ctx} escena={<Tablero ronda={ronda} usadas={usadas} perdio={perdio} />} ratio={120 / 80} max="36rem" alto={1} ayuda={`Pista: ${ronda.pista}`}>
      <div className="ad-teclas" role="group" aria-label="Letras">
        {ALFABETO.map((l) => {
          const usada = usadas.includes(l);
          const buena = usada && esta.has(l);
          return (
            <button key={l} type="button" disabled={usada || ctx.resuelta} onClick={() => probar(l)} className={`ad-tecla ${usada ? (buena ? 'ad-bien' : 'ad-mal') : ''}`}>{l}</button>
          );
        })}
      </div>
      </EscenaJuego>
    </>
  );
}

// Tema infantil: cielo celeste con globos de colores; las teclas repiten los colores de los globos.
const ESTILOS = `
.mj.mj-ahorcado { background: linear-gradient(160deg, #e0f2fe 0%, #fef9c3 60%, #fff7ed 100%); border: 2px solid #bae6fd; }
:root.oscuro .mj.mj-ahorcado { background: linear-gradient(160deg, #172033 0%, #1e1b3a 60%, #2a2118 100%); border-color: #1e4f7a; }
.mj-ahorcado .mj-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.mj.mj-ahorcado .mj-pregunta { background: #2563eb; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #1e40af; }
.mj-ahorcado .mj-pregunta span { color: #dbeafe; }
.mj-ahorcado .mj-pregunta button { background: #fff; color: #2563eb; }
.mj.mj-ahorcado .mj-figura { background: radial-gradient(ellipse 22% 14% at 18% 82%, #fff 60%, transparent 62%), radial-gradient(ellipse 26% 16% at 84% 70%, #fff 60%, transparent 62%), linear-gradient(#7dd3fc, #e0f2fe 70%, #fef9c3); border: 2px solid #38bdf8; box-shadow: 0 11px 24px -9px #0ea5e9; }
:root.oscuro .mj.mj-ahorcado .mj-figura { background: linear-gradient(#1e3a5f, #172554 75%, #1e1b3a); border-color: #0369a1; box-shadow: 0 11px 24px -9px #075985; }
.mj-ahorcado .mj-txt { fill: #1e3a8a; }
:root.oscuro .mj-ahorcado .mj-txt { fill: #bfdbfe; }
.vista-completa .ajuste-caja > .modo-juego .mj-ahorcado .mj-panel, .mj.mj-ahorcado .mj-panel { background: #fff; border: 2px solid #c7d2fe; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #c7d2fe; padding: .75rem; }
:root.oscuro .mj.mj-ahorcado .mj-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego .mj-ahorcado .mj-panel { background: #23262b; border-color: #a16207; box-shadow: 0 9px 20px -7px #713f12; }
.mj-ahorcado .mj-estado:not(.mj-rojo) { color: #1d4ed8; }
:root.oscuro .mj-ahorcado .mj-estado:not(.mj-rojo) { color: #93c5fd; }
.mj-ahorcado .ad-tecla { --k: #ef4444; border-color: var(--k); background: color-mix(in srgb, var(--k) 15%, var(--mj-tarjeta)); box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); }
.mj-ahorcado .ad-tecla:nth-child(6n+2) { --k: #f97316; } .mj-ahorcado .ad-tecla:nth-child(6n+3) { --k: #eab308; }
.mj-ahorcado .ad-tecla:nth-child(6n+4) { --k: #22c55e; } .mj-ahorcado .ad-tecla:nth-child(6n+5) { --k: #3b82f6; }
.mj-ahorcado .ad-tecla:nth-child(6n+6) { --k: #a855f7; }
.mj-ahorcado .ad-tecla:not(:disabled):hover { transform: translateY(-2px); }
.mj-ahorcado .ad-tecla:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.mj-ahorcado .ad-bien { background: #15803d; border-color: #15803d; color: #fff; box-shadow: 0 7px 16px -5px #15803d; }
.mj-ahorcado .ad-mal { opacity: .35; box-shadow: none; }
@media (max-width: 640px) {
  .mj.mj-ahorcado { padding: .5rem; border-width: 2px; }
  .mj.mj-ahorcado .mj-figura { padding: 0; border-width: 2px; border-radius: 1.25rem; }
  .mj.mj-ahorcado .mj-panel { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .mj-ahorcado .ad-tecla { box-shadow: none; } }
`;

export default function AdivinaPalabra({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Type,
    color: '#2563eb',
    clase: 'mj-ahorcado',
    titulo: actividad.titulo || 'El ahorcado',
    instruccion: actividad.instruccion || 'Adivina la palabra letra por letra. ¡Cuidado con los globos!',
    reglas: [`${cfg.rondas} palabras`, `${MAX_ERRORES} globos por palabra`],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: () => false,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    voz: (r) => `Adivina la palabra. Pista: ${r.pista}`,
    detalle: { nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
