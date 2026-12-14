import { useState } from 'react';
import { ChartColumn, Minus, Plus } from 'lucide-react';
import MarcoRondas, { Comprobar, EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/graficosLogica.js';

// Gráficos de barras: leer un gráfico y armarlo a partir de una tabla de datos.
// Los ejercicios se generan solos; el docente elige el modo, el nivel y las rondas.
// { tipo: "graficos", titulo?, instruccion?, modo?: "mixto"|"leer"|"armar", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }

const COLORES = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ec4899'];
const X0 = 20;
const ANCHO = 96;
const Y0 = 8;
const ALTO = 52;

function Grafico({ barras, valores, max, numeros, titulo }) {
  const paso = max <= 5 ? 1 : max <= 10 ? 2 : 5;
  const ticks = Array.from({ length: Math.floor(max / paso) + 1 }, (_, k) => k * paso);
  const yDe = (v) => Y0 + ALTO - (v / max) * ALTO;
  const w = ANCHO / barras.length;
  return (
    <svg viewBox="0 0 120 82" className="mj-svg" role="img" aria-label={`Gráfico de barras: ${titulo}`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={X0} y1={yDe(t)} x2={X0 + ANCHO} y2={yDe(t)} stroke={t === 0 ? '#1e3a8a' : '#93c5fd'} strokeWidth={t === 0 ? 1.3 : 0.5} />
          <text x={X0 - 3} y={yDe(t)} textAnchor="end" dominantBaseline="central" fontSize="5.4" fontWeight="900" className="mj-txt">{t}</text>
        </g>
      ))}
      {barras.map((b, i) => {
        const v = valores[i];
        const x = X0 + i * w + w * 0.18;
        return (
          <g key={b.nombre}>
            <rect x={x} y={yDe(v)} width={w * 0.64} height={Math.max(0, Y0 + ALTO - yDe(v))} rx="1.5" fill={COLORES[i % COLORES.length]} stroke="#fff" strokeWidth="1" style={{ transition: 'all .25s' }} />
            {numeros && v > 0 && <text x={x + w * 0.32} y={yDe(v) - 1.8} textAnchor="middle" fontSize="6" fontWeight="900" className="mj-txt">{v}</text>}
            <text x={x + w * 0.32} y="71" textAnchor="middle" fontSize="9">{b.emoji}</text>
            <text x={x + w * 0.32} y="78.5" textAnchor="middle" fontSize="4.6" className="mj-txt" style={{ fontWeight: 700 }}>{b.nombre}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Ronda({ ronda, ctx }) {
  const { barras } = ronda.datos;
  const [mis, setMis] = useState(() => barras.map(() => 0));
  const armar = ronda.tipo === 'armar';
  const mostrar = armar ? (ctx.revelada ? barras.map((b) => b.valor) : mis) : barras.map((b) => b.valor);
  const cambiar = (i, d) => setMis((m) => m.map((v, k) => (k === i ? Math.min(ronda.max, Math.max(0, v + d)) : v)));
  return (
    <>
    <style>{ESTILOS}</style>
    <EscenaJuego ctx={ctx} escena={<Grafico barras={barras} valores={mostrar} max={ronda.max} numeros={armar || ronda.numeros} titulo={ronda.datos.titulo} />} ratio={120 / 82} max="34rem" alto={armar ? 2 : 0}
      ayuda={<span className="mj-ayuda-col"><span className="mj-ayuda-t">{ronda.datos.titulo}</span><span>{armar ? 'Sube cada barra' : 'Mira qué tan alta está la barra'}</span><span className="mj-ayuda-op">{armar ? 'hasta su número' : 'y compárala con los números'}</span></span>}>
      {armar ? (
        <>
          <div className="gr-tabla">
            <div className="gr-fila gr-cab"><span>Meta</span><span style={{ gridColumn: '2 / 5', textAlign: 'center' }}>Tu barra</span></div>
            {barras.map((b, i) => (
              <div key={b.nombre} className="gr-fila">
                <span className="gr-dato" title={`${b.nombre}: ${b.valor}`}>{b.emoji} <b>{b.valor}</b></span>
                <button type="button" className="mj-mas" aria-label={`Bajar ${b.nombre}`} onClick={() => cambiar(i, -1)}><Minus className="size-5" aria-hidden="true" /></button>
                <span className="gr-n">{mis[i]}</span>
                <button type="button" className="mj-mas" aria-label={`Subir ${b.nombre}`} onClick={() => cambiar(i, 1)}><Plus className="size-5" aria-hidden="true" /></button>
              </div>
            ))}
          </div>
          <Comprobar onClick={() => ctx.responder(mis)} />
        </>
      ) : (
        <>
          <Opciones ctx={ctx} texto={!!ronda.opcionesTexto} items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
        </>
      )}
      <style>{'.gr-tabla{display:flex;flex-direction:column;gap:.25rem}.gr-fila{display:grid;grid-template-columns:1fr 2.4rem 1.6rem 2.4rem;align-items:center;gap:.25rem}.gr-fila .mj-mas{height:2.1rem}.gr-dato{font-size:1.05rem;font-weight:800;white-space:nowrap}.gr-n{text-align:center;font-weight:900;font-size:1.1rem}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.gr-tabla{display:grid;grid-template-columns:1fr 1fr;gap:.15rem .4rem}.gr-fila{grid-template-columns:1fr 1.7rem 1rem 1.7rem;gap:.1rem}.gr-fila .mj-mas{height:1.6rem}.gr-dato{font-size:.8rem}}'}</style>
    </EscenaJuego>
    </>
  );
}

// Tema infantil: azul «gráfico» + amarillo. Hoja cuadriculada clara y barras de colores con borde blanco.
const ESTILOS = `
.mj.mj-graficos { background: linear-gradient(160deg, #eff6ff 0%, #fffbeb 60%, #fdf2f8 100%); border: 2px solid #bfdbfe; }
:root.oscuro .mj.mj-graficos { background: linear-gradient(160deg, #15233f 0%, #262515 70%, #2a1a2c 100%); border-color: #1d4ed8; }
.vista-completa .ajuste-caja > .modo-juego > .mj.mj-graficos { background: linear-gradient(160deg, #eff6ff 0%, #fffbeb 60%, #fdf2f8 100%) !important; border: 2px solid #bfdbfe !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .mj.mj-graficos { background: linear-gradient(160deg, #15233f 0%, #262515 70%, #2a1a2c 100%) !important; border-color: #1d4ed8 !important; }
.mj-graficos .mj-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.mj.mj-graficos .mj-pregunta { background: #2563eb; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #1d4ed8; }
.mj-graficos .mj-pregunta span { color: #dbeafe; }
.mj-graficos .mj-pregunta button { background: #fff; color: #2563eb; }
.mj.mj-graficos .mj-figura { background-color: #fffdf0; background-image: radial-gradient(#fde68a 1.6px, transparent 1.6px); background-size: 20px 20px; border: 2px solid #60a5fa; box-shadow: 0 11px 24px -9px #3b82f6; }
:root.oscuro .mj.mj-graficos .mj-figura { background-color: #e8e6d6; background-image: radial-gradient(#d6d0a8 1.6px, transparent 1.6px); border-color: #1d4ed8; box-shadow: 0 11px 24px -9px #1e3a8a; }
.mj-graficos .mj-txt { fill: #1e3a8a; } :root.oscuro .mj-graficos .mj-txt { fill: #1e3a8a; }
.vista-completa .ajuste-caja > .modo-juego .mj-graficos .mj-panel, .mj.mj-graficos .mj-panel { background: #fff; border: 2px solid #f9a8d4; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #ec4899; padding: .75rem; }
:root.oscuro .mj.mj-graficos .mj-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego .mj-graficos .mj-panel { background: #23262b; border-color: #be185d; box-shadow: 0 9px 20px -7px #831843; }
.mj-graficos .mj-estado:not(.mj-rojo) { color: #1d4ed8; } :root.oscuro .mj-graficos .mj-estado:not(.mj-rojo) { color: #93c5fd; }
.mj-graficos .mj-ayuda-col { display: flex; flex-direction: column; align-items: center; gap: .1rem; line-height: 1.15; }
.mj-graficos .mj-ayuda-t { font-size: .85em; opacity: .85; }
.mj-graficos .mj-ayuda-op { font-size: 1.15em; font-weight: 900; padding: 0 .75rem; border-radius: .75rem; background: #dbeafe; }
:root.oscuro .mj-graficos .mj-ayuda-op { background: #1e3a6e; }
.mj-graficos .gr-cab { font-size: .8rem; font-weight: 900; color: #64748b; }
.mj-graficos .gr-dato { background: #fef9c3; border: 2px solid #facc15; border-radius: .75rem; padding: 0 .4rem; color: #713f12; }
.mj-graficos .gr-n { background: #dbeafe; border-radius: .6rem; color: #1e3a8a; }
.mj-graficos .mj-mas { border: 2px solid #60a5fa; border-radius: 1rem; background: #dbeafe; color: #1d4ed8; box-shadow: 0 7px 16px -5px #3b82f6; }
.mj-graficos .mj-mas:active { transform: translateY(2px); box-shadow: none; }
.mj-graficos .mj-opcion { --k: #2563eb; border-color: var(--k); border-width: 2px; border-radius: 1.25rem; font-weight: 900; background: color-mix(in srgb, var(--k) 12%, var(--mj-tarjeta)); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
.mj-graficos .mj-opcion:nth-child(4n+2) { --k: #f59e0b; } .mj-graficos .mj-opcion:nth-child(4n+3) { --k: #22c55e; } .mj-graficos .mj-opcion:nth-child(4n+4) { --k: #ec4899; }
.mj-graficos .mj-opcion:not(:disabled):hover { background: color-mix(in srgb, var(--k) 24%, var(--mj-tarjeta)); border-color: var(--k); }
.mj-graficos .mj-opcion:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.mj-graficos .mj-opcion.mj-bien { background: #15803d; border-color: #15803d !important; box-shadow: 0 8px 18px -6px #15803d; color: #fff; }
.mj-graficos .mj-opcion.mj-mal { opacity: .45; box-shadow: none; }
@media (min-height: 521px) {
  .mj-graficos .gr-tabla { gap: .4rem; }
  .mj-graficos .gr-fila { grid-template-columns: 1fr 3rem 2.4rem 3rem; gap: .35rem; }
  .mj-graficos .gr-fila .gr-dato { font-size: 1.6rem; line-height: 1.2; padding: .1rem .6rem; display: flex; align-items: center; gap: .5rem; }
  .mj-graficos .gr-fila .gr-dato b { font-size: 1.9rem; font-weight: 900; }
  .mj-graficos .gr-fila .gr-n { font-size: 1.6rem; padding: .1rem 0; }
  .mj-graficos .gr-fila .mj-mas { height: 3rem; }
  .mj-graficos .gr-fila .mj-mas svg { width: 1.6rem; height: 1.6rem; }
  .mj-graficos .gr-cab { font-size: .95rem; }
}
@media (max-width: 640px) {
  .mj.mj-graficos { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .mj.mj-graficos { border-radius: 0; border-width: 0 !important; }
  .mj.mj-graficos .mj-figura { padding: 0; border-width: 2px; }
  .mj.mj-graficos .mj-panel { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .mj-graficos .mj-opcion, .mj-graficos .mj-mas { box-shadow: none; } }
`;

export default function GraficosBarras({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: ChartColumn,
    color: '#2563eb',
    clase: 'mj-graficos',
    titulo: actividad.titulo || 'Gráficos de barras',
    instruccion: actividad.instruccion || 'Lee gráficos de barras y arma los tuyos con los datos de la tabla.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'leer' ? r.correcta : undefined),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
