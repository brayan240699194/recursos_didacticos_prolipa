import { useEffect, useRef, useState } from 'react';
import {
  Accessibility, BookCheck, Check, Database, Download, Flame, FolderOpen, Info, Lock, LogOut, Mic, Moon, Pencil, Play, Target, Trash2, Trophy, Turtle, Type, Volume2, Zap,
} from 'lucide-react';
import { META_DIARIA_XP, hoy, rachaVigente } from '../../dominio/progreso/gamificacion.js';
import { guardarVoz, useSpeechSynthesis, vocesDisponibles, vozGuardada } from '../../ui/hooks/useSpeechSynthesis.js';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { useTema } from '../../app/tema.js';
import Boton from '../../ui/componentes/Boton.jsx';
import { Avatar, COLORES_AVATAR, Donut, Modal } from '../../ui/componentes/Comunes.jsx';
import { IconoMateria } from '../../ui/componentes/Iconos.jsx';
import { mostrarToast } from '../../ui/componentes/Toast.jsx';
import { AVATARES, desbloqueado, textoRequisito } from '../../dominio/perfil/avatares.js';
import CuentaNube from './CuentaNube.jsx';

// Perfil en cuadrícula tipo Bento: 4 tarjetas (perfil · progreso · accesibilidad · datos)
// que caben en una pantalla de escritorio sin scroll extenso.

const LANG = 'es-EC';
const selectCls = 'w-full rounded-xl border border-borde bg-superficie px-3 py-2.5 font-bold text-tinta focus:border-marca-500 focus:outline-none';

function TituloCard({ icono: Icono, children, id }) {
  return (
    <h2 id={id} className="mb-3 flex items-center gap-2 text-lg font-black">
      <span className="flex size-8 items-center justify-center rounded-xl bg-marca-50 text-marca-700" aria-hidden="true">
        <Icono className="size-4.5" />
      </span>
      {children}
    </h2>
  );
}

function Interruptor({ icono: Icono, etiqueta, descripcion, valor, onCambio, extra }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-marca-700" aria-hidden="true">
          <Icono className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-tight font-extrabold">{etiqueta}</span>
          {descripcion && <span className="block truncate text-xs font-semibold text-suave">{descripcion}</span>}
        </span>
        <input type="checkbox" role="switch" checked={valor} onChange={(e) => onCambio(e.target.checked)} className="peer sr-only" />
        <span className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-marca-600 peer-focus-visible:ring-4 peer-focus-visible:ring-marca-200 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
      </label>
      {extra}
    </div>
  );
}

/** Selector de avatares: libres arriba, bloqueados abajo con su progreso hacia el desbloqueo. */
function SelectorAvatar({ perfil, xp, racha, onElegir }) {
  const [grupo, setGrupo] = useState(perfil.emoji && !perfil.emoji.startsWith('p:') ? 'mascotas' : 'personajes');
  const delGrupo = AVATARES.filter((a) => a.grupo === grupo);
  const libres = delGrupo.filter((a) => desbloqueado(a, xp, racha));
  const bloqueados = delGrupo.filter((a) => !desbloqueado(a, xp, racha));
  const Ficha = ({ a, libre }) => {
    const activo = (a ? a.emoji : '') === (perfil.emoji || '');
    const avance = !a?.req ? 1 : a.req.xp ? xp / a.req.xp : racha / a.req.racha;
    return (
      <button
        type="button"
        disabled={!libre}
        onClick={() => onElegir(a ? a.emoji : '')}
        aria-pressed={activo}
        aria-label={a ? (libre ? a.nombre : `${a.nombre}: se desbloquea con ${textoRequisito(a)}`) : 'Mis iniciales'}
        title={a ? (libre ? a.nombre : `Se desbloquea con ${textoRequisito(a)}`) : 'Mis iniciales'}
        className={`group relative flex flex-col items-center gap-1.5 rounded-2xl border-2 p-2.5 transition ${
          activo ? 'border-marca-500 bg-marca-50 shadow-[0_0_0_4px] shadow-marca-200' : 'border-borde'
        } ${libre ? 'hover:-translate-y-0.5 hover:border-marca-300' : 'cursor-not-allowed bg-slate-50'}`}
      >
        <span className={`transition group-hover:scale-105 ${libre ? '' : 'opacity-40 grayscale'}`}>
          <Avatar nombre={perfil.nombre} color={perfil.avatar} emoji={a?.emoji} tamano="size-16 text-2xl" />
        </span>
        <span className="w-full truncate text-center text-[11px] leading-tight font-extrabold text-suave">{a ? a.nombre : 'Iniciales'}</span>
        {!libre && (
          <span className="w-full">
            <span className="flex items-center justify-center gap-1 text-[10px] font-extrabold text-suave">
              <Lock className="size-3" aria-hidden="true" /> {textoRequisito(a)}
            </span>
            <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
              <span className="block h-full rounded-full bg-amber-400" style={{ width: `${Math.min(100, avance * 100)}%` }} />
            </span>
          </span>
        )}
        {activo && (
          <span className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full bg-marca-600 text-white shadow ring-2 ring-superficie" aria-hidden="true">
            <Check className="size-3.5" strokeWidth={3} />
          </span>
        )}
      </button>
    );
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1" role="tablist" aria-label="Tipo de avatar">
        {[['personajes', '🧒 Personajes'], ['mascotas', '🐾 Mascotas']].map(([id, txt]) => (
          <button key={id} type="button" role="tab" aria-selected={grupo === id} onClick={() => setGrupo(id)} className={`rounded-xl py-2 text-sm font-extrabold transition ${grupo === id ? 'bg-white text-tinta shadow-tarjeta' : 'text-suave hover:text-tinta'}`}>
            {txt}
          </button>
        ))}
      </div>
      <div>
        <p className="etiqueta mb-2">Disponibles</p>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
          {grupo === 'mascotas' && <Ficha a={null} libre />}
          {libres.map((a) => (
            <Ficha key={a.emoji} a={a} libre />
          ))}
        </div>
      </div>
      {bloqueados.length > 0 && (
        <div>
          <p className="etiqueta mb-2">Por desbloquear · gana XP y días de racha</p>
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {bloqueados.map((a) => (
              <Ficha key={a.emoji} a={a} libre={false} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Profile() {
  const { perfil, progreso, actualizarPerfil, actualizarAjustes, seleccionarPerfil, eliminarPerfil, exportar, importar } = useProgress();
  const { grados, getGrado, materiasDeGrado, leccionesDeMateria } = useCurriculum();
  const { oscuro, alternar } = useTema();
  const { hablar, hablando, cancelar } = useSpeechSynthesis();
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(perfil.nombre);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [elegirAvatar, setElegirAvatar] = useState(false);
  const [gradoNuevo, setGradoNuevo] = useState(null);
  const [voces, setVoces] = useState([]);
  const [vozSel, setVozSel] = useState(() => vozGuardada(LANG));
  const [errorRespaldo, setErrorRespaldo] = useState('');
  const archivoRef = useRef(null);

  const racha = Math.max(rachaVigente(progreso.racha), progreso.racha?.mejor || 0);
  const gradoActual = getGrado(perfil.grado);
  const xpHoy = progreso.xpHoy?.dia === hoy() ? progreso.xpHoy.xp : 0;
  const materias = materiasDeGrado(gradoActual.id).map((m) => {
    const lista = leccionesDeMateria(gradoActual.id, m.id);
    const hechas = lista.filter(({ leccion }) => progreso.lecciones[leccion.id]).length;
    return { m, hechas, total: lista.length };
  });
  const totalHechas = materias.reduce((t, x) => t + x.hechas, 0);
  const totalLecciones = materias.reduce((t, x) => t + x.total, 0);

  useEffect(() => {
    const cargar = () => setVoces(vocesDisponibles(LANG));
    cargar();
    window.speechSynthesis?.addEventListener?.('voiceschanged', cargar);
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', cargar);
  }, []);

  const cambiarAjuste = (cambios) => {
    actualizarAjustes(cambios);
    mostrarToast();
  };
  const cambiarPerfil = (cambios) => {
    actualizarPerfil(cambios);
    mostrarToast();
  };

  const probarVoz = (lento) => {
    if (hablando) cancelar();
    hablar(lento ? 'Hola, así suena la voz lenta. Escucha con calma.' : 'Hola, soy tu tutor. Así sueno cuando te leo.', { lang: LANG, lento });
  };

  const descargarRespaldo = async () => {
    const datos = await exportar();
    const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `aula-aventura-${perfil.nombre.replace(/\W+/g, '_')}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarToast('Respaldo descargado');
  };

  const restaurarRespaldo = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return setErrorRespaldo('El archivo es demasiado grande para ser un respaldo.');
    try {
      await importar(JSON.parse(await f.text()));
      setErrorRespaldo('');
      mostrarToast('Respaldo restaurado como perfil nuevo');
    } catch {
      setErrorRespaldo('Ese archivo no es un respaldo válido de Recursos Didácticos Prolipa.');
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-black">Perfil</h1>

      <div className="grid gap-4 md:grid-cols-2">
        {/* ---------- Card 1 · Perfil ---------- */}
        <section className="tarjeta flex flex-col" aria-labelledby="t-perfil">
          <h2 id="t-perfil" className="sr-only">
            Mi perfil
          </h2>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => setElegirAvatar(true)} className="group relative shrink-0 rounded-full" aria-label="Cambiar mi avatar">
              <span className="block rounded-full ring-4 ring-marca-100 transition group-hover:ring-marca-200">
                <Avatar nombre={perfil.nombre} color={perfil.avatar} emoji={perfil.emoji} tamano="size-24 text-3xl" />
              </span>
              <span className="absolute -right-1 -bottom-1 flex size-8 items-center justify-center rounded-full bg-marca-600 text-white shadow-lg ring-4 ring-superficie transition group-hover:scale-110">
                <Pencil className="size-3.5" aria-hidden="true" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              {editando ? (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (nombre.trim()) cambiarPerfil({ nombre: nombre.trim() });
                    setEditando(false);
                  }}
                >
                  <input
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value.slice(0, 20))}
                    className="min-w-0 flex-1 rounded-xl border border-borde bg-superficie px-3 py-2 text-lg font-bold text-tinta focus:border-marca-500 focus:outline-none"
                    aria-label="Nombre"
                    autoFocus
                  />
                  <Boton type="submit" tamano="sm">
                    Guardar
                  </Boton>
                </form>
              ) : (
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-2xl font-black">{perfil.nombre}</p>
                  <button type="button" onClick={() => setEditando(true)} className="rounded-lg p-1.5 text-suave hover:bg-slate-100" aria-label="Editar nombre">
                    <Pencil className="size-4" />
                  </button>
                </div>
              )}
              <p className="mt-0.5 text-sm font-bold text-suave">{gradoActual.nombre}</p>
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-700">
                <Zap className="size-4" aria-hidden="true" /> {progreso.xp} XP totales
              </p>
            </div>
          </div>

          {/* Resumen rápido */}
          <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
            {[
              { icono: Flame, valor: rachaVigente(progreso.racha), texto: 'Racha', color: 'text-orange-500' },
              { icono: Trophy, valor: progreso.racha?.mejor || 0, texto: 'Mejor racha', color: 'text-amber-500' },
              { icono: BookCheck, valor: `${totalHechas}/${totalLecciones}`, texto: 'Lecciones', color: 'text-emerald-600' },
            ].map(({ icono: Icono, valor, texto, color }) => (
              <div key={texto} className="rounded-2xl bg-fondo px-2 py-2.5">
                <dt className="text-[11px] font-extrabold text-suave">{texto}</dt>
                <dd className="mt-0.5 flex items-center justify-center gap-1 text-lg font-black tabular-nums">
                  <Icono className={`size-4 ${color}`} aria-hidden="true" /> {valor}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-auto space-y-4 pt-5">
            <label className="block">
              <span className="etiqueta mb-1.5 block">Grado</span>
              <select value={perfil.grado} onChange={(e) => e.target.value !== perfil.grado && setGradoNuevo(e.target.value)} className={selectCls}>
                {grados.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nombre}
                  </option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend className="etiqueta mb-1.5">Color del avatar</legend>
              <div className="flex flex-wrap gap-2">
                {COLORES_AVATAR.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => cambiarPerfil({ avatar: c })}
                    aria-pressed={perfil.avatar === c}
                    aria-label={`Color ${c}`}
                    className={`flex size-7 items-center justify-center rounded-full text-white transition ${perfil.avatar === c ? 'ring-2 ring-offset-2 ring-offset-superficie' : 'hover:scale-110'}`}
                    style={{ background: c, '--tw-ring-color': c }}
                  >
                    {perfil.avatar === c && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </section>

        {/* ---------- Card 2 · Progreso (donuts) ---------- */}
        <section className="tarjeta" aria-labelledby="t-progreso">
          <TituloCard icono={Target} id="t-progreso">
            Mi progreso
          </TituloCard>
          <div className="flex items-center gap-4 rounded-2xl bg-fondo p-3">
            <Donut valor={xpHoy / META_DIARIA_XP} color="#10b981" tamano={84} grosor={10} etiqueta="Meta diaria de XP">
              <span>
                <span className="block text-base font-black tabular-nums">{Math.min(xpHoy, META_DIARIA_XP)}</span>
                <span className="block text-[10px] font-extrabold text-suave">/{META_DIARIA_XP} XP</span>
              </span>
            </Donut>
            <div className="min-w-0 flex-1">
              <p className="font-black">Meta diaria</p>
              <p className="text-sm font-semibold text-suave">
                {xpHoy >= META_DIARIA_XP ? '¡Cumplida! 🎉' : `Faltan ${META_DIARIA_XP - xpHoy} XP para hoy`}
              </p>
              <p className="mt-1 text-xs font-bold text-suave">
                {totalHechas} de {totalLecciones} lecciones del grado
              </p>
            </div>
          </div>
          {materias.length ? (
            <ul className="mt-3 grid max-h-52 grid-cols-3 gap-x-2 gap-y-3 overflow-y-auto pt-1 sm:grid-cols-4" aria-label="Avance por asignatura">
              {materias.map(({ m, hechas, total }) => (
                <li key={m.id} className="flex flex-col items-center gap-1 text-center">
                  <Donut valor={total ? hechas / total : 0} color={m.color} tamano={58} grosor={7} etiqueta={`${m.nombre}: ${hechas} de ${total}`}>
                    <span style={{ color: m.color }}>
                      <IconoMateria materia={m} className="size-5" />
                    </span>
                  </Donut>
                  <span className="line-clamp-2 text-[11px] leading-tight font-extrabold">{m.nombre}</span>
                  <span className="text-[10px] font-bold text-suave tabular-nums">
                    {hechas}/{total}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm font-semibold text-suave">Aún no hay asignaturas en este grado.</p>
          )}
        </section>

        {/* ---------- Card 3 · Accesibilidad ---------- */}
        <section className="tarjeta" aria-labelledby="t-ajustes">
          <TituloCard icono={Accessibility} id="t-ajustes">
            Accesibilidad
          </TituloCard>
          <div className="divide-y divide-borde">
            <Interruptor icono={Volume2} etiqueta="Sonido" descripcion="Efectos al acertar, fallar y ganar" valor={progreso.ajustes.sonido} onCambio={(v) => cambiarAjuste({ sonido: v })} />
            <Interruptor
              icono={Turtle}
              etiqueta="Voz lenta"
              descripcion="Lecturas en voz alta más despacio"
              valor={progreso.ajustes.vozLenta}
              onCambio={(v) => cambiarAjuste({ vozLenta: v })}
              extra={
                <button type="button" onClick={() => probarVoz(true)} className="rounded-xl p-2 text-marca-700 hover:bg-marca-50" aria-label="Probar voz lenta" title="Probar voz lenta">
                  <Play className="size-4 fill-current" aria-hidden="true" />
                </button>
              }
            />
            <Interruptor icono={Type} etiqueta="Tamaño de letra grande" descripcion="Aumenta el texto de toda la app" valor={progreso.ajustes.letraGrande} onCambio={(v) => cambiarAjuste({ letraGrande: v })} />
            <Interruptor icono={Moon} etiqueta="Modo nocturno" descripcion="Colores oscuros, descansa la vista" valor={oscuro} onCambio={alternar} />
            {voces.length > 1 && (
              <div className="flex items-center gap-3 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-marca-700" aria-hidden="true">
                  <Mic className="size-5" />
                </span>
                <label className="min-w-0 flex-1">
                  <span className="block leading-tight font-extrabold">Voz del tutor</span>
                  <select
                    value={vozSel}
                    onChange={(e) => {
                      setVozSel(e.target.value);
                      guardarVoz(LANG, e.target.value);
                      mostrarToast();
                      setTimeout(() => probarVoz(false), 50);
                    }}
                    className={`${selectCls} mt-1 py-1.5 text-sm`}
                  >
                    <option value="">Automática (la más natural)</option>
                    {voces.map((v) => (
                      <option key={v.voiceURI} value={v.name}>
                        {v.name.replace(/^Microsoft |^Google /, '').slice(0, 40)}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={() => probarVoz(false)} className="rounded-xl p-2 text-marca-700 hover:bg-marca-50" aria-label="Probar la voz elegida" title="Probar voz">
                  <Play className="size-4 fill-current" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ---------- Card 4 · Datos y respaldo ---------- */}
        <section className="tarjeta flex flex-col" aria-labelledby="t-datos">
          <TituloCard icono={Database} id="t-datos">
            Datos y respaldo
          </TituloCard>
          <div className="flex gap-2.5 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sky-900" role="note">
            <Info className="mt-0.5 size-5 shrink-0 text-sky-600" aria-hidden="true" />
            <p className="text-sm font-semibold">
              {perfil.cuenta ? (
                <>
                  <span className="font-black">Tu progreso se guarda en este equipo y en la nube con tu cuenta Prolipa.</span> En otro equipo, entra con tu cuenta y lo verás.
                </>
              ) : (
                <>
                  <span className="font-black">Tu progreso se guarda solo en este equipo.</span> Descarga un respaldo de vez en cuando por si cambias de computadora o se borran los datos del navegador.
                </>
              )}
            </p>
          </div>
          {perfil.cuenta && (
            <div className="mt-3">
              <CuentaNube />
            </div>
          )}
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            <Boton variante="primario" onClick={descargarRespaldo}>
              <Download className="size-4" aria-hidden="true" /> Exportar respaldo
            </Boton>
            <Boton variante="secundario" onClick={() => archivoRef.current?.click()}>
              <FolderOpen className="size-4" aria-hidden="true" /> Importar respaldo
            </Boton>
            <input ref={archivoRef} type="file" accept="application/json,.json" className="hidden" onChange={restaurarRespaldo} />
          </div>
          <p className="mt-2 text-xs font-semibold text-suave">Al importar, el respaldo se agrega como un perfil nuevo: no reemplaza este.</p>
          {errorRespaldo && (
            <p role="alert" className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
              {errorRespaldo}
            </p>
          )}
          <div className="mt-auto flex flex-wrap gap-2 border-t border-borde pt-4">
            <Boton variante="secundario" tamano="sm" onClick={() => seleccionarPerfil(null)}>
              <LogOut className="size-4" aria-hidden="true" /> Cambiar de estudiante
            </Boton>
            <Boton variante="fantasma" tamano="sm" className="ml-auto text-rose-600 hover:bg-rose-50" onClick={() => setConfirmarBorrar(true)}>
              <Trash2 className="size-4" aria-hidden="true" /> Borrar perfil
            </Boton>
          </div>
        </section>
      </div>

      <Modal abierto={elegirAvatar} onCerrar={() => setElegirAvatar(false)} titulo="Elige tu avatar" ancho="max-w-xl">
        <SelectorAvatar
          perfil={perfil}
          xp={progreso.xp}
          racha={racha}
          onElegir={(emoji) => {
            cambiarPerfil({ emoji });
            setElegirAvatar(false);
          }}
        />
      </Modal>

      <Modal abierto={gradoNuevo !== null} onCerrar={() => setGradoNuevo(null)} titulo="¿Seguro que quieres cambiar de grado?">
        <p className="font-semibold text-suave">
          Pasarás de <strong className="text-tinta">{gradoActual?.nombre}</strong> a <strong className="text-tinta">{grados.find((g) => g.id === gradoNuevo)?.nombre}</strong>. Verás las lecciones de ese grado. Tu XP y tus insignias se conservan.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Boton variante="secundario" onClick={() => setGradoNuevo(null)}>
            No, quedarme
          </Boton>
          <Boton
            onClick={() => {
              cambiarPerfil({ grado: gradoNuevo });
              setGradoNuevo(null);
            }}
          >
            Sí, cambiar
          </Boton>
        </div>
      </Modal>

      <Modal abierto={confirmarBorrar} onCerrar={() => setConfirmarBorrar(false)} titulo="¿Borrar este perfil?">
        <p className="font-semibold text-suave">Se borrará todo el progreso de {perfil.nombre} en este equipo. Esta acción no se puede deshacer.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Boton variante="secundario" onClick={() => setConfirmarBorrar(false)}>
            Cancelar
          </Boton>
          <Boton variante="peligro" onClick={() => eliminarPerfil(perfil.id)}>
            Borrar
          </Boton>
        </div>
      </Modal>
    </div>
  );
}
