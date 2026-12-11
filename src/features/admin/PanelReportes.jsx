// Sección «Reportes»: resultados de los juegos que terminaron los estudiantes de los cursos del docente
// (quién, cuándo empezó y terminó, cuánto tardó y qué puntaje sacó sobre el máximo del juego).
// Los datos vienen de la base MariaDB con la cuenta Prolipa del docente; se puede descargar en CSV (Excel).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { esSesionVencida, reporteDocente } from '../../aplicacion/cuentas.js';
import { duracionTexto, reporteACsv, resumirReporte } from '../../dominio/progreso/puntaje.js';
import { Campo, btn, inp } from './compartido.jsx';
import { FormularioProlipa } from './Login.jsx';

const num = (n) => String(Math.round((Number(n) || 0) * 10) / 10).replace('.', ',');
const fecha = (v) => (v ? new Date(v).toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const hora = (v) => (v ? new Date(v).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '');
const tono = (f) => {
  const r = f.puntajeMax > 0 ? f.puntaje / f.puntajeMax : 0;
  return r >= 0.7 ? 'bg-emerald-100 text-emerald-800' : r >= 0.5 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-700';
};

function Cifra({ valor, etiqueta }) {
  return (
    <div className="rounded-xl border border-borde bg-superficie px-3 py-2.5">
      <p className="text-xl font-black tabular-nums">{valor}</p>
      <p className="text-xs font-semibold text-suave">{etiqueta}</p>
    </div>
  );
}

export default function PanelReportes({ data, sesion, onSesion }) {
  const [catalogo, setCatalogo] = useState({ cursos: [], estudiantes: [] });
  const [rol, setRol] = useState('docente');
  const [filtros, setFiltros] = useState({ institucion: '', grado: '', curso: '', estudiante: '', materia: '', desde: '', hasta: '' });
  const [buscar, setBuscar] = useState('');
  const [estado, setEstado] = useState('cargando'); // cargando | listo | error
  const [error, setError] = useState('');
  const [filas, setFilas] = useState([]);
  const [limite, setLimite] = useState(0);

  const cargar = useCallback(async () => {
    if (!sesion?.token) return;
    setEstado('cargando');
    try {
      const r = await reporteDocente(sesion.token, filtros);
      setFilas(r.filas);
      setLimite(r.limite);
      setCatalogo(r.catalogo);
      setRol(r.rol);
      setEstado('listo');
    } catch (e) {
      if (esSesionVencida(e)) return onSesion(null);
      setError(e.estado === 403 ? 'Tu cuenta no es de docente, así que no tiene reportes.' : e.message);
      setEstado('error');
    }
  }, [sesion?.token, filtros, onSesion]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  // Opciones de los filtros, encadenadas: institución → grado → curso → estudiante.
  const { cursos, estudiantes } = catalogo;
  const instituciones = useMemo(() => [...new Map(cursos.map((c) => [c.institucionId, c.institucion])).entries()].map(([id, nombre]) => ({ id, nombre })), [cursos]);
  const cursosDeInst = useMemo(() => cursos.filter((c) => !filtros.institucion || String(c.institucionId) === filtros.institucion), [cursos, filtros.institucion]);
  const grados = useMemo(() => [...new Map(cursosDeInst.map((c) => [c.gradoId, c.grado])).entries()].map(([id, nombre]) => ({ id, nombre })), [cursosDeInst]);
  const cursosDeGrado = useMemo(() => cursosDeInst.filter((c) => !filtros.grado || c.gradoId === filtros.grado), [cursosDeInst, filtros.grado]);
  const estudiantesVisibles = useMemo(() => {
    const ids = new Set(cursosDeGrado.filter((c) => !filtros.curso || String(c.id) === filtros.curso).map((c) => c.id));
    return estudiantes.filter((e) => ids.has(e.cursoId));
  }, [estudiantes, cursosDeGrado, filtros.curso]);

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return q ? filas.filter((f) => `${f.estudiante} ${f.usuario} ${f.juego} ${f.leccion}`.toLowerCase().includes(q)) : filas;
  }, [filas, buscar]);
  const resumen = useMemo(() => resumirReporte(visibles), [visibles]);

  if (!sesion?.token) {
    return (
      <div className="max-w-md space-y-3">
        <p className="text-sm text-suave">Para ver los reportes, entra con el usuario y la contraseña de tu cuenta Prolipa de docente.</p>
        <FormularioProlipa compacto onListo={onSesion} />
      </div>
    );
  }

  // Al cambiar un filtro de arriba se limpian los de abajo, que ya podrían no corresponder.
  const DEPENDIENTES = { institucion: ['grado', 'curso', 'estudiante'], grado: ['curso', 'estudiante'], curso: ['estudiante'] };
  const poner = (k, v) => setFiltros((f) => ({ ...f, [k]: v, ...Object.fromEntries((DEPENDIENTES[k] || []).map((d) => [d, ''])) }));
  const hayFiltros = Object.values(filtros).some(Boolean) || buscar;
  const descargar = () => {
    const url = URL.createObjectURL(new Blob([reporteACsv(visibles)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-juegos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-fondo px-3 py-2 text-xs text-suave ring-1 ring-borde">
        Aquí aparece cada juego que termina un estudiante con su cuenta Prolipa (si eres administrador, los de toda tu institución): hora de inicio y de fin, tiempo, puntaje y más. Cada juego vale como máximo 10 puntos (tú decides cuánto vale al crearlo).
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(rol === 'admin' || instituciones.length > 1) && (
          <Campo label="Institución">
            <select className={inp} value={filtros.institucion} onChange={(e) => poner('institucion', e.target.value)}>
              <option value="">Todas</option>
              {instituciones.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nombre}
                </option>
              ))}
            </select>
          </Campo>
        )}
        <Campo label="Grado">
          <select className={inp} value={filtros.grado} onChange={(e) => poner('grado', e.target.value)}>
            <option value="">Todos</option>
            {grados.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Paralelo">
          <select className={inp} value={filtros.curso} onChange={(e) => poner('curso', e.target.value)}>
            <option value="">Todos</option>
            {cursosDeGrado.map((c) => (
              <option key={c.id} value={c.id}>
                {c.grado} «{c.paralelo}»{rol === 'admin' && instituciones.length > 1 ? ` · ${c.institucion}` : ''}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Asignatura">
          <select className={inp} value={filtros.materia} onChange={(e) => poner('materia', e.target.value)}>
            <option value="">Todas</option>
            {(data?.materias || []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Estudiante">
          <select className={inp} value={filtros.estudiante} onChange={(e) => poner('estudiante', e.target.value)}>
            <option value="">Todos</option>
            {estudiantesVisibles.map((e) => (
              <option key={`${e.id}-${e.cursoId}`} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Desde">
          <input type="date" className={inp} value={filtros.desde} onChange={(e) => poner('desde', e.target.value)} />
        </Campo>
        <Campo label="Hasta">
          <input type="date" className={inp} value={filtros.hasta} onChange={(e) => poner('hasta', e.target.value)} />
        </Campo>
        <Campo label="Buscar juego o tema">
          <input className={inp} value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Nombre…" />
        </Campo>
      </div>
      {hayFiltros && (
        <button type="button" className="text-xs font-bold text-marca-600 hover:underline" onClick={() => (setFiltros({ institucion: '', grado: '', curso: '', estudiante: '', materia: '', desde: '', hasta: '' }), setBuscar(''))}>
          Quitar todos los filtros
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
          <Cifra valor={resumen.intentos} etiqueta="Juegos terminados" />
          <Cifra valor={resumen.estudiantes} etiqueta="Estudiantes" />
          <Cifra valor={`${num(resumen.promedio)} / 10`} etiqueta="Puntaje promedio" />
          <Cifra valor={duracionTexto(resumen.segundos)} etiqueta="Tiempo promedio" />
        </div>
        <div className="flex gap-2">
          <button type="button" className={`${btn} bg-fondo text-tinta ring-1 ring-borde hover:bg-marca-50`} onClick={cargar} disabled={estado === 'cargando'}>
            <RefreshCw className={`size-4 ${estado === 'cargando' ? 'animate-spin' : ''}`} aria-hidden="true" /> Actualizar
          </button>
          <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} onClick={descargar} disabled={!visibles.length}>
            <Download className="size-4" aria-hidden="true" /> Descargar para Excel
          </button>
        </div>
      </div>

      {estado === 'error' && (
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-borde bg-superficie shadow-tarjeta">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b border-borde text-xs font-bold text-suave">
            <tr>
              <th className="px-3 py-2.5">Estudiante</th>
              <th className="px-3 py-2.5">Grado</th>
              <th className="px-3 py-2.5">Asignatura</th>
              <th className="px-3 py-2.5">Juego</th>
              <th className="px-3 py-2.5">Fecha</th>
              <th className="px-3 py-2.5">Inicio</th>
              <th className="px-3 py-2.5">Fin</th>
              <th className="px-3 py-2.5">Tiempo</th>
              <th className="px-3 py-2.5 text-right">Aciertos</th>
              <th className="px-3 py-2.5 text-right">Puntaje</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {visibles.map((f) => (
              <tr key={f.id}>
                <td className="px-3 py-2.5">
                  <span className="block font-bold">{f.estudiante}</span>
                  <span className="block text-xs text-suave">{f.usuario}</span>
                </td>
                <td className="px-3 py-2.5">
                  {f.grado} «{f.paralelo}»
                  <span className="block text-xs text-suave">{f.institucion}</span>
                </td>
                <td className="px-3 py-2.5">{f.materia}</td>
                <td className="max-w-56 px-3 py-2.5">
                  <span className="block truncate font-semibold">{f.juego}</span>
                  <span className="block truncate text-xs text-suave">
                    {f.leccion}
                    {f.practica ? ' · práctica' : ''}
                  </span>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5">{fecha(f.inicio)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{hora(f.inicio)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{hora(f.fin)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{duracionTexto(f.segundos)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                  {f.aciertos} / {f.total}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-black tabular-nums ${tono(f)}`}>
                    {num(f.puntaje)} / {num(f.puntajeMax)}
                  </span>
                </td>
              </tr>
            ))}
            {estado === 'listo' && !visibles.length && (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-sm text-suave">
                  Todavía no hay juegos terminados con estos filtros.
                </td>
              </tr>
            )}
            {estado === 'cargando' && !filas.length && (
              <tr>
                <td colSpan={10} className="px-4 py-8 text-center text-sm text-suave">
                  Cargando el reporte…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {limite > 0 && filas.length >= limite && <p className="text-xs text-suave">Se muestran los {limite} resultados más recientes. Usa los filtros de fecha para ver otros.</p>}
    </div>
  );
}
