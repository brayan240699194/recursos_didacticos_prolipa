import { Camera, Hand, RotateCcw } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';

/** Aviso cuando la cámara no se pudo usar: explica qué hacer y ofrece reintentar o jugar tocando la pantalla. */
export default function ErrorCamara({ error, onReintentar, onTocar }) {
  return (
    <div role="alert" className="mt-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-900">
      <p className="flex items-start gap-2">
        <Camera className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>
          {error}
          <span className="mt-1 block font-semibold">Si negaste el permiso: toca el candado junto a la dirección de la página, elige «Permitir» y pulsa «Reintentar». También puedes jugar sin cámara.</span>
        </span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Boton variante="secundario" onClick={onReintentar}><RotateCcw className="size-4" aria-hidden="true" /> Reintentar</Boton>
        <Boton onClick={onTocar}><Hand className="size-4" aria-hidden="true" /> Jugar tocando la pantalla</Boton>
      </div>
    </div>
  );
}
