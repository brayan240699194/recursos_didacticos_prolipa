import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Lock, Search, X } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { IconoMateria } from '../componentes/Iconos.jsx';

const limpiar = (t = '') => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Buscador rápido de temas: busca lecciones del grado del estudiante (título, unidad, materia y actividades). */
export default function BuscadorTemas() {
  const { getGrado, getMateria, estaDesbloqueada } = useCurriculum();
  const { perfil, progreso } = useProgress();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [q, setQ] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const caja = useRef(null);

  const indice = useMemo(() => {
    const grado = getGrado(perfil.grado);
    const filas = [];
    grado.unidades.forEach((u) =>
      u.lecciones.forEach((l) => {
        const materia = getMateria(l.modulo);
        const texto = limpiar([l.titulo, u.titulo, materia.nombre, ...(l.actividades || []).flatMap((a) => [a.titulo, a.pregunta, a.instruccion])].join(' '));
        filas.push({ leccion: l, unidad: u, materia, texto });
      }),
    );
    return filas;
  }, [getGrado, getMateria, perfil.grado]);

  const resultados = useMemo(() => {
    const palabras = limpiar(q).split(/\s+/).filter(Boolean);
    if (!palabras.length) return [];
    return indice.filter((f) => palabras.every((p) => f.texto.includes(p))).slice(0, 7);
  }, [q, indice]);

  useEffect(() => setActivo(0), [q]);
  useEffect(() => {
    setQ('');
    setAbierto(false);
  }, [pathname]);
  useEffect(() => {
    const fuera = (e) => !caja.current?.contains(e.target) && setAbierto(false);
    document.addEventListener('pointerdown', fuera);
    return () => document.removeEventListener('pointerdown', fuera);
  }, []);

  const ir = (f) => {
    const abierta = estaDesbloqueada(f.leccion.id, progreso.lecciones);
    navigate(abierta ? `/leccion/${f.leccion.id}` : `/materia/${f.leccion.modulo}`);
    setQ('');
    setAbierto(false);
  };

  const teclas = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActivo((a) => Math.min(a + 1, resultados.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActivo((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && resultados[activo]) ir(resultados[activo]);
    else if (e.key === 'Escape') setAbierto(false);
  };

  return (
    <div ref={caja} className="relative min-w-0 flex-1 sm:max-w-md" role="search">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4.5 -translate-y-1/2 text-suave" aria-hidden="true" />
      <input
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setAbierto(true);
        }}
        onFocus={() => setAbierto(true)}
        onKeyDown={teclas}
        placeholder="Buscar: colores, sumas, vocales…"
        aria-label="Buscar temas"
        autoComplete="off"
        className="h-11 w-full rounded-full border border-borde bg-fondo py-2 pr-9 pl-10 text-sm font-semibold text-tinta placeholder:text-suave focus:border-marca-500 focus:outline-none"
      />
      {q && (
        <button type="button" onClick={() => setQ('')} aria-label="Borrar búsqueda" className="absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-suave hover:bg-slate-100">
          <X className="size-4" aria-hidden="true" />
        </button>
      )}

      {abierto && q.trim() && (
        <div className="fixed inset-x-3 top-[76px] z-30 overflow-hidden sm:absolute sm:inset-x-0 sm:top-full sm:mt-2 rounded-2xl border border-borde bg-superficie shadow-elevada">
          {resultados.length ? (
            <ul role="listbox" aria-label="Resultados">
              {resultados.map((f, i) => {
                const bloqueada = !estaDesbloqueada(f.leccion.id, progreso.lecciones);
                return (
                  <li key={f.leccion.id} role="option" aria-selected={i === activo}>
                    <button
                      type="button"
                      onClick={() => ir(f)}
                      onMouseEnter={() => setActivo(i)}
                      className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left ${i === activo ? 'bg-marca-50' : ''}`}
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: f.materia.color }}>
                        <IconoMateria materia={f.materia} className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-extrabold text-tinta">{f.leccion.titulo}</span>
                        <span className="block truncate text-xs font-semibold text-suave">
                          {f.materia.nombre} · {f.unidad.titulo}
                        </span>
                      </span>
                      {bloqueada && <Lock className="size-4 shrink-0 text-suave" aria-label="Bloqueada: completa la anterior" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-4 py-3 text-sm font-semibold text-suave">No encontramos «{q}». Prueba con otra palabra.</p>
          )}
        </div>
      )}
    </div>
  );
}
