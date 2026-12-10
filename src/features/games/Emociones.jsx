import { Smile } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/emocionesLogica.js';

// Emociones: reconocer la emoción de una carita y decir cómo nos sentimos en una situación.
// El docente puede escribir sus propias situaciones con la emoción (alegría, tristeza, enojo, miedo, sorpresa, asco, vergüenza, cansancio).
// { tipo: "emociones", titulo?, instruccion?, modo?: "mixto"|"cara"|"situacion", rondas?: 3..15, pares?: [["Se rompe tu juguete","tristeza"]] }

function Tarjeta({ ronda }) {
  return (
    <div className="em-card">
      {ronda.tipo === 'cara' ? <span className="em-cara" role="img" aria-label="Carita">{ronda.emoji}</span> : <span className="em-texto">{ronda.situacion}</span>}
      <style>{'.em-card{display:flex;align-items:center;justify-content:center;min-height:10rem;padding:.8rem;text-align:center}.em-cara{font-size:7rem;line-height:1}.em-texto{font-size:1.6rem;font-weight:900;line-height:1.2}@media (max-height:700px){.em-card{min-height:6.5rem}.em-cara{font-size:4.5rem}.em-texto{font-size:1.25rem}}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.em-card{min-height:4rem}.em-cara{font-size:3rem}.em-texto{font-size:1rem}}'}</style>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  return (
    <EscenaJuego ctx={ctx} escena={<Tarjeta ronda={ronda} />} ratio={6} max="30rem" ayuda={ronda.tipo === 'cara' ? '¿Qué siente esta carita?' : '¿Cómo te sentirías?'}>
      <Opciones ctx={ctx} texto items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
  );
}

export default function Emociones({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Smile,
    color: '#f59e0b',
    titulo: actividad.titulo || 'Emociones',
    instruccion: actividad.instruccion || 'Descubre qué emoción es y cómo nos sentimos.',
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
