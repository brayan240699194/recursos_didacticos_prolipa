import { memo, useMemo } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, KeyRound } from 'lucide-react';

// Tablero dibujado (SVG) de los laberintos con llaves y puerta: «Laberinto de voz» y «Laberinto de portales».
// Solo dibuja: la lógica y el estado viven en cada juego. Sin imágenes externas: llaves, puerta, candado y portales son SVG propios.
// El personaje es contenido del juego (emoji o imagen del docente). Animaciones propias, solo con transform/opacity: personaje que camina con saltito y reaparece al salir de un portal, portales que giran, llaves que brillan y puerta que se abre.

/** Lado de una casilla en el dibujo. */
export const U = 10;

/** Trazo de todas las paredes de un laberinto (un solo `path`). */
export function trazoParedes(lab) {
  const partes = [];
  for (let y = 0; y < lab.filas; y++) {
    for (let x = 0; x < lab.cols; x++) {
      const i = y * lab.cols + x;
      const x0 = x * U;
      const y0 = y * U;
      if (y === 0) partes.push(`M${x0} ${y0}h${U}`);
      if (x === 0) partes.push(`M${x0} ${y0}v${U}`);
      if (x === lab.cols - 1 || !lab.pasos[i].includes(i + 1)) partes.push(`M${x0 + U} ${y0}v${U}`);
      if (y === lab.filas - 1 || !lab.pasos[i].includes(i + lab.cols)) partes.push(`M${x0} ${y0 + U}h${U}`);
    }
  }
  return partes.join('');
}

/** Centro de una casilla en unidades del dibujo. */
export const centro = (i, cols) => [(i % cols) * U + U / 2, Math.floor(i / cols) * U + U / 2];

export const TEMAS_LABERINTO = {
  voz: { suelo: '#f0fdfa', borde: '#5eead4', halo: '#99f6e4', pared: '#0f766e', huella: '#5eead4' },
  portales: { suelo: '#fdf2f8', borde: '#f9a8d4', halo: '#fbcfe8', pared: '#be185d', huella: '#f9a8d4' },
};

const ICONO_ORDEN = { arriba: ArrowUp, abajo: ArrowDown, izquierda: ArrowLeft, derecha: ArrowRight };

/** Animaciones del tablero (se incluyen una vez en el juego que lo usa): solo las que avisan de algo (paso, choque, portal). */
export const ESTILOS_LABERINTO = `
  .lab-camina { transform-box: fill-box; transform-origin: 50% 100% }
  .lab-golpe { animation: lab-golpe .38s ease-in-out }
  @keyframes lab-golpe { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-1.6px) } 40% { transform: translateX(1.6px) } 60% { transform: translateX(-1.1px) } 80% { transform: translateX(1.1px) } }
  .lab-surge { transform-box: fill-box; transform-origin: 50% 50%; animation: lab-surge .4s ease-out both }
  @keyframes lab-surge { 0% { transform: scale(.3); opacity: 0 } 100% { transform: scale(1); opacity: 1 } }
  .lab-camina { animation: lab-camina .26s cubic-bezier(.3, 0, .4, 1) }
  @keyframes lab-camina { 0%, 100% { transform: translateY(0) scale(1.08, .9) } 45% { transform: translateY(-1.7px) scale(.94, 1.1) } }
  .lab-reaparece { transform-box: fill-box; transform-origin: 50% 70%; animation: lab-reaparece .5s cubic-bezier(.2, 1.4, .4, 1) both }
  @keyframes lab-reaparece { 0% { transform: scale(0) rotate(-200deg); opacity: 0 } 100% { transform: scale(1) rotate(0); opacity: 1 } }
  .lab-gira { transform-box: fill-box; transform-origin: 50% 50%; animation: lab-gira 6s linear infinite }
  .lab-gira-inv { animation-direction: reverse; animation-duration: 4s }
  @keyframes lab-gira { to { transform: rotate(360deg) } }
  .lab-pulso { transform-box: fill-box; transform-origin: 50% 50%; animation: lab-pulso 2.4s ease-in-out infinite }
  @keyframes lab-pulso { 0%, 100% { transform: scale(.9); opacity: .14 } 50% { transform: scale(1.12); opacity: .3 } }
  .lab-llave { transform-box: fill-box; transform-origin: 50% 50%; animation: lab-llave 1.8s ease-in-out infinite }
  @keyframes lab-llave { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-.7px) } }
  .lab-brillo { transform-box: fill-box; transform-origin: 50% 50%; animation: lab-brillo 1.8s ease-in-out infinite }
  @keyframes lab-brillo { 0%, 60%, 100% { transform: scale(0); opacity: 0 } 80% { transform: scale(1); opacity: 1 } }
  .lab-abre { transform-box: fill-box; transform-origin: 0 50%; animation: lab-abre .6s cubic-bezier(.3, 1.3, .5, 1) both }
  @keyframes lab-abre { 0% { transform: scaleX(.05); opacity: .3 } 100% { transform: scaleX(1); opacity: .85 } }
  .lab-luz { transform-box: fill-box; transform-origin: 50% 50%; animation: lab-pulso 1.6s ease-in-out infinite }
  .lab-huella { animation: lab-huella .35s ease-out both }
  @keyframes lab-huella { 0% { opacity: 0 } 100% { opacity: .45 } }
  .lab-pop { transform-box: fill-box; transform-origin: 50% 50%; animation: lab-pop .5s cubic-bezier(.2, 1.8, .4, 1) }
  @keyframes lab-pop { 0% { transform: scale(.3) } 100% { transform: scale(1) } }
  @media (prefers-reduced-motion: reduce) { .lab-camina, .lab-golpe, .lab-surge, .lab-reaparece, .lab-gira, .lab-pulso, .lab-llave, .lab-brillo, .lab-abre, .lab-luz, .lab-huella, .lab-pop { animation: none } .lab-brillo { opacity: 0 } }
`;

function Llave({ cx, cy }) {
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <g className="lab-llave" style={{ animationDelay: `${(cx * 37 + cy * 11) % 9 / 10}s` }}>
      <g transform="rotate(-40)">
      <circle cx="-1.9" cy="0" r="1.9" fill="#fbbf24" stroke="#b45309" strokeWidth=".5" />
      <circle cx="-1.9" cy="0" r=".7" fill="#fffbeb" />
      <rect x="-.1" y="-.45" width="4.7" height=".9" rx=".35" fill="#fbbf24" stroke="#b45309" strokeWidth=".4" />
      <rect x="2.7" y=".3" width=".9" height="1.6" rx=".2" fill="#fbbf24" stroke="#b45309" strokeWidth=".35" />
      <rect x="3.9" y=".3" width=".9" height="1.2" rx=".2" fill="#fbbf24" stroke="#b45309" strokeWidth=".35" />
      </g>
      <path className="lab-brillo" d="M2.4 -3.6 l.45 1.1 1.1 .45 -1.1 .45 -.45 1.1 -.45 -1.1 -1.1 -.45 1.1 -.45 Z" fill="#fffbeb" stroke="#f59e0b" strokeWidth=".2" />
      </g>
    </g>
  );
}

function Puerta({ cx, cy, abierta }) {
  const forma = 'M-3.1 4.3 V-1.1 a3.1 3.1 0 0 1 6.2 0 V4.3 Z';
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <path d={forma} fill={abierta ? '#fef3c7' : '#a16207'} stroke="#713f12" strokeWidth=".55" strokeLinejoin="round" />
      {abierta ? (
        <>
          <circle className="lab-luz" cx="0" cy="1.2" r="4.6" fill="#fde047" opacity=".2" />
          <path className="lab-abre" d="M-2 4.3 V-.9 a2 2 0 0 1 4 0 V4.3 Z" fill="#facc15" opacity=".85" />
        </>
      ) : (
        <>
          <path d="M-1.8 4.3 V-1 a1.8 1.8 0 0 1 3.6 0 V4.3" fill="none" stroke="#ca8a04" strokeWidth=".45" opacity=".85" />
          <circle cx="1.6" cy="1.7" r=".45" fill="#fde047" />
          <g transform="translate(0 .6)">
            <path d="M-1 0 v-1 a1 1 0 0 1 2 0 v1" fill="none" stroke="#e2e8f0" strokeWidth=".6" strokeLinecap="round" />
            <rect x="-1.6" y="0" width="3.2" height="2.4" rx=".55" fill="#fbbf24" stroke="#92400e" strokeWidth=".4" />
          </g>
        </>
      )}
    </g>
  );
}

// Llaves recogidas junto a la puerta: un ícono por llave, lleno si ya se tiene. Va arriba de la puerta (o debajo si está en el borde).
function ContadorLlaves({ cx, cy, cols, filas, total, tomadas, meta }) {
  const lado = total > 3 ? 3.2 : 3.8;
  const ancho = total * lado + 1.6;
  const alto = lado + 1.6;
  const abajo = Math.floor(meta / cols) === 0;
  const x = Math.min(cols * U - ancho / 2, Math.max(ancho / 2, cx));
  const y = abajo ? cy + 4.4 + alto / 2 + 0.4 : cy - 4.4 - alto / 2 - 0.4;
  const yc = Math.min(filas * U - alto / 2, Math.max(alto / 2, y));
  return (
    <g role="img" aria-label={`${tomadas} de ${total} llaves`}>
      <rect x={x - ancho / 2} y={yc - alto / 2} width={ancho} height={alto} rx={alto / 2} fill="#ffffff" fillOpacity=".95" stroke="#cbd5e1" strokeWidth=".3" />
      {Array.from({ length: total }, (_, k) => (
        <KeyRound
          key={k < tomadas ? `${k}-t` : k}
          className={k === tomadas - 1 ? 'lab-pop' : undefined}
          x={x - ancho / 2 + 0.8 + k * lado}
          y={yc - lado / 2}
          width={lado}
          height={lado}
          strokeWidth={2.2}
          stroke={k < tomadas ? '#b45309' : '#94a3b8'}
          fill={k < tomadas ? '#fbbf24' : 'none'}
        />
      ))}
    </g>
  );
}

function Portal({ cx, cy, color, aparece }) {
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <circle className="lab-pulso" r="4.3" fill={color} opacity=".14" />
      <circle className="lab-gira" r="3.4" fill="none" stroke={color} strokeWidth=".9" strokeDasharray="3.2 2" strokeLinecap="round" />
      <circle className="lab-gira lab-gira-inv" r="2.2" fill="none" stroke={color} strokeWidth=".7" strokeDasharray="1.6 1.5" strokeLinecap="round" />
      <circle r="1" fill={color} />
      {aparece && <circle key={aparece} r="4.5" fill="none" stroke={color} strokeWidth="1.4" className="lab-surge" />}
    </g>
  );
}

/**
 * @param {object} p
 * @param {object} p.lab laberinto (`cols`, `filas`, `pasos`, `meta`)
 * @param {number} p.casilla casilla donde está el personaje
 * @param {Set<number>} p.visitadas casillas ya pisadas
 * @param {Set<number>} p.tomadas llaves ya recogidas
 * @param {number[]} p.llaves casillas con llave
 * @param {boolean} p.abierta la puerta ya abre
 * @param {number[][]} [p.portales] parejas de casillas
 * @param {string[]} [p.coloresPortal]
 * @param {{ hasta: number, n: number, salidas?: string[] } | null} [p.salto] el personaje acaba de salir por un portal
 * @param {{ emoji: string, imagen?: string, nombre: string }} p.personaje
 * @param {number} p.mirar 1 = mira a la izquierda, −1 = a la derecha (solo emoji)
 * @param {{ tipo: string, n: number }} p.accion animación del personaje ('camina' | 'golpe')
 * @param {{ casilla: number, orden: string, color: string, n: number } | null} [p.eco] orden entendida, sobre su casilla destino
 * @param {'voz'|'portales'} p.tema
 * @param {number} [p.pasoMs] duración del desplazamiento del personaje
 */
function TableroLaberinto({ lab, casilla, visitadas, tomadas, llaves, abierta, portales = [], coloresPortal = [], salto = null, personaje, mirar, accion, eco = null, tema = 'voz', pasoMs = 320, svgRef, etiqueta }) {
  const t = TEMAS_LABERINTO[tema] || TEMAS_LABERINTO.voz;
  const paredes = useMemo(() => trazoParedes(lab), [lab]);
  const [mx, my] = centro(lab.meta, lab.cols);
  const IconoEco = eco ? ICONO_ORDEN[eco.orden] : null;
  const [ex, ey] = eco ? centro(eco.casilla, lab.cols) : [0, 0];
  return (
    <svg ref={svgRef} viewBox={`-1 -1 ${lab.cols * U + 2} ${lab.filas * U + 2}`} className="block size-full" role="img" aria-label={etiqueta}>
      <rect x="-0.6" y="-0.6" width={lab.cols * U + 1.2} height={lab.filas * U + 1.2} rx="2" fill={t.suelo} stroke={t.borde} strokeWidth=".6" />
      {[...visitadas].map((i) => (
        <rect key={i} className="lab-huella" x={(i % lab.cols) * U + 1.1} y={Math.floor(i / lab.cols) * U + 1.1} width={U - 2.2} height={U - 2.2} rx="2" fill={t.huella} opacity=".45" />
      ))}
      {portales.map(([a, b], k) => [a, b].map((cas) => {
        const [cx, cy] = centro(cas, lab.cols);
        return <Portal key={`${k}-${cas}`} cx={cx} cy={cy} color={coloresPortal[k % Math.max(1, coloresPortal.length)] || t.pared} aparece={salto?.hasta === cas ? salto.n : 0} />;
      }))}
      {salto?.salidas?.map((o) => {
        const [cx, cy] = centro(salto.hasta, lab.cols);
        const giro = { arriba: 0, derecha: 90, abajo: 180, izquierda: 270 }[o];
        return (
          <g key={`${salto.n}-${o}`} transform={`translate(${cx} ${cy}) rotate(${giro}) translate(0 ${-U * 0.36})`}>
            <polygon points="0,-2.6 2.8,1.2 -2.8,1.2" fill="#facc15" stroke="#92400e" strokeWidth=".7" strokeLinejoin="round" />
          </g>
        );
      })}
      <Puerta cx={mx} cy={my} abierta={abierta} />
      {llaves.map((cas) => !tomadas.has(cas) && <Llave key={cas} cx={centro(cas, lab.cols)[0]} cy={centro(cas, lab.cols)[1]} />)}
      <path d={paredes} fill="none" stroke={t.halo} strokeWidth="2.6" strokeLinecap="round" />
      <path d={paredes} fill="none" stroke={t.pared} strokeWidth="1.1" strokeLinecap="round" />
      <PersonajeSvg lab={lab} casilla={casilla} personaje={personaje} mirar={mirar} accion={accion} pasoMs={pasoMs} sinTransicion={Boolean(salto)} salto={salto} />
      {llaves.length > 0 && <ContadorLlaves cx={mx} cy={my} cols={lab.cols} filas={lab.filas} total={llaves.length} tomadas={tomadas.size} meta={lab.meta} />}
      {eco && (
        <g key={eco.n} aria-hidden="true">
          <circle cx={ex} cy={ey} r="4" fill={eco.color} stroke="#ffffff" strokeWidth=".8" />
          <IconoEco x={ex - 2.6} y={ey - 2.6} width={5.2} height={5.2} color="#ffffff" strokeWidth={3} />
        </g>
      )}
    </svg>
  );
}

// El personaje se mueve con `transform` (CSS) para deslizarse entre casillas; lleva una sombra suave debajo.
function PersonajeSvg({ lab, casilla, personaje, mirar, accion, pasoMs, sinTransicion, salto }) {
  const x = casilla % lab.cols;
  const y = Math.floor(casilla / lab.cols);
  return (
    <g style={{ transform: `translate(${(x + 0.5) * U}px, ${(y + 0.5) * U}px)`, transition: sinTransicion ? 'none' : `transform ${pasoMs}ms ease-in-out` }}>
      <ellipse cx="0" cy="3.1" rx="2.8" ry=".8" fill="#0f172a" opacity=".18" />
      <g style={{ transform: personaje.imagen ? undefined : `scaleX(${mirar})` }}>
        <g key={accion.n} className={salto?.hasta === casilla ? 'lab-reaparece' : accion.tipo === 'camina' ? 'lab-camina' : accion.tipo === 'golpe' ? 'lab-golpe' : ''}>
          {personaje.imagen
            ? <image href={personaje.imagen} x={-U * 0.4} y={-U * 0.4} width={U * 0.8} height={U * 0.8} preserveAspectRatio="xMidYMid meet" />
            : <text fontSize="6.2" textAnchor="middle" dominantBaseline="central" y=".3">{personaje.emoji}</text>}
        </g>
      </g>
    </g>
  );
}

export default memo(TableroLaberinto);
