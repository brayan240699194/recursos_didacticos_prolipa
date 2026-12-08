import { useMemo, useState } from 'react';
import { ChevronDown, Eye, EyeOff, Play, Users } from 'lucide-react';
import { Campos } from './formularios.jsx';
import { EmojiInput } from './ui.jsx';
import { AJUSTES_JUEGO, ORDEN_JUEGOS, configJuego, conConfigJuego, conParejaActiva, conPropiasDeGrado, parValido, parejaActiva, preguntaValida } from '../pareja/configPareja.js';
import { recolectarPares, recolectarPreguntas } from '../pareja/parejaLogica.js';
import Cohetes from '../pareja/juegos/Cohetes.jsx';
import Cuerda from '../pareja/juegos/Cuerda.jsx';
import Memoria from '../pareja/juegos/Memoria.jsx';
import Raya from '../pareja/juegos/Raya.jsx';
import Pulsador from '../pareja/juegos/Pulsador.jsx';
import Apuesta from '../pareja/juegos/Apuesta.jsx';
import Territorios from '../pareja/juegos/Territorios.jsx';

// Panel «Juegos en pareja»: mostrar u ocultar cada juego (en todos o en algunos grados),
// cambiar su nombre y textos, cuántas preguntas usa, de qué asignaturas salen y agregar
// preguntas o parejas propias. Todo queda en el currículo y se publica con «Publicar cambios».

const MODULOS = { cohetes: Cohetes, cuerda: Cuerda, memoria: Memoria, raya: Raya, pulsador: Pulsador, apuesta: Apuesta, territorios: Territorios };
const inp = 'w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm';
const btn = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold transition disabled:opacity-40';
const chip = (activo) => `rounded-full px-3 py-1 text-xs font-extrabold ring-1 transition ${activo ? 'bg-marca-600 text-white ring-marca-600' : 'bg-white text-suave ring-borde hover:bg-slate-100'}`;

const Campo = ({ label, children, ayuda }) => (
  <label className="block text-xs font-bold text-suave">
    {label}
    <div className="mt-1 font-normal">{children}</div>
    {ayuda && <p className="mt-1 font-semibold">{ayuda}</p>}
  </label>
);

const CAMPOS_PREGUNTAS = [
  {
    k: 'lista',
    n: 'preguntas',
    l: 'Preguntas propias',
    add: 'Agregar pregunta',
    nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 },
    tit: (p) => p.pregunta,
    campos: [{ k: 'text', n: 'pregunta', l: 'Pregunta (hasta 160 letras)' }, { k: 'opc' }],
  },
];
const CAMPOS_PARES = [{ k: 'pares', n: 'pares', l: 'Parejas propias', a: 'Carta 1 (hasta 40 letras)', b: 'Carta 2 (puede ser emoji)' }];

function Ojo({ visible, onClick, nombre }) {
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
      <Icono className="size-5" />
    </button>
  );
}

function TarjetaJuego({ id, data, setData, pedir, abierto, onAlternar }) {
  const m = MODULOS[id];
  const a = AJUSTES_JUEGO[id];
  const c = configJuego(data, id);
  const crudo = data.pareja?.juegos?.[id] || {};
  const cambiar = (cambios) => setData(conConfigJuego(data, id, cambios));
  const esPares = a.tipo === 'pares';
  const campo = esPares ? 'pares' : 'preguntas';
  const validas = (lista) => (Array.isArray(lista) ? lista.filter(esPares ? parValido : preguntaValida).length : 0);
  const propiasDe = (gid) => validas(c[campo][gid]);
  const propiasOk = Object.values(c[campo]).reduce((t, l) => t + validas(l), 0);
  const nombre = c.nombre || m.nombre;
  // Grado cuyas preguntas propias se están editando (cada grado tiene las suyas).
  const [gradoPropias, setGradoPropias] = useState(() => (data.grados.find((g) => !c.gradosOcultos.includes(g.id)) || data.grados[0])?.id);
  const listaGrado = Array.isArray(c[campo][gradoPropias]) ? c[campo][gradoPropias] : [];

  // Asignaturas que tienen preguntas (o parejas) en algún grado.
  const materiasUtiles = useMemo(() => {
    const cuenta = (mat) => data.grados.reduce((t, g) => t + (esPares ? recolectarPares(data, g.id, [mat]) : recolectarPreguntas(data, g.id, [mat])).length, 0);
    return data.materias.map((mt) => ({ ...mt, n: cuenta(mt.id) })).filter((mt) => mt.n > 0 || c.materias.includes(mt.id));
  }, [data, esPares]); // eslint-disable-line react-hooks/exhaustive-deps

  // Banco disponible por grado con la configuración actual.
  const banco = useMemo(
    () =>
      data.grados.map((g) => ({
        g,
        n: c.soloPropias && propiasDe(g.id) ? propiasDe(g.id) : (esPares ? recolectarPares(data, g.id, c.materias) : recolectarPreguntas(data, g.id, c.materias)).length + propiasDe(g.id),
      })),
    [data, c.materias.join(), c.soloPropias, esPares], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const alternarVisible = () => {
    if (!c.visible) return cambiar({ visible: true });
    pedir({ titulo: `¿Ocultar «${nombre}»?`, texto: 'Los estudiantes dejarán de verlo en Juegos en pareja (en todos los grados). No se borra nada y puedes volver a mostrarlo cuando quieras (recuerda publicar).', boton: 'Ocultar', tono: 'normal', onSi: () => cambiar({ visible: false }) });
  };
  const alternarGrado = (gid) => cambiar({ gradosOcultos: c.gradosOcultos.includes(gid) ? c.gradosOcultos.filter((x) => x !== gid) : [...c.gradosOcultos, gid] });
  const alternarMateria = (mid) => cambiar({ materias: c.materias.includes(mid) ? c.materias.filter((x) => x !== mid) : [...c.materias, mid] });
  const visiblesEn = data.grados.filter((g) => !c.gradosOcultos.includes(g.id)).length;

  return (
    <section className={`overflow-hidden rounded-2xl bg-white shadow-tarjeta ${c.visible ? '' : 'opacity-75 ring-2 ring-slate-300'}`}>
      <div className="flex items-center gap-3 p-3">
        <button type="button" onClick={onAlternar} aria-expanded={abierto} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className={`grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br ${m.gradiente} text-2xl`} aria-hidden="true">
            {c.emoji || m.emoji}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-black">{nombre}</span>
            <span className="block text-xs font-bold text-suave">
              {!c.visible ? 'Oculto para todos' : visiblesEn === data.grados.length ? 'Visible en todos los grados' : `Visible en ${visiblesEn} de ${data.grados.length} grados`} · {c.cantidad} {a.unidad}
              {propiasOk ? ` · ${propiasOk} ${esPares ? 'parejas' : 'preguntas'} propias` : ''}
            </span>
          </span>
          <ChevronDown className={`ml-auto size-5 shrink-0 text-suave transition ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        <Ojo visible={c.visible} nombre={`el juego ${nombre}`} onClick={alternarVisible} />
      </div>

      {abierto && (
        <div className="space-y-4 border-t border-borde p-4">
          <div className="grid gap-3 sm:grid-cols-[96px_1fr_2fr]">
            <Campo label="Emoji">
              <EmojiInput className={inp} value={crudo.emoji || ''} placeholder={m.emoji} onChange={(v) => cambiar({ emoji: v })} />
            </Campo>
            <Campo label="Nombre">
              <input className={inp} value={crudo.nombre || ''} placeholder={m.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
            </Campo>
            <Campo label="Descripción para el estudiante">
              <input className={inp} value={crudo.descripcion || ''} placeholder={m.descripcion} onChange={(e) => cambiar({ descripcion: e.target.value })} />
            </Campo>
          </div>

          <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
            <Campo label={`Cantidad (${a.min} a ${a.max})`} ayuda={a.unidad}>
              <input className={inp} type="number" min={a.min} max={a.max} value={crudo.cantidad ?? a.cantidad} onChange={(e) => cambiar({ cantidad: e.target.value === '' ? '' : Number(e.target.value) })} onBlur={() => cambiar({ cantidad: c.cantidad })} />
            </Campo>
            <div>
              <p className="text-xs font-bold text-suave">Grados que lo ven (toca para ocultar o mostrar)</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {data.grados.map((g) => (
                  <button key={g.id} type="button" className={chip(!c.gradosOcultos.includes(g.id))} aria-pressed={!c.gradosOcultos.includes(g.id)} onClick={() => alternarGrado(g.id)}>
                    {g.corto || g.nombre}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <p className="text-xs font-bold text-suave">¿De qué asignaturas salen {esPares ? 'las parejas' : 'las preguntas'}? (sin elegir ninguna = de todas)</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button type="button" className={chip(!c.materias.length)} onClick={() => cambiar({ materias: [] })}>
                Todas
              </button>
              {materiasUtiles.map((mt) => (
                <button key={mt.id} type="button" className={chip(c.materias.includes(mt.id))} aria-pressed={c.materias.includes(mt.id)} onClick={() => alternarMateria(mt.id)}>
                  {mt.icono} {mt.nombre} · {mt.n}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs font-semibold text-suave">
              Se usan {esPares ? 'las actividades de memoria y unir' : 'las preguntas, verdadero/falso y parejas'} de las lecciones del grado del estudiante. Si no alcanzan, se completan solo con grados vecinos de la misma etapa (nunca de grados muy distintos).
            </p>
          </div>

          <div>
            <p className="text-xs font-bold text-suave">Disponibles por grado con esta configuración</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {banco.map(({ g, n }) => (
                <span key={g.id} title={n < c.cantidad ? 'Faltan: se completan con grados vecinos' : 'Suficientes con las del propio grado'} className={`rounded-full px-2.5 py-1 text-xs font-extrabold tabular-nums ${c.gradosOcultos.includes(g.id) ? 'bg-slate-100 text-suave line-through' : n >= c.cantidad ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                  {g.corto || g.nombre}: {n}
                </span>
              ))}
            </div>
          </div>

          <fieldset className="space-y-3 rounded-xl border border-borde p-3">
            <legend className="px-1 text-xs font-black">{esPares ? 'Parejas propias (opcional)' : 'Preguntas propias (opcional)'}</legend>
            <p className="text-xs font-semibold text-suave">Cada grado tiene las suyas: se usan primero en las partidas de ese grado. Elige el grado:</p>
            <div className="flex flex-wrap gap-1.5">
              {data.grados.map((g) => (
                <button key={g.id} type="button" className={chip(gradoPropias === g.id)} aria-pressed={gradoPropias === g.id} onClick={() => setGradoPropias(g.id)}>
                  {g.corto || g.nombre}
                  {propiasDe(g.id) ? ` · ${propiasDe(g.id)}` : ''}
                </button>
              ))}
            </div>
            <Campos key={gradoPropias} campos={esPares ? CAMPOS_PARES : CAMPOS_PREGUNTAS} obj={{ [campo]: listaGrado }} onChange={(o) => setData(conPropiasDeGrado(data, id, gradoPropias, o[campo]))} />
            <label className="flex items-center gap-2 text-sm font-bold">
              <input type="checkbox" checked={c.soloPropias} onChange={(e) => cambiar({ soloPropias: e.target.checked })} />
              Usar solo mis {esPares ? 'parejas' : 'preguntas'} en los grados que tengan (no completar con las de las lecciones)
            </label>
          </fieldset>
        </div>
      )}
    </section>
  );
}

export default function PanelPareja({ data, setData, pedir, abrir }) {
  const activa = parejaActiva(data);
  const [abierto, setAbierto] = useState(ORDEN_JUEGOS[0]);
  const alternarModulo = () => {
    if (!activa) return setData(conParejaActiva(data, true));
    pedir({ titulo: '¿Ocultar todos los juegos en pareja?', texto: 'Desaparece la tarjeta «Juegos en pareja» del inicio para todos los estudiantes. No se borra nada (recuerda publicar).', boton: 'Ocultar', tono: 'normal', onSi: () => setData(conParejaActiva(data, false)) });
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-linear-to-r from-indigo-600 to-fuchsia-600 p-4 text-white shadow-tarjeta">
        <span className="grid size-12 place-items-center rounded-2xl bg-white/20">
          <Users className="size-7" aria-hidden="true" />
        </span>
        <div className="mr-auto min-w-0">
          <h2 className="text-lg font-black">Juegos en pareja</h2>
          <p className="text-sm font-semibold text-white/85">Dos estudiantes, cada uno en su dispositivo. Los cambios se ven al publicar.</p>
        </div>
        <label className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-sm font-black">
          <input type="checkbox" className="size-4" checked={activa} onChange={alternarModulo} />
          Mostrar a los estudiantes
        </label>
        <button type="button" className={`${btn} bg-white text-indigo-700`} onClick={() => abrir('/pareja')}>
          <Play className="size-4" /> Probar
        </button>
      </div>
      <div className={activa ? 'space-y-3' : 'pointer-events-none space-y-3 opacity-50'} aria-disabled={!activa}>
        {ORDEN_JUEGOS.map((id) => (
          <TarjetaJuego key={id} id={id} data={data} setData={setData} pedir={pedir} abierto={abierto === id} onAlternar={() => setAbierto(abierto === id ? '' : id)} />
        ))}
      </div>
    </div>
  );
}
