import { Shapes } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/clasificarLogica.js';

// Clasificación: ¿a qué grupo pertenece? (seres vivos, vertebrados, reciclaje, estados de la materia…).
// El docente elige el tema o escribe el suyo (elemento + grupo, de 2 a 4 grupos).
// { tipo: "clasificar", titulo?, instruccion?, tema?: "todos"|"vivos"|"reinos"|"vertebrados"|"reciclaje"|"materia", rondas?: 3..15, nombreTema?, pares?: [["Sol","Día"]] }

function Tarjeta({ ronda, ctx }) {
  return (
    <div className="cl-card">
      <span className="cl-tema">{ronda.tema}</span>
      <span className="cl-emoji" aria-hidden="true">{ronda.emoji}</span>
      <span className="cl-nombre">{ronda.nombre}</span>
      {ctx.resuelta && <span className="cl-ok">→ {ronda.grupo}</span>}
      <style>{'.cl-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.2rem;min-height:11rem;padding:.8rem;text-align:center}.cl-tema{font-size:.85rem;font-weight:800;color:var(--mj-suave)}.cl-emoji{font-size:4.5rem;line-height:1}.cl-nombre{font-size:1.7rem;font-weight:900;line-height:1.1}.cl-ok{font-size:1.1rem;font-weight:900;color:#10b981}@media (max-height:700px){.cl-card{min-height:7.5rem}.cl-emoji{font-size:3rem}.cl-nombre{font-size:1.3rem}}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.cl-card{min-height:4.5rem;gap:0}.cl-emoji{font-size:2rem}.cl-nombre{font-size:1rem}.cl-ok{font-size:.85rem}.cl-tema{font-size:.7rem}}'}</style>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  return (
    <EscenaJuego ctx={ctx} escena={<Tarjeta ronda={ronda} ctx={ctx} />} ratio={6} max="28rem" ayuda="Elige el grupo al que pertenece.">
      <Opciones ctx={ctx} texto items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Grupo ${k + 1}: ${o}` }))} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
  );
}

export default function Clasificacion({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Shapes,
    color: '#7c3aed',
    titulo: actividad.titulo || 'Clasificación',
    instruccion: actividad.instruccion || 'Elige a qué grupo pertenece cada cosa.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, 'Clasifica en su grupo'],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => r.correcta,
    detalle: { tema: cfg.tema },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
