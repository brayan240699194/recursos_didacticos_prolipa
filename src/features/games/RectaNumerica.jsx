import { MoveHorizontal } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, NIVELES, configDe, evaluarRespuesta, explicacionRonda, formato, generarPartida, marcas, pistaRonda } from '../../dominio/juegos/rectaLogica.js';

// Recta numérica: ubicar números tocando la recta y leer el número que marca una bandera.
// Los ejercicios se generan solos; el docente elige el modo, la recta (nivel) y las rondas.
// { tipo: "recta", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"leer", nivel?: "diez"|"veinte"|"cien"|"decimales"|"negativos", rondas?: 3..15 }

const X0 = 10;
const ANCHO = 100;
const Y = 30;

function Bandera({ x, color, texto }) {
  return (
    <g>
      <line x1={x} y1={Y} x2={x} y2="8" stroke={color} strokeWidth="1.4" />
      <path d={`M${x} 8 L${x + 11} 12 L${x} 16 Z`} fill={color} />
      {texto && <text x={x} y="5.5" textAnchor="middle" fontSize="5" fontWeight="900" fill={color}>{texto}</text>}
    </g>
  );
}

function Recta({ ronda, nivel, ctx }) {
  const { min, max } = NIVELES[nivel];
  const lista = marcas(nivel);
  const u = ANCHO / (max - min);
  const xDe = (v) => X0 + (v - min) * u;
  const ancho = ANCHO / (lista.length - 1);
  const ubicar = ronda.tipo === 'ubicar';
  const jugando = ubicar && !ctx.resuelta;
  const dos = lista.length > 15; // recta larga: letra más chica
  return (
    <svg viewBox="0 0 120 50" className="mj-svg" role={jugando ? 'group' : 'img'} aria-label={jugando ? 'Recta numérica: toca el lugar del número' : 'Recta numérica con una bandera'}>
      {/* La recta sigue sin fin: flecha a la derecha y, si hay negativos, también a la izquierda. */}
      <line x1={min < 0 ? X0 - 5 : X0 - 3} y1={Y} x2={X0 + ANCHO + 5} y2={Y} stroke="#0f766e" strokeWidth="1.5" strokeLinecap="round" />
      <path d={`M${X0 + ANCHO + 3} ${Y - 3.5} L${X0 + ANCHO + 10} ${Y} L${X0 + ANCHO + 3} ${Y + 3.5} Z`} fill="#0f766e" stroke="#0f766e" strokeWidth=".6" strokeLinejoin="round" />
      {min < 0 && <path d={`M${X0 - 3} ${Y - 3.5} L${X0 - 10} ${Y} L${X0 - 3} ${Y + 3.5} Z`} fill="#0f766e" stroke="#0f766e" strokeWidth=".6" strokeLinejoin="round" />}
      {lista.map((m) => (
        <g key={m.valor}>
          <line x1={xDe(m.valor)} y1={Y - (m.escribir ? 3.5 : 2.5)} x2={xDe(m.valor)} y2={Y + (m.escribir ? 3.5 : 2.5)} stroke="#0f766e" strokeWidth={m.escribir ? 1.1 : 0.7} strokeLinecap="round" />
          {m.escribir && <text x={xDe(m.valor)} y={Y + 12} textAnchor="middle" fontSize={dos ? 4.8 : 6} fontWeight="900" className="mj-txt">{formato(m.valor)}</text>}
        </g>
      ))}
      {ubicar && ctx.probadas.map((v) => <Bandera key={`m${v}`} x={xDe(v)} color="#ef4444" texto="✗" />)}
      {ubicar && ctx.resuelta && <Bandera x={xDe(ronda.valor)} color="#10b981" texto={formato(ronda.valor)} />}
      {!ubicar && <Bandera x={xDe(ronda.valor)} color={ctx.resuelta ? '#10b981' : '#2563eb'} texto={ctx.resuelta ? formato(ronda.valor) : undefined} />}
      {jugando && lista.map((m) => (
        <rect key={`h${m.valor}`} x={xDe(m.valor) - ancho / 2} y="4" width={ancho} height="44" fill="transparent" role="button" tabIndex={0} aria-label={`Poner en ${formato(m.valor)}`}
          style={{ cursor: 'pointer' }}
          onClick={() => !ctx.probadas.includes(m.valor) && ctx.responder(m.valor)}
          onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!ctx.probadas.includes(m.valor)) ctx.responder(m.valor); } }} />
      ))}
    </svg>
  );
}

function Ronda({ ronda, ctx, nivel }) {
  const ubicar = ronda.tipo === 'ubicar';
  return (
    <>
    <style>{ESTILOS}</style>
    <EscenaJuego ctx={ctx} escena={<Recta ronda={ronda} nivel={nivel} ctx={ctx} />} ratio={120 / 50} max="40rem" ayuda={ubicar ? undefined : 'Cuenta las rayitas desde un número escrito.'}>
      {ubicar ? (
        null
      ) : (
        <>
          <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: formato(o), aria: `Opción ${k + 1}: ${formato(o)}` }))} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
        </>
      )}
    </EscenaJuego>
    </>
  );
}

// Tema infantil: verde turquesa «recta y banderas» + amarillo. Recta gruesa y banderas de colores fuertes.
const ESTILOS = `
.mj-recta rect[role="button"] { outline: none; }
.mj-recta rect[role="button"]:focus-visible { fill: rgba(13, 148, 136, .18); }
.mj.mj-recta { background: linear-gradient(160deg, #ecfdf5 0%, #fffbeb 60%, #f0f9ff 100%); border: 2px solid #99f6e4; }
:root.oscuro .mj.mj-recta { background: linear-gradient(160deg, #13302c 0%, #262515 70%, #172a33 100%); border-color: #0f766e; }
.vista-completa .ajuste-caja > .modo-juego > .mj.mj-recta { background: linear-gradient(160deg, #ecfdf5 0%, #fffbeb 60%, #f0f9ff 100%) !important; border: 2px solid #99f6e4 !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .mj.mj-recta { background: linear-gradient(160deg, #13302c 0%, #262515 70%, #172a33 100%) !important; border-color: #0f766e !important; }
.mj-recta .mj-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.mj.mj-recta .mj-pregunta { background: #0f766e; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #0f766e; }
.mj-recta .mj-pregunta span { color: #ccfbf1; }
.mj-recta .mj-pregunta button { background: #fff; color: #0d9488; }
.mj.mj-recta .mj-figura { background-color: #fffdf0; background-image: radial-gradient(#fde68a 1.6px, transparent 1.6px); background-size: 20px 20px; border: 2px solid #2dd4bf; box-shadow: 0 11px 24px -9px #14b8a6; }
:root.oscuro .mj.mj-recta .mj-figura { background-color: #e8e6d6; background-image: radial-gradient(#d6d0a8 1.6px, transparent 1.6px); border-color: #0d9488; box-shadow: 0 11px 24px -9px #115e59; }
.mj-recta .mj-txt { fill: #134e4a; } :root.oscuro .mj-recta .mj-txt { fill: #134e4a; }
.vista-completa .ajuste-caja > .modo-juego .mj-recta .mj-panel, .mj.mj-recta .mj-panel { background: #fff; border: 2px solid #f9a8d4; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #ec4899; padding: .75rem; }
:root.oscuro .mj.mj-recta .mj-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego .mj-recta .mj-panel { background: #23262b; border-color: #be185d; box-shadow: 0 9px 20px -7px #831843; }
.mj-recta .mj-estado:not(.mj-rojo) { color: #0f766e; } :root.oscuro .mj-recta .mj-estado:not(.mj-rojo) { color: #5eead4; }
.mj-recta .mj-opcion { --k: #0d9488; border-color: var(--k); border-width: 2px; border-radius: 1.25rem; background: color-mix(in srgb, var(--k) 12%, var(--mj-tarjeta)); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
.mj-recta .mj-opcion:nth-child(4n+2) { --k: #f59e0b; } .mj-recta .mj-opcion:nth-child(4n+3) { --k: #0ea5e9; } .mj-recta .mj-opcion:nth-child(4n+4) { --k: #ec4899; }
.mj-recta .mj-opcion:not(:disabled):hover { background: color-mix(in srgb, var(--k) 24%, var(--mj-tarjeta)); border-color: var(--k); }
.mj-recta .mj-opcion:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.mj-recta .mj-opcion.mj-bien { background: #15803d; border-color: #15803d !important; box-shadow: 0 8px 18px -6px #15803d; color: #fff; }
.mj-recta .mj-opcion.mj-mal { opacity: .45; box-shadow: none; }
@media (max-width: 640px) {
  .mj.mj-recta { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .mj.mj-recta { border-radius: 0; border-width: 0 !important; }
  .mj.mj-recta .mj-figura { padding: 0; border-width: 2px; }
  .mj.mj-recta .mj-panel { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .mj-recta .mj-opcion { box-shadow: none; } }
`;

export default function RectaNumerica({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: MoveHorizontal,
    color: '#0d9488',
    clase: 'mj-recta',
    titulo: actividad.titulo || 'Recta numérica',
    instruccion: actividad.instruccion || 'Ubica los números en la recta y lee el que marca la bandera.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda: (props) => <Ronda {...props} nivel={cfg.nivel} />,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'ubicar' ? r.valor : r.correcta),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
