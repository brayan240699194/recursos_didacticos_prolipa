// «Nuevo tema» y «Editar tema»: número, nombre e imagen opcional. Los juegos se agregan después, dentro del tema.
import { useState } from 'react';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import { Campo, btn, inp } from './compartido.jsx';
import CampoPortada from './CampoPortada.jsx';
import { EmojiInput } from './ui.jsx';

/** «Tema 2. Las vocales» → { numero: '2', nombre: 'Las vocales' }; si no tiene ese formato, todo es nombre. */
const partirTitulo = (t = '') => {
  const m = /^Tema\s+(\d{1,2})\.\s*([\s\S]*)$/i.exec(t);
  return m ? { numero: m[1], nombre: m[2] } : { numero: '', nombre: t };
};

/** Con `leccion` se edita ese tema; sin ella se crea uno nuevo. */
export default function NuevaLeccion({ materia, destino, siguiente = 1, leccion, onCrear, onCerrar }) {
  const editando = Boolean(leccion);
  const inicio = partirTitulo(leccion?.titulo);
  const [numero, setNumero] = useState(editando ? inicio.numero : String(Math.min(99, siguiente)));
  const [titulo, setTitulo] = useState(editando ? inicio.nombre : '');
  const [portada, setPortada] = useState(leccion?.portada || '');
  const [icono, setIcono] = useState(leccion?.icono || '');
  const [xp, setXp] = useState(leccion?.xp ?? 20);
  const [monedas, setMonedas] = useState(leccion?.monedas ?? 5);
  const listo = editando ? Boolean(titulo.trim()) : Boolean(numero && titulo.trim());
  const crear = (e) => {
    e?.preventDefault();
    if (listo) onCrear({ titulo: numero ? `Tema ${numero}. ${titulo.trim()}` : titulo.trim(), portada, icono, xp: +xp || 0, monedas: +monedas || 0 });
  };
  return (
    <Modal abierto onCerrar={onCerrar} titulo={editando ? 'Editar tema' : 'Nuevo tema'} ancho="max-w-xl">
      <form onSubmit={crear} className="space-y-4">
        <p className="rounded-xl bg-marca-50 px-3 py-2 text-sm font-bold text-marca-700">
          {materia.icono} {materia.nombre}
          {destino ? ` · ${destino}` : ''}
        </p>
        <div className="grid grid-cols-[5.5rem_1fr] gap-3">
          <Campo label="1. Número">
            <input
              className={`${inp} text-center font-black`}
              type="number"
              min={1}
              max={99}
              step={1}
              inputMode="numeric"
              aria-label="Número del tema"
              value={numero}
              onChange={(e) => setNumero(e.target.value.replace(/\D/g, '').slice(0, 2))}
            />
          </Campo>
          <Campo label="2. Nombre del tema">
            <textarea
              className={`${inp} resize-none`}
              rows={1}
              placeholder="Ej. Los animales del campo"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value.replace(/\n/g, ' '))}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && crear(e)}
              autoFocus
            />
          </Campo>
        </div>
        <p className="-mt-2 text-xs text-suave">Se verá así: <strong>{numero ? `Tema ${numero}. ` : ''}{titulo.trim() || 'Nombre del tema'}</strong></p>
        <CampoPortada etiqueta="3. Imagen del tema (opcional)" alt="Imagen del tema" valor={portada} onChange={setPortada} />
        {editando ? (
          <details className="rounded-xl border border-borde p-3 text-sm">
            <summary className="cursor-pointer text-xs font-bold text-suave">Más opciones: ícono y premio de juego</summary>
            <p className="mt-2 text-xs text-suave">El premio motiva al estudiante. No es la nota: la nota de cada juego se pone en su pestaña «Nota».</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <Campo label="Ícono (emoji)"><EmojiInput className={inp} value={icono} onChange={setIcono} /></Campo>
              <Campo label="Experiencia"><input className={inp} type="number" value={xp} onChange={(e) => setXp(e.target.value)} /></Campo>
              <Campo label="Monedas"><input className={inp} type="number" value={monedas} onChange={(e) => setMonedas(e.target.value)} /></Campo>
            </div>
          </details>
        ) : (
          <p className="text-xs text-suave">Después agregas los juegos dentro del tema.</p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={`${btn} bg-slate-200`} onClick={onCerrar}>
            Cancelar
          </button>
          <button className={`${btn} bg-marca-600 text-white`} disabled={!listo}>
            {editando ? 'Guardar cambios' : 'Crear tema'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
