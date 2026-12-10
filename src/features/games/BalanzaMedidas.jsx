import { Ruler } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, formatoCm, formatoKg, generarPartida, pistaRonda } from '../../dominio/juegos/medidasLogica.js';

// Balanza y medidas: medir con una regla (cm) y equilibrar una balanza (kg).
// Los ejercicios se generan solos; el docente elige el modo, el nivel y las rondas.
// { tipo: "medidas", titulo?, instruccion?, modo?: "mixto"|"regla"|"balanza", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }

function Regla({ ronda }) {
  const x0 = 8;
  const ancho = 104;
  const u = ancho / ronda.escala;
  const marcas = Array.from({ length: ronda.escala * 2 + 1 }, (_, k) => k / 2);
  const paso = ronda.escala > 15 ? 2 : 1; // en reglas largas, número cada 2 cm
  const fin = x0 + ronda.largo * u;
  return (
    <svg viewBox="0 0 120 70" className="mj-svg" role="img" aria-label={`${ronda.nombre} junto a una regla`}>
      <rect x={x0 - 3} y="40" width={ancho + 6} height="24" rx="3" fill="#fde68a" stroke="#b45309" strokeWidth="1" />
      {marcas.map((cm) => {
        const entero = Number.isInteger(cm);
        const x = x0 + cm * u;
        return (
          <g key={cm}>
            <line x1={x} y1="40" x2={x} y2={entero ? 49 : 45} stroke="#78350f" strokeWidth={entero ? 0.8 : 0.5} />
            {entero && cm % paso === 0 && <text x={x} y="57" textAnchor="middle" fontSize={ronda.escala > 15 ? 4.4 : 5.2} fontWeight="900" fill="#78350f">{cm}</text>}
          </g>
        );
      })}
      <rect x={x0} y="14" width={ronda.largo * u} height="16" rx="3" fill="#38bdf8" stroke="#0369a1" strokeWidth="1" />
      <text x={x0 + (ronda.largo * u) / 2} y="23" textAnchor="middle" dominantBaseline="central" fontSize="11">{ronda.emoji}</text>
      <line x1={fin} y1="30" x2={fin} y2="40" stroke="#dc2626" strokeWidth="1" strokeDasharray="2 1.5" />
      <text x="4" y="8" fontSize="5" fontWeight="900" className="mj-txt">0</text>
    </svg>
  );
}

const Pesa = ({ x, y, w, h, texto, oculta = false }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="2.5" fill={oculta ? 'none' : '#6366f1'} stroke={oculta ? '#f59e0b' : '#3730a3'} strokeWidth={oculta ? 1.4 : 1} strokeDasharray={oculta ? '3 2' : undefined} />
    <text x={x + w / 2} y={y + h / 2 + 0.5} textAnchor="middle" dominantBaseline="central" fontSize={oculta ? 11 : 6.4} fontWeight="900" fill={oculta ? '#f59e0b' : '#eef2ff'}>{texto}</text>
  </g>
);

function Balanza({ ronda }) {
  return (
    <svg viewBox="0 0 120 80" className="mj-svg" role="img" aria-label={`Balanza equilibrada: un lado pesa ${ronda.total} kilos y el otro tiene ${ronda.conocido} kilos y una pesa escondida`}>
      <path d="M60 22 L50 72 L70 72 Z" fill="#94a3b8" stroke="#475569" strokeWidth="1" />
      <rect x="40" y="72" width="40" height="4" rx="2" fill="#475569" />
      <line x1="14" y1="22" x2="106" y2="22" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="60" cy="22" r="3" fill="#334155" />
      {[[14, 'izq'], [106, 'der']].map(([x, k]) => (
        <g key={k}>
          <line x1={x} y1="22" x2={x - 11} y2="52" stroke="#475569" strokeWidth=".8" /><line x1={x} y1="22" x2={x + 11} y2="52" stroke="#475569" strokeWidth=".8" />
          <path d={`M${x - 14} 52 L${x + 14} 52 Q${x} 62 ${x - 14} 52 Z`} fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
        </g>
      ))}
      <Pesa x={4} y={26} w={20} h={25} texto={formatoKg(ronda.total)} />
      <Pesa x={96} y={37} w={20} h={14} texto={formatoKg(ronda.conocido)} />
      <Pesa x={96} y={24} w={20} h={12} texto="?" oculta />
    </svg>
  );
}

function Ronda({ ronda, ctx }) {
  const formato = ronda.tipo === 'regla' ? formatoCm : formatoKg;
  return (
    <EscenaJuego ctx={ctx} escena={ronda.tipo === 'regla' ? <Regla ronda={ronda} /> : <Balanza ronda={ronda} />} ratio={120 / (ronda.tipo === 'regla' ? 70 : 80)} max="32rem" ayuda={ronda.tipo === 'regla' ? 'Mira en qué número termina el objeto.' : 'Los dos lados pesan lo mismo.'}>
      <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: formato(o), aria: `Opción ${k + 1}: ${formato(o)}` }))} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
  );
}

export default function BalanzaMedidas({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Ruler,
    color: '#0284c7',
    titulo: actividad.titulo || 'Balanza y medidas',
    instruccion: actividad.instruccion || 'Mide con la regla y equilibra la balanza.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => r.correcta,
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
