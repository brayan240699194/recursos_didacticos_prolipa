import { Puzzle } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/partesLogica.js';

// Partes y funciones: ¿para qué sirve cada parte de la planta, el cuerpo, la computadora, la célula…? y «¿qué parte hace esto?».
// El docente elige el tema o escribe el suyo (nombre + parte y función).
// { tipo: "partes", titulo?, instruccion?, modo?: "mixto"|"funcion"|"parte", conjunto?: "todos"|"planta"|"cuerpo"|"computadora"|"celula", rondas?: 3..15, nombreTodo?, pares?: [["La raíz","Absorbe agua"]] }

function Tarjeta({ ronda, ctx }) {
  const f = ronda.tipo === 'funcion';
  return (
    <div className="mj-card pf-card">
      <span className="pf-emoji" aria-hidden="true">{ronda.emoji}</span>
      <span className="pf-tema">{ronda.conjunto}</span>
      <span className="pf-texto">{f ? ronda.parte : (ctx.resuelta ? ronda.parte : ronda.funcion)}</span>
      {f && ctx.resuelta && <span className="pf-ok">{ronda.funcion}</span>}
      <style>{'.pf-emoji{font-size:clamp(2.5rem,24cqmin,7rem);line-height:1}.pf-tema{padding:.2rem .8rem;border-radius:999px;border:1.5px solid var(--mj-borde);font-size:clamp(.75rem,3.4cqmin,1.05rem);font-weight:800;color:var(--mj-suave)}.pf-texto{font-size:clamp(1.2rem,8.5cqmin,2.8rem);font-weight:900;line-height:1.15}.pf-ok{padding:.2rem .9rem;border-radius:999px;font-size:clamp(.95rem,4.5cqmin,1.5rem);font-weight:900;color:#10b981;background:color-mix(in srgb,#10b981 14%,transparent);animation:mj-entra .25s ease-out}'}</style>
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
