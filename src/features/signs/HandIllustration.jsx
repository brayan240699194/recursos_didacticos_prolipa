// Ilustración SVG generada a partir del patrón de dedos: el equipo editorial no necesita
// dibujar ni subir imágenes para crear señas nuevas (aunque puede agregar "imagen" si lo desea).
const DEDOS_GEOM = [
  { id: 'indice', x: 40, largo: 70 },
  { id: 'medio', x: 64, largo: 78 },
  { id: 'anular', x: 88, largo: 72 },
  { id: 'menique', x: 110, largo: 56 },
];

export default function HandIllustration({ dedos, resaltar = [], tamano = 160, color = '#fcd34d', className = '' }) {
  const piel = color;
  const borde = '#b45309';
  return (
    <svg viewBox="0 0 160 200" width={tamano} height={(tamano * 200) / 160} className={className} aria-hidden="true">
      {DEDOS_GEOM.map((d) => {
        const ext = Number(dedos[d.id]) === 1;
        const alto = ext ? d.largo : 22;
        const marcado = resaltar.includes(d.id);
        return (
          <rect
            key={d.id}
            x={d.x - 10}
            y={100 - alto}
            width="20"
            height={alto + 20}
            rx="10"
            fill={piel}
            stroke={marcado ? '#e11d48' : borde}
            strokeWidth={marcado ? 5 : 3}
          />
        );
      })}
      {/* palma */}
      <rect x="26" y="88" width="98" height="90" rx="28" fill={piel} stroke={borde} strokeWidth="3" />
      {/* nudillos de dedos doblados */}
      {DEDOS_GEOM.filter((d) => Number(dedos[d.id]) !== 1).map((d) => (
        <path key={d.id} d={`M ${d.x - 9} 96 q 9 10 18 0`} stroke={borde} strokeWidth="2.5" fill="none" />
      ))}
      {/* pulgar */}
      {Number(dedos.pulgar) === 1 ? (
        <rect
          x="-4"
          y="96"
          width="62"
          height="22"
          rx="11"
          fill={piel}
          stroke={resaltar.includes('pulgar') ? '#e11d48' : borde}
          strokeWidth={resaltar.includes('pulgar') ? 5 : 3}
          transform="rotate(-35 40 120)"
        />
      ) : (
        <rect
          x="34"
          y="118"
          width="56"
          height="22"
          rx="11"
          fill={piel}
          stroke={resaltar.includes('pulgar') ? '#e11d48' : borde}
          strokeWidth={resaltar.includes('pulgar') ? 5 : 3}
          transform="rotate(-12 60 128)"
        />
      )}
    </svg>
  );
}
