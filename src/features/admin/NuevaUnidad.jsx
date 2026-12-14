// «Agregar unidad» y «Editar unidad»: ventana con grado, asignatura, número, nombre y portada.
import { useState } from 'react';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import { Campo, btn, inp } from './compartido.jsx';
import CampoPortada from './CampoPortada.jsx';
import { EmojiInput } from './ui.jsx';

// Siguiente número libre de unidad en un grado y asignatura.
const siguienteDe = (grado, materiaId) => (!grado || !materiaId ? '' : Math.min(9, (grado?.unidades || []).filter((u) => u.materia === materiaId || u.lecciones.some((l) => l.modulo === materiaId)).length + 1));

/** «Unidad 3. Los animales» → { numero: '3', nombre: 'Los animales' }; si no tiene ese formato, todo es nombre. */
const partirTitulo = (t = '') => {
  const m = /^Unidad\s+(\d)\.\s*([\s\S]*)$/i.exec(t);
  return m ? { numero: m[1], nombre: m[2] } : { numero: '', nombre: t };
};

/** Con `unidad` se edita esa unidad (grado y asignatura no cambian); sin ella se crea una nueva. */
export default function NuevaUnidad({ data, gradoId: gradoInicial, materiaId: materiaInicial, unidad, onCrear, onCerrar }) {
  const editando = Boolean(unidad);
  const inicio = partirTitulo(unidad?.titulo);
  const [gradoId, setGradoId] = useState(gradoInicial);
  const [materiaId, setMateriaId] = useState(materiaInicial);
  const [numero, setNumero] = useState(editando ? inicio.numero : String(siguienteDe(data.grados.find((g) => g.id === gradoInicial), materiaInicial)));
  const [tocado, setTocado] = useState(false); // si el docente escribió el número, ya no se cambia solo
  const [titulo, setTitulo] = useState(editando ? inicio.nombre : '');
  const [portada, setPortada] = useState(unidad?.portada || '');
  const [descripcion, setDescripcion] = useState(unidad?.descripcion || '');
  const [icono, setIcono] = useState(unidad?.icono || '');
  const elegir = (g, m) => {
    setGradoId(g);
    setMateriaId(m);
    if (!tocado) setNumero(String(siguienteDe(data.grados.find((x) => x.id === g), m)));
  };
  const listo = editando ? Boolean(titulo.trim()) : Boolean(gradoId && materiaId && numero && titulo.trim());
  const crear = (e) => {
    e?.preventDefault();
    if (!listo) return;
    onCrear({ titulo: numero ? `Unidad ${numero}. ${titulo.trim()}` : titulo.trim(), portada, descripcion, icono, gradoId, materiaId });
  };
  const grado = data.grados.find((g) => g.id === gradoId);
  const materia = data.materias.find((m) => m.id === materiaId);
  return (
    <Modal abierto onCerrar={onCerrar} titulo={editando ? 'Editar unidad' : 'Nueva unidad'} ancho="max-w-xl">
      <form onSubmit={crear} className="space-y-4">
        {editando ? (
          <p className="rounded-xl bg-marca-50 px-3 py-2 text-sm font-bold text-marca-700">
            {grado?.nombre} · {materia?.icono} {materia?.nombre}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Grado">
              <select className={inp} value={gradoId} onChange={(e) => elegir(e.target.value, materiaId)}>
                <option value="">Elige un grado…</option>
                {data.grados.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
              </select>
            </Campo>
            <Campo label="Asignatura">
              <select className={inp} value={materiaId} onChange={(e) => elegir(gradoId, e.target.value)}>
                <option value="">Elige una asignatura…</option>
                {data.materias.map((m) => <option key={m.id} value={m.id}>{m.icono} {m.nombre}</option>)}
              </select>
            </Campo>
          </div>
        )}
        <div className="grid grid-cols-[5.5rem_1fr] gap-3">
          <Campo label="1. Número">
            <input
              className={`${inp} text-center font-black`}
              type="number"
              min={1}
              max={9}
              step={1}
              inputMode="numeric"
              aria-label="Número de la unidad (un dígito)"
              value={numero}
              onChange={(e) => { setTocado(true); setNumero(e.target.value.replace(/\D/g, '').slice(-1)); }}
            />
          </Campo>
          <Campo label="2. Nombre de la unidad">
            <textarea
              className={`${inp} resize-none`}
              rows={1}
              placeholder="Ej. Los animales invertebrados"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value.replace(/\n/g, ' '))}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && crear(e)}
              autoFocus
            />
          </Campo>
        </div>
        <p className="-mt-2 text-xs text-suave">Se verá así: <strong>{numero ? `Unidad ${numero}. ` : ''}{titulo.trim() || 'Nombre de la unidad'}</strong></p>
        <CampoPortada numero="3. " valor={portada} onChange={setPortada} />
        {editando && (
          <details className="rounded-xl border border-borde p-3 text-sm">
            <summary className="cursor-pointer text-xs font-bold text-suave">Más opciones: descripción e ícono</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_140px]">
              <Campo label="Descripción"><input className={inp} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} /></Campo>
              <Campo label="Ícono (emoji)"><EmojiInput className={inp} value={icono} onChange={setIcono} /></Campo>
            </div>
          </details>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={`${btn} bg-slate-200`} onClick={onCerrar}>
            Cancelar
          </button>
          <button className={`${btn} bg-marca-600 text-white`} disabled={!listo}>
            {editando ? 'Guardar cambios' : 'Crear unidad'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
