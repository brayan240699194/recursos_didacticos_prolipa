import { BotonEscuchar } from '../../../ui/componentes/Comunes.jsx';

/** Encabezado común de actividad: tipo, título e instrucción con botón para escucharla. */
export default function Encabezado({ tipo, titulo, instruccion }) {
  // Se quitan los emojis iniciales de la etiqueta de tipo para un aspecto más limpio.
  const etiqueta = tipo?.replace(/^[^\p{L}\d]+/u, '');
  return (
    <div className="mb-6">
      {etiqueta && <p className="etiqueta text-marca-600">{etiqueta}</p>}
      {titulo && <h2 className="mt-1 text-2xl leading-tight font-black sm:text-3xl">{titulo}</h2>}
      {instruccion && (
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-slate-50 p-2 pr-4">
          <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucción" />
          <p className="font-semibold text-suave">{instruccion}</p>
        </div>
      )}
    </div>
  );
}
