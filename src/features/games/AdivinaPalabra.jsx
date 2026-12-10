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
  const w = Math.min(10, 112 / cas.length);
  const x0 = (120 - w * cas.length) / 2;
  return (
    <svg viewBox="0 0 120 70" className="mj-svg" role="img" aria-label={`${MAX_ERRORES - errores} globos de ${MAX_ERRORES}. La palabra tiene ${cas.length} letras.`}>
      {COLORES.map((c, i) => {
        const x = 18 + i * 17;
        const vivo = i >= errores;
        return (
          <g key={i} opacity={vivo ? 1 : 0.18} style={{ transition: 'opacity .3s' }}>
            <ellipse cx={x} cy="16" rx="7" ry="9" fill={vivo ? c : 'none'} stroke={vivo ? '#0f172a66' : c} strokeWidth="1" strokeDasharray={vivo ? undefined : '2 1.5'} />
            {vivo && <path d={`M${x} 25 q-2 5 0 9`} stroke="#475569" strokeWidth=".8" fill="none" />}
          </g>
        );
      })}
      <text x="60" y="42" textAnchor="middle" fontSize="5.4" className="mj-txt">{MAX_ERRORES - errores} {MAX_ERRORES - errores === 1 ? 'globo' : 'globos'}</text>
      {cas.map((c, i) => (
        <g key={i}>
          <line x1={x0 + i * w + 1} y1="64" x2={x0 + (i + 1) * w - 1} y2="64" stroke="var(--mj-tinta)" strokeWidth="1.2" strokeLinecap="round" />
          {c.visible && <text x={x0 + i * w + w / 2} y="61" textAnchor="middle" fontSize={w * 0.95} className="mj-txt" style={{ fill: usadas.includes(normalizar(c.letra)) ? 'var(--mj-tinta)' : '#ef4444' }}>{c.letra}</text>}
        </g>
      ))}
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
    <EscenaJuego ctx={ctx} escena={<Tablero ronda={ronda} usadas={usadas} perdio={perdio} />} ratio={120 / 70} max="36rem" alto={1} ayuda={`Pista: ${ronda.pista}`}>
      <div className="ad-teclas" role="group" aria-label="Letras">
        {ALFABETO.map((l) => {
          const usada = usadas.includes(l);
          const buena = usada && esta.has(l);
          return (
            <button key={l} type="button" disabled={usada || ctx.resuelta} onClick={() => probar(l)} className={`ad-tecla ${usada ? (buena ? 'ad-bien' : 'ad-mal') : ''}`}>{l}</button>
          );
        })}
      </div>
      <style>{'.ad-teclas{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:.25rem}.ad-tecla{height:2.3rem;border:2px solid var(--mj-borde);border-radius:.7rem;background:var(--mj-tarjeta);color:inherit;font-weight:900;font-size:1rem}.ad-tecla:not(:disabled):hover{border-color:var(--mj-acento)}.ad-tecla:active{transform:scale(.94)}.ad-bien{background:#10b98133;border-color:#10b981}.ad-mal{opacity:.35;text-decoration:line-through}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.ad-teclas{grid-template-columns:repeat(14,minmax(0,1fr));gap:.15rem}.ad-tecla{height:1.9rem;font-size:.7rem;border-radius:.4rem;border-width:1px}}'}</style>
    </EscenaJuego>
  );
}

export default function AdivinaPalabra({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Type,
    color: '#e11d48',
    titulo: actividad.titulo || 'Adivina la palabra',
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
