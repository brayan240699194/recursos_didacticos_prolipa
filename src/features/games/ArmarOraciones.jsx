import { useState } from 'react';
import { Eraser, MessageSquareText } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar, EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { PALETAS, cssRondasInfantil } from './marcoInfantil.js';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/oracionesLogica.js';

const TEMA = cssRondasInfantil('mj-oraciones', PALETAS.turquesa);

// Armar oraciones: ordenar palabras para formar una oración y elegir sus signos (punto, ¿ ? o ¡ !).
// El docente puede escribir sus oraciones con sus signos: «El gato duerme.», «¿Dónde vive el cóndor?».
// { tipo: "oraciones", titulo?, instruccion?, modo?: "mixto"|"ordenar"|"signos", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15, oraciones?: ["El gato duerme."] }

const ESTILOS = `
.or-frase { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: .4rem; min-height: 7rem; padding: .6rem; text-align: center; }
.or-chip { padding: .4rem .75rem; border: 2px solid var(--mj-borde); border-radius: .9rem; background: var(--mj-tarjeta); color: inherit; font-weight: 800; font-size: 1.15rem; line-height: 1.1; transition: transform .12s, border-color .12s; }
.or-chip:not(:disabled):hover { border-color: var(--mj-acento); transform: translateY(-1px); }
.or-puesta { background: color-mix(in srgb, var(--mj-acento) 18%, var(--mj-tarjeta)); border-color: var(--mj-acento); }
.or-vacio { color: var(--mj-suave); font-weight: 700; font-size: .95rem; }
.or-final { font-size: 1.5rem; font-weight: 900; line-height: 1.25; }
@media (max-height: 700px) { .or-frase { min-height: 4.2rem; padding: .3rem; gap: .3rem; } .or-chip { padding: .25rem .5rem; font-size: .95rem; } .or-pool { gap: .3rem; } .or-final { font-size: 1.2rem; } }
.or-pool { display: flex; flex-wrap: wrap; justify-content: center; gap: .5rem; }
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .or-frase { min-height: 4rem; padding: .3rem; } .or-chip { padding: .2rem .5rem; font-size: .95rem; border-radius: .6rem; } .or-final { font-size: 1.05rem; } }
.or-pool .or-chip { min-height: 3rem; padding: .55rem 1.05rem; font-size: 1.45rem; border-radius: 1rem; border-color: var(--mj-acento); background: color-mix(in srgb, var(--mj-acento) 12%, var(--mj-tarjeta)); box-shadow: 0 7px 16px -5px var(--mj-acento); }
.or-pool .or-chip:not(:disabled):active { transform: translateY(2px); box-shadow: 0 1px 0 var(--mj-acento); }
.or-pool .or-chip:disabled { box-shadow: none; }
@media (max-height: 700px) { .or-pool .or-chip { min-height: 2.75rem; padding: .4rem .85rem; font-size: 1.3rem; } }
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .or-pool .or-chip { min-height: 2.5rem; padding: .3rem .7rem; font-size: 1.15rem; } }
.modo-juego .mj-figura .or-frase { gap: clamp(.35rem, 2.5cqmin, 1rem); min-height: 100%; }
.modo-juego .mj-figura .or-frase .or-chip { font-size: clamp(1.15rem, 10cqmin, 2.8rem); padding: .25em .65em; border-width: 2px; border-radius: .8em; background: #fff; color: #134e4a; border-color: var(--mj-acento); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--mj-acento) 70%, #000); }
.modo-juego .mj-figura .or-final { font-size: clamp(1.5rem, 14cqmin, 3.8rem); line-height: 1.15; padding-inline: 1rem; color: #134e4a; }
.modo-juego .mj-figura .or-vacio { font-size: clamp(1rem, 6cqmin, 1.6rem); border: 3px dashed color-mix(in srgb, var(--mj-acento) 55%, transparent); border-radius: 1rem; padding: .5em 1em; }
:root.oscuro .modo-juego .mj-figura .or-frase .or-chip { background: #f0fdfa; }
@keyframes or-pon { from { opacity: 0; transform: scale(.5) translateY(-16px); } 70% { opacity: 1; transform: scale(1.1); } }
@keyframes or-sale { from { opacity: 0; transform: scale(.85); } }
.or-puesta { animation: or-pon .38s cubic-bezier(.34,1.56,.64,1) backwards; }
.or-final { animation: mj-pop .5s ease-out; }
.or-pool .or-chip { animation: or-sale .3s ease-out backwards; }
@media (prefers-reduced-motion: reduce) { .or-puesta, .or-final, .or-pool .or-chip { animation: none; } }
`;

function Ronda({ ronda, ctx }) {
  const [elegidas, setElegidas] = useState([]); // índices de ronda.mezcladas, en el orden que se tocaron
  if (ronda.tipo === 'signos') {
    return (
      <EscenaJuego ctx={ctx} alto={0} ratio={2.2} max="40rem" ayuda="Mira si pregunta, exclama o cuenta algo."
        escena={<p className="or-frase or-final">{ctx.resuelta ? ronda.final : `▢ ${ronda.palabras.join(' ')} ▢`}</p>}>
        <Opciones ctx={ctx} texto items={['Termina con punto ( . )', 'Es pregunta ( ¿ ? )', 'Es exclamación ( ¡ ! )'].map((t, k) => ({ contenido: t, aria: `Opción ${k + 1}: ${t}` }))} columnas={1} />
        <PistaTeclado ctx={ctx}>Teclas 1 a 3</PistaTeclado>
      </EscenaJuego>
    );
  }
  const puestas = elegidas.map((i) => ronda.mezcladas[i]);
  const quitar = (pos) => setElegidas((e) => e.filter((_, k) => k !== pos));
  return (
    <EscenaJuego ctx={ctx} alto={1} ratio={2} max="40rem" ayuda="Toca las palabras en orden. Toca una puesta para quitarla."
      escena={ctx.resuelta ? <p className="or-frase or-final">{ronda.final}</p> : (
        <div className="or-frase" aria-label="Tu oración">
          {elegidas.length === 0 && <span className="or-vacio">Tu oración aparecerá aquí</span>}
          {elegidas.map((idx, pos) => <button key={idx} type="button" className="or-chip or-puesta" onClick={() => quitar(pos)} aria-label={`Quitar «${ronda.mezcladas[idx]}»`}>{ronda.mezcladas[idx]}</button>)}
        </div>
      )}>
      <div className="or-pool" role="group" aria-label="Palabras">
        {ronda.mezcladas.map((p, i) => <button key={i} type="button" className="or-chip" disabled={elegidas.includes(i)} style={elegidas.includes(i) ? { opacity: 0.3 } : undefined} onClick={() => setElegidas((e) => [...e, i])}>{p}</button>)}
      </div>
      <Comprobar onClick={() => ctx.responder(puestas)} deshabilitado={elegidas.length === 0} />
      <Boton tamano="sm" variante="secundario" onClick={() => setElegidas([])} disabled={!elegidas.length} className="min-h-12! w-full"><Eraser className="size-5" aria-hidden="true" /> Borrar</Boton>
    </EscenaJuego>
  );
}

export default function ArmarOraciones({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: MessageSquareText,
    color: '#0d9488',
    clase: 'mj-oraciones',
    estilos: TEMA + ESTILOS, // en la tarjeta: los hijos del panel no se montan al calificar
    titulo: actividad.titulo || 'Armar oraciones',
    instruccion: actividad.instruccion || 'Ordena las palabras y elige los signos de cada oración.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    voz: (r) => (r.tipo === 'signos' ? `¿Qué signos lleva esta oración? ${r.palabras.join(' ')}` : r.pregunta),
    correcta: (r) => (r.tipo === 'signos' ? r.correcta : undefined),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
