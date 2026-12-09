// Pantalla de inicio: elegir o crear estudiante (computadoras compartidas del laboratorio).
// Mismo estilo que el acceso del docente (Login.jsx): panel de marca sobrio y formulario limpio.
import { useRef, useState } from 'react';
import { ArrowRight, BookOpenCheck, Dices, FolderOpen, Plus, ShieldCheck, WifiOff } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { Avatar, COLORES_AVATAR } from '../../ui/componentes/Comunes.jsx';
import { Logo } from '../../ui/componentes/Iconos.jsx';
import { etiquetaGrado } from '../home/Home.jsx';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import { PERSONAJES } from '../../dominio/perfil/avatares.js';

const PERSONAJES_LIBRES = PERSONAJES.filter((a) => !a.req);

const VENTAJAS = [
  { Icono: BookOpenCheck, texto: 'Lecciones y juegos de 1.º de Básica a 3.º de Bachillerato.' },
  { Icono: WifiOff, texto: 'Funciona también sin internet.' },
  { Icono: ShieldCheck, texto: 'Tu progreso se guarda solo en este equipo.' },
];

// Generador de apodos: sustantivo + adjetivo invariable (sirve para cualquier género).
const APODO_A = ['Cometa', 'Robot', 'Búho', 'Estrella', 'Panda', 'Dragón', 'Píxel', 'Astro', 'Delfín', 'Rayo', 'Volcán', 'Colibrí', 'Cóndor', 'Galaxia', 'Tortuga', 'Jaguar'];
const APODO_B = ['Veloz', 'Feliz', 'Genial', 'Brillante', 'Valiente', 'Lunar', 'Solar', 'Estelar', 'Gigante', 'Audaz'];
export function apodoAleatorio(azar = Math.random) {
  const a = APODO_A[Math.floor(azar() * APODO_A.length)];
  const b = APODO_B[Math.floor(azar() * APODO_B.length)];
  return `${a} ${b}`.slice(0, 20);
}

const BOTON_PRINCIPAL =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#1b1f3b] to-[#0e3a72] px-4 py-3.5 text-sm font-extrabold text-[#ffffff] shadow-elevada transition hover:brightness-110 disabled:opacity-50 disabled:hover:brightness-100';
const BOTON_SECUNDARIO = 'flex items-center justify-center gap-2 rounded-xl border border-borde bg-superficie px-4 py-3.5 text-sm font-extrabold text-tinta transition hover:bg-slate-50';

/** Panel de marca (solo en pantallas anchas). */
function PanelMarca() {
  return (
    <aside className="relative hidden overflow-hidden bg-linear-to-br from-[#1b1f3b] via-[#16264f] to-[#0e3a72] px-10 py-12 text-[#ffffff] lg:flex lg:flex-col lg:items-center lg:justify-center">
      <span className="absolute -top-24 -right-24 size-96 rounded-full bg-[#ffffff]/5" aria-hidden="true" />
      <span className="absolute -bottom-32 -left-20 size-80 rounded-full bg-[#ffffff]/5" aria-hidden="true" />
      <div className="relative max-w-sm text-center">
        <Logo compacto sobreColor />
        <h1 className="mt-6 font-display text-4xl font-black">Prolipa</h1>
        <p className="mt-2 text-sm text-[#ffffff]/70">Recursos didácticos</p>
        <hr className="mx-auto my-8 w-12 border-[#ffffff]/25" />
        <h2 className="text-lg font-extrabold">Aprende jugando</h2>
        <ul className="mt-5 space-y-3 text-left text-sm text-[#ffffff]/80">
          {VENTAJAS.map(({ Icono, texto }) => (
            <li key={texto} className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#ffffff]/10" aria-hidden="true">
                <Icono className="size-4" />
              </span>
              <span className="pt-1.5">{texto}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

/** Título de un paso del formulario: «1  Tu nombre». */
function Paso({ n, titulo, extra, children }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2.5 flex items-center gap-2 text-sm font-extrabold text-tinta">
        <span className="grid size-6 place-items-center rounded-full bg-[#16264f] text-xs text-[#ffffff] dark:bg-marca-600" aria-hidden="true">{n}</span>
        {titulo}
        {extra && <span className="font-semibold text-suave">{extra}</span>}
      </legend>
      {children}
    </fieldset>
  );
}

export default function ProfileSelect() {
  const { perfiles, seleccionarPerfil, crearPerfil, importar } = useProgress();
  const { grados } = useCurriculum();
  const [creando, setCreando] = useState(perfiles.length === 0);
  const [nombre, setNombre] = useState('');
  const [grado, setGrado] = useState(grados[0]?.id);
  const [color, setColor] = useState(COLORES_AVATAR[0]);
  const [personaje, setPersonaje] = useState('');
  const [error, setError] = useState(null);
  const archivoRef = useRef(null);
  const niveles = [...new Set(grados.map((g) => g.nivel || 'Educación General Básica'))];

  const importarArchivo = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      await importar(JSON.parse(await f.text()));
    } catch {
      setError('Ese archivo no es un respaldo válido de Recursos Didácticos Prolipa.');
    }
  };

  return (
    <div className="grid min-h-dvh bg-fondo lg:grid-cols-[42%_1fr]">
      <PanelMarca />

      <main className="relative flex flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div className="absolute top-4 right-4">
          <BotonTema />
        </div>

        <div className="w-full max-w-md">
          <div className="text-center">
            <span className="lg:hidden">
              <Logo compacto />
            </span>
            <h1 className="mt-4 font-display text-2xl font-black sm:text-3xl">{creando ? 'Crea tu perfil' : '¿Quién va a aprender hoy?'}</h1>
            <p className="mt-1 text-sm text-suave">{creando ? 'Solo te tomará un momento.' : 'Elige tu perfil para continuar.'}</p>
          </div>

          {!creando ? (
            <section className="mt-8" aria-label="Perfiles de este equipo">
              <ul className="divide-y divide-borde overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta">
                {perfiles.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => seleccionarPerfil(p.id)} className="group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50">
                      <Avatar nombre={p.nombre} color={p.avatar} emoji={p.emoji} tamano="size-11 text-base" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-extrabold">{p.nombre}</span>
                        <span className="block text-sm text-suave">{grados.find((g) => g.id === p.grado)?.nombre}</span>
                      </span>
                      <ArrowRight className="size-4 text-suave transition group-hover:translate-x-0.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className={`${BOTON_SECUNDARIO} mt-3 w-full`} onClick={() => setCreando(true)}>
                <Plus className="size-4" aria-hidden="true" /> Nuevo estudiante
              </button>
            </section>
          ) : (
            <form
              className="mt-8 space-y-6"
              onSubmit={(e) => {
                e.preventDefault();
                if (nombre.trim()) crearPerfil({ nombre, grado, avatar: color, emoji: personaje });
              }}
            >
              <Paso n={1} titulo="Tu nombre o apodo">
                <div className="flex items-center gap-3">
                  <Avatar nombre={nombre} color={color} emoji={personaje} tamano="size-12 text-base" />
                  <label className="min-w-0 flex-1">
                    <span className="sr-only">Tu nombre o apodo</span>
                    <input
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value.slice(0, 20))}
                      className="w-full rounded-xl border border-borde bg-superficie px-4 py-3 text-base font-semibold transition focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
                      placeholder="Ej.: Sofía"
                      autoComplete="off"
                      required
                      autoFocus
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => setNombre((actual) => { let n; do n = apodoAleatorio(); while (n === actual); return n; })}
                  className="mt-2 ml-15 inline-flex items-center gap-1.5 text-sm font-bold text-marca-600 hover:underline"
                >
                  <Dices className="size-4" aria-hidden="true" /> Sugerir un apodo
                </button>
              </Paso>

              <Paso n={2} titulo="Tu personaje" extra="(opcional)">
                <div className="grid grid-cols-6 gap-2">
                  {PERSONAJES_LIBRES.map((a) => (
                    <button
                      key={a.emoji}
                      type="button"
                      onClick={() => setPersonaje(personaje === a.emoji ? '' : a.emoji)}
                      aria-pressed={personaje === a.emoji}
                      aria-label={a.nombre}
                      title={a.nombre}
                      className={`flex justify-self-center rounded-full transition ${personaje === a.emoji ? 'ring-[3px] ring-offset-2 ring-offset-fondo' : 'opacity-80 hover:opacity-100'}`}
                      style={{ '--tw-ring-color': color }}
                    >
                      <Avatar color={color} emoji={a.emoji} tamano="size-11 sm:size-12" />
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="mr-1 text-xs font-bold text-suave">Color</span>
                  {COLORES_AVATAR.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-pressed={color === c}
                      aria-label={`Color ${c}`}
                      className={`size-7 rounded-full transition ${color === c ? 'ring-[3px] ring-offset-2 ring-offset-fondo' : 'hover:scale-110'}`}
                      style={{ background: c, '--tw-ring-color': c }}
                    />
                  ))}
                </div>
              </Paso>

              <Paso n={3} titulo="Tu grado">
                <div className="space-y-2.5">
                  {niveles.map((nivel) => (
                    <div key={nivel}>
                      {niveles.length > 1 && <p className="mb-1.5 text-xs font-bold text-suave">{nivel}</p>}
                      <div className="flex flex-wrap gap-1.5">
                        {grados
                          .filter((g) => (g.nivel || 'Educación General Básica') === nivel)
                          .map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => setGrado(g.id)}
                              aria-pressed={grado === g.id}
                              aria-label={g.nombre}
                              title={g.nombre}
                              className={`min-w-12 rounded-lg px-3 py-2 text-sm font-extrabold transition ${
                                grado === g.id ? 'bg-[#16264f] text-[#ffffff] shadow-sm dark:bg-marca-600' : 'bg-superficie text-tinta ring-1 ring-borde hover:ring-marca-400'
                              }`}
                            >
                              {etiquetaGrado(g)}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Paso>

              <div className="flex gap-2 pt-1">
                {perfiles.length > 0 && (
                  <button type="button" className={BOTON_SECUNDARIO} onClick={() => setCreando(false)}>
                    Volver
                  </button>
                )}
                <button type="submit" className={BOTON_PRINCIPAL} disabled={!nombre.trim()}>
                  Comenzar <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 text-center">
            <button type="button" onClick={() => archivoRef.current?.click()} className="inline-flex items-center gap-1.5 text-sm font-semibold text-suave hover:text-tinta">
              <FolderOpen className="size-4" aria-hidden="true" /> Cargar respaldo de progreso
            </button>
            <input ref={archivoRef} type="file" accept="application/json,.json" className="hidden" onChange={importarArchivo} />
            {error && <p role="alert" className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{error}</p>}
          </div>
        </div>
      </main>
    </div>
  );
}
