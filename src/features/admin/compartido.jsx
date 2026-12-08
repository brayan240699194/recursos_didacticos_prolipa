// Piezas compartidas por los paneles del docente (contexto de acciones, estilos, ayudas).
import { createContext, useContext } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { esVisible, impactoOcultar } from '../../dominio/contenido/visibilidad.js';

export { inp } from './formularios.jsx';

// Acciones compartidas por todos los paneles: confirmaciones (modal), vista previa y navegación.
export const Acciones = createContext({ pedir: () => {}, vista: () => {}, ir: () => {} });
export const useAcciones = () => useContext(Acciones);

export const nuevoId = (p) => `${p}-${Math.random().toString(36).slice(2, 7)}`;
export const mover = (arr, i, d) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const c = [...arr];
  [c[i], c[j]] = [c[j], c[i]];
  return c;
};
export const clon = (o) => JSON.parse(JSON.stringify(o));

export const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition disabled:opacity-40';
export const Campo = ({ label, children }) => (
  <label className="block text-xs font-bold text-suave">
    {label}
    <div className="mt-1 font-normal">{children}</div>
  </label>
);

/** Botón de visibilidad (soft-delete): ojo abierto = visible, ojo tachado = oculto. */
export function BotonVisible({ visible, onClick, nombre }) {
  const Icono = visible ? Eye : EyeOff;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={!visible}
      aria-label={visible ? `Ocultar ${nombre} a los estudiantes` : `Mostrar ${nombre} a los estudiantes`}
      title={visible ? 'Visible para estudiantes · clic para ocultar' : 'Oculto · clic para mostrar'}
      className={`rounded-lg p-1.5 transition ${visible ? 'text-emerald-700 hover:bg-emerald-50' : 'bg-slate-200 text-suave hover:bg-slate-300'}`}
    >
      <Icono className="size-4" />
    </button>
  );
}

export const EtiquetaOculto = () => <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-black tracking-wide text-suave uppercase">Oculto</span>;

/**
 * Alterna `visible` con confirmación al ocultar (indica el impacto en cascada).
 * No borra nada: el registro y el progreso de los estudiantes se conservan.
 */
export function useAlternarVisible() {
  const { pedir } = useAcciones();
  return (data, tipo, obj, aplicar) => {
    if (!esVisible(obj)) return aplicar(true);
    const { unidades, lecciones } = impactoOcultar(data, tipo, obj.id);
    const nombre = obj.nombre || obj.titulo || obj.id;
    const detalle = [unidades && `${unidades} unidad(es)`, lecciones && `${lecciones} lección(es)`].filter(Boolean).join(' y ');
    pedir({
      titulo: `¿Ocultar «${nombre}»?`,
      texto: `Los estudiantes dejarán de verlo${detalle ? `, junto con ${detalle}` : ''}. No se borra nada: el progreso se conserva y puedes volver a mostrarlo cuando quieras (recuerda publicar).`,
      boton: 'Ocultar',
      tono: 'normal',
      onSi: () => aplicar(false),
    });
  };
}
/** Devuelve una copia con `visible: false`, o sin la propiedad si vuelve a ser visible. */
export const conVisible = (obj, v) => {
  const copia = { ...obj };
  if (v) delete copia.visible;
  else copia.visible = false;
  return copia;
};

// Texto sin tildes ni mayúsculas (para buscar) y como identificador (para ids nuevos).
export const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
