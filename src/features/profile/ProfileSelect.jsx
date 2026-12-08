import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Calculator, Camera, Dices, FolderOpen, Globe2, Hand, Mic, Plus, ScanFace, Sparkles } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import Boton from '../../ui/componentes/Boton.jsx';
import { Avatar, COLORES_AVATAR } from '../../ui/componentes/Comunes.jsx';
import { Logo } from '../../ui/componentes/Iconos.jsx';
import { etiquetaGrado } from '../home/Home.jsx';
import BotonTema from '../../ui/componentes/BotonTema.jsx';
import { PERSONAJES } from '../../dominio/perfil/avatares.js';

const PERSONAJES_LIBRES = PERSONAJES.filter((a) => !a.req);

// Las 4 áreas troncales + el módulo experimental de IA y gestos.
const AREAS = [
  { id: 'mat', Icono: Calculator, titulo: 'Matemáticas', detalle: 'Minijuegos de conteo táctil y cálculo rápido.' },
  { id: 'len', Icono: Mic, titulo: 'Lengua y Literatura', detalle: 'Lectura guiada y reconocimiento de voz.' },
  { id: 'soc', Icono: Globe2, titulo: 'Estudios Sociales y Ciencias', detalle: 'Exploración interactiva del mundo y la naturaleza.' },
  { id: 'ia', Icono: Hand, titulo: 'Innovación y Gestos', detalle: 'Juega con tus manos y tu cara frente a la cámara, con visión por computador en tiempo real.', especial: true },
];

/** Subnivel educativo y saludo según el grado. */
export function nivelDe(g) {
  const id = String(g?.id || '');
  if (id.startsWith('bgu')) return { nombre: 'Bachillerato', emoji: '🎓', frase: 'Retos para pensar en grande y prepararte para tu futuro.' };
  const n = Number(id.replace(/\D/g, '')) || 1;
  if (n === 1) return { nombre: 'Preparatoria', emoji: '🧸', frase: '¡Vamos a jugar, contar y descubrir letras!' };
  if (n <= 4) return { nombre: 'Básica Elemental', emoji: '🚀', frase: 'Aventuras para leer, sumar y explorar.' };
  if (n <= 7) return { nombre: 'Básica Media', emoji: '🔭', frase: 'Misiones de ciencia, lectura y lógica.' };
  return { nombre: 'Básica Superior', emoji: '🧠', frase: 'Desafíos de razonamiento, idiomas y tecnología.' };
}

// Generador de apodos: sustantivo + adjetivo invariable (sirve para cualquier género).
const APODO_A = ['Cometa', 'Robot', 'Búho', 'Estrella', 'Panda', 'Dragón', 'Píxel', 'Astro', 'Delfín', 'Rayo', 'Volcán', 'Colibrí', 'Cóndor', 'Galaxia', 'Tortuga', 'Jaguar'];
const APODO_B = ['Veloz', 'Feliz', 'Genial', 'Brillante', 'Valiente', 'Lunar', 'Solar', 'Estelar', 'Gigante', 'Audaz'];
export function apodoAleatorio(azar = Math.random) {
  const a = APODO_A[Math.floor(azar() * APODO_A.length)];
  const b = APODO_B[Math.floor(azar() * APODO_B.length)];
  return `${a} ${b}`.slice(0, 20);
}

/** Panel izquierdo: propuesta de valor + áreas en tarjetas flotantes, teñido en vivo con el color y el grado elegidos. */
function PanelBienvenida({ color, gradoObj, nombre, creando }) {
  const [activa, setActiva] = useState(3);
  const [pausa, setPausa] = useState(false);
  useEffect(() => {
    if (pausa) return undefined;
    const t = setInterval(() => setActiva((i) => (i + 1) % AREAS.length), 3600);
    return () => clearInterval(t);
  }, [pausa]);
  const nivel = nivelDe(gradoObj);
  const acento = gradoObj?.color || color;
  const area = AREAS[activa];
  return (
    <aside className="relative hidden flex-col gap-8 overflow-hidden bg-linear-to-br from-[#0a2a66] via-marca-700 to-marca-600 p-10 text-white lg:flex xl:p-12">
      {/* Brillos que toman el color del avatar y del grado (vista previa en vivo) */}
      <div className="pointer-events-none absolute -top-28 -right-24 size-[26rem] rounded-full opacity-60 blur-3xl transition-colors duration-700" style={{ backgroundColor: color }} />
      <div className="pointer-events-none absolute -bottom-36 -left-24 size-[24rem] rounded-full opacity-35 blur-3xl transition-colors duration-700" style={{ backgroundColor: acento }} />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />

      <div className="relative w-56">
        <Logo sobreColor />
      </div>

      <div className="relative">
        <p className="text-xs font-extrabold tracking-[0.18em] text-white/70 uppercase">Plataforma educativa con IA</p>
        <h1 className="mt-2 max-w-md text-[1.75rem] leading-tight font-extrabold xl:text-3xl">Aprende jugando, incluso sin internet.</h1>
        <p className="mt-2 max-w-md font-semibold text-white/75">Juegos y lecciones interactivas de 1.º de Básica a 3.º de Bachillerato.</p>
      </div>

      {/* Tarjetas flotantes de las áreas */}
      <div className="relative" onMouseEnter={() => setPausa(true)} onMouseLeave={() => setPausa(false)} onFocus={() => setPausa(true)} onBlur={() => setPausa(false)}>
        <ul className="grid max-w-lg grid-cols-2 gap-3" aria-label="Áreas de aprendizaje">
          {AREAS.map((a, i) => {
            const on = i === activa;
            return (
              <li key={a.id} className="bienvenida-flota" style={{ animationDelay: `${i * -1.25}s` }}>
                <button
                  type="button"
                  onClick={() => setActiva(i)}
                  aria-pressed={on}
                  className={`relative flex min-h-18 w-full items-center gap-3 overflow-hidden rounded-2xl p-3 text-left backdrop-blur-sm transition duration-300 ${
                    a.especial ? 'bg-linear-to-br from-fuchsia-500/40 via-violet-500/30 to-cyan-400/35 ring-1 ring-white/40' : 'bg-white/10 ring-1 ring-white/15'
                  } ${on ? 'scale-[1.03] shadow-[0_12px_30px_-10px_rgb(0_0_0/0.5)] ring-2 ring-white/80' : 'hover:bg-white/15'}`}
                >
                  {a.especial && <span className="bienvenida-escaneo pointer-events-none absolute inset-x-0 top-0 h-6 bg-linear-to-b from-transparent via-cyan-200/40 to-transparent" aria-hidden="true" />}
                  <span
                    className="relative grid size-11 shrink-0 place-items-center rounded-xl transition-colors duration-700"
                    style={{ backgroundColor: on ? '#ffffff' : 'rgb(255 255 255 / 0.15)', color: on ? acento : '#ffffff' }}
                    aria-hidden="true"
                  >
                    {a.especial ? <Hand className="bienvenida-saluda size-6" /> : <a.Icono className="size-6" />}
                    {a.especial && <Camera className="absolute -right-1.5 -bottom-1.5 size-4 rounded-full bg-cyan-300 p-0.5 text-[#0a2a66]" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm leading-tight font-black">{a.titulo}</span>
                    {a.especial && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-extrabold tracking-wide uppercase">
                        <Sparkles className="size-3" aria-hidden="true" />Nuevo · IA
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex max-w-lg items-start gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15" aria-live="polite">
          {area.especial ? <ScanFace className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> : <area.Icono className="mt-0.5 size-5 shrink-0" aria-hidden="true" />}
          <p key={area.id} className="animate-entrar text-sm font-semibold text-white/90">
            <b className="text-white">{area.titulo}:</b> {area.detalle}
          </p>
        </div>
        <div className="mt-3 flex gap-1.5" aria-hidden="true">
          {AREAS.map((a, i) => <span key={a.id} className={`h-1.5 rounded-full transition-all duration-300 ${i === activa ? 'w-6 bg-[#ffffff]' : 'w-1.5 bg-[#ffffff]/40'}`} />)}
        </div>
      </div>

      {/* Bienvenida personalizada: cambia al elegir grado, color o nombre */}
      <div className="relative mt-auto">
        {creando && gradoObj ? (
          <div key={`${gradoObj.id}-${color}`} className="animate-pop flex max-w-lg items-center gap-4 rounded-2xl bg-white p-4 text-tinta shadow-elevada">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl text-3xl" style={{ backgroundColor: `${acento}22` }} aria-hidden="true">{nivel.emoji}</span>
            <span className="min-w-0">
              <span className="block text-xs font-extrabold tracking-wide uppercase" style={{ color: acento }}>{gradoObj.nombre} · {nivel.nombre}</span>
              <span className="block truncate text-lg font-black">¡Hola{nombre.trim() ? `, ${nombre.trim()}` : ''}! 👋</span>
              <span className="block text-sm font-semibold text-suave">{nivel.frase}</span>
            </span>
          </div>
        ) : (
          <p className="text-sm font-semibold text-white/70">Un recurso de Editorial Prolipa · Tus datos se guardan solo en este equipo.</p>
        )}
      </div>
    </aside>
  );
}

// Pantalla de inicio: elegir o crear estudiante (computadoras compartidas del laboratorio).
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
  const gradoActual = grados.find((g) => g.id === grado);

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
      <PanelBienvenida color={color} gradoObj={gradoActual} nombre={nombre} creando={creando} />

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
              if (nombre.trim()) crearPerfil({ nombre, grado, avatar: color, emoji: personaje });
            }}
          >
            <div>
              <h2 className="text-3xl font-black">Crea tu perfil</h2>
              <p className="mt-1 font-semibold text-suave">Listo en menos de 30 segundos: nombre, color y grado.</p>
              {gradoActual && (
                <p key={`${grado}-${color}`} className="animate-pop mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-extrabold text-white lg:hidden" style={{ background: color }}>
                  <span aria-hidden="true">{nivelDe(gradoActual).emoji}</span> {gradoActual.nombre} · {nivelDe(gradoActual).nombre}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="nombre-perfil" className="etiqueta mb-2 block">Tu nombre o apodo</label>
              <div className="flex items-center gap-3">
                <Avatar key={personaje} nombre={nombre} color={color} emoji={personaje} tamano="size-14 text-lg" className="animate-pop" />
                <input
                  id="nombre-perfil"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value.slice(0, 20))}
                  className="w-full rounded-xl border border-borde bg-white px-4 py-3 text-lg font-bold focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none"
                  placeholder="Ej.: Sofi, Leo, Cometa…"
                  autoComplete="off"
                  required
                  autoFocus
                />
              </div>
              <button
                type="button"
                onClick={() => setNombre((actual) => { let n; do n = apodoAleatorio(); while (n === actual); return n; })}
                className="mt-2 ml-15 inline-flex items-center gap-1.5 rounded-full bg-marca-50 px-3 py-1.5 text-sm font-extrabold text-marca-700 ring-1 ring-marca-200 transition hover:bg-marca-100 active:scale-95"
              >
                <Dices className="size-4" aria-hidden="true" /> Generar apodo divertido
              </button>
            </div>

            <fieldset className="min-w-0">
              <legend className="etiqueta mb-2">Elige tu personaje <span className="font-semibold normal-case">(opcional)</span></legend>
              <div className="grid grid-cols-6 gap-2.5 pt-1">
                {PERSONAJES_LIBRES.map((a) => (
                  <button
                    key={a.emoji}
                    type="button"
                    onClick={() => setPersonaje(personaje === a.emoji ? '' : a.emoji)}
                    aria-pressed={personaje === a.emoji}
                    aria-label={a.nombre}
                    title={a.nombre}
                    className={`flex justify-self-center rounded-full transition ${personaje === a.emoji ? 'scale-105 ring-4 ring-offset-2' : 'opacity-90 hover:scale-105 hover:opacity-100'}`}
                    style={{ '--tw-ring-color': color }}
                  >
                    <Avatar color={color} emoji={a.emoji} tamano="size-12 sm:size-14" />
                  </button>
                ))}
              </div>
            </fieldset>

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
