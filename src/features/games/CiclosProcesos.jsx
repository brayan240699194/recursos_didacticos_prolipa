import { useState } from 'react';
import { Eraser, Repeat } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar, EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/ciclosLogica.js';

// Ciclos y procesos: ordenar las etapas del ciclo del agua, de la mariposa, de una planta… y «¿qué pasa después?».
// El docente puede elegir un proceso preparado o escribir el suyo (nombre y etapas en orden).
// { tipo: "ciclos", titulo?, instruccion?, modo?: "mixto"|"ordenar"|"siguiente", proceso?: "todos"|"agua"|"mariposa"|"planta"|"rana"|"dia"|"pan"|"reciclaje", rondas?: 3..15, nombreProceso?, pasos?: ["Primera etapa", …] }

const ESTILOS = `
.ci-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; padding: .5rem; }
.ci-carta { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .15rem; min-height: 5.4rem; padding: .4rem .4rem; border: 2px solid var(--mj-borde); border-radius: 1rem; background: var(--mj-tarjeta); color: inherit; text-align: center; font-weight: 800; font-size: .9rem; line-height: 1.15; transition: transform .12s, border-color .12s; }
.ci-carta:not(:disabled):hover { border-color: var(--mj-acento); transform: translateY(-1px); }
.ci-carta .ci-emoji { font-size: 1.8rem; line-height: 1; }
.ci-puesta { border-color: var(--mj-acento); background: color-mix(in srgb, var(--mj-acento) 16%, var(--mj-tarjeta)); }
.ci-num { position: absolute; top: .25rem; left: .3rem; display: flex; align-items: center; justify-content: center; width: 1.45rem; height: 1.45rem; border-radius: 50%; background: var(--mj-acento); color: #fff; font-size: .8rem; font-weight: 900; }
.ci-sig { display: flex; flex-direction: column; align-items: stretch; gap: .35rem; padding: .6rem; }
.ci-flecha { text-align: center; font-size: 1.4rem; font-weight: 900; color: var(--mj-acento); line-height: 1; }
.ci-sig .ci-carta { min-height: 4.5rem; flex-direction: row; justify-content: flex-start; gap: .6rem; text-align: left; font-size: 1rem; }
.ci-sig .ci-emoji { font-size: 2.2rem; }
.ci-oculta { border-style: dashed; color: var(--mj-suave); justify-content: center !important; font-size: 1.6rem !important; }
@media (min-width: 768px) { .ci-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } .ci-carta { min-height: 6.5rem; font-size: 1rem; } }
@media (max-height: 700px) { .ci-carta { min-height: 4.2rem; font-size: .82rem; padding: .25rem; } .ci-carta .ci-emoji { font-size: 1.4rem; } .ci-grid { gap: .35rem; padding: .35rem; } .ci-sig .ci-carta { min-height: 3.2rem; } .ci-sig .ci-emoji { font-size: 1.6rem; } }
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .ci-carta { min-height: 3.3rem; font-size: .72rem; } .ci-carta .ci-emoji { font-size: 1.1rem; } .ci-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .25rem; padding: .25rem; } .ci-sig { gap: .1rem; padding: .3rem; } .ci-sig .ci-carta { min-height: 2.6rem; font-size: .8rem; } .ci-flecha { font-size: 1rem; } }
`;

const Carta = ({ etapa, children, ...p }) => (
  <button type="button" className="ci-carta" {...p}>
    {children}
    <span className="ci-emoji" aria-hidden="true">{etapa[0]}</span>
    <span>{etapa[1]}</span>
  </button>
);

function Ronda({ ronda, ctx }) {
  const [elegidas, setElegidas] = useState([]);
  if (ronda.tipo === 'siguiente') {
    const actual = ronda.etapas[ronda.actual];
    const sig = ronda.etapas[ronda.actual + 1];
    return (
      <EscenaJuego ctx={ctx} ratio={6} max="30rem" ayuda={ronda.proceso}
        escena={(
          <div className="ci-sig">
            <div className="ci-carta" role="img" aria-label={actual[1]}><span className="ci-emoji" aria-hidden="true">{actual[0]}</span><span>{actual[1]}</span></div>
            <span className="ci-flecha" aria-hidden="true">↓</span>
            {ctx.resuelta ? <div className="ci-carta ci-puesta"><span className="ci-emoji" aria-hidden="true">{sig[0]}</span><span>{sig[1]}</span></div> : <div className="ci-carta ci-oculta" aria-label="¿Qué sigue?">?</div>}
            <style>{ESTILOS}</style>
          </div>
        )}>
        <Opciones ctx={ctx} texto items={ronda.opciones.map((o, k) => ({ contenido: `${o[0]} ${o[1]}`, aria: `Opción ${k + 1}: ${o[1]}` }))} />
        <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
      </EscenaJuego>
    );
  }
  const orden = ctx.resuelta ? ronda.etapas.map((_, i) => i) : ronda.orden; // al terminar, todas quedan en su lugar correcto
  const numeroDe = (e) => (ctx.resuelta ? e + 1 : elegidas.indexOf(e) + 1);
  const alternar = (e) => setElegidas((x) => (x.includes(e) ? x.filter((y) => y !== e) : [...x, e]));
  return (
    <EscenaJuego ctx={ctx} ratio={6} max="44rem" ayuda="Toca las etapas en orden. Toca una para quitarla."
      escena={(
        <div className="ci-grid" role="group" aria-label={ronda.proceso}>
          {orden.map((e) => {
            const n = numeroDe(e);
            return (
              <Carta key={e} etapa={ronda.etapas[e]} disabled={ctx.resuelta} onClick={() => alternar(e)} aria-pressed={n > 0} aria-label={`${ronda.etapas[e][1]}${n ? `, número ${n}` : ''}`} {...(n ? { className: 'ci-carta ci-puesta' } : {})}>
                {n > 0 && <span className="ci-num">{n}</span>}
              </Carta>
            );
          })}
          <style>{ESTILOS}</style>
        </div>
      )}>
      <Comprobar onClick={() => ctx.responder(elegidas)} deshabilitado={elegidas.length === 0} />
      <Boton tamano="sm" variante="secundario" onClick={() => setElegidas([])} disabled={!elegidas.length} className="min-h-12! w-full"><Eraser className="size-5" aria-hidden="true" /> Borrar</Boton>
    </EscenaJuego>
  );
}

export default function CiclosProcesos({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Repeat,
    color: '#16a34a',
    titulo: actividad.titulo || 'Ciclos y procesos',
    instruccion: actividad.instruccion || 'Ordena las etapas de cada ciclo y descubre qué pasa después.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'siguiente' ? r.correcta : undefined),
    detalle: { modo: cfg.modo, proceso: cfg.proceso },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
