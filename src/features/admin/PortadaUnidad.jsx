// Portada de una unidad (16:9): la imagen cargada por el docente o, si no tiene, una por defecto
// con el color y el ícono de la asignatura.
export default function PortadaUnidad({ unidad, materia, className = '' }) {
  if (unidad.portada) return <img src={unidad.portada} alt="" className={`aspect-video w-full object-cover ${className}`} />;
  const color = materia?.color || '#2563eb';
  return (
    <div
      className={`relative flex aspect-video w-full items-center justify-center overflow-hidden ${className}`}
      style={{ background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 45%, #1e1b4b))` }}
      aria-hidden="true"
    >
      <span className="absolute -top-6 -left-6 size-24 rounded-full bg-white/15" />
      <span className="absolute -right-4 -bottom-8 size-32 rounded-full bg-white/10" />
      <span className="relative text-5xl drop-shadow-md sm:text-6xl">{unidad.icono || materia?.icono || '📘'}</span>
    </div>
  );
}
