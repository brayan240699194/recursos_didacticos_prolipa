export default function Cargando({ texto = 'Cargando…' }) {
  return (
    <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <span className="size-10 animate-girar rounded-full border-4 border-marca-100 border-t-marca-600" aria-hidden="true" />
      <p className="font-bold text-suave">{texto}</p>
    </div>
  );
}
