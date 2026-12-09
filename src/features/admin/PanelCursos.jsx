// Sección «Mis cursos»: el docente entra con su cuenta Prolipa (base MariaDB), ve sus cursos y elige
// qué asignaturas tiene cada uno. Los estudiantes de ese curso solo ven esas asignaturas.
// Se guarda al momento en la base (no usa el botón «Guardar» del contenido).
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, School } from 'lucide-react';
import { cursosDocente, esSesionVencida, guardarMateriasCurso } from '../../aplicacion/cuentas.js';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { mostrarToast } from '../../ui/componentes/Toast.jsx';
import { Estado, Interruptor, PanelEdicion, btn } from './compartido.jsx';
import { FormularioProlipa } from './Login.jsx';

/** Asignaturas visibles con lecciones en el grado (o todas las visibles si el grado no existe en el contenido). */
function materiasDelGrado(data, gradoId) {
  const visibles = (data?.materias || []).filter(esVisible);
  const grado = data?.grados?.find((g) => g.id === gradoId);
  if (!grado) return visibles;
  const conLecciones = new Set(grado.unidades.flatMap((u) => u.lecciones.map((l) => l.modulo)));
  return visibles.filter((m) => conLecciones.has(m.id));
}

const nombreCurso = (c) => `${c.gradoNombre} «${c.paralelo}»`;

export default function PanelCursos({ data, sesion, onSesion }) {
  const [estado, setEstado] = useState('cargando'); // cargando | listo | error
  const [error, setError] = useState('');
  const [cursos, setCursos] = useState([]);
  const [abierto, setAbierto] = useState(null); // id del curso que se edita
  const [elegidas, setElegidas] = useState([]);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    if (!sesion?.token) return;
    setEstado('cargando');
    try {
      const r = await cursosDocente(sesion.token);
      setCursos(r.cursos);
      setEstado('listo');
    } catch (e) {
      if (esSesionVencida(e)) return onSesion(null);
      setError(e.estado === 403 ? 'Tu cuenta no es de docente, así que no tiene cursos para administrar.' : e.message);
      setEstado('error');
    }
  }, [sesion?.token, onSesion]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  if (!sesion?.token) {
    return (
      <div className="max-w-md space-y-3">
        <p className="text-sm text-suave">Para ver tus cursos, entra con el usuario y la contraseña de tu cuenta Prolipa de docente.</p>
        <FormularioProlipa compacto onListo={onSesion} />
      </div>
    );
  }

  const curso = cursos.find((c) => c.id === abierto) || null;
  const abrir = (c) => {
    setAbierto(c.id);
    setElegidas(c.materias);
  };
  const alternar = (id) => setElegidas((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const guardar = async () => {
    setGuardando(true);
    try {
      const r = await guardarMateriasCurso(sesion.token, curso.id, elegidas);
      setCursos((cs) => cs.map((c) => (c.id === curso.id ? { ...c, materias: r.materias } : c)));
      setAbierto(null);
      mostrarToast(`Asignaturas de ${nombreCurso(curso)} guardadas`);
    } catch (e) {
      if (esSesionVencida(e)) return onSesion(null);
      mostrarToast(`No se pudo guardar: ${e.message}`, { tipo: 'info' });
    } finally {
      setGuardando(false);
    }
  };

  const disponibles = curso ? materiasDelGrado(data, curso.grado) : [];
  // Asignaturas ya asignadas que hoy no tienen lecciones en el grado: se muestran para poder quitarlas.
  const extra = curso ? elegidas.filter((id) => !disponibles.some((m) => m.id === id)) : [];
  const nombreMateria = (id) => data?.materias?.find((m) => m.id === id)?.nombre || id;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-suave">
          Docente: <strong className="text-tinta">{[sesion.usuario?.nombres, sesion.usuario?.apellidos].filter(Boolean).join(' ') || sesion.usuario?.usuario}</strong>
        </p>
        <button type="button" className={`${btn} ml-auto bg-fondo text-tinta ring-1 ring-borde hover:bg-marca-50`} onClick={cargar} disabled={estado === 'cargando'}>
          <RefreshCw className={`size-4 ${estado === 'cargando' ? 'animate-spin' : ''}`} aria-hidden="true" /> Actualizar
        </button>
      </div>

      {estado === 'error' && (
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
          {error}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta">
        <div className="hidden grid-cols-[1fr_220px_100px_170px] gap-3 border-b border-borde px-4 py-2.5 text-xs font-bold text-suave md:grid">
          <span>Curso</span>
          <span>Institución y periodo</span>
          <span className="text-right">Estudiantes</span>
          <span>Asignaturas</span>
        </div>
        <ul className="divide-y divide-borde">
          {cursos.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => abrir(c)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left text-sm transition hover:bg-marca-50/60 md:grid-cols-[1fr_220px_100px_170px]">
                <span className="flex min-w-0 items-center gap-2.5">
                  <School className="size-4 shrink-0 text-marca-600" aria-hidden="true" />
                  <span className="truncate font-bold">{nombreCurso(c)}</span>
                </span>
                <span className="truncate text-suave max-md:col-start-1 max-md:row-start-2 max-md:text-xs">
                  {c.institucion} · {c.periodo}
                </span>
                <span className="text-right text-suave tabular-nums max-md:hidden">{c.estudiantes}</span>
                <span className="max-md:col-start-2 max-md:row-span-2 max-md:row-start-1">
                  {c.materias.length ? <Estado>{c.materias.length === 1 ? '1 asignatura' : `${c.materias.length} asignaturas`}</Estado> : <Estado tono="aviso">Todas (sin elegir)</Estado>}
                </span>
              </button>
            </li>
          ))}
          {estado === 'listo' && !cursos.length && <li className="px-4 py-8 text-center text-sm text-suave">Todavía no tienes cursos asignados. Pide a la institución que te agregue a tus cursos.</li>}
          {estado === 'cargando' && !cursos.length && <li className="px-4 py-8 text-center text-sm text-suave">Cargando tus cursos…</li>}
        </ul>
      </div>

      {curso && (
        <PanelEdicion
          titulo={nombreCurso(curso)}
          subtitulo={`${curso.institucion} · ${curso.periodo} · ${curso.estudiantes} estudiante(s)`}
          onCerrar={() => setAbierto(null)}
          pie={
            <>
              <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} onClick={guardar} disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar asignaturas'}
              </button>
              <button type="button" className={`${btn} bg-slate-200`} onClick={() => setAbierto(null)}>
                Cancelar
              </button>
            </>
          }
        >
          <ol className="list-decimal space-y-1 pl-5 text-sm text-suave">
            <li>Enciende las asignaturas que das en este curso.</li>
            <li>Pulsa «Guardar asignaturas».</li>
          </ol>
          <p className="rounded-xl bg-fondo px-3 py-2 text-xs text-suave ring-1 ring-borde">
            Tus estudiantes solo verán las asignaturas encendidas. Si no enciendes ninguna, verán todas las del grado.
          </p>
          <div className="flex gap-2 text-xs">
            <button type="button" className="font-bold text-marca-600 hover:underline" onClick={() => setElegidas([...new Set([...elegidas, ...disponibles.map((m) => m.id)])])}>
              Encender todas
            </button>
            <span className="text-borde" aria-hidden="true">|</span>
            <button type="button" className="font-bold text-marca-600 hover:underline" onClick={() => setElegidas([])}>
              Apagar todas
            </button>
          </div>
          <ul className="divide-y divide-borde rounded-xl border border-borde">
            {disponibles.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="text-lg" aria-hidden="true">{m.icono}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-bold">{m.nombre}</span>
                <Interruptor activo={elegidas.includes(m.id)} onClick={() => alternar(m.id)} etiqueta={`${m.nombre} en ${nombreCurso(curso)}`} />
              </li>
            ))}
            {extra.map((id) => (
              <li key={id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1 text-sm">
                  <span className="font-bold">{nombreMateria(id)}</span>
                  <span className="block text-xs text-suave">Ya no tiene lecciones en este grado.</span>
                </span>
                <Interruptor activo onClick={() => alternar(id)} etiqueta={`Quitar ${nombreMateria(id)}`} />
              </li>
            ))}
            {!disponibles.length && !extra.length && <li className="px-3 py-6 text-center text-sm text-suave">Este grado todavía no tiene asignaturas con lecciones.</li>}
          </ul>
        </PanelEdicion>
      )}
    </div>
  );
}
