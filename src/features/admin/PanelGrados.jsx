// Pestaña «Grados»: nombres, colores y orden de los grados; crear y ocultar.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { BotonVisible, Campo, EtiquetaOculto, btn, clon, conVisible, inp, mover, nuevoId, slug, useAcciones, useAlternarVisible } from './compartido.jsx';

export default function PanelGrados({ data, setData }) {
  const { pedir, ir } = useAcciones();
  const alternarVisible = useAlternarVisible();
  const niveles = [...new Set(data.grados.map((g) => g.nivel).filter(Boolean))];
  const set = (i, k, v) => setData({ ...data, grados: data.grados.map((g, j) => (j === i ? { ...g, [k]: v } : g)) });
  const [n, setN] = useState({ nombre: '', corto: '', nivel: niveles[0] || 'Educación General Básica', color: '#6366f1', copiarDe: '' });
  const id = slug(n.nombre);
  const repetido = data.grados.some((g) => g.id === id);
  const crear = () => {
    if (!id || repetido) return;
    const origen = data.grados.find((g) => g.id === n.copiarDe);
    // Al copiar contenido, cada unidad y lección recibe ids nuevos (los ids deben ser únicos).
    const unidades = origen ? clon(origen.unidades).map((u) => ({ ...u, id: nuevoId(`${id}-u`), lecciones: u.lecciones.map((l) => ({ ...l, id: nuevoId(`${id}-l`) })) })) : [];
    const nuevo = { id, numero: Math.max(0, ...data.grados.map((g) => g.numero || 0)) + 1, nombre: n.nombre.trim(), corto: n.corto.trim() || n.nombre.trim(), nivel: n.nivel, color: n.color, unidades };
    setData({ ...data, grados: [...data.grados, nuevo] });
    setN({ ...n, nombre: '', corto: '', copiarDe: '' });
  };
  const borrar = (i) => {
    const g = data.grados[i];
    const lec = g.unidades.reduce((t, u) => t + u.lecciones.length, 0);
    if (data.grados.length <= 1) return pedir({ soloAceptar: true, titulo: 'No se puede borrar', texto: 'Debe quedar al menos un grado.' });
    pedir({ titulo: '¿Borrar el grado?', texto: `Se borrará «${g.nombre}» con ${g.unidades.length} unidades y ${lec} lecciones. Se elimina de Firebase al publicar (queda un respaldo automático). Si solo quieres que no se vea, usa el ojo para ocultarlo.`, boton: 'Borrar grado', onSi: () => setData({ ...data, grados: data.grados.filter((_, j) => j !== i) }) });
  };
  return (
    <div className="space-y-3">
      <details className="group rounded-xl border-2 border-dashed border-marca-300 bg-white">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-4 text-sm font-black text-marca-700 [&::-webkit-details-marker]:hidden">
          <Plus className="size-4" /> Crear un grado nuevo
          <span className="ml-auto text-xs font-semibold text-suave group-open:hidden">Toca para abrir</span>
        </summary>
        <div className="space-y-3 px-4 pb-4">
        <div className="grid items-end gap-2 sm:grid-cols-[1fr_120px_1fr_90px_1fr_auto]">
          <Campo label="Nombre"><input className={inp} placeholder="Ej. 4.º de Bachillerato" value={n.nombre} onChange={(e) => setN({ ...n, nombre: e.target.value })} /></Campo>
          <Campo label="Etiqueta corta"><input className={inp} placeholder="4.º BGU" value={n.corto} onChange={(e) => setN({ ...n, corto: e.target.value })} /></Campo>
          <Campo label="Nivel">
            <input className={inp} list="niveles" value={n.nivel} onChange={(e) => setN({ ...n, nivel: e.target.value })} />
            <datalist id="niveles">{niveles.map((v) => <option key={v} value={v} />)}</datalist>
          </Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={n.color} onChange={(e) => setN({ ...n, color: e.target.value })} /></Campo>
          <Campo label="Copiar contenido de">
            <select className={inp} value={n.copiarDe} onChange={(e) => setN({ ...n, copiarDe: e.target.value })}>
              <option value="">(vacío)</option>
              {data.grados.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}
            </select>
          </Campo>
          <button type="button" className={`${btn} bg-marca-600 text-white`} disabled={!id || repetido} onClick={crear}><Plus className="size-4" />Crear</button>
        </div>
        {repetido && <p className="text-xs text-rose-600">Ya existe un grado con ese nombre.</p>}
        </div>
      </details>
      {data.grados.map((g, i) => (
        <div key={g.id} className={`grid items-end gap-2 rounded-xl bg-white p-3 shadow-tarjeta sm:grid-cols-[1fr_120px_1fr_90px_auto] ${esVisible(g) ? '' : 'opacity-70 ring-2 ring-slate-300'}`}>
          <Campo label={<>Nombre · {g.unidades.length} unid. · <button type="button" className="font-extrabold text-marca-700 underline" onClick={() => ir({ grado: g.id })} title="Ver y editar sus lecciones">{g.unidades.reduce((t, u) => t + u.lecciones.length, 0)} lecc.</button>{!esVisible(g) && <> · <EtiquetaOculto /></>}</>}><input className={inp} value={g.nombre} onChange={(e) => set(i, 'nombre', e.target.value)} /></Campo>
          <Campo label="Etiqueta corta"><input className={inp} value={g.corto || ''} onChange={(e) => set(i, 'corto', e.target.value)} /></Campo>
          <Campo label="Nivel">
            <input className={inp} list="niveles" value={g.nivel || ''} onChange={(e) => set(i, 'nivel', e.target.value)} />
          </Campo>
          <Campo label="Color"><input className={`${inp} h-9 p-1`} type="color" value={g.color || '#6366f1'} onChange={(e) => set(i, 'color', e.target.value)} /></Campo>
          <div className="flex items-center gap-1 pb-1">
            <button type="button" aria-label="Subir" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, grados: mover(data.grados, i, -1) })}><ArrowUp className="size-4" /></button>
            <button type="button" aria-label="Bajar" className="rounded-lg p-1.5 hover:bg-slate-200" onClick={() => setData({ ...data, grados: mover(data.grados, i, 1) })}><ArrowDown className="size-4" /></button>
            <BotonVisible
              visible={esVisible(g)}
              nombre={`el grado ${g.nombre}`}
              onClick={() => {
                // Integridad: siempre debe quedar al menos un grado visible para los estudiantes.
                if (esVisible(g) && data.grados.filter(esVisible).length <= 1) return pedir({ soloAceptar: true, titulo: 'No se puede ocultar', texto: 'Debe quedar al menos un grado visible para los estudiantes.' });
                alternarVisible(data, 'grado', g, (v) => setData({ ...data, grados: data.grados.map((x, j) => (j === i ? conVisible(x, v) : x)) }));
              }}
            />
            <span className="mx-2 h-6 w-px bg-borde" aria-hidden="true" />
            {/* Acción secundaria: borrar (con confirmación). */}
            <button type="button" aria-label="Borrar grado" title="Borrar grado (definitivo)" className="rounded-lg p-1.5 text-[#b42318] hover:bg-[#fde2e0]" onClick={() => borrar(i)}><Trash2 className="size-4" /></button>
          </div>
          <div className="sm:col-span-full" aria-hidden="true">
            <span className="etiqueta mr-2">Así se ve:</span>
            <span className="inline-flex rounded-full px-3 py-1 text-sm font-extrabold text-white" style={{ background: g.color || '#6366f1' }}>{g.corto || g.nombre}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
