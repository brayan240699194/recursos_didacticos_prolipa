import { Puzzle } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/partesLogica.js';

// Partes y funciones: ¿para qué sirve cada parte de la planta, el cuerpo, la computadora, la célula…? y «¿qué parte hace esto?».
// El docente elige el tema o escribe el suyo (nombre + parte y función).
// { tipo: "partes", titulo?, instruccion?, modo?: "mixto"|"funcion"|"parte", conjunto?: "todos"|"planta"|"cuerpo"|"computadora"|"celula", rondas?: 3..15, nombreTodo?, pares?: [["La raíz","Absorbe agua"]] }

function Tarjeta({ ronda, ctx }) {
  const f = ronda.tipo === 'funcion';
  return (
    <div className="pf-card">
      <span className="pf-emoji" aria-hidden="true">{ronda.emoji}</span>
      <span className="pf-tema">{ronda.conjunto}</span>
      <span className="pf-texto">{f ? ronda.parte : (ctx.resuelta ? ronda.parte : ronda.funcion)}</span>
      {f && ctx.resuelta && <span className="pf-ok">{ronda.funcion}</span>}
      <style>{'.pf-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.3rem;min-height:11rem;padding:.8rem;text-align:center}.pf-emoji{font-size:3rem;line-height:1}.pf-tema{font-size:.85rem;font-weight:800;color:var(--mj-suave)}.pf-texto{font-size:1.5rem;font-weight:900;line-height:1.15}.pf-ok{font-size:.95rem;font-weight:700;color:#10b981}@media (max-height:700px){.pf-card{min-height:7rem}.pf-emoji{font-size:2.2rem}.pf-texto{font-size:1.2rem}}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.pf-card{min-height:4.5rem;gap:.1rem}.pf-emoji{font-size:1.5rem}.pf-texto{font-size:1rem}.pf-ok{font-size:.75rem}}'}</style>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  return (
    <EscenaJuego ctx={ctx} escena={<Tarjeta ronda={ronda} ctx={ctx} />} ratio={6} max="30rem" ayuda={ronda.tipo === 'funcion' ? '¿Para qué sirve?' : '¿Qué parte es?'}>
      <Opciones ctx={ctx} texto columnas={1} items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
  );
}

export default function PartesFunciones({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Puzzle,
    color: '#0d9488',
    titulo: actividad.titulo || 'Partes y funciones',
    instruccion: actividad.instruccion || 'Descubre para qué sirve cada parte.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => r.correcta,
    detalle: { modo: cfg.modo, conjunto: cfg.conjunto },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
