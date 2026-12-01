import { useRef, useState } from 'react';
import { ArrowRight, BookOpenText, Bot, FolderOpen, Hand, Languages, Plus } from 'lucide-react';
import { useCurriculum } from '../../context/CurriculumContext.jsx';
import { useProgress } from '../../context/ProgressContext.jsx';
import Boton from '../../components/ui/Boton.jsx';
import { Avatar, COLORES_AVATAR } from '../../components/ui/Comunes.jsx';
import { Logo } from '../../components/ui/Iconos.jsx';
import { etiquetaGrado } from '../home/Home.jsx';
import BotonTema from '../../components/ui/BotonTema.jsx';

const DESTACADOS = [
  [BookOpenText, 'Lectura y ortografía'],
  [Languages, 'Inglés con voz'],
  [Bot, 'Robótica por bloques'],
  [Hand, 'Lengua de señas'],
];

// Pantalla de inicio: elegir o crear estudiante (computadoras compartidas del laboratorio).
export default function ProfileSelect() {
  const { perfiles, seleccionarPerfil, crearPerfil, importar } = useProgress();
  const { grados } = useCurriculum();
  const [creando, setCreando] = useState(perfiles.length === 0);
  const [nombre, setNombre] = useState('');
  const [grado, setGrado] = useState(grados[0]?.id);
  const [color, setColor] = useState(COLORES_AVATAR[0]);
  const [error, setError] = useState(null);
  const archivoRef = useRef(null);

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
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      {/* Panel de marca */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-linear-to-br from-marca-700 via-marca-600 to-marca-500 p-10 text-white lg:flex">
        <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/5" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 size-96 rounded-full bg-white/5" />
        <div className="relative w-64 [&>span>span:last-child]:text-white/80">
          <Logo />
        </div>
        <div className="relative">
          <h1 className="text-4xl leading-tight font-black">
            Aprende jugando,
            <br />
            incluso sin internet.
          </h1>
          <p className="mt-3 max-w-md text-lg font-semibold text-white/80">Juegos y lecciones interactivas desde 1.º de Básica hasta 3.º de Bachillerato.</p>
          <ul className="mt-8 grid max-w-md grid-cols-2 gap-3">
            {DESTACADOS.map(([Icono, texto]) => (
              <li key={texto} className="flex items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2.5 font-bold">
                <Icono className="size-5 shrink-0" aria-hidden="true" /> {texto}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm font-semibold text-white/70">Un recurso de Editorial Prolipa · Tus datos se guardan solo en este equipo.</p>
      </aside>

      {/* Formulario */}
      <main className="relative flex flex-col items-center justify-center gap-6 p-6 sm:p-10">
        <BotonTema className="absolute top-4 right-4" />
        <div className="w-56 lg:hidden">
          <Logo />
        </div>

        {!creando ? (
          <section className="w-full max-w-lg" aria-labelledby="quien">
            <h2 id="quien" className="text-3xl font-black">
              ¿Quién va a aprender hoy?
            </h2>
            <p className="mt-1 font-semibold text-suave">Elige tu perfil para continuar.</p>
            <ul className="mt-6 space-y-2">
              {perfiles.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => seleccionarPerfil(p.id)}
                    className="group tarjeta flex w-full items-center gap-4 p-4 text-left transition hover:border-marca-300 hover:shadow-elevada sm:p-4"
                  >
                    <Avatar nombre={p.nombre} color={p.avatar} emoji={p.emoji} tamano="size-12 text-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-lg font-black">{p.nombre}</span>
                      <span className="text-sm font-semibold text-suave">{grados.find((g) => g.id === p.grado)?.nombre}</span>
                    </span>
                    <ArrowRight className="size-5 text-suave transition group-hover:translate-x-1" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <Boton variante="secundario" className="mt-3 w-full" onClick={() => setCreando(true)}>
              <Plus className="size-5" aria-hidden="true" /> Nuevo estudiante
            </Boton>
          </section>
        ) : (
          <form
            className="w-full max-w-lg space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              if (nombre.trim()) crearPerfil({ nombre, grado, avatar: color });
            }}
          >
            <div>
              <h2 className="text-3xl font-black">Crea tu perfil</h2>
              <p className="mt-1 font-semibold text-suave">Solo tardas un minuto.</p>
            </div>

            <label className="block">
              <span className="etiqueta mb-2 block">Tu nombre o apodo</span>
              <div className="flex items-center gap-3">
                <Avatar nombre={nombre} color={color} tamano="size-12 text-lg" />
                <input
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value.slice(0, 20))}
                  className="w-full rounded-xl border border-borde bg-white px-4 py-3 text-lg font-bold focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
                  placeholder="Ej.: Sofía"
                  autoComplete="off"
                  required
                  autoFocus
                />
              </div>
            </label>

            <fieldset>
              <legend className="etiqueta mb-2">Elige un color</legend>
              <div className="flex flex-wrap gap-2.5">
                {COLORES_AVATAR.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-pressed={color === c}
                    aria-label={`Color ${c}`}
                    className={`size-10 rounded-full transition ${color === c ? 'ring-4 ring-offset-2' : 'hover:scale-110'}`}
                    style={{ background: c, '--tw-ring-color': c }}
                  />
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="etiqueta mb-2">¿En qué grado estás?</legend>
              {[...new Set(grados.map((g) => g.nivel || 'Educación General Básica'))].map((nivel) => (
                <div key={nivel} className="mb-3">
                  <p className="mb-1.5 text-xs font-bold text-suave">{nivel}</p>
                  <div className="flex flex-wrap gap-2">
                    {grados
                      .filter((g) => (g.nivel || 'Educación General Básica') === nivel)
                      .map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setGrado(g.id)}
                          aria-pressed={grado === g.id}
                          aria-label={g.nombre}
                          className={`min-w-14 rounded-2xl px-3 py-2.5 text-base font-black transition ${grado === g.id ? 'text-white shadow-md' : 'bg-white ring-1 ring-borde hover:ring-marca-300'}`}
                          style={grado === g.id ? { background: g.color || 'var(--color-marca-600)' } : undefined}
                        >
                          {etiquetaGrado(g)}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </fieldset>

            <div className="flex gap-3">
              {perfiles.length > 0 && (
                <Boton variante="secundario" tamano="lg" onClick={() => setCreando(false)}>
                  Volver
                </Boton>
              )}
              <Boton type="submit" tamano="lg" className="flex-1" disabled={!nombre.trim()}>
                Comenzar <ArrowRight className="size-5" aria-hidden="true" />
              </Boton>
            </div>
          </form>
        )}

        <div className="text-center">
          <button type="button" onClick={() => archivoRef.current?.click()} className="inline-flex items-center gap-1.5 text-sm font-bold text-suave hover:text-tinta">
            <FolderOpen className="size-4" aria-hidden="true" /> Cargar respaldo de progreso
          </button>
          <input ref={archivoRef} type="file" accept="application/json,.json" className="hidden" onChange={importarArchivo} />
          {error && <p className="mt-2 text-sm font-bold text-rose-600">{error}</p>}
        </div>
      </main>
    </div>
  );
}
