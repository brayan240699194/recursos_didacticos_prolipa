// Piezas compartidas por los paneles del docente (contexto de acciones, estilos, ayudas).
import { createContext, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, Plus, Search, X } from 'lucide-react';
import { esVisible, impactoOcultar } from '../../dominio/contenido/visibilidad.js';

export { inp } from './formularios.jsx';

// Acciones compartidas por todos los paneles: confirmaciones (modal), vista previa y navegación.
export const Acciones = createContext({ guardar: () => {}, pedir: () => {}, vista: () => {}, ir: () => {} });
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
      texto: `Los estudiantes dejarán de verlo${detalle ? `, junto con ${detalle}` : ''}. No se borra nada: el progreso se conserva y puedes volver a mostrarlo cuando quieras (recuerda guardar).`,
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

/** Etiqueta de estado para las tablas: verde = visible, gris = oculto, ámbar = aviso. */
export const Estado = ({ tono = 'ok', children }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap ${
      tono === 'ok' ? 'bg-emerald-50 text-emerald-700' : tono === 'aviso' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-suave'
    }`}
  >
    <span className={`size-1.5 rounded-full ${tono === 'ok' ? 'bg-emerald-500' : tono === 'aviso' ? 'bg-amber-500' : 'bg-slate-400'}`} aria-hidden="true" />
    {children}
  </span>
);

/** Panel lateral de edición (se abre desde la derecha). Los cambios se aplican al escribir. */
export function PanelEdicion({ titulo, subtitulo, onCerrar, children, pie }) {
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]:not([data-edicion])') && onCerrar();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onCerrar]);
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={titulo} data-edicion>
      <button type="button" className="absolute inset-0 bg-slate-900/30" aria-label="Cerrar" onClick={onCerrar} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-superficie shadow-elevada" style={{ animation: 'entrar 0.2s ease-out' }}>
        <header className="flex items-start gap-3 border-b border-borde px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-lg font-black">{titulo}</h2>
            {subtitulo && <p className="text-xs text-suave">{subtitulo}</p>}
          </div>
          <button type="button" onClick={onCerrar} className="rounded-lg p-1.5 text-suave hover:bg-marca-50" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        {pie && <footer className="flex flex-wrap items-center gap-2 border-t border-borde px-5 py-3">{pie}</footer>}
      </aside>
    </div>
  );
}

/** Interruptor compacto (para filas de tabla). */
export function Interruptor({ activo, onClick, etiqueta }) {
  return (
    <button type="button" role="switch" aria-checked={activo} aria-label={etiqueta} title={etiqueta} onClick={onClick} className={`relative h-6 w-11 shrink-0 rounded-full transition ${activo ? 'bg-[#059669]' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 size-5 rounded-full bg-[#fff] shadow transition-all ${activo ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

/** Interruptor «Visible para los estudiantes». */
export function InterruptorVisible({ visible, onClick, texto = 'Visible para los estudiantes' }) {
  return (
    <button type="button" role="switch" aria-checked={visible} onClick={onClick} className="flex w-full items-center justify-between gap-3 rounded-xl border border-borde px-3 py-2.5 text-left text-sm font-bold">
      <span>
        {texto}
        <span className="block text-xs font-normal text-suave">{visible ? 'Los estudiantes lo ven.' : 'Oculto: no se borra nada.'}</span>
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${visible ? 'bg-[#059669]' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-[#fff] shadow transition-all ${visible ? 'left-[22px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

// Texto sin tildes ni mayúsculas (para buscar) y como identificador (para ids nuevos).
export const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---- Piezas que se dibujan en la barra superior del panel (MarcoAdmin deja huecos: slot-buscador, slot-accion…) ----
/** Dibuja `children` dentro de un hueco de la barra superior. `lugar`: 'buscador' | 'accion' | 'filtros' | 'ruta'. */
export function EnBarra({ lugar, children }) {
  const [el, setEl] = useState(null);
  useEffect(() => setEl(document.getElementById(`slot-${lugar}`)), [lugar]);
  return el ? createPortal(children, el) : null;
}

/** Buscador de la barra superior: redondeado en pantallas anchas; en celular es una lupa que despliega la barra de búsqueda. */
export function BuscadorBarra({ valor, onChange, placeholder }) {
  const [movil, setMovil] = useState(false);
  const campo = (extra = {}) => (
    <div className="relative w-full">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
      <input
        className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 py-1 pr-3 pl-9 text-sm text-tinta outline-none placeholder:text-suave focus:border-marca-400 focus:bg-white focus:ring-2 focus:ring-marca-200"
        type="search"
        placeholder={placeholder}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
        {...extra}
      />
    </div>
  );
  return (
    <EnBarra lugar="buscador">
      <div className="max-sm:hidden">{campo()}</div>
      <button type="button" className={`relative inline-flex size-9 items-center justify-center rounded-full hover:bg-marca-50 sm:hidden ${valor ? 'text-marca-700' : 'text-suave'}`} aria-label="Buscar" title="Buscar" onClick={() => setMovil(true)}>
        <Search className="size-5" aria-hidden="true" />
        {valor && <span className="absolute top-1 right-1 size-2 rounded-full bg-marca-600" aria-hidden="true" />}
      </button>
      {movil && (
        <div className="fixed inset-x-0 top-0 z-50 flex h-14 items-center gap-2 border-b border-borde bg-superficie px-3 sm:hidden">
          {campo({ autoFocus: true, onKeyDown: (e) => e.key === 'Enter' && setMovil(false) })}
          <button type="button" className="shrink-0 rounded-full p-2 text-suave hover:bg-marca-50" aria-label="Cerrar búsqueda" onClick={() => setMovil(false)}>
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </EnBarra>
  );
}

/** Botón principal de la barra superior (p. ej. «Nuevo grado»). */
export function AccionBarra({ texto, onClick }) {
  return (
    <EnBarra lugar="accion">
      <button type="button" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-marca-600 px-4 text-sm font-bold whitespace-nowrap text-white hover:bg-marca-700 max-sm:w-9 max-sm:px-0" onClick={onClick} title={texto} aria-label={texto}>
        <Plus className="size-4" aria-hidden="true" /><span className="max-sm:sr-only">{texto}</span>
      </button>
    </EnBarra>
  );
}
