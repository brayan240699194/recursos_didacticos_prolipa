import { useState } from 'react';
import { btn } from './compartido.jsx';
import { reducirPortada } from './imagenes.js';

/** Portada de la unidad (16:9): se sube una imagen y se guarda reducida dentro del contenido. */
export default function CampoPortada({ valor, onChange, numero = '', etiqueta = '', alt = 'Portada de la unidad' }) {
  const [error, setError] = useState('');
  const elegir = async (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    try {
      setError('');
      onChange(await reducirPortada(archivo));
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <div className="space-y-1.5">
      <span className="text-xs font-bold text-suave">{etiqueta || `${numero}Portada de la unidad (opcional)`}</span>
      <div className="flex flex-wrap items-center gap-3">
        {valor ? (
          <img src={valor} alt={alt} className="aspect-video h-20 rounded-lg border border-borde bg-slate-100 object-cover" />
        ) : (
          <span className="flex aspect-video h-20 items-center justify-center rounded-lg border border-dashed border-borde text-xs text-suave">Sin portada</span>
        )}
        <div className="flex flex-wrap gap-1.5">
          <label className={`${btn} cursor-pointer bg-marca-600 text-white hover:bg-marca-700`}>
            {valor ? 'Cambiar' : 'Cargar'} {etiqueta ? 'imagen' : 'portada'}
            <input type="file" accept="image/*" className="hidden" onChange={elegir} />
          </label>
          {valor && <button type="button" className={`${btn} bg-slate-200`} onClick={() => onChange('')}>Quitar</button>}
        </div>
      </div>
      <p className="text-xs text-suave">Mejor una imagen horizontal (16:9). Se recorta y se reduce sola.</p>
      {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
    </div>
  );
}
