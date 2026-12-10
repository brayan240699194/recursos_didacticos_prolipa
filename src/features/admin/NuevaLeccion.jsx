// «Nuevo tema» en un paso: nombre del tema y su primer juego con un clic. Lo demás se completa después.
import { useState } from 'react';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import { TIPOS } from './formularios.jsx';
import { Campo, btn, inp } from './compartido.jsx';
import { MAS_USADAS as RAPIDAS } from './ui.jsx';

export default function NuevaLeccion({ materia, destino, onCrear, onCerrar }) {
  const [titulo, setTitulo] = useState('');
  const [tipo, setTipo] = useState('opcion-multiple');
  const [todas, setTodas] = useState(false);
  const ids = todas ? Object.keys(TIPOS) : RAPIDAS.filter((id) => TIPOS[id]);
  const crear = (e) => {
    e?.preventDefault();
    if (titulo.trim()) onCrear({ titulo: titulo.trim(), tipo });
  };
  return (
    <Modal abierto onCerrar={onCerrar} titulo="Nuevo tema" ancho="max-w-xl">
      <form onSubmit={crear} className="space-y-4">
        <Campo label="1. Nombre del tema (lo ven los estudiantes)">
          <input className={inp} placeholder="Ej. Los animales del campo" value={titulo} onChange={(e) => setTitulo(e.target.value)} autoFocus />
        </Campo>
        <div>
          <p className="mb-1.5 text-xs font-bold text-suave">2. ¿Con qué juego empieza?</p>
          <div className={`grid gap-1.5 sm:grid-cols-2 ${todas ? 'max-h-72 overflow-y-auto pr-1' : ''}`}>
            {ids.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={tipo === id}
                onClick={() => setTipo(id)}
                className={`rounded-lg px-3 py-2 text-left text-sm font-bold ring-1 transition ${tipo === id ? 'bg-marca-600 text-white ring-marca-600' : 'ring-borde hover:bg-marca-50'}`}
              >
                {TIPOS[id].nombre}
              </button>
            ))}
          </div>
          <button type="button" className="mt-1.5 text-xs font-bold text-marca-700 hover:underline" onClick={() => setTodas(!todas)}>
            {todas ? 'Ver solo los más usados' : `Ver todos los juegos y actividades (${Object.keys(TIPOS).length})`}
          </button>
        </div>
        <div className="rounded-xl bg-marca-50 p-3 text-xs">
          <p className="font-black">{TIPOS[tipo].nombre}</p>
          <p className="mt-0.5 line-clamp-3 text-suave">{TIPOS[tipo].ayuda}</p>
        </div>
        <p className="text-xs text-suave">
          Se guarda en {materia.nombre}
          {destino ? ` · ${destino}` : ''}. Después cambias las preguntas, agregas más juegos y lo pruebas.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className={`${btn} bg-slate-200`} onClick={onCerrar}>
            Cancelar
          </button>
          <button className={`${btn} bg-marca-600 text-white`} disabled={!titulo.trim()}>
            Crear tema y seguir
          </button>
        </div>
      </form>
    </Modal>
  );
}
