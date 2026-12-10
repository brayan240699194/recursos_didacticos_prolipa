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
        <circle key={`${i}-${j}`} cx={x0 + j * lado + lado / 2} cy={y0 + i * lado + lado / 2} r={lado * 0.36} fill={COLORES[i % COLORES.length]} stroke="#0f172a55" strokeWidth=".6" />
      )))}
    </svg>
  );
}

function Ronda({ ronda, ctx }) {
  const [a, setA] = useState({ f: 1, c: 1 });
  const mostrar = ronda.tipo === 'armar' ? (ctx.revelada ? { f: ronda.f, c: ronda.c } : a) : ronda;
  const cambiar = (que, d) => setA((x) => ({ ...x, [que]: Math.min(ronda.max, Math.max(1, x[que] + d)) }));
  return (
    <EscenaJuego ctx={ctx} escena={<Puntos f={mostrar.f} c={mostrar.c} />} ratio={1} max="28rem" alto={ronda.tipo === 'armar' ? 1 : 0}
      ayuda={ronda.tipo === 'armar' ? 'Las filas van hacia abajo y las columnas hacia el lado.' : 'Cuenta las filas y los puntos de cada fila.'}>
      {ronda.tipo === 'contar' ? (
        <>
          <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
        </>
      ) : (
        <>
          <Marcado nota={`Pide: ${ronda.f} × ${ronda.c}`}>{a.f} × {a.c}</Marcado>
          <div className="mj-pasos">
            <Paso etiqueta="Filas" onMenos={() => cambiar('f', -1)} onMas={() => cambiar('f', 1)} />
            <Paso etiqueta="Columnas" onMenos={() => cambiar('c', -1)} onMas={() => cambiar('c', 1)} />
          </div>
          <Comprobar onClick={() => ctx.responder(a)} />
        </>
      )}
    </EscenaJuego>
  );
}

export default function ArreglosMultiplicacion({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Grid3x3,
    color: '#ea580c',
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
