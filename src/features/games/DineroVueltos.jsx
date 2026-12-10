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

const BILLETE = { ancho: 44, alto: 19 };
const ancho = (v) => (PIEZAS[v].tipo === 'billete' ? BILLETE.ancho : PIEZAS[v].radio * 2 + 2);
const alto = (v) => (PIEZAS[v].tipo === 'billete' ? BILLETE.alto : PIEZAS[v].radio * 2);

const IMG = `${import.meta.env.BASE_URL}img/`;
const LADO_MONEDA = 29; // las imágenes de las monedas son cuadradas e iguales; la moneda ocupa solo una parte

/** Una moneda o un billete reales (fotos de public/img) dentro de un <svg>, centrado en (cx, cy). */
function Pieza({ valor, cx, cy, escala = 1 }) {
  const p = PIEZAS[valor];
  const billete = p.tipo === 'billete';
  return (
    <g transform={`translate(${cx} ${cy}) scale(${escala})`}>
      {billete ? (
        <>
          <rect x={-BILLETE.ancho / 2} y={-BILLETE.alto / 2} width={BILLETE.ancho} height={BILLETE.alto} rx="1.6" fill={p.color} />
          <image href={`${IMG}${p.imagen}`} x={-BILLETE.ancho / 2} y={-BILLETE.alto / 2} width={BILLETE.ancho} height={BILLETE.alto} preserveAspectRatio="xMidYMid slice" />
          <rect x={-BILLETE.ancho / 2} y={-BILLETE.alto / 2} width={BILLETE.ancho} height={BILLETE.alto} rx="1.6" fill="none" stroke="#052e16" strokeOpacity=".55" strokeWidth=".8" />
        </>
      ) : (
        <>
          <circle r={p.radio - 0.8} fill={p.color} />
          <image href={`${IMG}${p.imagen}`} x={-LADO_MONEDA / 2} y={-LADO_MONEDA / 2} width={LADO_MONEDA} height={LADO_MONEDA} />
        </>
      )}
    </g>
  );
}

/** Reparte las piezas en filas dentro de un ancho dado y devuelve { pos, alto, usadoX }. */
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
    const h = alto(v) * escala;
    pos.push({ v, cx: x0 + x + w / 2 - 1.5, cy: y0 + y + h / 2 });
    x += w;
    altoFila = Math.max(altoFila, h);
  }
  const usadoX = Math.max(...pos.map((p) => p.cx + ancho(p.v) * escala / 2 - x0), 0);
  return { pos, alto: y + altoFila, usadoX };
}

/** La escala más grande (hasta `max`) con la que todas las piezas caben en el ancho y el alto dados. */
function escalaQueCabe(piezas, anchoMax, altoMax, max = 1) {
  for (let e = max; e > 0.3; e -= 0.05) if (filas(piezas, 0, 0, anchoMax, e).alto <= altoMax) return e;
  return 0.3;
}

function Montón({ piezas, x0, y0, ancho: a, alto: h, escalaMax = 1 }) {
  const escala = escalaQueCabe(piezas, a, h, escalaMax);
  const { pos, alto: usadoY, usadoX } = filas(piezas, x0, y0, a, escala);
  const dx = (a - usadoX) / 2; // centra el montón
  const dy = (h - usadoY) / 2;
  return pos.map((q, k) => <Pieza key={k} valor={q.v} cx={q.cx + dx} cy={q.cy + dy} escala={escala} />);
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

  const ALTO = pagar ? 108 : 90; // el dibujo de «pagar» es más alto para que quepa el montón
  const escena = (
    <svg viewBox={`0 0 120 ${ALTO}`} className="mj-svg" role="img" aria-label={ronda.pregunta}>
            {ronda.tipo === 'contar' && <Montón piezas={ronda.piezas} x0={4} y0={10} ancho={112} alto={72} escalaMax={1.6} />}
      {ronda.tipo !== 'contar' && (
        <>
          <text x="22" y="20" textAnchor="middle" dominantBaseline="central" fontSize="26">{ronda.emoji}</text>
          <Etiqueta x={72} y={18} texto={`Cuesta ${formato(ronda.precio)}`} tam={7} ancho={64} />
        </>
      )}
      {ronda.tipo === 'vuelto' && (
        <>
          <text x="60" y="44" textAnchor="middle" fontSize="7.5" className="mj-txt">Entregas</text>
          <Pieza valor={ronda.pago} cx={60} cy={70} escala={ronda.pago >= 500 ? 1.8 : 2.2} />
        </>
      )}
      {pagar && (
        <>
          <text x="60" y="42" textAnchor="middle" fontSize="8" className="mj-txt">Tu pago: {formato(total)}</text>
          {pila.length === 0 ? <text x="60" y="72" textAnchor="middle" fontSize="7" fill="#94a3b8" fontWeight="700">Toca las piezas para pagar</text> : <Montón piezas={pila} x0={4} y0={50} ancho={112} alto={54} escalaMax={1.2} />}
        </>
      )}
    </svg>
  );

  const comprobar = () => ctx.responder(pila);
  return (
    <EscenaJuego ctx={ctx} escena={escena} ratio={120 / (pagar ? 108 : 90)} max="32rem" alto={pagar ? 2 : 0} ayuda={pagar ? 'Toca las piezas para pagar justo.' : ronda.tipo === 'vuelto' ? 'Resta: lo que entregas − lo que cuesta.' : 'Suma todas las piezas.'}>
      {!pagar && <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: formato(o), aria: `Opción ${k + 1}: ${formato(o)}` }))} />}
      {!pagar && <PistaTeclado ctx={ctx}>Teclas 1 a 4</PistaTeclado>}
      {pagar && (
        <>
          <Marcado nota={`Precio: ${formato(ronda.precio)}`}>{formato(total)}</Marcado>
          <div className="mj-opciones mj-piezas" style={{ '--mj-cols': PIEZAS_NIVEL[ronda.nivel].length > 5 ? 4 : 3 }}>
            {PIEZAS_NIVEL[ronda.nivel].map((v) => (
              <button key={v} type="button" onClick={() => setPila((p) => [...p, v].slice(-12))} aria-label={`Agregar ${formato(v)}`} className="mj-opcion mj-pieza">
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
      <style>{'.mj-pieza{min-height:3.2rem;padding:.2rem}.mj-pieza svg{width:100%;height:100%;max-height:3.6rem}.mj-fila-botones{display:grid;grid-template-columns:1.5fr 1fr;gap:.5rem}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.mj-fila-botones{grid-template-columns:1.3fr 1fr}.mj-fila-botones button{white-space:nowrap;padding-inline:.4rem!important;font-size:.9rem!important}.mj-opciones.mj-piezas{grid-template-columns:repeat(auto-fit,minmax(2.2rem,1fr))}.mj-pieza{min-height:1.9rem}.mj-pieza svg{height:20px;width:34px}.mj-fila-botones{gap:.3rem}.mj-fila-botones button{min-height:2.3rem!important}}'}</style>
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
