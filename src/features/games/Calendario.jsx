import { CalendarDays } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/calendarioLogica.js';

// Calendario: ¿qué día o mes viene?, ¿cuántos días tiene el mes? y fechas importantes del Ecuador (o las del docente).
// { tipo: "calendario", titulo?, instruccion?, modo?: "mixto"|"secuencia"|"dias"|"fechas", rondas?: 3..15, pares?: [["Navidad","25 de diciembre"]] }

const ICONO = { secuencia: '📅', dias: '🗓️', fechas: '🎉' };

function Tarjeta({ ronda }) {
  return (
    <div className="ca-card">
      <span className="ca-emoji" aria-hidden="true">{ICONO[ronda.tipo]}</span>
      <span className="ca-texto">{ronda.pregunta}</span>
      <style>{'.ca-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4rem;min-height:10rem;padding:.8rem;text-align:center}.ca-emoji{font-size:3.5rem;line-height:1}.ca-texto{font-size:1.5rem;font-weight:900;line-height:1.2}@media (max-height:700px){.ca-card{min-height:6.5rem}.ca-emoji{font-size:2.4rem}.ca-texto{font-size:1.2rem}}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.ca-card{min-height:4rem;gap:.1rem}.ca-emoji{font-size:1.6rem}.ca-texto{font-size:1rem}}'}</style>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  return (
    <EscenaJuego ctx={ctx} escena={<Tarjeta ronda={ronda} />} ratio={6} max="30rem" ayuda="Elige la respuesta correcta.">
      <Opciones ctx={ctx} texto items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
  );
}

export default function Calendario({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: CalendarDays,
    color: '#dc2626',
    titulo: actividad.titulo || 'Calendario',
    instruccion: actividad.instruccion || 'Aprende los días, los meses y las fechas importantes.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => r.correcta,
    detalle: { modo: cfg.modo },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
