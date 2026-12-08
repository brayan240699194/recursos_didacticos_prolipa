import { useMemo, useState } from 'react';
import { Check, ChevronDown, Play, RotateCcw, Users } from 'lucide-react';
import { Campos } from './formularios.jsx';
import { EmojiInput } from './ui.jsx';
import { AJUSTES_JUEGO, ORDEN_JUEGOS, configJuego, conConfigJuego, conParejaActiva, conPropiasDeGrado, parValido, parejaActiva, preguntaValida } from '../../dominio/pareja/configPareja.js';
import { recolectarPares, recolectarPreguntas } from '../../dominio/pareja/parejaLogica.js';
import Cohetes from '../pareja/juegos/Cohetes.jsx';
import Cuerda from '../pareja/juegos/Cuerda.jsx';
import Memoria from '../pareja/juegos/Memoria.jsx';
import Raya from '../pareja/juegos/Raya.jsx';
import Pulsador from '../pareja/juegos/Pulsador.jsx';
import Apuesta from '../pareja/juegos/Apuesta.jsx';
import Territorios from '../pareja/juegos/Territorios.jsx';

// Panel «Juegos en pareja», pensado para docentes: cada juego se enciende o apaga con un
// interruptor y se elige qué grados lo ven. Lo demás (temas, preguntas propias, nombre…)
// es opcional y queda plegado. Todo se guarda en el currículo y se publica como lo demás.

const MODULOS = { cohetes: Cohetes, cuerda: Cuerda, memoria: Memoria, raya: Raya, pulsador: Pulsador, apuesta: Apuesta, territorios: Territorios };
const inp = 'w-full rounded-lg border border-borde bg-white px-3 py-2 text-sm';
const chip = (activo) => `inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-extrabold ring-1 transition ${activo ? 'bg-marca-600 text-white ring-marca-600' : 'bg-white text-suave ring-borde hover:bg-slate-100'}`;
const atajo = 'rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-extrabold hover:bg-slate-300';

const CAMPOS_PREGUNTAS = [
  {
    k: 'lista',
    n: 'preguntas',
    l: 'Mis preguntas',
    add: 'Agregar una pregunta',
    nuevo: { pregunta: '', opciones: ['', ''], correcta: 0 },
    tit: (p) => p.pregunta,
    campos: [{ k: 'text', n: 'pregunta', l: 'Escribe la pregunta' }, { k: 'opc' }],
  },
];
const CAMPOS_PARES = [{ k: 'pares', n: 'pares', l: 'Mis parejas de cartas', a: 'Carta 1 (ej. Perro)', b: 'Carta 2 (ej. 🐶 o Dog)' }];

const numero = (g, i) => Number(g.numero) || i + 1;

/** «1.º a 7.º, 2.º BGU»: grados visibles agrupados en tramos seguidos. */
function textoGrados(grados, ocultos) {
  const visibles = grados.map((g) => !ocultos.includes(g.id));
  if (visibles.every(Boolean)) return 'Todos los grados';
  if (!visibles.some(Boolean)) return 'Ningún grado';
  const tramos = [];
  grados.forEach((g, i) => {
    if (!visibles[i]) return;
    const ultimo = tramos.at(-1);
    if (ultimo && ultimo.fin === i - 1) ultimo.fin = i;
    else tramos.push({ ini: i, fin: i });
  });
  const nombre = (i) => grados[i].corto || grados[i].nombre;
  return tramos.map((t) => (t.ini === t.fin ? nombre(t.ini) : `${nombre(t.ini)} a ${nombre(t.fin)}`)).join(', ');
}

/** Interruptor grande de encendido. */
function Interruptor({ activo, onClick, etiqueta }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={onClick}
      className={`flex shrink-0 items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm font-black transition ${activo ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-700'}`}
    >
      <span className={`grid size-7 place-items-center rounded-full bg-white transition ${activo ? 'text-emerald-600' : 'text-slate-400'}`}>{activo && <Check className="size-4" />}</span>
      {activo ? 'Activo' : 'Apagado'}
    </button>
  );
}

const Paso = ({ n, titulo, ayuda, children }) => (
  <section className="space-y-2">
    <h4 className="flex items-center gap-2 font-black">
      <span className="grid size-6 place-items-center rounded-full bg-marca-600 text-xs text-white">{n}</span>
      {titulo}
    </h4>
    {ayuda && <p className="text-sm font-semibold text-suave">{ayuda}</p>}
    {children}
  </section>
);

function TarjetaJuego({ id, data, setData, abierto, onAlternar }) {
  const m = MODULOS[id];
  const a = AJUSTES_JUEGO[id];
  const c = configJuego(data, id);
  const crudo = data.pareja?.juegos?.[id] || {};
  const cambiar = (cambios) => setData(conConfigJuego(data, id, cambios));
  const esPares = a.tipo === 'pares';
  const campo = esPares ? 'pares' : 'preguntas';
  const validas = (lista) => (Array.isArray(lista) ? lista.filter(esPares ? parValido : preguntaValida).length : 0);
  const propiasDe = (gid) => validas(c[campo][gid]);
  const totalPropias = Object.values(c[campo]).reduce((t, l) => t + validas(l), 0);
  const nombre = c.nombre || m.nombre;
  const [gradoPropias, setGradoPropias] = useState(() => (data.grados.find((g) => !c.gradosOcultos.includes(g.id)) || data.grados[0])?.id);
  const listaGrado = Array.isArray(c[campo][gradoPropias]) ? c[campo][gradoPropias] : [];

  // Asignaturas que tienen contenido para este juego.
  const materiasUtiles = useMemo(
    () => data.materias.filter((mt) => c.materias.includes(mt.id) || data.grados.some((g) => (esPares ? recolectarPares(data, g.id, [mt.id]) : recolectarPreguntas(data, g.id, [mt.id])).length)),
    [data, esPares], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Grados visibles con pocas preguntas (se completan con grados vecinos).
  const pocas = useMemo(
    () =>
      data.grados.filter((g) => {
        if (c.gradosOcultos.includes(g.id)) return false;
        const propias = propiasDe(g.id);
        if (c.soloPropias && propias) return false;
        return (esPares ? recolectarPares(data, g.id, c.materias) : recolectarPreguntas(data, g.id, c.materias)).length + propias < c.cantidad;
      }),
    [data, c.materias.join(), c.gradosOcultos.join(), c.soloPropias, c.cantidad, esPares], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const ponerGrados = (filtro) => cambiar({ gradosOcultos: data.grados.filter((g, i) => !filtro(g, i)).map((g) => g.id) });
  const alternarGrado = (gid) => cambiar({ gradosOcultos: c.gradosOcultos.includes(gid) ? c.gradosOcultos.filter((x) => x !== gid) : [...c.gradosOcultos, gid] });
  const alternarMateria = (mid) => cambiar({ materias: c.materias.includes(mid) ? c.materias.filter((x) => x !== mid) : [...c.materias, mid] });
  const restaurar = () => {
    const juegos = { ...(data.pareja?.juegos || {}) };
    delete juegos[id];
    setData({ ...data, pareja: { ...(data.pareja || {}), juegos } });
  };

  return (
    <article className={`overflow-hidden rounded-2xl bg-white shadow-tarjeta transition ${c.visible ? '' : 'opacity-70'}`}>
      <div className="flex flex-wrap items-center gap-3 p-3 sm:p-4">
        <span className={`grid size-14 shrink-0 place-items-center rounded-2xl bg-linear-to-br ${m.gradiente} text-3xl`} aria-hidden="true">
          {c.emoji || m.emoji}
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="text-lg leading-tight font-black">
            {nombre}
            {a.desde && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-[11px] font-black text-amber-800 uppercase">Para jóvenes</span>}
          </h3>
          <p className="text-sm font-semibold text-suave">{c.descripcion || m.descripcion}</p>
          <p className="mt-1 text-sm font-bold">
            {c.visible ? (
              <>
                👀 Lo ven: <span className="text-marca-700">{textoGrados(data.grados, c.gradosOcultos)}</span>
              </>
            ) : (
              <span className="text-suave">Apagado: ningún estudiante lo ve.</span>
            )}
            {totalPropias > 0 && <span className="text-suave"> · ✍️ {totalPropias} {esPares ? 'parejas' : 'preguntas'} tuyas</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Interruptor activo={c.visible} etiqueta={`${nombre}: ${c.visible ? 'activo, toca para apagar' : 'apagado, toca para activar'}`} onClick={() => cambiar({ visible: !c.visible })} />
          <button type="button" onClick={onAlternar} aria-expanded={abierto} className="inline-flex items-center gap-1 rounded-lg bg-slate-200 px-3 py-2 text-sm font-bold hover:bg-slate-300">
            Configurar
            <ChevronDown className={`size-4 transition ${abierto ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {abierto && (
        <div className="space-y-6 border-t border-borde p-4 sm:p-5">
          <Paso n="1" titulo="¿Qué grados lo ven?" ayuda="Toca un grado para marcarlo o desmarcarlo, o usa un atajo.">
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={atajo} onClick={() => ponerGrados(() => true)}>Todos</button>
              <button type="button" className={atajo} onClick={() => ponerGrados((g, i) => numero(g, i) <= 7)}>Solo 1.º a 7.º</button>
              <button type="button" className={atajo} onClick={() => ponerGrados((g, i) => numero(g, i) >= 8)}>Desde 8.º</button>
              <button type="button" className={atajo} onClick={() => ponerGrados(() => false)}>Ninguno</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.grados.map((g) => {
                const ve = !c.gradosOcultos.includes(g.id);
                return (
                  <button key={g.id} type="button" className={chip(ve)} aria-pressed={ve} onClick={() => alternarGrado(g.id)}>
                    {ve && <Check className="size-3.5" />}
                    {g.corto || g.nombre}
                  </button>
                );
              })}
            </div>
          </Paso>

          <Paso n="2" titulo={`¿De qué asignaturas salen ${esPares ? 'las cartas' : 'las preguntas'}?`} ayuda="Se toman solas de las lecciones del grado de cada estudiante. Si no eliges ninguna, se usan todas.">
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={chip(!c.materias.length)} aria-pressed={!c.materias.length} onClick={() => cambiar({ materias: [] })}>
                {!c.materias.length && <Check className="size-3.5" />}
                Todas
              </button>
              {materiasUtiles.map((mt) => (
                <button key={mt.id} type="button" className={chip(c.materias.includes(mt.id))} aria-pressed={c.materias.includes(mt.id)} onClick={() => alternarMateria(mt.id)}>
                  {c.materias.includes(mt.id) ? <Check className="size-3.5" /> : <span aria-hidden="true">{mt.icono}</span>}
                  {mt.nombre}
                </button>
              ))}
            </div>
            {pocas.length > 0 && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                ⚠ Hay pocas {esPares ? 'cartas' : 'preguntas'} en {pocas.map((g) => g.corto || g.nombre).join(', ')}. No pasa nada: se completan con las de grados cercanos.
              </p>
            )}
          </Paso>

          <Paso n="3" titulo={`Tus propias ${esPares ? 'parejas de cartas' : 'preguntas'} (opcional)`} ayuda="Cada grado tiene las suyas. Elige el grado y escríbelas: aparecerán primero en las partidas de ese grado.">
            <div className="flex flex-wrap gap-1.5">
              {data.grados.map((g) => (
                <button key={g.id} type="button" className={chip(gradoPropias === g.id)} aria-pressed={gradoPropias === g.id} onClick={() => setGradoPropias(g.id)}>
                  {g.corto || g.nombre}
                  {propiasDe(g.id) > 0 && <span className="rounded-full bg-black/15 px-1.5 text-xs">{propiasDe(g.id)}</span>}
                </button>
              ))}
            </div>
            <div className="rounded-xl border border-borde bg-white p-3">
              <Campos key={gradoPropias} campos={esPares ? CAMPOS_PARES : CAMPOS_PREGUNTAS} obj={{ [campo]: listaGrado }} onChange={(o) => setData(conPropiasDeGrado(data, id, gradoPropias, o[campo]))} />
            </div>
            {totalPropias > 0 && (
              <label className="flex items-start gap-2 text-sm font-bold">
                <input type="checkbox" className="mt-0.5 size-4" checked={c.soloPropias} onChange={(e) => cambiar({ soloPropias: e.target.checked })} />
                <span>
                  Usar solo mis {esPares ? 'parejas' : 'preguntas'}
                  <span className="block font-semibold text-suave">En los grados donde escribiste las tuyas, no se agregan las de las lecciones.</span>
                </span>
              </label>
            )}
          </Paso>

          <details className="rounded-xl border border-borde bg-white">
            <summary className="cursor-pointer list-none p-3 text-sm font-black [&::-webkit-details-marker]:hidden">⚙️ Más ajustes (nombre, emoji, cantidad de preguntas…)</summary>
            <div className="grid gap-3 px-3 pb-3 sm:grid-cols-[110px_1fr]">
              <label className="block text-xs font-bold text-suave">
                Emoji
                <div className="mt-1 font-normal">
                  <EmojiInput className={inp} value={crudo.emoji || ''} placeholder={m.emoji} onChange={(v) => cambiar({ emoji: v })} />
                </div>
              </label>
              <label className="block text-xs font-bold text-suave">
                Nombre que ven los estudiantes
                <input className={`${inp} mt-1 font-normal`} value={crudo.nombre || ''} placeholder={m.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
              </label>
              <label className="block text-xs font-bold text-suave sm:col-span-2">
                Descripción corta
                <input className={`${inp} mt-1 font-normal`} value={crudo.descripcion || ''} placeholder={m.descripcion} onChange={(e) => cambiar({ descripcion: e.target.value })} />
              </label>
              <label className="block text-xs font-bold text-suave sm:col-span-2">
                {esPares ? 'Parejas en el tablero' : 'Cantidad de preguntas'} (entre {a.min} y {a.max})
                <input
                  className={`${inp} mt-1 max-w-40 font-normal`}
                  type="number"
                  min={a.min}
                  max={a.max}
                  value={crudo.cantidad ?? a.cantidad}
                  onChange={(e) => cambiar({ cantidad: e.target.value === '' ? '' : Number(e.target.value) })}
                  onBlur={() => cambiar({ cantidad: c.cantidad })}
                />
              </label>
              <button type="button" className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-slate-200 px-3 py-2 text-sm font-bold hover:bg-slate-300 sm:col-span-2" onClick={restaurar}>
                <RotateCcw className="size-4" /> Volver a como venía este juego
              </button>
            </div>
          </details>
        </div>
      )}
    </article>
  );
}

export default function PanelPareja({ data, setData, abrir }) {
  const activa = parejaActiva(data);
  const [abierto, setAbierto] = useState('');
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-linear-to-r from-indigo-600 to-fuchsia-600 p-4 text-white shadow-tarjeta sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-white/20">
            <Users className="size-7" aria-hidden="true" />
          </span>
          <div className="mr-auto min-w-0">
            <h2 className="text-xl font-black">Juegos en pareja</h2>
            <p className="text-sm font-semibold text-white/85">Dos estudiantes juegan juntos, cada uno en su dispositivo.</p>
          </div>
          <Interruptor activo={activa} etiqueta={activa ? 'Juegos en pareja activos, toca para apagarlos todos' : 'Juegos en pareja apagados, toca para activarlos'} onClick={() => setData(conParejaActiva(data, !activa))} />
          <button type="button" className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-sm font-bold text-indigo-700" onClick={() => abrir('/pareja')}>
            <Play className="size-4" /> Probar como estudiante
          </button>
        </div>
        <ol className="mt-4 grid gap-2 text-sm font-bold sm:grid-cols-3">
          <li className="rounded-xl bg-white/15 px-3 py-2">① Activa o apaga cada juego con su interruptor.</li>
          <li className="rounded-xl bg-white/15 px-3 py-2">② En «Configurar» elige qué grados lo ven.</li>
          <li className="rounded-xl bg-white/15 px-3 py-2">③ Pulsa «Publicar cambios» arriba para que lo vean.</li>
        </ol>
      </div>
      {!activa && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800">Los juegos en pareja están apagados: ningún estudiante los ve. Activa el interruptor de arriba para volver a mostrarlos.</p>}
      <div className={activa ? 'space-y-3' : 'pointer-events-none space-y-3 opacity-50'} aria-disabled={!activa}>
        {ORDEN_JUEGOS.map((id) => (
          <TarjetaJuego key={id} id={id} data={data} setData={setData} abierto={abierto === id} onAlternar={() => setAbierto(abierto === id ? '' : id)} />
        ))}
      </div>
    </div>
  );
}
