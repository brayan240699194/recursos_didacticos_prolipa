import { useState } from 'react';
import { Grid3x3 } from 'lucide-react';
import MarcoRondas, { Comprobar, EscenaJuego, Marcado, Opciones, Paso, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/arreglosLogica.js';

// Multiplicación con arreglos: filas × columnas de puntos, para entender la multiplicación antes de memorizarla.
// Los ejercicios se generan solos; el docente elige hasta qué tabla llegar, el modo y las rondas.
// { tipo: "arreglos", titulo?, instruccion?, modo?: "mixto"|"contar"|"armar", maxFactor?: 5|7|10, rondas?: 3..15 }

const COLORES = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ec4899', '#eab308', '#14b8a6', '#ef4444', '#6366f1', '#84cc16'];

function Puntos({ f, c }) {
  const lado = 100 / Math.max(f, c, 6);
  const w = c * lado;
  const h = f * lado;
  const x0 = (100 - w) / 2;
  const y0 = (100 - h) / 2;
  return (
    <svg viewBox="0 0 100 100" className="mj-svg" role="img" aria-label={`${f} filas de ${c} puntos`}>
      {Array.from({ length: f }, (_, i) => Array.from({ length: c }, (_, j) => (
        <circle key={`${i}-${j}`} cx={x0 + j * lado + lado / 2} cy={y0 + i * lado + lado / 2} r={lado * 0.38} fill={COLORES[i % COLORES.length]} stroke="#fff" strokeWidth="1.2" />
      )))}
    </svg>
  );
}

// Ayuda en columna: idea, cómo se lee y la operación, una debajo de otra.
function Ayuda({ f, c, titulo }) {
  return (
    <span className="mj-ayuda-col">
      <span className="mj-ayuda-t">{titulo}</span>
      <span>{f} {f === 1 ? 'fila' : 'filas'} de {c}</span>
      <span className="mj-ayuda-op">{f} × {c}</span>
    </span>
  );
}

function Ronda({ ronda, ctx }) {
  const [a, setA] = useState({ f: 1, c: 1 });
  const mostrar = ronda.tipo === 'armar' ? (ctx.revelada ? { f: ronda.f, c: ronda.c } : a) : ronda;
  const cambiar = (que, d) => setA((x) => ({ ...x, [que]: Math.min(ronda.max, Math.max(1, x[que] + d)) }));
  return (
    <>
    <style>{ESTILOS}</style>
    <EscenaJuego ctx={ctx} escena={<Puntos f={mostrar.f} c={mostrar.c} />} ratio={1} max="28rem" alto={ronda.tipo === 'armar' ? 1 : 0}
      ayuda={<Ayuda f={ronda.f} c={ronda.c} titulo={ronda.tipo === 'armar' ? 'Multiplicar es repetir' : 'Cada fila repite el mismo número'} />}>
      {ronda.tipo === 'contar' ? (
        <>
          <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
        </>
      ) : (
        <>
          <Marcado nota={`${a.f} × ${a.c} = ${a.f * a.c} puntos`}>{a.f} {a.f === 1 ? 'fila' : 'filas'} de {a.c}</Marcado>
          <div className="mj-pasos">
            <Paso etiqueta="Filas ↓" onMenos={() => cambiar('f', -1)} onMas={() => cambiar('f', 1)} />
            <Paso etiqueta="Columnas →" onMenos={() => cambiar('c', -1)} onMas={() => cambiar('c', 1)} />
          </div>
          <Comprobar onClick={() => ctx.responder(a)} />
        </>
      )}
    </EscenaJuego>
    </>
  );
}

// Tema infantil: naranja «fichas de colores» + celeste. Puntos grandes sobre hoja cuadriculada clara.
const ESTILOS = `
.mj-arreglos .mj-objetivo { flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: .15rem; }
.mj-arreglos .mj-objetivo .mj-nota { font-size: 1.15rem; font-weight: 900; color: #c2410c; background: #ffedd5; border-radius: .75rem; padding: 0 .75rem; }
:root.oscuro .mj-arreglos .mj-objetivo .mj-nota { color: #fdba74; background: #4a2a12; }
.mj-arreglos .mj-ayuda-col { display: flex; flex-direction: column; align-items: center; gap: .1rem; line-height: 1.15; }
.mj-arreglos .mj-ayuda-t { font-size: .85em; opacity: .85; }
.mj-arreglos .mj-ayuda-op { font-size: 1.5em; font-weight: 900; padding: 0 .75rem; border-radius: .75rem; background: #ffedd5; }
:root.oscuro .mj-arreglos .mj-ayuda-op { background: #4a2a12; }
.mj.mj-arreglos { background: linear-gradient(160deg, #fff7ed 0%, #fffbeb 60%, #f0f9ff 100%); border: 2px solid #fed7aa; }
:root.oscuro .mj.mj-arreglos { background: linear-gradient(160deg, #35210f 0%, #262515 70%, #172a33 100%); border-color: #c2410c; }
.vista-completa .ajuste-caja > .modo-juego > .mj.mj-arreglos { background: linear-gradient(160deg, #fff7ed 0%, #fffbeb 60%, #f0f9ff 100%) !important; border: 2px solid #fed7aa !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .mj.mj-arreglos { background: linear-gradient(160deg, #35210f 0%, #262515 70%, #172a33 100%) !important; border-color: #c2410c !important; }
.mj-arreglos .mj-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.mj.mj-arreglos .mj-pregunta { background: #c2410c; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #c2410c; }
.mj-arreglos .mj-pregunta span { color: #ffedd5; }
.mj-arreglos .mj-pregunta button { background: #fff; color: #ea580c; }
.mj.mj-arreglos .mj-figura { background-color: #fffdf0; background-image: linear-gradient(#fde68a66 1px, transparent 1px), linear-gradient(90deg, #fde68a66 1px, transparent 1px); background-size: 20px 20px; border: 2px solid #fb923c; box-shadow: 0 11px 24px -9px #f97316; }
:root.oscuro .mj.mj-arreglos .mj-figura { background-color: #e8e6d6; background-image: linear-gradient(#d6d0a866 1px, transparent 1px), linear-gradient(90deg, #d6d0a866 1px, transparent 1px); border-color: #c2410c; box-shadow: 0 11px 24px -9px #7c2d12; }
.vista-completa .ajuste-caja > .modo-juego .mj-arreglos .mj-panel, .mj.mj-arreglos .mj-panel { background: #fff; border: 2px solid #7dd3fc; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #38bdf8; padding: .75rem; }
:root.oscuro .mj.mj-arreglos .mj-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego .mj-arreglos .mj-panel { background: #23262b; border-color: #0e7490; box-shadow: 0 9px 20px -7px #155e75; }
.mj-arreglos .mj-estado:not(.mj-rojo) { color: #c2410c; } :root.oscuro .mj-arreglos .mj-estado:not(.mj-rojo) { color: #fdba74; }
.mj-arreglos .mj-opcion { --k: #ea580c; border-color: var(--k); border-width: 2px; border-radius: 1.25rem; font-weight: 900; background: color-mix(in srgb, var(--k) 12%, var(--mj-tarjeta)); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
.mj-arreglos .mj-opcion:nth-child(4n+2) { --k: #0ea5e9; } .mj-arreglos .mj-opcion:nth-child(4n+3) { --k: #22c55e; } .mj-arreglos .mj-opcion:nth-child(4n+4) { --k: #a855f7; }
.mj-arreglos .mj-opcion:not(:disabled):hover { background: color-mix(in srgb, var(--k) 24%, var(--mj-tarjeta)); border-color: var(--k); }
.mj-arreglos .mj-opcion:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.mj-arreglos .mj-opcion.mj-bien { background: #15803d; border-color: #15803d !important; box-shadow: 0 8px 18px -6px #15803d; color: #fff; }
.mj-arreglos .mj-opcion.mj-mal { opacity: .45; box-shadow: none; }
.mj-arreglos .mj-paso button { border: 2px solid #fb923c; border-radius: 1rem; background: #ffedd5; color: #9a3412; font-weight: 900; box-shadow: 0 7px 16px -5px #f97316; }
.mj-arreglos .mj-paso button:active { transform: translateY(2px); box-shadow: none; }
@media (max-width: 640px) {
  .mj.mj-arreglos { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .mj.mj-arreglos { border-radius: 0; border-width: 0 !important; }
  .mj.mj-arreglos .mj-figura { padding: 0; border-width: 2px; }
  .mj.mj-arreglos .mj-panel { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .mj-arreglos .mj-opcion { box-shadow: none; } }
`;

export default function ArreglosMultiplicacion({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Grid3x3,
    color: '#ea580c',
    clase: 'mj-arreglos',
    titulo: actividad.titulo || 'Multiplicación con arreglos',
    instruccion: actividad.instruccion || 'Cuenta y arma arreglos de puntos para entender la multiplicación.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'contar' ? r.correcta : undefined),
    detalle: { modo: cfg.modo, maxFactor: cfg.maxFactor },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
