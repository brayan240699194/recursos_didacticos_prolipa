import { useEffect, useState } from 'react';
import { History, RotateCcw } from 'lucide-react';
import { listarRespaldos } from '../../aplicacion/contenido.js';
import { Modal } from '../../ui/componentes/Comunes.jsx';
import { btn } from './compartido.jsx';

/** Lista de respaldos automáticos (se crean antes de cada publicación). Restaurar = cargar como borrador. */
export default function PanelRespaldos({ abierto, onCerrar, onRestaurar }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!abierto) return;
    setLista(null);
    setError('');
    listarRespaldos()
      .then(setLista)
      .catch((e) => setError(e.message));
  }, [abierto]);
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Respaldos automáticos" ancho="max-w-lg">
      <p className="mb-3 text-sm text-suave">Antes de cada publicación se guarda una copia de la versión anterior. Al restaurar, se carga como borrador: revísala y pulsa «Publicar» para aplicarla.</p>
      {error && <p className="text-sm text-rose-600">No se pudieron cargar: {error}</p>}
      {!lista && !error && <p className="text-sm text-suave">Cargando…</p>}
      {lista && !lista.length && <p className="rounded-xl bg-slate-100 p-3 text-sm text-suave">Aún no hay respaldos. Se creará uno la próxima vez que publiques.</p>}
      <ul className="space-y-2">
        {lista?.map((r) => (
          <li key={r.id} className="flex items-center gap-3 rounded-xl border border-borde p-3">
            <History className="size-5 shrink-0 text-marca-600" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{new Date(r.fecha).toLocaleString('es-EC')}</p>
              {r.autor && <p className="truncate text-xs text-suave">Publicado por {r.autor}</p>}
            </div>
            <button type="button" className={`${btn} bg-slate-200`} onClick={() => onRestaurar(r.id)}>
              <RotateCcw className="size-4" />
              Restaurar
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
