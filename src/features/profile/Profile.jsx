import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Lock, LogOut, Mic, Pencil, Play, Trash2, TriangleAlert, Turtle, Volume2 } from 'lucide-react';
import { rachaVigente } from '../../services/gamification.js';
import { guardarVoz, useSpeechSynthesis, vocesDisponibles, vozGuardada } from '../../hooks/useSpeechSynthesis.js';
import { useCurriculum } from '../../context/CurriculumContext.jsx';
import { useProgress } from '../../context/ProgressContext.jsx';
import Boton from '../../components/ui/Boton.jsx';
import { Avatar, COLORES_AVATAR, Modal } from '../../components/ui/Comunes.jsx';
import { mostrarToast } from '../../components/ui/Toast.jsx';
import { AVATARES, desbloqueado, textoRequisito } from './avatares.js';

const LANG = 'es-EC';

function Interruptor({ icono, etiqueta, descripcion, valor, onCambio, extra }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3.5">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-marca-50 text-marca-700" aria-hidden="true">
          {icono}
        </span>
        <span className="min-w-0">
          <span className="block font-extrabold">{etiqueta}</span>
          {descripcion && <span className="block text-sm font-semibold text-suave">{descripcion}</span>}
        </span>
        <input type="checkbox" role="switch" checked={valor} onChange={(e) => onCambio(e.target.checked)} className="peer sr-only" />
        <span className="relative ml-auto h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-marca-600 peer-focus-visible:ring-4 peer-focus-visible:ring-marca-200 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
      </label>
      {extra}
    </div>
  );
}

export default function Profile() {
  const { perfil, progreso, actualizarPerfil, actualizarAjustes, seleccionarPerfil, eliminarPerfil, exportar, importar } = useProgress();
  const { grados } = useCurriculum();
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
  const gradoActual = grados.find((g) => g.id === perfil.grado);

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
    try {
      await importar(JSON.parse(await f.text()));
      setErrorRespaldo('');
      mostrarToast('Respaldo restaurado como perfil nuevo');
    } catch {
      setErrorRespaldo('Ese archivo no es un respaldo válido de Recursos Didácticos Prolipa.');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-black">Perfil</h1>

      <section className="tarjeta">
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <button type="button" onClick={() => setElegirAvatar(true)} className="group relative shrink-0 rounded-full" aria-label="Cambiar mi avatar">
            <Avatar nombre={perfil.nombre} color={perfil.avatar} emoji={perfil.emoji} tamano="size-24 text-3xl" />
            <span className="absolute -right-1 -bottom-1 flex size-9 items-center justify-center rounded-full bg-marca-600 text-white shadow-lg ring-4 ring-superficie transition group-hover:scale-110">
              <Pencil className="size-4" aria-hidden="true" />
            </span>
          </button>
          <div className="w-full flex-1 text-center sm:text-left">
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
                <Boton type="submit">Guardar</Boton>
              </form>
            ) : (
              <div className="flex items-center justify-center gap-2 sm:justify-start">
                <p className="text-2xl font-black">{perfil.nombre}</p>
                <button type="button" onClick={() => setEditando(true)} className="rounded-lg p-1.5 text-suave hover:bg-slate-100" aria-label="Editar nombre">
                  <Pencil className="size-4" />
                </button>
              </div>
            )}
            <p className="font-semibold text-suave">{progreso.xp} XP acumulados</p>
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <fieldset>
            <legend className="etiqueta mb-2">Color de mi perfil</legend>
            <div className="flex flex-wrap gap-2">
              {COLORES_AVATAR.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => cambiarPerfil({ avatar: c })}
                  aria-pressed={perfil.avatar === c}
                  aria-label={`Color ${c}`}
                  className={`size-9 rounded-full transition ${perfil.avatar === c ? 'ring-4 ring-offset-2 ring-offset-superficie' : 'hover:scale-110'}`}
                  style={{ background: c, '--tw-ring-color': c }}
                />
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="etiqueta mb-2 block">Grado</span>
            <select
              value={perfil.grado}
              onChange={(e) => e.target.value !== perfil.grado && setGradoNuevo(e.target.value)}
              className="w-full rounded-xl border border-borde bg-superficie px-3 py-2.5 font-bold text-tinta focus:border-marca-500 focus:outline-none"
            >
              {grados.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="tarjeta" aria-labelledby="t-ajustes">
        <h2 id="t-ajustes" className="text-xl font-black">
          Accesibilidad y sonido
        </h2>
        <div className="mt-1 divide-y divide-borde">
          <Interruptor
            icono={<Volume2 className="size-5" />}
            etiqueta="Efectos de sonido"
            descripcion="Sonidos al acertar, equivocarte y ganar"
            valor={progreso.ajustes.sonido}
            onCambio={(v) => cambiarAjuste({ sonido: v })}
          />
          <Interruptor
            icono={<Turtle className="size-5" />}
            etiqueta="Voz lenta"
            descripcion="Las lecturas en voz alta van más despacio"
            valor={progreso.ajustes.vozLenta}
            onCambio={(v) => cambiarAjuste({ vozLenta: v })}
            extra={
              <Boton variante="secundario" tamano="sm" onClick={() => probarVoz(true)} aria-label="Probar voz lenta">
                <Play className="size-4 fill-current" aria-hidden="true" /> Probar voz
              </Boton>
            }
          />
          <Interruptor
            icono={<span className="text-xl leading-none font-black">A</span>}
            etiqueta="Letra grande"
            descripcion="Aumenta el tamaño de todo el texto"
            valor={progreso.ajustes.letraGrande}
            onCambio={(v) => cambiarAjuste({ letraGrande: v })}
          />
          {voces.length > 1 && (
            <div className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center">
              <span className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-marca-50 text-marca-700" aria-hidden="true">
                  <Mic className="size-5" />
                </span>
                <span>
                  <span className="block font-extrabold">Voz del tutor</span>
                  <span className="block text-sm font-semibold text-suave">Elige la voz que más te guste</span>
                </span>
              </span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Voz del tutor"
                  value={vozSel}
                  onChange={(e) => {
                    setVozSel(e.target.value);
                    guardarVoz(LANG, e.target.value);
                    mostrarToast();
                    setTimeout(() => probarVoz(false), 50);
                  }}
                  className="min-w-0 flex-1 rounded-xl border border-borde bg-superficie px-3 py-2.5 font-bold text-tinta focus:border-marca-500 focus:outline-none sm:w-60 sm:flex-none"
                >
                  <option value="">Automática (la más natural)</option>
                  {voces.map((v) => (
                    <option key={v.voiceURI} value={v.name}>
                      {v.name.replace(/^Microsoft |^Google /, '').slice(0, 40)}
                    </option>
                  ))}
                </select>
                <Boton variante="secundario" tamano="sm" onClick={() => probarVoz(false)} aria-label="Probar la voz elegida">
                  <Play className="size-4 fill-current" aria-hidden="true" />
                </Boton>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="tarjeta space-y-4" aria-labelledby="t-datos">
        <h2 id="t-datos" className="text-xl font-black">
          Mis datos
        </h2>
        <div className="flex gap-3 rounded-2xl border-2 border-[#f59e0b] bg-[#fef3c7] p-4 text-[#451a03]" role="note">
          <TriangleAlert className="mt-0.5 size-6 shrink-0 text-[#b45309]" aria-hidden="true" />
          <div className="text-sm font-semibold">
            <p className="text-base font-black">Tu progreso se guarda solo en este equipo</p>
            <p>Si borras los datos del navegador o cambias de computadora, lo perderás. Descarga un respaldo de vez en cuando.</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-borde p-4">
            <p className="font-extrabold">1. Guardar</p>
            <p className="mb-3 text-sm font-semibold text-suave">Descarga un archivo con tu progreso y guárdalo en un lugar seguro.</p>
            <Boton variante="primario" className="w-full" onClick={descargarRespaldo}>
              <Download className="size-4" aria-hidden="true" /> Descargar respaldo
            </Boton>
          </div>
          <div className="rounded-2xl border border-borde p-4">
            <p className="font-extrabold">2. Recuperar</p>
            <p className="mb-3 text-sm font-semibold text-suave">Elige el archivo que descargaste. Se agrega como un perfil nuevo.</p>
            <Boton variante="secundario" className="w-full" onClick={() => archivoRef.current?.click()}>
              <FolderOpen className="size-4" aria-hidden="true" /> Cargar respaldo
            </Boton>
            <input ref={archivoRef} type="file" accept="application/json,.json" className="hidden" onChange={restaurarRespaldo} />
          </div>
        </div>
        {errorRespaldo && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
            {errorRespaldo}
          </p>
        )}
        <div className="flex flex-wrap gap-2 border-t border-borde pt-4">
          <Boton variante="secundario" onClick={() => seleccionarPerfil(null)}>
            <LogOut className="size-4" aria-hidden="true" /> Cambiar de estudiante
          </Boton>
          <Boton variante="fantasma" className="text-rose-600 hover:bg-rose-50" onClick={() => setConfirmarBorrar(true)}>
            <Trash2 className="size-4" aria-hidden="true" /> Borrar perfil
          </Boton>
        </div>
      </section>

      <Modal abierto={elegirAvatar} onCerrar={() => setElegirAvatar(false)} titulo="Elige tu avatar">
        <p className="mb-3 text-sm font-semibold text-suave">Gana XP y días de racha para desbloquear más.</p>
        <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-5">
          <button
            type="button"
            onClick={() => {
              cambiarPerfil({ emoji: '' });
              setElegirAvatar(false);
            }}
            aria-pressed={!perfil.emoji}
            className={`flex aspect-square flex-col items-center justify-center rounded-2xl border-2 text-xs font-extrabold ${!perfil.emoji ? 'border-marca-500 bg-marca-50' : 'border-borde hover:border-marca-300'}`}
          >
            <span className="text-xl font-black">{perfil.nombre.trim()[0]?.toUpperCase() || '?'}</span>
            Inicial
          </button>
          {AVATARES.map((a) => {
            const libre = desbloqueado(a, progreso.xp, racha);
            return (
              <button
                key={a.emoji}
                type="button"
                disabled={!libre}
                onClick={() => {
                  cambiarPerfil({ emoji: a.emoji });
                  setElegirAvatar(false);
                }}
                aria-pressed={perfil.emoji === a.emoji}
                aria-label={libre ? a.nombre : `${a.nombre}: se desbloquea con ${textoRequisito(a)}`}
                title={libre ? a.nombre : `Se desbloquea con ${textoRequisito(a)}`}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-2xl border-2 text-3xl transition ${perfil.emoji === a.emoji ? 'border-marca-500 bg-marca-50' : 'border-borde'} ${libre ? 'hover:border-marca-300' : 'cursor-not-allowed'}`}
              >
                <span className={libre ? '' : 'opacity-30 grayscale'}>{a.emoji}</span>
                {!libre && (
                  <span className="absolute inset-x-0 bottom-1 flex flex-col items-center text-[10px] leading-tight font-extrabold text-suave">
                    <Lock className="size-3" aria-hidden="true" />
                    {textoRequisito(a)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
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
