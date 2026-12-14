// Campanita del encabezado del estudiante: avisa cuando el docente agregó lecciones nuevas al grado.
// Lo ya visto se guarda por estudiante en este dispositivo; al abrirla, todo queda como visto.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { local } from '../../aplicacion/almacenamiento.js';
import { idsVistos, leccionesDelGrado, novedadesDe } from '../../dominio/progreso/novedades.js';
import useCerrarFuera from '../hooks/useCerrarFuera.js';

const MAXIMO = 8;

export default function Campana({ perfilId, grado }) {
  const { materiasDeGrado, getMateria } = useCurriculum();
  const clave = `novedades:${perfilId}:${grado.id}`;
  const lecciones = useMemo(() => leccionesDelGrado(grado, materiasDeGrado(grado.id).map((m) => m.id)), [grado, materiasDeGrado]);
  const [vistas, setVistas] = useState(() => local.get(clave, null));
  const [abierto, setAbierto] = useState(false);
  const [lista, setLista] = useState([]); // lo que se muestra mientras está abierta
  const ref = useCerrarFuera(abierto, () => setAbierto(false));

  // Al cambiar de estudiante o de grado, se leen sus vistas.
  useEffect(() => setVistas(local.get(clave, null)), [clave]);
  // La primera vez, todo lo que ya existe cuenta como visto (no se avisa de todo el currículo).
  useEffect(() => {
    if (vistas === null && lecciones.length) {
      const ids = idsVistos(lecciones);
      local.set(clave, ids);
      setVistas(ids);
    }
  }, [vistas, lecciones, clave]);

  const nuevas = novedadesDe(lecciones, vistas);

  const alternar = () => {
    if (abierto) return setAbierto(false);
    setLista(nuevas);
    setAbierto(true);
    if (nuevas.length) {
      const ids = idsVistos(lecciones);
      local.set(clave, ids);
      setVistas(ids);
    }
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        className="relative flex size-9 items-center justify-center rounded-full text-white/90 transition hover:bg-white/15 hover:text-white"
        aria-expanded={abierto}
        aria-haspopup="dialog"
        aria-label={nuevas.length ? `Notificaciones: ${nuevas.length} nuevas` : 'Notificaciones'}
        onClick={alternar}
      >
        <Bell className="size-5" aria-hidden="true" />
        {nuevas.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#e11d48] px-1 text-[10px] leading-none font-black text-[#ffffff] ring-2 ring-fondo tabular-nums" aria-hidden="true">
            {nuevas.length > 9 ? '9+' : nuevas.length}
          </span>
        )}
      </button>
      {abierto && (
        <div role="dialog" aria-label="Notificaciones" className="fixed inset-x-3 top-16 z-40 overflow-hidden sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80 rounded-2xl border border-borde bg-superficie text-sm shadow-xl">
          <p className="border-b border-borde px-4 py-3 font-extrabold text-tinta">Notificaciones</p>
          {lista.length ? (
            <ul className="max-h-80 divide-y divide-borde overflow-y-auto">
              {lista.slice(0, MAXIMO).map((l) => {
                const materia = getMateria(l.modulo);
                return (
                  <li key={l.id}>
                    <Link to={`/materia/${l.modulo}`} className="flex gap-3 px-4 py-3 hover:bg-slate-50" onClick={() => setAbierto(false)}>
                      <span className="mt-1 size-2 shrink-0 rounded-full bg-[#2563eb]" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block font-bold text-tinta">Tu docente agregó «{l.titulo}»</span>
                        <span className="block truncate text-xs text-suave">{materia?.nombre || 'Nueva lección'}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
              {lista.length > MAXIMO && <li className="px-4 py-2.5 text-xs text-suave">Y {lista.length - MAXIMO} más en tus asignaturas.</li>}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-suave">No hay novedades. Cuando tu docente agregue una lección nueva, te avisaremos aquí.</p>
          )}
        </div>
      )}
    </div>
  );
}
