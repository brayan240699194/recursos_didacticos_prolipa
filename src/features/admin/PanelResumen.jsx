// Pantalla de inicio del panel: cifras del contenido, estado de publicación y accesos por grado.
import { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { resumenCurriculo } from '../../dominio/contenido/resumen.js';
import { useAcciones } from './compartido.jsx';

function Cifra({ valor, nombre, detalle, onClick, className = '' }) {
  return (
    <button type="button" onClick={onClick} className={`group rounded-2xl border border-borde bg-superficie p-4 text-left shadow-tarjeta transition hover:-translate-y-0.5 hover:border-marca-300 ${className}`}>
      <p className="font-display text-3xl font-black tabular-nums">{valor}</p>
      <p className="text-sm font-bold text-tinta/80">{nombre}</p>
      {detalle && <p className="text-xs text-suave">{detalle}</p>}
    </button>
  );
}

export default function PanelResumen({ data, sucio, errores, setTab }) {
  const { ir } = useAcciones();
  const r = useMemo(() => resumenCurriculo(data), [data]);
  const oculto = (x) => (x.total > x.visibles ? `${x.total - x.visibles} oculto(s)` : 'todo visible');

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Cifra valor={r.grados.visibles} nombre="Grados" detalle={oculto(r.grados)} onClick={() => setTab('grados')} />
        <Cifra valor={r.materias.visibles} nombre="Asignaturas" detalle={oculto(r.materias)} onClick={() => setTab('asignaturas')} />
        <Cifra valor={r.lecciones.visibles} nombre="Lecciones" detalle={oculto(r.lecciones)} onClick={() => setTab('contenido')} />
        <Cifra valor={r.actividades.visibles} nombre="Actividades" detalle="juegos, preguntas y lecturas" onClick={() => setTab('contenido')} />
        <Cifra
          valor={`${r.pareja.activos}/${r.pareja.total}`}
          nombre="Juegos en pareja"
          detalle={r.pareja.activa ? `${r.pareja.propias} pregunta(s) propia(s)` : 'apagados'}
          onClick={() => setTab('pareja')}
          className="col-span-2 md:col-span-1"
        />
      </div>

      <div
        className={`flex items-start gap-3 rounded-2xl border p-4 ${
          errores.length ? 'border-rose-200 bg-rose-50 text-rose-700' : sucio ? 'border-[#fcd34d] bg-[#fff8e1] text-[#5a3b00] dark:border-[#78350f] dark:bg-[#33240a] dark:text-[#fde68a]' : 'border-borde bg-superficie'
        }`}
      >
        <p className="text-sm font-semibold">
          {errores.length
            ? `Hay ${errores.length} problema(s) por corregir antes de publicar. Usa «Ver todos» arriba para ir a cada uno.`
            : sucio
              ? 'Tienes cambios guardados como borrador. Los estudiantes los verán cuando pulses «Publicar cambios».'
              : 'Todo está publicado: los estudiantes ven lo último que guardaste.'}
        </p>
      </div>

      <section className="overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta">
        <h2 className="border-b border-borde px-4 py-3 text-sm font-black">Contenido por grado</h2>
        <ul className="divide-y divide-borde">
          {r.porGrado.map((g) => (
            <li key={g.id}>
              <button type="button" onClick={() => ir({ grado: g.id })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-marca-50/60">
                <span className={`flex-1 font-bold ${g.visible ? '' : 'text-suave line-through'}`}>{g.nombre}</span>
                <span className="text-xs text-suave tabular-nums">
                  {g.visible ? `${g.lecciones} lecciones · ${g.actividades} actividades` : 'oculto'}
                </span>
                <ChevronRight className="size-4 text-suave" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
