// Pantalla de inicio del panel: estado de publicación, cifras del contenido, contenido por etapa y accesos rápidos.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Bot, BookOpen, ChevronRight, CircleAlert, CircleCheck, Eye, Gamepad2, GraduationCap, LayoutTemplate, PencilLine, Tags, TriangleAlert, Users } from 'lucide-react';
import { resumenCurriculo } from '../../dominio/contenido/resumen.js';
import { useAcciones } from './compartido.jsx';

/** Cifra clicable: ícono de color, número grande y qué es. */
function Cifra({ Icono, tono, valor, nombre, detalle, onClick, className = '' }) {
  return (
    <button type="button" onClick={onClick} className={`group flex flex-col items-start gap-2 rounded-2xl border border-borde bg-superficie p-4 text-left shadow-tarjeta transition hover:-translate-y-0.5 hover:border-marca-300 hover:shadow-elevada sm:flex-row sm:gap-3 ${className}`}>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tono}`}>
        <Icono className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 max-w-full">
        <span className="block font-display text-2xl leading-none font-black tabular-nums">{valor}</span>
        <span className="mt-1 block text-sm font-extrabold text-tinta/85">{nombre}</span>
        {detalle && <span className="block truncate text-xs text-suave">{detalle}</span>}
      </span>
    </button>
  );
}

/** Estado de publicación en una franja: errores, cambios sin guardar o todo guardado. */
function Estado({ errores, sucio }) {
  if (!errores.length && !sucio) return null; // «Todo guardado» ya se ve en la barra de arriba
  const caso = errores.length
    ? {
        Icono: CircleAlert,
        estilo: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60',
        titulo: `Hay ${errores.length} ${errores.length === 1 ? 'problema' : 'problemas'} por corregir`,
        texto: 'Corrígelos antes de guardar. Usa «Ver todos» arriba para ir a cada uno.',
      }
    : sucio
      ? {
          Icono: TriangleAlert,
          estilo: 'border-[#fcd34d] bg-[#fff8e1] text-[#5a3b00] dark:border-[#78350f] dark:bg-[#33240a] dark:text-[#fde68a]',
          titulo: 'Tienes cambios sin guardar',
          texto: 'Los estudiantes los verán en cuanto se guarden (se guarda solo).',
        }
      : {
          Icono: CircleCheck,
          estilo: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60',
          titulo: 'Todo está guardado',
          texto: 'Los estudiantes ven lo último que guardaste.',
        };
  return (
    <div role="status" className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${caso.estilo}`}>
      <caso.Icono className="size-5 shrink-0" aria-hidden="true" />
      <p className="text-sm">
        <strong className="font-extrabold">{caso.titulo}.</strong> <span className="font-semibold">{caso.texto}</span>
      </p>
    </div>
  );
}

const ACCESO = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-marca-50';

function Acceso({ Icono, titulo, texto, onClick, to }) {
  const contenido = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-marca-50 text-marca-700">
        <Icono className="size-4.5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold">{titulo}</span>
        <span className="block text-xs text-suave">{texto}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-suave" aria-hidden="true" />
    </>
  );
  return to ? (
    <Link to={to} className={ACCESO}>
      {contenido}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={ACCESO}>
      {contenido}
    </button>
  );
}

export default function PanelResumen({ data, sucio, errores, setTab }) {
  const { ir } = useAcciones();
  const r = useMemo(() => resumenCurriculo(data), [data]);
  const oculto = (x) => (x.total > x.visibles ? `${x.total - x.visibles} oculto(s)` : 'todo visible');
  const maxLecciones = Math.max(1, ...r.porGrado.map((g) => g.lecciones));
  // Grados agrupados por etapa, conservando el orden.
  const etapas = useMemo(() => {
    const mapa = new Map();
    r.porGrado.forEach((g) => mapa.set(g.etapa, [...(mapa.get(g.etapa) || []), g]));
    return [...mapa.entries()];
  }, [r.porGrado]);

  return (
    <div className="space-y-5">
      <Estado errores={errores} sucio={sucio} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Cifra Icono={GraduationCap} tono="bg-marca-50 text-marca-700" valor={r.grados.visibles} nombre="Grados" detalle={oculto(r.grados)} onClick={() => setTab('grados')} />
        <Cifra Icono={Tags} tono="bg-violet-50 text-violet-700" valor={r.materias.visibles} nombre="Asignaturas" detalle={oculto(r.materias)} onClick={() => setTab('asignaturas')} />
        <Cifra Icono={BookOpen} tono="bg-emerald-50 text-emerald-700" valor={r.lecciones.visibles} nombre="Lecciones" detalle={oculto(r.lecciones)} onClick={() => setTab('contenido')} />
        <Cifra Icono={Gamepad2} tono="bg-amber-50 text-amber-700" valor={r.actividades.visibles} nombre="Actividades" detalle="juegos y preguntas" onClick={() => setTab('contenido')} />
        <Cifra
          Icono={Users}
          tono="bg-rose-50 text-rose-700"
          valor={`${r.pareja.activos}/${r.pareja.total}`}
          nombre="Juegos en pareja"
          detalle={r.pareja.activa ? `${r.pareja.propias} pregunta(s) propia(s)` : 'apagados'}
          onClick={() => setTab('pareja')}
          className="col-span-2 md:col-span-1"
        />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta" aria-labelledby="titulo-por-grado">
          <div className="flex items-baseline justify-between gap-3 border-b border-borde px-4 py-3">
            <h2 id="titulo-por-grado" className="text-sm font-black">
              Contenido por grado
            </h2>
            <span className="hidden text-xs text-suave sm:inline">Toca un grado para editarlo</span>
          </div>
          {etapas.map(([etapa, grados]) => (
            <div key={etapa}>
              <p className="border-b border-borde bg-fondo/60 px-4 py-1.5 text-[11px] font-black tracking-wider text-suave uppercase">{etapa}</p>
              <ul className="divide-y divide-borde">
                {grados.map((g) => (
                  <li key={g.id}>
                    <button type="button" onClick={() => ir({ grado: g.id })} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition hover:bg-marca-50/60">
                      <span className={`w-28 shrink-0 font-bold sm:w-36 ${g.visible ? '' : 'text-suave line-through'}`}>{g.nombre}</span>
                      <span className="hidden h-2 flex-1 overflow-hidden rounded-full bg-slate-100 sm:block" aria-hidden="true">
                        <span className="block h-full rounded-full bg-marca-500" style={{ width: `${g.visible ? (g.lecciones / maxLecciones) * 100 : 0}%` }} />
                      </span>
                      <span className="ml-auto text-xs whitespace-nowrap text-suave tabular-nums sm:ml-0 sm:w-44 sm:text-right">
                        {g.visible ? `${g.lecciones} lecciones · ${g.actividades} actividades` : 'Oculto para estudiantes'}
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-suave" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-borde bg-superficie p-2 shadow-tarjeta" aria-labelledby="titulo-accesos">
          <h2 id="titulo-accesos" className="px-3 pt-2 pb-1 text-sm font-black">
            ¿Qué quieres hacer?
          </h2>
          <Acceso Icono={PencilLine} titulo="Crear un juego" texto="Elige el grado, crea un tema y agrégale juegos" onClick={() => setTab('contenido')} />
          <Acceso Icono={LayoutTemplate} titulo="Probar una plantilla" texto="Mira cada tipo de actividad y úsalo" onClick={() => setTab('plantillas')} />
          <Acceso Icono={Users} titulo="Juegos en pareja" texto="Enciende juegos y agrega preguntas" onClick={() => setTab('pareja')} />
          <Acceso Icono={Bot} titulo="Tutor IA" texto="Pistas y explicaciones para estudiantes" onClick={() => setTab('ia')} />
          <Acceso Icono={Eye} titulo="Ver como estudiante" texto="Abre la app como la ve un alumno" to="/" />
        </section>
      </div>
    </div>
  );
}
