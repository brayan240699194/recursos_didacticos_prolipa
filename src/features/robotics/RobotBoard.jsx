// Tablero 2D en SVG (liviano: sin Canvas ni WebGL, se escala nítido en cualquier pantalla).
const T = 64; // tamaño de baldosa en unidades SVG

export default function RobotBoard({ nivel, estado, evento }) {
  const encendida = (x, y) => estado.encendidas.includes(`${x},${y}`);
  const descripcion = `Tablero de ${nivel.ancho} por ${nivel.alto}. Robot en columna ${estado.x + 1}, fila ${estado.y + 1}. Luces encendidas: ${estado.encendidas.length} de ${nivel.luces.length}.`;

  return (
    <div className={`mx-auto w-full max-w-md ${evento === 'choque' ? 'animate-temblor' : ''}`}>
      <svg viewBox={`-6 -6 ${nivel.ancho * T + 12} ${nivel.alto * T + 12}`} className="h-auto w-full" role="img" aria-label={descripcion}>
        <defs>
          <radialGradient id="brillo">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
          </radialGradient>
        </defs>

        {nivel.celdas.map((fila, y) =>
          fila.map((tipo, x) => {
            if (tipo === 'vacio') return null;
            const luz = tipo === 'luz';
            const on = luz && encendida(x, y);
            return (
              <g key={`${x},${y}`} transform={`translate(${x * T} ${y * T})`}>
                <rect x="3" y="7" width={T - 6} height={T - 6} rx="12" fill="#c7d2fe" />
                <rect
                  x="3"
                  y="3"
                  width={T - 6}
                  height={T - 6}
                  rx="12"
                  fill={on ? '#fef08a' : luz ? '#e0e7ff' : (x + y) % 2 ? '#eef2ff' : '#f5f7ff'}
                  stroke={luz ? '#f59e0b' : '#c7d2fe'}
                  strokeWidth={luz ? 3 : 1.5}
                  strokeDasharray={luz && !on ? '6 4' : undefined}
                />
                {on && <circle cx={T / 2} cy={T / 2} r={T * 0.6} fill="url(#brillo)" />}
                {luz && (
                  <text x={T / 2} y={T / 2 + 9} textAnchor="middle" fontSize="26" opacity={on ? 1 : 0.35}>
                    💡
                  </text>
                )}
              </g>
            );
          }),
        )}

        {/* Robot: el ángulo es acumulado para que los giros se animen sin "saltos" de 270° */}
        <g
          style={{
            transform: `translate(${estado.x * T + T / 2}px, ${estado.y * T + T / 2}px) rotate(${estado.angulo}deg)`,
            transition: 'transform 0.28s ease-in-out',
          }}
        >
          <ellipse cx="0" cy="20" rx="20" ry="6" fill="rgb(0 0 0 / 0.15)" />
          <rect x="-20" y="-20" width="40" height="40" rx="12" fill="#7c3aed" stroke="#4c1d95" strokeWidth="3" />
          <rect x="-12" y="-14" width="24" height="28" rx="6" fill="#ddd6fe" />
          <circle cx="4" cy="-6" r="4" fill="#1e1b4b" />
          <circle cx="4" cy="6" r="4" fill="#1e1b4b" />
          <path d="M 20 -8 L 30 0 L 20 8 Z" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
        </g>
      </svg>
    </div>
  );
}
