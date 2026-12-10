// Sección «Juegos en pareja»: tabla con un interruptor por juego. Al tocar un juego se configura
// a página completa (grados, asignaturas, preguntas propias y ajustes). Todo se guarda con lo demás.
import { ChevronRight, Play } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Campos } from './formularios.jsx';
import { EmojiInput } from './ui.jsx';
import { Campo, Interruptor, InterruptorVisible, btn, inp } from './compartido.jsx';
import { AJUSTES_JUEGO, ORDEN_JUEGOS, TODOS_LOS_GRADOS, configJuego, conConfigJuego, conParejaActiva, conPropiasDeGrado, parValido, parejaActiva, preguntaValida } from '../../dominio/pareja/configPareja.js';
import { recolectarPares, recolectarPreguntas } from '../../dominio/pareja/parejaLogica.js';
import { JUEGOS } from '../pareja/juegos/index.js';
import VistaPareja from './VistaPareja.jsx';

const chip = (activo) => `rounded-lg px-2.5 py-1.5 text-sm font-bold ring-1 transition ${activo ? 'bg-marca-600 text-white ring-marca-600' : 'text-suave ring-borde hover:bg-marca-50'}`;
const atajo = 'rounded-md px-2 py-1 text-xs font-bold text-marca-700 hover:bg-marca-50';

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
const CAMPOS_PARES = [{ k: 'pares', n: 'pares', l: 'Mis parejas de cartas', a: 'Carta 1 (ej. Perro)', b: 'Carta 2 (ej. Dog)' }];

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

const esParesDe = (id) => AJUSTES_JUEGO[id].tipo === 'pares';
const validas = (id, lista) => (Array.isArray(lista) ? lista.filter(esParesDe(id) ? parValido : preguntaValida).length : 0);
const totalPropias = (id, c) => Object.values(c[esParesDe(id) ? 'pares' : 'preguntas']).reduce((t, l) => t + validas(id, l), 0);

/** Configuración de un juego a página completa (dos columnas en pantallas anchas). */
function ConfigJuego({ id, data, setData, onCerrar }) {
  const m = JUEGOS[id];
  const a = AJUSTES_JUEGO[id];
  const c = configJuego(data, id);
  const crudo = data.pareja?.juegos?.[id] || {};
  const cambiar = (cambios) => setData(conConfigJuego(data, id, cambios));
  const esPares = esParesDe(id);
  const campo = esPares ? 'pares' : 'preguntas';
  const comunes = Array.isArray(c[campo][TODOS_LOS_GRADOS]) ? c[campo][TODOS_LOS_GRADOS] : [];
  const propiasDe = (gid) => validas(id, comunes) + validas(id, c[campo][gid]);
  const total = totalPropias(id, c);
  // Preguntas que se guardaron antes para un grado concreto (siguen usándose en ese grado).
  const deGrados = total - validas(id, comunes);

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

  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onCerrar]);

  return (
    <div className="space-y-5" data-config-juego>
      <div className="flex flex-wrap items-start gap-3 border-b border-borde pb-4">
        <div className="mr-auto min-w-0">
          <button type="button" className="text-xs font-bold text-marca-700 hover:underline" onClick={onCerrar}>
            ← Todos los juegos
          </button>
          <h2 className="mt-1 font-display text-lg font-black">{c.nombre || m.nombre}</h2>
          <p className="text-sm text-suave">{c.descripcion || m.descripcion}</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button type="button" className={`${btn} text-suave hover:bg-marca-50`} onClick={restaurar}>
            Volver a como venía
          </button>
          <button type="button" className={`${btn} ml-auto bg-marca-600 text-white`} onClick={onCerrar}>
            Listo
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-5">
      <InterruptorVisible visible={c.visible} texto="Juego activo" onClick={() => cambiar({ visible: !c.visible })} />

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-1">
          <h3 className="mr-auto text-sm font-black">Grados que lo ven</h3>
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
                {g.corto || g.nombre}
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-black">{esPares ? 'Asignaturas de las cartas' : 'Asignaturas de las preguntas'}</h3>
        <p className="text-xs text-suave">Salen de las lecciones del grado de cada estudiante. Sin elegir ninguna, se usan todas.</p>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={chip(!c.materias.length)} aria-pressed={!c.materias.length} onClick={() => cambiar({ materias: [] })}>
            Todas
          </button>
          {materiasUtiles.map((mt) => (
            <button key={mt.id} type="button" className={chip(c.materias.includes(mt.id))} aria-pressed={c.materias.includes(mt.id)} onClick={() => alternarMateria(mt.id)}>
              {mt.nombre}
            </button>
          ))}
        </div>
        {pocas.length > 0 && <p className="text-xs text-amber-700">Hay pocas {esPares ? 'cartas' : 'preguntas'} en {pocas.map((g) => g.corto || g.nombre).join(', ')}; se completan con las de grados cercanos.</p>}
      </section>
      <details className="rounded-xl border border-borde">
        <summary className="cursor-pointer p-3 text-sm font-bold text-suave">Más ajustes</summary>
        <div className="space-y-3 px-3 pb-3">
          <div className="grid grid-cols-[1fr_120px] gap-3">
            <Campo label="Nombre que ven los estudiantes">
              <input className={inp} value={crudo.nombre || ''} placeholder={m.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
            </Campo>
            <Campo label="Emoji">
              <EmojiInput className={inp} value={crudo.emoji || ''} placeholder={m.emoji} onChange={(v) => cambiar({ emoji: v })} />
            </Campo>
          </div>
          <Campo label="Descripción corta">
            <input className={inp} value={crudo.descripcion || ''} placeholder={m.descripcion} onChange={(e) => cambiar({ descripcion: e.target.value })} />
          </Campo>
          <Campo label={`${esPares ? 'Parejas en el tablero' : 'Cantidad de preguntas'} (entre ${a.min} y ${a.max})`}>
            <input
              className={`${inp} max-w-32`}
              type="number"
              min={a.min}
              max={a.max}
              value={crudo.cantidad ?? a.cantidad}
              onChange={(e) => cambiar({ cantidad: e.target.value === '' ? '' : Number(e.target.value) })}
              onBlur={() => cambiar({ cantidad: c.cantidad })}
            />
          </Campo>
        </div>
      </details>
      </div>

      <section className="min-w-0 space-y-2 lg:border-l lg:border-borde lg:pl-6">
        <h3 className="text-sm font-black">{esPares ? 'Tus parejas de cartas' : 'Tus preguntas'} (opcional)</h3>
        <p className="text-xs text-suave">Aparecen primero en las partidas de los grados que ven este juego.</p>
        {deGrados > 0 && <p className="text-xs text-suave">Además, hay {deGrados} guardadas antes para grados específicos; se siguen usando en esos grados.</p>}
        <Campos campos={esPares ? CAMPOS_PARES : CAMPOS_PREGUNTAS} obj={{ [campo]: comunes }} onChange={(o) => setData(conPropiasDeGrado(data, id, TODOS_LOS_GRADOS, o[campo]))} />
        {total > 0 && (
          <label className="flex items-start gap-2 text-sm font-bold">
            <input type="checkbox" className="mt-0.5 size-4" checked={c.soloPropias} onChange={(e) => cambiar({ soloPropias: e.target.checked })} />
            <span>
              Usar solo mis {esPares ? 'parejas' : 'preguntas'}
              <span className="block text-xs font-normal text-suave">En los grados donde escribiste las tuyas, no se agregan las de las lecciones.</span>
            </span>
          </label>
        )}
      </section>

      </div>
    </div>
  );
}

export default function PanelPareja({ data, setData, abrir }) {
  const activa = parejaActiva(data);
  const [editar, setEditar] = useState('');
  const [ver, setVer] = useState('');
  const cerrar = useCallback(() => setEditar(''), []);
  if (editar) return <ConfigJuego key={editar} id={editar} data={data} setData={setData} onCerrar={cerrar} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-borde bg-superficie px-4 py-3 shadow-tarjeta">
        <Interruptor activo={activa} etiqueta={activa ? 'Apagar todos los juegos en pareja' : 'Activar los juegos en pareja'} onClick={() => setData(conParejaActiva(data, !activa))} />
        <p className="mr-auto text-sm">
          <span className="font-bold">{activa ? 'Juegos en pareja activos' : 'Juegos en pareja apagados'}</span>
          <span className="block text-xs text-suave">{activa ? 'Dos estudiantes juegan juntos, cada uno en su dispositivo.' : 'Ningún estudiante los ve.'}</span>
        </p>
        <button type="button" className={`${btn} border border-borde hover:bg-marca-50`} onClick={() => abrir('/pareja')}>
          Probar como estudiante
        </button>
      </div>

      <div className={`overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta ${activa ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!activa}>
        <div className="hidden grid-cols-[1fr_240px_120px_150px] gap-3 border-b border-borde px-4 py-2.5 text-xs font-bold text-suave md:grid">
          <span>Juego</span>
          <span>Lo ven</span>
          <span className="text-right">Tus preguntas</span>
          <span className="text-right">Activo</span>
        </div>
        <ul className="divide-y divide-borde">
          {ORDEN_JUEGOS.map((id) => {
            const m = JUEGOS[id];
            const c = configJuego(data, id);
            const nombre = c.nombre || m.nombre;
            const propias = totalPropias(id, c);
            return (
              <li key={id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-4 py-3 text-sm transition hover:bg-marca-50/60 md:grid-cols-[1fr_240px_120px_150px]">
                <button type="button" onClick={() => setEditar(id)} className={`group flex min-w-0 items-center gap-3 text-left ${c.visible ? '' : 'opacity-60'}`}>
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br text-xl ${m.gradiente}`} aria-hidden="true">
                    {m.emoji}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-bold">{nombre}</span>
                    <span className="block truncate text-xs text-suave">
                      <span className="md:hidden">{c.visible ? textoGrados(data.grados, c.gradosOcultos) : 'Apagado'}</span>
                      <span className="inline-flex items-center gap-0.5 font-bold text-marca-700 max-md:hidden">
                        {AJUSTES_JUEGO[id].desde && <span className="mr-1 font-semibold text-suave">Para jóvenes ·</span>}
                        Configurar <ChevronRight className="size-3 transition group-hover:translate-x-0.5" aria-hidden="true" />
                      </span>
                    </span>
                  </span>
                </button>
                <span className="truncate text-suave max-md:hidden">{c.visible ? textoGrados(data.grados, c.gradosOcultos) : '—'}</span>
                <span className="text-right text-suave tabular-nums max-md:hidden">{propias || '—'}</span>
                <span className="flex items-center justify-end gap-2">
                  <button type="button" onClick={() => setVer(id)} className="flex items-center gap-1 rounded-lg border border-borde px-2.5 py-1.5 text-xs font-bold text-tinta/80 transition hover:bg-marca-50" title={`Prueba «${nombre}» tal como lo juegan los estudiantes`}>
                    <Play className="size-3.5 fill-current" aria-hidden="true" /> Ver
                  </button>
                  <Interruptor activo={c.visible} etiqueta={`${nombre}: ${c.visible ? 'activo, toca para apagar' : 'apagado, toca para activar'}`} onClick={() => setData(conConfigJuego(data, id, { visible: !c.visible }))} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      {ver && <VistaPareja id={ver} data={data} onCerrar={() => setVer('')} />}
    </div>
  );
}
