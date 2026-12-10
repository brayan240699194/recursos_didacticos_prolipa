import { MoveHorizontal } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Marcado, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, NIVELES, configDe, evaluarRespuesta, explicacionRonda, formato, generarPartida, marcas, pistaRonda } from '../../dominio/juegos/rectaLogica.js';

// Recta numérica: ubicar números tocando la recta y leer el número que marca una bandera.
// Los ejercicios se generan solos; el docente elige el modo, la recta (nivel) y las rondas.
// { tipo: "recta", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"leer", nivel?: "diez"|"veinte"|"cien"|"decimales"|"negativos", rondas?: 3..15 }

const X0 = 8;
const ANCHO = 104;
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
      <line x1={X0 - 3} y1={Y} x2={X0 + ANCHO + 3} y2={Y} stroke="var(--mj-tinta)" strokeWidth="1.6" strokeLinecap="round" />
      {lista.map((m) => (
        <g key={m.valor}>
          <line x1={xDe(m.valor)} y1={Y - (m.escribir ? 4.5 : 3)} x2={xDe(m.valor)} y2={Y + (m.escribir ? 4.5 : 3)} stroke="var(--mj-tinta)" strokeWidth={m.escribir ? 1.3 : 0.8} />
          {m.escribir && <text x={xDe(m.valor)} y={Y + 12} textAnchor="middle" fontSize={dos ? 4.6 : 5.6} className="mj-txt">{formato(m.valor)}</text>}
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
    <EscenaJuego ctx={ctx} escena={<Recta ronda={ronda} nivel={nivel} ctx={ctx} />} ratio={120 / 50} max="40rem" ayuda={ubicar ? 'Toca la recta en el lugar correcto.' : 'Cuenta las marcas desde un número escrito.'}>
      {ubicar ? (
        <Marcado nota="Toca su lugar en la recta">{formato(ronda.valor)}</Marcado>
      ) : (
        <>
          <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: formato(o), aria: `Opción ${k + 1}: ${formato(o)}` }))} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
        </>
      )}
    </EscenaJuego>
  );
}

export default function RectaNumerica({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: MoveHorizontal,
    color: '#0d9488',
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
