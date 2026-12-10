import { useState } from 'react';
import { Coins, Eraser } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar, EscenaJuego, Marcado, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, PIEZAS, PIEZAS_NIVEL, configDe, evaluarRespuesta, explicacionRonda, formato, generarPartida, pistaRonda, suma } from '../../dominio/juegos/dineroLogica.js';

// Dinero y vueltos: contar monedas y billetes, pagar justo y calcular el vuelto (dólares y centavos).
//   - contar: monedas y billetes → «¿cuánto dinero hay?» (opciones)
//   - pagar:  un precio → el niño toca piezas hasta pagar justo
//   - vuelto: se entrega una pieza más grande → «¿cuánto es el vuelto?» (opciones)
// Los ejercicios se generan solos; el docente elige el modo, el nivel y las rondas.
// { tipo: "dinero", titulo?, instruccion?, modo?: "mixto"|"contar"|"pagar"|"vuelto", nivel?: "centavos"|"dolares"|"mixto", rondas?: 3..15 }

const ancho = (v) => (PIEZAS[v].tipo === 'billete' ? 40 : PIEZAS[v].radio * 2 + 4);

/** Una moneda o un billete (para usar dentro de un <svg>), centrado en (cx, cy). */
function Pieza({ valor, cx, cy, escala = 1 }) {
  const p = PIEZAS[valor];
  if (p.tipo === 'billete')
    return (
      <g transform={`translate(${cx} ${cy}) scale(${escala})`}>
        <rect x="-18" y="-9" width="36" height="18" rx="2" fill={p.color} stroke="#052e16" strokeWidth="1" />
        <rect x="-15" y="-6" width="30" height="12" rx="1" fill="none" stroke="#bbf7d0" strokeWidth=".6" strokeDasharray="2 1.4" />
        <text x="0" y="1" textAnchor="middle" dominantBaseline="central" fontSize="8.5" fontWeight="900" fill="#f0fdf4">{p.texto}</text>
      </g>
    );
  return (
    <g transform={`translate(${cx} ${cy}) scale(${escala})`}>
      <circle r={p.radio} fill={p.color} stroke="#292524" strokeWidth="1" />
      <circle r={p.radio - 2} fill="none" stroke="#ffffff66" strokeWidth=".7" />
      <text x="0" y="0.5" textAnchor="middle" dominantBaseline="central" fontSize={p.texto.length > 2 ? 6.6 : 8} fontWeight="900" fill="#1c1917">{p.texto}</text>
    </g>
  );
}

/** Reparte las piezas en filas dentro de un ancho dado y devuelve { nodos, alto }. */
function filas(piezas, x0, y0, anchoTotal, escala = 1) {
  let x = 0;
  let y = 0;
  let altoFila = 0;
  const pos = [];
  for (const v of piezas) {
    const w = ancho(v) * escala + 3;
    if (x + w > anchoTotal && x > 0) {
      x = 0;
      y += altoFila + 3;
      altoFila = 0;
    }
    const h = (PIEZAS[v].tipo === 'billete' ? 18 : PIEZAS[v].radio * 2) * escala;
    pos.push({ v, cx: x0 + x + w / 2 - 1.5, cy: y0 + y + h / 2 });
    x += w;
    altoFila = Math.max(altoFila, h);
  }
  const usadoX = Math.max(...pos.map((p) => p.cx + ancho(p.v) * escala / 2 - x0), 0);
  return { pos, alto: y + altoFila, usadoX };
}

function Montón({ piezas, x0, y0, ancho: a, escala, altoMax = 86 - y0 }) {
  // Si no cabe en el alto disponible, se achica hasta caber (nunca se sale del dibujo) y se centra.
  let e = escala;
  let r = filas(piezas, x0, y0, a, e);
  while (r.alto > altoMax && e > 0.5) {
    e -= 0.05;
    r = filas(piezas, x0, y0, a, e);
  }
  const corrimiento = (a - r.usadoX) / 2; // centra el montón a lo ancho
  const bajada = Math.max(0, (altoMax - r.alto) / 2); // y a lo alto
  return r.pos.map((p, k) => <Pieza key={k} valor={p.v} cx={p.cx + corrimiento} cy={p.cy + bajada} escala={e} />);
}

const Etiqueta = ({ x, y, texto, tam = 6, ancho: w = 46 }) => (
  <g>
    <rect x={x - w / 2} y={y - tam} width={w} height={tam * 2} rx="3" fill="#fde68a" stroke="#b45309" strokeWidth=".8" />
    <text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="central" fontSize={tam * 1.35} fontWeight="900" fill="#451a03">{texto}</text>
  </g>
);

function Ronda({ ronda, ctx }) {
  const [pila, setPila] = useState([]);
  const pagar = ronda.tipo === 'pagar';
  const total = suma(pila);

  const escena = (
    <svg viewBox="0 0 120 90" className="mj-svg" role="img" aria-label={ronda.pregunta}>
      {ronda.tipo === 'contar' && <Montón piezas={ronda.piezas} x0={4} y0={4} ancho={112} escala={1.45} />}
      {ronda.tipo !== 'contar' && (
        <>
          <text x="22" y="22" textAnchor="middle" dominantBaseline="central" fontSize="26">{ronda.emoji}</text>
          <Etiqueta x={72} y={20} texto={`Cuesta ${formato(ronda.precio)}`} tam={7} ancho={64} />
        </>
      )}
      {ronda.tipo === 'vuelto' && (
        <>
          <text x="60" y="46" textAnchor="middle" fontSize="7.5" className="mj-txt">Entregas</text>
          <Pieza valor={ronda.pago} cx={60} cy={66} escala={2} />
        </>
      )}
      {pagar && (
        <>
          <text x="60" y="42" textAnchor="middle" fontSize="7.5" className="mj-txt">Tu pago: {formato(total)}</text>
          {pila.length === 0 ? <text x="60" y="66" textAnchor="middle" fontSize="7" fill="#94a3b8" fontWeight="700">Toca las piezas para pagar</text> : <Montón piezas={pila} x0={4} y0={50} ancho={112} escala={pila.length > 9 ? 0.8 : 1} />}
        </>
      )}
    </svg>
  );

  const comprobar = () => ctx.responder(pila);
  return (
    <EscenaJuego ctx={ctx} escena={escena} ratio={120 / 90} max="32rem" alto={pagar ? 2 : 0} ayuda={pagar ? 'Toca las piezas para pagar justo.' : ronda.tipo === 'vuelto' ? 'Resta: lo que entregas − lo que cuesta.' : 'Suma todas las piezas.'}>
      {!pagar && <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: formato(o), aria: `Opción ${k + 1}: ${formato(o)}` }))} />}
      {!pagar && <PistaTeclado ctx={ctx}>Teclas 1 a 4</PistaTeclado>}
      {pagar && (
        <>
          <Marcado nota={`Precio: ${formato(ronda.precio)}`}>{formato(total)}</Marcado>
          <div className="mj-opciones mj-piezas" style={{ '--mj-cols': PIEZAS_NIVEL[ronda.nivel].length > 5 ? 4 : 3 }}>
            {PIEZAS_NIVEL[ronda.nivel].map((v) => (
              <button key={v} type="button" onClick={() => setPila((p) => [...p, v].slice(-14))} aria-label={`Agregar ${formato(v)}`} className="mj-opcion mj-pieza">
                <svg viewBox="-22 -13 44 26" width="52" height="32" aria-hidden="true"><Pieza valor={v} cx={0} cy={0} escala={1.1} /></svg>
              </button>
            ))}
          </div>
          <div className="mj-fila-botones">
            <Comprobar onClick={comprobar} deshabilitado={pila.length === 0} />
            <Boton tamano="sm" variante="secundario" onClick={() => setPila((p) => p.slice(0, -1))} disabled={pila.length === 0} className="min-h-12! w-full"><Eraser className="size-5" aria-hidden="true" /> Quitar</Boton>
          </div>
        </>
      )}
      <style>{'.mj-pieza{min-height:3.2rem;padding:.2rem}.mj-fila-botones{display:grid;grid-template-columns:1.5fr 1fr;gap:.5rem}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.mj-fila-botones{grid-template-columns:1.3fr 1fr}.mj-fila-botones button{white-space:nowrap;padding-inline:.4rem!important;font-size:.9rem!important}.mj-opciones.mj-piezas{grid-template-columns:repeat(auto-fit,minmax(2.2rem,1fr))}.mj-pieza{min-height:1.9rem}.mj-pieza svg{height:20px;width:34px}.mj-fila-botones{gap:.3rem}.mj-fila-botones button{min-height:2.3rem!important}}'}</style>
    </EscenaJuego>
  );
}

export default function DineroVueltos({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Coins,
    color: '#ca8a04',
    titulo: actividad.titulo || 'Dinero y vueltos',
    instruccion: actividad.instruccion || 'Cuenta el dinero, paga justo y calcula el vuelto.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg).map((r) => ({ ...r, nivel: cfg.nivel })),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'pagar' ? undefined : r.correcta),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
