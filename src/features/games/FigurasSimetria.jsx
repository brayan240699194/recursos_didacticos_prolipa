import { useState } from 'react';
import { Eraser, Shapes } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar, EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { FIGURAS, INTENTOS_RONDA, MODOS, PUNTOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/geometriaLogica.js';

// Figuras y simetría: reconocer figuras, clasificar ángulos y completar dibujos simétricos.
// Los ejercicios se generan solos; el docente elige el modo, el nivel y las rondas.
// { tipo: "geometria", titulo?, instruccion?, modo?: "mixto"|"figura"|"angulo"|"simetria", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }

const COLORES = { circulo: '#f97316', triangulo: '#22c55e', cuadrado: '#3b82f6', rectangulo: '#a855f7', rombo: '#ec4899', pentagono: '#eab308', hexagono: '#14b8a6', trapecio: '#ef4444', octagono: '#6366f1' };
const mayus = (t) => t[0].toUpperCase() + t.slice(1);

function Figura({ fig }) {
  const color = COLORES[fig];
  return (
    <svg viewBox="0 0 100 100" className="mj-svg" role="img" aria-label="Una figura geométrica">
      {fig === 'circulo' ? <circle cx="50" cy="50" r="38" fill={color} stroke="#0f172a" strokeWidth="2.5" /> : <polygon points={PUNTOS[fig].map((p) => p.join(',')).join(' ')} fill={color} stroke="#0f172a" strokeWidth="2.5" strokeLinejoin="round" />}
    </svg>
  );
}

function Angulo({ grados }) {
  const vx = 22;
  const vy = 66;
  const a = (grados * Math.PI) / 180;
  const fin = [vx + 78 * Math.cos(a), vy - 78 * Math.sin(a)];
  const arco = (r) => `M${vx + r} ${vy} A${r} ${r} 0 0 0 ${vx + r * Math.cos(a)} ${vy - r * Math.sin(a)}`;
  return (
    <svg viewBox="0 0 120 80" className="mj-svg" role="img" aria-label="Un ángulo dibujado con dos líneas">
      <path d={arco(14)} fill="none" stroke="#f59e0b" strokeWidth="2" />
      <line x1={vx} y1={vy} x2={vx + 92} y2={vy} stroke="#2563eb" strokeWidth="3.2" strokeLinecap="round" />
      <line x1={vx} y1={vy} x2={fin[0]} y2={fin[1]} stroke="#2563eb" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx={vx} cy={vy} r="3" fill="#0f172a" />
    </svg>
  );
}

const CELDA = 10;
function Cuadricula({ mitad, derecha, onToggle, revelada }) {
  const n = mitad.length;
  const m = n / 2;
  const celda = (x, y, on, extra) => <rect x={x * CELDA + 1} y={y * CELDA + 1} width={CELDA - 2} height={CELDA - 2} rx="1.5" fill={on ? '#8b5cf6' : 'var(--mj-off)'} {...extra} />;
  return (
    <svg viewBox={`0 0 ${n * CELDA} ${n * CELDA}`} className="mj-svg" role="group" aria-label="Cuadrícula: toca los cuadritos de la derecha para pintarlos">
      {mitad.map((fila, i) => fila.map((v, j) => <g key={`i${i}-${j}`}>{celda(j, i, v)}</g>))}
      {derecha.map((fila, i) => fila.map((v, j) => (
        <g key={`d${i}-${j}`}>
          {celda(m + j, i, v, {
            role: 'button',
            tabIndex: onToggle ? 0 : -1,
            'aria-label': `Fila ${i + 1}, columna ${m + j + 1}, ${v ? 'pintado' : 'sin pintar'}`,
            'aria-pressed': v,
            style: { cursor: onToggle ? 'pointer' : 'default', stroke: revelada ? '#10b981' : 'none', strokeWidth: 1 },
            onClick: onToggle ? () => onToggle(i, j) : undefined,
            onKeyDown: onToggle ? (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); onToggle(i, j); } } : undefined,
          })}
        </g>
      )))}
      <line x1={m * CELDA} y1="0" x2={m * CELDA} y2={n * CELDA} stroke="#f43f5e" strokeWidth="1.2" strokeDasharray="3 2" />
    </svg>
  );
}

const vacia = (mitad) => mitad.map((f) => f.map(() => false));

function Ronda({ ronda, ctx }) {
  const [derecha, setDerecha] = useState(() => (ronda.tipo === 'simetria' ? vacia(ronda.mitad) : []));
  if (ronda.tipo === 'simetria') {
    const espejo = ronda.mitad.map((f) => [...f].reverse());
    const mostrar = ctx.revelada ? espejo : derecha;
    const alternar = (i, j) => setDerecha((d) => d.map((f, a) => f.map((v, b) => (a === i && b === j ? !v : v))));
    const alguno = derecha.some((f) => f.some(Boolean));
    return (
      <EscenaJuego ctx={ctx} escena={<Cuadricula mitad={ronda.mitad} derecha={mostrar} onToggle={ctx.resuelta ? undefined : alternar} revelada={ctx.revelada} />} ratio={1} max="26rem" alto={1} ayuda="La línea roja es un espejo. Toca los cuadritos de la derecha.">
        <Comprobar onClick={() => ctx.responder(derecha)} deshabilitado={!alguno} />
        <Boton tamano="sm" variante="secundario" onClick={() => setDerecha(vacia(ronda.mitad))} disabled={!alguno} className="min-h-12! w-full"><Eraser className="size-5" aria-hidden="true" /> Borrar</Boton>
        <PistaTeclado ctx={ctx}>Tab y Espacio pintan · Enter comprueba</PistaTeclado>
      </EscenaJuego>
    );
  }
  const items = ronda.opciones.map((o, k) => {
    const texto = ronda.tipo === 'angulo' ? mayus(o) : ronda.opcionesTexto ? mayus(FIGURAS[o].corto) : String(o);
    return { contenido: texto, aria: `Opción ${k + 1}: ${texto}` };
  });
  return (
    <EscenaJuego ctx={ctx} escena={ronda.tipo === 'angulo' ? <Angulo grados={ronda.grados} /> : <Figura fig={ronda.fig} />} ratio={ronda.tipo === 'angulo' ? 1.5 : 1} max="28rem" ayuda={ronda.tipo === 'angulo' ? 'Compáralo con la esquina de una hoja.' : 'Mira bien la figura.'}>
      <Opciones ctx={ctx} items={items} texto={ronda.tipo === 'angulo' || ronda.opcionesTexto} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
  );
}

// El Enter de «Comprobar» en simetría lo da el botón; aquí solo se arma el marco
export default function FigurasSimetria({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Shapes,
    color: '#7c3aed',
    titulo: actividad.titulo || 'Figuras y simetría',
    instruccion: actividad.instruccion || 'Reconoce figuras, clasifica ángulos y completa dibujos simétricos.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'simetria' ? undefined : r.correcta),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
