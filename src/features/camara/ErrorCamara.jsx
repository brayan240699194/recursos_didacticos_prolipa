import { Camera, Hand, RotateCcw } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';

/**
 * Aviso cuando la cámara no se pudo usar: explica qué hacer y ofrece reintentar o responder tocando la pantalla.
 * `enEscena`: se dibuja como una capa sobre la escena (el padre debe ser `relative`) en lugar de una caja debajo de ella.
 */
export default function ErrorCamara({ error, onReintentar, onTocar, enEscena = false }) {
  const cuerpo = (
    <>
      <p className="flex items-start gap-2">
        <Camera className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>
          {error}
          <span className="mt-1 block font-semibold">Si negaste el permiso: toca el candado junto a la dirección de la página, elige «Permitir» y pulsa «Reintentar».</span>
        </span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Boton variante="secundario" onClick={onReintentar}><RotateCcw className="size-4" aria-hidden="true" /> Reintentar</Boton>
        <Boton onClick={onTocar}><Hand className="size-4" aria-hidden="true" /> Responder tocando la pantalla</Boton>
      </div>
    </>
  );
  if (enEscena) {
    return (
      <div role="alert" onPointerDown={(e) => e.stopPropagation()} className="absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#0f172a]/85 p-3">
        <div className="max-w-sm rounded-2xl bg-[#ffffff] p-3 text-sm font-bold text-[#0f172a]">{cuerpo}</div>
      </div>
    );
  }
  return (
    <div role="alert" className="mt-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-900">
      {cuerpo}
    </div>
  );
}
