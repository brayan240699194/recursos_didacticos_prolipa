import { CalendarDays } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/calendarioLogica.js';

// Calendario: ¿qué día o mes viene?, ¿cuántos días tiene el mes? y fechas importantes del Ecuador (o las del docente).
// { tipo: "calendario", titulo?, instruccion?, modo?: "mixto"|"secuencia"|"dias"|"fechas", rondas?: 3..15, pares?: [["Navidad","25 de diciembre"]] }

const ICONO = { secuencia: '📅', dias: '🗓️', fechas: '🎉' };

// La escena es una hoja de calendario: la pregunta ya está en la cinta, aquí solo va el dato y un dibujo que ayuda a pensar.
function Tarjeta({ ronda }) {
  const sec = ronda.tipo === 'secuencia';
  const banda = sec ? (ronda.unidad === 'mes' ? 'Mes' : 'Día') : ronda.tipo === 'dias' ? 'Mes' : 'Fecha especial';
  return (
    <div className="ca-hoja mj-llena">
      <div className="ca-banda">{banda}</div>
      <div className="ca-cuerpo">
        {sec ? (
          <div className="ca-fila">
            {ronda.antes && <><span className="ca-hueco">?</span><span className="ca-flecha" aria-hidden="true">➜</span></>}
            <span className="ca-texto">{ronda.sujeto}</span>
            {!ronda.antes && <><span className="ca-flecha" aria-hidden="true">➜</span><span className="ca-hueco">?</span></>}
          </div>
        ) : (
          <>
            <span className="ca-emoji" aria-hidden="true">{ICONO[ronda.tipo]}</span>
            <span className="ca-texto">{ronda.sujeto}</span>
            {ronda.tipo === 'dias' && <span className="ca-hueco ca-dias">? días</span>}
          </>
        )}
      </div>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  return (
    <>
    <style>{ESTILOS}</style>
    <EscenaJuego ctx={ctx} escena={<Tarjeta ronda={ronda} />} ratio={4 / 3} max="30rem" ayuda={<span className="ca-ayuda"><span>{AYUDA[ronda.tipo]}</span><span className="ca-ayuda-op">{ronda.tipo === 'secuencia' ? (ronda.antes ? '? ➜ ' + ronda.sujeto : ronda.sujeto + ' ➜ ?') : 'Elige una respuesta'}</span></span>}>
      <Opciones ctx={ctx} texto items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
    </>
  );
}

const AYUDA = { secuencia: 'Piensa en el orden', dias: 'Piensa en cuántos días dura', fechas: 'Piensa en esa fecha' };

// Tema infantil: rojo «hoja de calendario» + amarillo. Hoja con banda roja y argollas.
const ESTILOS = `
.ca-hoja { position: relative; width: 100%; height: 100%; min-height: 9rem; display: flex; flex-direction: column; border-radius: 1rem; overflow: hidden; background: #fff; border: 2px solid #fecaca; }
.ca-banda { flex: 0 0 auto; background: #dc2626; color: #fff; text-align: center; font-weight: 900; text-transform: uppercase; letter-spacing: .08em; padding: .35rem 0; font-size: clamp(1rem, 7cqmin, 2rem); }
.ca-cuerpo { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .4rem; padding: .5rem; color: #7f1d1d; text-align: center; }
.ca-fila { display: flex; align-items: center; justify-content: center; gap: clamp(.4rem, 3cqmin, 1.2rem); flex-wrap: wrap; }
.ca-emoji { font-size: clamp(2.5rem, 22cqmin, 7rem); line-height: 1; }
.ca-texto { font-size: clamp(1.5rem, 12cqmin, 3.6rem); font-weight: 900; line-height: 1.1; }
.ca-flecha { font-size: clamp(1.5rem, 9cqmin, 3rem); color: #dc2626; }
.ca-hueco { display: inline-grid; place-items: center; min-width: 1.4em; padding: 0 .5em; border: 4px dashed #f59e0b; border-radius: 1rem; background: #fef9c3; color: #b45309; font-weight: 900; font-size: clamp(1.5rem, 12cqmin, 3.6rem); }
.ca-dias { font-size: clamp(1.2rem, 9cqmin, 2.6rem); }
.ca-ayuda { display: flex; flex-direction: column; align-items: center; gap: .15rem; line-height: 1.15; }
.ca-ayuda-op { font-size: 1.15em; font-weight: 900; padding: 0 .75rem; border-radius: .75rem; background: #fee2e2; }
:root.oscuro .ca-ayuda-op { background: #4a1d1d; }
.mj.mj-calendario { background: linear-gradient(160deg, #fef2f2 0%, #fffbeb 60%, #f0f9ff 100%); border: 2px solid #fecaca; }
:root.oscuro .mj.mj-calendario { background: linear-gradient(160deg, #3a1818 0%, #262515 70%, #172a33 100%); border-color: #b91c1c; }
.vista-completa .ajuste-caja > .modo-juego > .mj.mj-calendario { background: linear-gradient(160deg, #fef2f2 0%, #fffbeb 60%, #f0f9ff 100%) !important; border: 2px solid #fecaca !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .mj.mj-calendario { background: linear-gradient(160deg, #3a1818 0%, #262515 70%, #172a33 100%) !important; border-color: #b91c1c !important; }
.mj-calendario .mj-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.mj.mj-calendario .mj-pregunta { background: #dc2626; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #b91c1c; }
.mj-calendario .mj-pregunta span { color: #fee2e2; }
.mj-calendario .mj-pregunta button { background: #fff; color: #dc2626; }
.mj.mj-calendario .mj-figura { background-color: #fffdf0; background-image: radial-gradient(#fde68a 1.6px, transparent 1.6px); background-size: 20px 20px; border: 2px solid #f87171; box-shadow: 0 11px 24px -9px #ef4444; }
:root.oscuro .mj.mj-calendario .mj-figura { background-color: #e8e6d6; background-image: radial-gradient(#d6d0a8 1.6px, transparent 1.6px); border-color: #b91c1c; box-shadow: 0 11px 24px -9px #7f1d1d; }
.vista-completa .ajuste-caja > .modo-juego .mj-calendario .mj-panel, .mj.mj-calendario .mj-panel { background: #fff; border: 2px solid #7dd3fc; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #38bdf8; padding: .75rem; }
:root.oscuro .mj.mj-calendario .mj-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego .mj-calendario .mj-panel { background: #23262b; border-color: #0e7490; box-shadow: 0 9px 20px -7px #155e75; }
.mj-calendario .mj-estado:not(.mj-rojo) { color: #b91c1c; } :root.oscuro .mj-calendario .mj-estado:not(.mj-rojo) { color: #fca5a5; }
.mj-calendario .mj-opcion { --k: #dc2626; border-color: var(--k); border-width: 2px; border-radius: 1.25rem; font-weight: 900; background: color-mix(in srgb, var(--k) 12%, var(--mj-tarjeta)); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
.mj-calendario .mj-opcion:nth-child(4n+2) { --k: #0ea5e9; } .mj-calendario .mj-opcion:nth-child(4n+3) { --k: #22c55e; } .mj-calendario .mj-opcion:nth-child(4n+4) { --k: #a855f7; }
.mj-calendario .mj-opcion:not(:disabled):hover { background: color-mix(in srgb, var(--k) 24%, var(--mj-tarjeta)); border-color: var(--k); }
.mj-calendario .mj-opcion:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.mj-calendario .mj-opcion.mj-bien { background: #15803d; border-color: #15803d !important; box-shadow: 0 8px 18px -6px #15803d; color: #fff; }
.mj-calendario .mj-opcion.mj-mal { opacity: .45; box-shadow: none; }
@media (max-width: 640px) {
  .mj.mj-calendario { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .mj.mj-calendario { border-radius: 0; border-width: 0 !important; }
  .mj.mj-calendario .mj-figura { padding: 0; border-width: 2px; }
  .mj.mj-calendario .mj-panel { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .mj-calendario .mj-opcion { box-shadow: none; } }
`;

export default function Calendario({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: CalendarDays,
    color: '#dc2626',
    clase: 'mj-calendario',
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
