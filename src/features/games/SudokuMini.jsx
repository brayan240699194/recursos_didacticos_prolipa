import { useState } from 'react';
import { Eraser, Grid2x2 } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar, EscenaJuego, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, N, NIVELES, conflictos, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/sudokuLogica.js';

// Sudoku mini (4×4): completar con 1, 2, 3 y 4 sin repetir en filas, columnas ni cuadros de 2×2. Tableros con solución única.
// { tipo: "sudoku", titulo?, instruccion?, nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 (por defecto 3) }

const ESTILOS = `
.su-tab { display: grid; grid-template-columns: repeat(4, 1fr); width: min(100%, 17rem); aspect-ratio: 1; margin: 0 auto; border: 3px solid var(--mj-tinta); border-radius: .6rem; overflow: hidden; background: var(--mj-tarjeta); }
.su-celda { display: flex; align-items: center; justify-content: center; border: 1px solid var(--mj-borde); background: transparent; color: inherit; font-size: 1.9rem; font-weight: 900; padding: 0; }
.su-celda:nth-child(4n+2), .su-celda:nth-child(4n+4) { border-right-width: 1px; }
.su-celda:nth-child(4n+2) { border-right: 3px solid var(--mj-tinta); }
.su-celda:nth-child(n+5):nth-child(-n+8) { border-bottom: 3px solid var(--mj-tinta); }
.su-fija { background: color-mix(in srgb, var(--mj-borde) 60%, transparent); }
.su-mia { color: var(--mj-acento); }
.su-sel { outline: 3px solid var(--mj-acento); outline-offset: -3px; background: color-mix(in srgb, var(--mj-acento) 18%, transparent); }
.su-mala { color: #ef4444; }
.su-ok { color: #10b981; }
.su-teclas { display: grid; grid-template-columns: repeat(4, 1fr); gap: .4rem; }
.su-tecla { min-height: 3rem; border: 2px solid var(--mj-borde); border-radius: .8rem; background: var(--mj-tarjeta); color: inherit; font-size: 1.4rem; font-weight: 900; }
.su-tecla:hover { border-color: var(--mj-acento); }
@media (max-height: 700px) { .su-tab { width: min(100%, 9.5rem); } .su-celda { font-size: 1.4rem; } .su-tecla { min-height: 2.2rem; font-size: 1.1rem; } }
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .su-tab { width: min(100%, 8rem); } .su-celda { font-size: 1.1rem; } .su-tecla { min-height: 2rem; font-size: 1rem; } }
`;

function Ronda({ ronda, ctx }) {
  const [g, setG] = useState(() => [...ronda.inicial]);
  const [sel, setSel] = useState(-1);
  const fija = (i) => ronda.inicial[i] !== 0;
  const malas = new Set(ctx.resuelta ? [] : conflictos(g));
  const poner = (v) => { if (sel >= 0 && !fija(sel) && !ctx.resuelta) setG((x) => x.map((y, i) => (i === sel ? v : y))); };
  const mostrar = ctx.resuelta ? ronda.solucion : g;
  const teclado = (e) => {
    if (e.key >= '1' && e.key <= '4') { e.preventDefault(); e.stopPropagation(); poner(Number(e.key)); }
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { e.preventDefault(); e.stopPropagation(); poner(0); }
  };
  return (
    <EscenaJuego ctx={ctx} ratio={1} max="17rem" ayuda="Toca una casilla y luego un número."
      escena={(
        <div className="su-tab" role="grid" aria-label="Sudoku de 4 por 4" onKeyDown={teclado}>
          {mostrar.map((v, i) => (
            <button key={i} type="button" role="gridcell" disabled={ctx.resuelta} onClick={() => setSel(i)} aria-label={`Fila ${Math.floor(i / N) + 1}, columna ${(i % N) + 1}${v ? `, ${v}` : ', vacía'}${fija(i) ? ', pista' : ''}`}
              className={`su-celda ${fija(i) ? 'su-fija' : 'su-mia'} ${sel === i && !ctx.resuelta ? 'su-sel' : ''} ${malas.has(i) ? 'su-mala' : ''} ${ctx.resuelta && !fija(i) ? 'su-ok' : ''}`}>
              {v || ''}
            </button>
          ))}
          <style>{ESTILOS}</style>
        </div>
      )}>
      <div className="su-teclas" role="group" aria-label="Números">
        {[1, 2, 3, 4].map((v) => <button key={v} type="button" className="su-tecla" onClick={() => poner(v)} disabled={ctx.resuelta || sel < 0 || fija(sel)} aria-label={`Poner ${v}`}>{v}</button>)}
      </div>
      <Boton tamano="sm" variante="secundario" onClick={() => poner(0)} disabled={ctx.resuelta || sel < 0 || fija(sel)} className="min-h-12! w-full"><Eraser className="size-5" aria-hidden="true" /> Borrar</Boton>
      <Comprobar onClick={() => ctx.responder(g)} deshabilitado={g.includes(0)} />
      <PistaTeclado ctx={ctx}>Toca una casilla y escribe 1 a 4</PistaTeclado>
    </EscenaJuego>
  );
}

export default function SudokuMini({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Grid2x2,
    color: '#0891b2',
    titulo: actividad.titulo || 'Sudoku mini',
    instruccion: actividad.instruccion || 'Completa el cuadro con los números del 1 al 4 sin repetir.',
    reglas: [`${cfg.rondas} tableros`, `${INTENTOS_RONDA} intentos por tablero`, NIVELES[cfg.nivel]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: () => undefined,
    detalle: { nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
