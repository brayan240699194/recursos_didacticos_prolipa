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
          <line x1={X0} y1={yDe(t)} x2={X0 + ANCHO} y2={yDe(t)} stroke="var(--mj-borde)" strokeWidth={t === 0 ? 1.2 : 0.5} />
          <text x={X0 - 3} y={yDe(t)} textAnchor="end" dominantBaseline="central" fontSize="5" className="mj-txt">{t}</text>
        </g>
      ))}
      {barras.map((b, i) => {
        const v = valores[i];
        const x = X0 + i * w + w * 0.18;
        return (
          <g key={b.nombre}>
            <rect x={x} y={yDe(v)} width={w * 0.64} height={Math.max(0, Y0 + ALTO - yDe(v))} rx="1.5" fill={COLORES[i % COLORES.length]} stroke="#0f172a66" strokeWidth=".6" style={{ transition: 'all .25s' }} />
            {numeros && v > 0 && <text x={x + w * 0.32} y={yDe(v) - 1.8} textAnchor="middle" fontSize="5.4" className="mj-txt">{v}</text>}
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
    <EscenaJuego ctx={ctx} escena={<Grafico barras={barras} valores={mostrar} max={ronda.max} numeros={armar || ronda.numeros} titulo={ronda.datos.titulo} />} ratio={120 / 82} max="34rem" alto={armar ? 2 : 0}
      ayuda={armar ? 'Sube las barras hasta el número de la tabla.' : ronda.datos.titulo}>
      {armar ? (
        <>
          <div className="gr-tabla">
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
  );
}

export default function GraficosBarras({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: ChartColumn,
    color: '#4f46e5',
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
