import { useState } from 'react';
import { Eraser, History } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar, EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/tiempoLogica.js';

// Línea de tiempo: ordenar hechos del más antiguo al más reciente, «¿cuál ocurrió primero?» y «¿en qué año?».
// El docente elige el tema (Ecuador, el mundo) o escribe sus propios hechos con su año.
// { tipo: "tiempo", titulo?, instruccion?, modo?: "mixto"|"ordenar"|"primero"|"anio", tema?: "ecuador"|"mundo"|"todos", rondas?: 3..15, pares?: [["Hecho","1830"]] }

const ESTILOS = `
.lt-lista { display: flex; flex-direction: column; gap: .4rem; padding: .5rem; }
.lt-hecho { position: relative; display: flex; align-items: center; gap: .6rem; min-height: 3.2rem; padding: .4rem .7rem .4rem .5rem; border: 2px solid var(--mj-borde); border-radius: 1rem; background: var(--mj-tarjeta); color: inherit; text-align: left; font-weight: 800; font-size: .95rem; line-height: 1.15; }
.lt-hecho:not(:disabled):hover { border-color: var(--mj-acento); }
.lt-puesto { border-color: var(--mj-acento); background: color-mix(in srgb, var(--mj-acento) 16%, var(--mj-tarjeta)); }
.lt-num { display: flex; flex: none; align-items: center; justify-content: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--mj-borde); color: inherit; font-size: .85rem; font-weight: 900; }
.lt-puesto .lt-num { background: var(--mj-acento); color: #fff; }
.lt-anio { margin-left: auto; font-weight: 900; color: #10b981; }
.lt-grande { display: flex; align-items: center; justify-content: center; min-height: 8rem; padding: 1rem; text-align: center; font-size: 1.5rem; font-weight: 900; line-height: 1.2; }
@media (max-height: 700px) { .lt-hecho { min-height: 2.6rem; font-size: .85rem; } .lt-lista { gap: .3rem; padding: .35rem; } .lt-grande { min-height: 5rem; font-size: 1.2rem; } }
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .lt-hecho { min-height: 2.1rem; font-size: .75rem; padding: .2rem .5rem; } .lt-lista { gap: .2rem; padding: .25rem; } .lt-grande { min-height: 3.5rem; font-size: 1rem; } }
`;

function Ronda({ ronda, ctx }) {
  const [elegidos, setElegidos] = useState([]);
  if (ronda.tipo === 'ordenar') {
    const orden = ctx.resuelta ? ronda.eventos.map((_, i) => i) : ronda.orden;
    const num = (e) => (ctx.resuelta ? e + 1 : elegidos.indexOf(e) + 1);
    const alternar = (e) => setElegidos((x) => (x.includes(e) ? x.filter((y) => y !== e) : [...x, e]));
    return (
      <EscenaJuego ctx={ctx} ratio={6} max="40rem" ayuda="Toca primero el hecho más antiguo. Toca uno para quitarlo."
        escena={(
          <div className="lt-lista" role="group" aria-label="Hechos por ordenar">
            {orden.map((e) => {
              const n = num(e);
              return (
                <button key={e} type="button" disabled={ctx.resuelta} onClick={() => alternar(e)} aria-pressed={n > 0} className={`lt-hecho ${n ? 'lt-puesto' : ''}`} aria-label={`${ronda.eventos[e][0]}${n ? `, número ${n}` : ''}`}>
                  <span className="lt-num">{n || ''}</span>
                  <span>{ronda.eventos[e][0]}</span>
                  {ctx.resuelta && <span className="lt-anio">{ronda.eventos[e][1]}</span>}
                </button>
              );
            })}
            <style>{ESTILOS}</style>
          </div>
        )}>
        <Comprobar onClick={() => ctx.responder(elegidos)} deshabilitado={elegidos.length === 0} />
        <Boton tamano="sm" variante="secundario" onClick={() => setElegidos([])} disabled={!elegidos.length} className="min-h-12! w-full"><Eraser className="size-5" aria-hidden="true" /> Borrar</Boton>
      </EscenaJuego>
    );
  }
  const esAnio = ronda.tipo === 'anio';
  return (
    <EscenaJuego ctx={ctx} ratio={3} max="30rem" ayuda={esAnio ? 'Elige el año.' : 'Elige el que pasó primero.'}
      escena={<div className="lt-grande">{esAnio ? ronda.texto : '¿Cuál ocurrió primero?'}<style>{ESTILOS}</style></div>}>
      <Opciones ctx={ctx} texto columnas={esAnio ? 2 : 1} items={ronda.opciones.map((o, k) => ({ contenido: String(o), aria: `Opción ${k + 1}: ${o}` }))} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
  );
}

export default function LineaTiempo({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: History,
    color: '#b45309',
    titulo: actividad.titulo || 'Línea de tiempo',
    instruccion: actividad.instruccion || 'Ordena los hechos del más antiguo al más reciente.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'ordenar' ? undefined : r.correcta),
    detalle: { modo: cfg.modo, tema: cfg.tema },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
