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
    <g transform={`translate(${cx} ${cy}) scale(${escala})`} style={{ filter: 'drop-shadow(0 .6px .8px rgba(15,23,42,.5))' }}>
      {billete ? (
        <>
          <rect x={-BILLETE.ancho / 2 - 1} y={-BILLETE.alto / 2 - 1} width={BILLETE.ancho + 2} height={BILLETE.alto + 2} rx="2.4" fill="#fff" />
          <rect x={-BILLETE.ancho / 2} y={-BILLETE.alto / 2} width={BILLETE.ancho} height={BILLETE.alto} rx="1.6" fill={p.color} />
          <image href={`${IMG}${p.imagen}`} x={-BILLETE.ancho / 2} y={-BILLETE.alto / 2} width={BILLETE.ancho} height={BILLETE.alto} preserveAspectRatio="xMidYMid slice" />
          <rect x={-BILLETE.ancho / 2} y={-BILLETE.alto / 2} width={BILLETE.ancho} height={BILLETE.alto} rx="1.6" fill="none" stroke="#052e16" strokeOpacity=".55" strokeWidth=".8" />
        </>
      ) : (
        <>
          <circle r={p.radio + 0.9} fill="#fff" />
          <circle r={p.radio - 0.8} fill={p.color} />
          <clipPath id={`moneda-${valor}`}><circle r={p.radio + 0.5} /></clipPath>
          <image clipPath={`url(#moneda-${valor})`} href={`${IMG}${p.imagen}`} x={-LADO_MONEDA / 2} y={-LADO_MONEDA / 2} width={LADO_MONEDA} height={LADO_MONEDA} style={{ filter: 'contrast(1.18) brightness(1.15)' }} />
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
          {pila.length === 0 ? <text x="60" y="72" textAnchor="middle" fontSize="7" fill="#94a3b8" fontWeight="700">Toca las piezas para pagar</text> : <Montón piezas={pila} x0={4} y0={50} ancho={112} alto={54} escalaMax={1.5} />}
        </>
      )}
    </svg>
  );

  const comprobar = () => ctx.responder(pila);
  return (
    <>
      {/* Fuera de EscenaJuego: los hijos del panel no se montan al calificar y la escena perdería su estilo. */}
      <style>{ESTILOS}</style>
      <style>{'.mj-pieza{min-height:6rem;padding:.25rem;flex-direction:column;gap:.1rem}.mj-pieza svg{width:100%;height:3.9rem}.mj-pieza-v{font-size:1rem;font-weight:900;line-height:1}.mj-fila-botones{display:grid;grid-template-columns:1.5fr 1fr;gap:.5rem}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.mj-fila-botones{grid-template-columns:1.3fr 1fr}.mj-fila-botones button{white-space:nowrap;padding-inline:.4rem!important;font-size:.9rem!important}.mj-opciones.mj-piezas{grid-template-columns:repeat(auto-fit,minmax(2.2rem,1fr))}.mj-pieza{min-height:1.9rem;flex-direction:row}.mj-pieza svg{height:20px;width:34px}.mj-pieza-v{display:none}.mj-fila-botones{gap:.3rem}.mj-fila-botones button{min-height:2.3rem!important}}'}</style>
      <EscenaJuego ctx={ctx} escena={escena} ratio={120 / (pagar ? 108 : 90)} max="32rem" alto={pagar ? 2 : 0} ayuda={pagar ? 'Toca las piezas para pagar justo.' : ronda.tipo === 'vuelto' ? 'Resta: lo que entregas − lo que cuesta.' : 'Suma todas las piezas.'}>
      {!pagar && <Opciones ctx={ctx} items={ronda.opciones.map((o, k) => ({ contenido: formato(o), aria: `Opción ${k + 1}: ${formato(o)}` }))} />}
      {!pagar && <PistaTeclado ctx={ctx}>Teclas 1 a 4</PistaTeclado>}
      {pagar && (
        <>
          <Marcado nota={`Precio: ${formato(ronda.precio)}`}>{formato(total)}</Marcado>
          <div className="mj-opciones mj-piezas" style={{ '--mj-cols': PIEZAS_NIVEL[ronda.nivel].length > 5 ? 4 : 3 }}>
            {PIEZAS_NIVEL[ronda.nivel].map((v) => (
              <button key={v} type="button" onClick={() => setPila((p) => [...p, v].slice(-12))} aria-label={`Agregar ${formato(v)}`} className="mj-opcion mj-pieza">
                <svg viewBox={PIEZAS[v].tipo === 'billete' ? '-24 -12.5 48 25' : '-15 -15 30 30'} aria-hidden="true"><Pieza valor={v} cx={0} cy={0} escala={PIEZAS[v].tipo === 'billete' ? 1.03 : 13 / PIEZAS[v].radio} /></svg>
                <span className="mj-pieza-v">{formato(v)}</span>
              </button>
            ))}
          </div>
          <div className="mj-fila-botones">
            <Comprobar onClick={comprobar} deshabilitado={pila.length === 0} />
            <Boton tamano="sm" variante="secundario" onClick={() => setPila((p) => p.slice(0, -1))} disabled={pila.length === 0} className="min-h-12! w-full"><Eraser className="size-5" aria-hidden="true" /> Quitar</Boton>
          </div>
        </>
      )}
      </EscenaJuego>
    </>
  );
}

// Tema infantil: verde «dólar» + dorado. Las piezas van siempre sobre fondo claro con borde blanco para verlas bien.
const ESTILOS = `
.mj.mj-dinero { background: linear-gradient(160deg, #f0fdf4 0%, #fefce8 60%, #fff7ed 100%); border: 2px solid #bbf7d0; }
:root.oscuro .mj.mj-dinero { background: linear-gradient(160deg, #11261a 0%, #262515 70%, #2a2118 100%); border-color: #166534; }
.vista-completa .ajuste-caja > .modo-juego > .mj.mj-dinero { background: linear-gradient(160deg, #f0fdf4 0%, #fefce8 60%, #fff7ed 100%) !important; border: 2px solid #bbf7d0 !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .mj.mj-dinero { background: linear-gradient(160deg, #11261a 0%, #262515 70%, #2a2118 100%) !important; border-color: #166534 !important; }
.mj-dinero .mj-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.mj.mj-dinero .mj-pregunta { background: #15803d; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #166534; }
.mj-dinero .mj-pregunta span { color: #dcfce7; }
.mj-dinero .mj-pregunta button { background: #fff; color: #15803d; }
.mj.mj-dinero .mj-figura { background-color: #f7fee7; background-image: radial-gradient(#d9f99d 1.6px, transparent 1.6px); background-size: 20px 20px; border: 2px solid #4ade80; box-shadow: 0 11px 24px -9px #22c55e; }
:root.oscuro .mj.mj-dinero .mj-figura { background-color: #d9e6dc; background-image: radial-gradient(#b7ccbb 1.6px, transparent 1.6px); border-color: #16a34a; box-shadow: 0 11px 24px -9px #166534; }
.mj-dinero .mj-txt { fill: #14532d; } :root.oscuro .mj-dinero .mj-txt { fill: #14532d; }
.vista-completa .ajuste-caja > .modo-juego .mj-dinero .mj-panel, .mj.mj-dinero .mj-panel { background: #fff; border: 2px solid #fcd34d; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #fbbf24; padding: .75rem; }
:root.oscuro .mj.mj-dinero .mj-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego .mj-dinero .mj-panel { background: #23262b; border-color: #a16207; box-shadow: 0 9px 20px -7px #713f12; }
.mj-dinero .mj-estado:not(.mj-rojo) { color: #15803d; } :root.oscuro .mj-dinero .mj-estado:not(.mj-rojo) { color: #86efac; }
.mj-dinero .mj-opcion { --k: #16a34a; border-color: var(--k); border-width: 2px; border-radius: 1.25rem; background: color-mix(in srgb, var(--k) 13%, var(--mj-tarjeta)); box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
.mj-dinero .mj-opcion:nth-child(4n+2) { --k: #f59e0b; } .mj-dinero .mj-opcion:nth-child(4n+3) { --k: #0ea5e9; } .mj-dinero .mj-opcion:nth-child(4n+4) { --k: #a855f7; }
.mj-dinero .mj-opcion:not(:disabled):hover { background: color-mix(in srgb, var(--k) 24%, var(--mj-tarjeta)); border-color: var(--k); }
.mj-dinero .mj-opcion:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.mj-dinero .mj-pieza { background: #fff; --k: #f59e0b; } :root.oscuro .mj-dinero .mj-pieza { background: #f1f5f9; color: #14532d; }
.mj-dinero .mj-opcion.mj-bien { background: #15803d; border-color: #15803d !important; box-shadow: 0 8px 18px -6px #15803d; color: #fff; }
.mj-dinero .mj-opcion.mj-mal { opacity: .45; box-shadow: none; }
.mj-dinero .mj-objetivo { border: 2px solid #fcd34d; background: #fffbeb; border-radius: 1.25rem; } :root.oscuro .mj-dinero .mj-objetivo { background: #2a2418; border-color: #a16207; }
.mj-dinero .mj-grande { color: #15803d; font-size: 2.4rem; } :root.oscuro .mj-dinero .mj-grande { color: #86efac; }
@media (max-width: 640px) {
  .mj.mj-dinero { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .mj.mj-dinero { border-radius: 0; border-width: 0 !important; }
  .mj.mj-dinero .mj-figura { padding: 0; border-width: 2px; }
  .mj.mj-dinero .mj-panel { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .mj-dinero .mj-opcion { box-shadow: none; } .mj-dinero .mj-grande { font-size: 1.4rem; } }
`;

export default function DineroVueltos({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Coins,
    color: '#15803d',
    clase: 'mj-dinero',
    titulo: actividad.titulo || 'Simular tienda',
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
