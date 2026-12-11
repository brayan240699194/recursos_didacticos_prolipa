import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Smile, X } from 'lucide-react';
import { Modal } from '../../ui/componentes/Comunes.jsx';

/* ---------------- Confirmación (reemplaza confirm() del navegador) ---------------- */
/**
 * Modal de confirmación. `pedir` es { titulo, texto, boton, onSi, tono?, soloAceptar? } o null.
 *  - tono: 'peligro' (rojo, por defecto) para borrar · 'normal' (azul) para acciones reversibles.
 *  - soloAceptar: aviso informativo con un único botón (reemplaza alert()).
 */
export function Confirmar({ pedir, onCerrar }) {
  const normal = pedir?.tono === 'normal' || pedir?.soloAceptar;
  return (
    <Modal abierto={Boolean(pedir)} onCerrar={onCerrar} titulo={pedir?.titulo || '¿Seguro?'}>
      <p className="font-semibold text-suave">{pedir?.texto}</p>
      <div className={`mt-5 grid gap-3 ${pedir?.soloAceptar ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {!pedir?.soloAceptar && <button type="button" onClick={onCerrar} className="rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-extrabold">Cancelar</button>}
        <button
          type="button"
          onClick={() => { const f = pedir?.onSi; onCerrar(); f?.(); }}
          className={`rounded-xl px-4 py-2.5 text-sm font-extrabold text-white ${normal ? 'bg-marca-600 hover:bg-marca-700' : 'bg-[#d94336] hover:bg-[#c23a2e]'}`}
          autoFocus={pedir?.soloAceptar}
        >
          {pedir?.boton || (pedir?.soloAceptar ? 'Entendido' : 'Sí, continuar')}
        </button>
      </div>
    </Modal>
  );
}

/* ---------------- Selector de emojis ---------------- */
const EMOJIS = {
  'Escuela': '📘 📗 📕 📙 📚 📖 ✏️ 🖍️ 🖊️ 📝 🎒 🏫 🎓 🧮 📐 📏 🔤 🔢 ➕ ➖ ✖️ ➗ 🅰️ 🔠',
  'Ciencia': '🔬 🧪 ⚗️ 🧬 🔭 🌍 🌎 🌋 💧 🌧️ ☀️ 🌙 ⭐ ⚡ 🔥 🌱 🌳 🌻 🧲 💡 🔋 🧠 🫀 🦴',
  'Animales': '🐶 🐱 🐭 🐰 🦊 🐻 🐼 🐸 🐵 🦁 🐯 🐮 🐷 🐔 🐧 🦆 🦉 🦋 🐝 🐞 🐢 🐠 🐬 🦒',
  'Comida': '🍎 🍌 🍇 🍓 🍊 🍉 🥕 🌽 🥦 🍞 🧀 🥛 🍕 🍔 🍪 🍰 🥑 🍍 🥭 🍅',
  'Juegos': '🎮 🎯 🧩 🎲 🏆 🥇 🎈 🎉 🎁 🎨 🎵 🎶 🎸 ⚽ 🏀 🚀 🤖 👾 🪁 🎪',
  'Gente': '😀 😃 😄 😁 😊 🙂 😎 🤩 🤔 😮 👍 👏 🙌 👋 ✋ 👆 🤝 💪 🧒 👧 👦 👩‍🏫 👨‍🏫 ❤️',
  'Objetos': '🏠 🚗 🚌 ✈️ ⛵ 🚲 ⏰ 📷 💻 📱 🔑 🔔 💰 🪙 🛒 🗺️ 🧭 📦 ✅ ❌ ❓ ❗ 🔒 🌈',
};

/** Campo de texto con selector de emojis integrado.
 *  El panel se dibuja en un portal con posición fija para que ningún contenedor
 *  con overflow (tarjetas, tablas, columnas angostas) lo recorte. */
const ANCHO_PANEL = 288;
const ALTO_PANEL = 270;
export function EmojiInput({ value, onChange, className = '', placeholder }) {
  const [abierto, setAbierto] = useState(false);
  const [grupo, setGrupo] = useState('Escuela');
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  const refBoton = useRef(null);
  const refPanel = useRef(null);

  const ubicar = () => {
    const r = refBoton.current?.getBoundingClientRect();
    if (!r) return;
    const ancho = Math.min(ANCHO_PANEL, window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.right - ancho), window.innerWidth - ancho - 8);
    const abajo = window.innerHeight - r.bottom;
    const top = abajo >= ALTO_PANEL + 8 || r.top < ALTO_PANEL + 8 ? r.bottom + 4 : r.top - ALTO_PANEL - 4;
    setPos({ left, top: Math.max(8, top), ancho });
  };
  useLayoutEffect(() => {
    if (abierto) ubicar();
  }, [abierto]);
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (!ref.current?.contains(e.target) && !refPanel.current?.contains(e.target)) setAbierto(false); };
    const tecla = (e) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    window.addEventListener('resize', ubicar);
    window.addEventListener('scroll', ubicar, true);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('resize', ubicar);
      window.removeEventListener('scroll', ubicar, true);
    };
  }, [abierto]);
  return (
    <div className="relative" ref={ref}>
      <div className="flex gap-1">
        <input className={`${className} min-w-0`} placeholder={placeholder} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
        <button ref={refBoton} type="button" aria-label="Elegir emoji" aria-expanded={abierto} title="Elegir emoji" onClick={() => setAbierto(!abierto)} className="shrink-0 rounded-lg bg-slate-200 px-2 text-suave hover:text-marca-700">
          <Smile className="size-5" />
        </button>
      </div>
      {abierto && pos && createPortal(
        <div
          ref={refPanel}
          role="dialog"
          aria-label="Elegir emoji"
          style={{ position: 'fixed', left: pos.left, top: pos.top, width: pos.ancho }}
          className="z-[60] rounded-xl border border-borde bg-white p-2 shadow-elevada"
        >
          <div className="mb-2 flex flex-wrap gap-1">
            {Object.keys(EMOJIS).map((g) => (
              <button key={g} type="button" onClick={() => setGrupo(g)} className={`rounded-full px-2.5 py-1 text-xs font-bold ${grupo === g ? 'bg-marca-600 text-white' : 'bg-slate-100 text-suave'}`}>{g}</button>
            ))}
          </div>
          <div className="grid max-h-44 grid-cols-8 gap-0.5 overflow-y-auto">
            {EMOJIS[grupo].split(' ').map((e) => (
              <button key={e} type="button" onClick={() => { onChange(e); setAbierto(false); }} className="rounded-lg p-1 text-xl hover:bg-slate-100">{e}</button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ---------------- Selector visual de actividades ---------------- */
/**
 * Categorías de las plantillas por forma de jugar, cada tipo en una sola.
 * `tono`: colores del ícono de la tarjeta.
 */
const CATEGORIAS = [
  { id: 'preguntas', nombre: 'Preguntas y tarjetas', icono: '❓', tono: 'bg-marca-50 text-marca-700', tipos: ['opcion-multiple', 'desliza', 'unir', 'memoria', 'clasificar', 'ordenar', 'ordenar-palabras', 'oraciones', 'completar-letra', 'detective-ortografia', 'silabas', 'alfabeto', 'sinonimos', 'patron', 'sopa-letras', 'ahorcado'] },
  { id: 'ejercicios', nombre: 'Ejercicios con rondas', icono: '🧮', tono: 'bg-emerald-50 text-emerald-700', tipos: ['calculo-rapido', 'fracciones', 'reloj', 'dinero', 'medidas', 'geometria', 'dibuja-figura', 'recta', 'arreglos', 'graficos', 'calendario', 'sudoku', 'emociones', 'ingles'] },
  { id: 'explorar', nombre: 'Explorar y ubicar', icono: '🗺️', tono: 'bg-amber-50 text-amber-700', tipos: ['mapa', 'mapa-america', 'tiempo', 'ciclos', 'partes', 'planta-partes', 'cuerpo-organos', 'esqueleto-huesos', 'celula-partes', 'sistema-solar'] },
  { id: 'voz', nombre: 'Lectura, voz y escritura', icono: '🎤', tono: 'bg-teal-50 text-teal-700', tipos: ['lectura-karaoke', 'pronunciacion', 'escucha', 'dictado', 'trazar-letras'] },
  { id: 'accion', nombre: 'Juegos de acción', icono: '🎮', tono: 'bg-orange-50 text-orange-700', tipos: ['salta-responde', 'globos', 'carrera', 'atrapar', 'kart', 'francotirador', 'zona-segura', 'carrera-carriles', 'pesca', 'alimenta', 'catapulta', 'ritmo'] },
  { id: 'apps', nombre: 'Juegos tipo app', icono: '📱', tono: 'bg-indigo-50 text-indigo-700', tipos: ['dj-mezclas', 'oferta-relampago', 'stream-chat', 'chat-misterio', 'caja-fuerte'] },
  { id: 'sensores', nombre: 'Con sensores', icono: '📲', tono: 'bg-cyan-50 text-cyan-700', tipos: ['laberinto-sensor', 'sopla', 'sintonizador', 'esquiva-atrapa', 'ritmo-palmas', 'voz-laberinto'] },
  { id: 'camara', nombre: 'Con cámara', icono: '📷', tono: 'bg-rose-50 text-rose-700', tipos: ['camara-portales', 'camara-dedos', 'camara-globos', 'camara-clasificar', 'camara-cabeza', 'camara-sino', 'camara-boca', 'camara-mirada', 'camara-secuencia', 'camara-escalada', 'camara-baldosas', 'senas'] },
  { id: 'robot', nombre: 'Robot y simuladores', icono: '🤖', tono: 'bg-violet-50 text-violet-700', tipos: ['robot', 'simulador', 'respiracion'] },
];
/** Actividades más usadas por los docentes: se muestran primero. */
const MAS_USADAS = ['opcion-multiple', 'desliza', 'unir', 'memoria', 'sopa-letras', 'globos', 'ordenar', 'completar-letra'];
const ICONO_TIPO = {
  'salta-responde': '🧒', 'camara-dedos': '🖐️', 'camara-globos': '🎈', 'camara-cabeza': '👃', 'camara-sino': '🙂', 'camara-boca': '😋', francotirador: '🏹', 'camara-mirada': '👀', 'ritmo-palmas': '👏', 'dibuja-figura': '✏️', 'camara-clasificar': '🤏', 'opcion-multiple': '🔘', desliza: '✅', 'completar-letra': '🔤', 'calculo-rapido': '🧮', 'laberinto-sensor': '⚽', 'sopla': '🌬️', 'sintonizador': '📻', 'esquiva-atrapa': '🚀', 'catapulta': '🎯', 'pesca': '🎣', 'alimenta': '👾', 'carrera-carriles': '🏃', 'zona-segura': '🪂', kart: '🏎️', 'dj-mezclas': '🎧', 'oferta-relampago': '🛒', 'stream-chat': '📺', 'caja-fuerte': '🔐', ritmo: '🎵', 'chat-misterio': '💬',
  'trazar-letras': '✏️', fracciones: '🍕', reloj: '🕒', 'camara-secuencia': '🪜', 'voz-laberinto': '🗣️', 'camara-escalada': '🧗', 'camara-baldosas': '🎯', 'camara-portales': '🌀', 'sudoku': '🔢', 'ingles': '🇬🇧', 'emociones': '😊', 'calendario': '📅', 'clasificar': '🗂️', 'partes': '🧩', 'tiempo': '⏳', 'mapa': '🗺️', 'celula-partes': '🔬', 'esqueleto-huesos': '🦴', 'sistema-solar': '🪐', 'planta-partes': '🌱', 'mapa-america': '🌎', 'cuerpo-organos': '🫀', 'ciclos': '🔄', 'alfabeto': '🔤', 'sinonimos': '↔️', 'oraciones': '🧩', 'ahorcado': '🎈', 'silabas': '✂️', 'graficos': '📊', 'arreglos': '🔢', 'recta': '📍', 'geometria': '🔷', 'medidas': '⚖️', 'dinero': '💵', globos: '🎈', carrera: '🏁', atrapar: '🧺', 'sopa-letras': '🔍', unir: '🔗', memoria: '🃏', clasificar: '🗂️', ordenar: '↕️', 'ordenar-palabras': '🧱', patron: '🔁',
  'detective-ortografia': '🕵️', 'lectura-karaoke': '🎤', pronunciacion: '🗣️', escucha: '👂', dictado: '✍️', respiracion: '🌬️', robot: '🤖', senas: '🤟', simulador: '🔬',
};

/**
 * Botón «+ Agregar actividad»: abre un selector simple. Pestañas (empieza en «Más usadas»), buscador
 * y tarjetas compactas; al tocar una se elige y la barra de abajo ofrece «Ver cómo se juega» y «Agregar».
 * Doble clic agrega de inmediato. `onVer(id)` abre la vista previa.
 */
export function SelectorActividad({ tipos, onElegir, onVer }) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('usadas');
  const [sel, setSel] = useState('');
  const pestanas = useMemo(() => {
    const sueltos = Object.keys(tipos).filter((id) => !CATEGORIAS.some((c) => c.tipos.includes(id)));
    return [
      { id: 'usadas', nombre: 'Más usadas', tipos: MAS_USADAS },
      ...CATEGORIAS,
      { id: 'mas', nombre: 'Más', tipos: sueltos },
      { id: 'todas', nombre: 'Todas', tipos: Object.keys(tipos) },
    ]
      .map((c) => ({ ...c, tipos: c.tipos.filter((id) => tipos[id]) }))
      .filter((c) => c.tipos.length);
  }, [tipos]);
  const t = q.trim().toLowerCase();
  const visibles = t
    ? Object.keys(tipos).filter((id) => tipos[id].nombre.toLowerCase().includes(t) || (tipos[id].ayuda || '').toLowerCase().includes(t) || id.includes(t))
    : (pestanas.find((c) => c.id === cat) || pestanas[0]).tipos;
  const cerrar = () => {
    setAbierto(false);
    setQ('');
    setSel('');
    setCat('usadas');
  };
  const agregar = (id) => {
    onElegir(id);
    cerrar();
  };
  useEffect(() => {
    if (!abierto) return undefined;
    const f = (e) => e.key === 'Escape' && cerrar();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [abierto]);

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-marca-600 px-3 py-2 text-sm font-bold text-white hover:bg-marca-700">
        + Agregar juego o actividad
      </button>
      {abierto && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Elegir actividad">
          <button type="button" className="absolute inset-0 cursor-default" aria-label="Cerrar" tabIndex={-1} onClick={cerrar} />
          <div className="relative flex h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-superficie shadow-elevada sm:h-[min(640px,90dvh)] sm:rounded-2xl" style={{ animation: 'entrar 0.2s ease-out' }}>
            <div className="border-b border-borde px-4 pt-4 pb-3 sm:px-5">
              <div className="flex items-center gap-2">
                <h2 className="flex-1 font-display text-lg font-black">Agregar actividad</h2>
                <button type="button" aria-label="Cerrar" onClick={cerrar} className="rounded-full p-1.5 text-suave hover:bg-marca-50">
                  <X className="size-5" />
                </button>
              </div>
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" aria-hidden="true" />
                <input
                  autoFocus
                  className="w-full rounded-lg border border-borde bg-fondo py-2.5 pr-3 pl-9 text-sm outline-none focus:border-marca-500 focus:bg-superficie"
                  placeholder="Buscar actividad…"
                  aria-label="Buscar actividad"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              {!t && (
                <div className="-mx-1 mt-3 flex gap-1 overflow-x-auto px-1 pb-0.5" role="tablist" aria-label="Tipos de actividad">
                  {pestanas.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="tab"
                      aria-selected={cat === c.id}
                      onClick={() => setCat(c.id)}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${cat === c.id ? 'bg-[#16264f] text-white dark:bg-marca-600' : 'bg-fondo text-tinta/80 hover:bg-marca-50'}`}
                    >
                      {c.nombre} <span className={cat === c.id ? 'text-white/70' : 'text-suave'}>{c.tipos.length}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4">
              {t && <p className="mb-2 px-1 text-xs text-suave">{visibles.length} resultado(s) para «{q.trim()}»</p>}
              <div className="grid gap-2 sm:grid-cols-2">
                {visibles.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={sel === id}
                    onClick={() => setSel(id)}
                    onDoubleClick={() => agregar(id)}
                    className={`rounded-xl border px-3.5 py-3 text-left transition ${sel === id ? 'border-marca-500 bg-marca-50 ring-1 ring-marca-500' : 'border-borde hover:border-marca-300 hover:bg-fondo'}`}
                  >
                    <span className="block text-sm font-black">{tipos[id].nombre}</span>
                    <span className="mt-0.5 line-clamp-1 block text-xs text-suave">{tipos[id].ayuda}</span>
                  </button>
                ))}
              </div>
              {!visibles.length && <p className="py-10 text-center text-sm text-suave">No hay actividades con ese nombre. Prueba con otra palabra.</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-borde bg-superficie px-4 py-3 sm:flex-nowrap sm:px-5">
              <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                {sel ? (
                  <>
                    <p className="truncate text-sm font-black">{tipos[sel].nombre}</p>
                    <p className="line-clamp-2 text-xs text-suave sm:line-clamp-1">{tipos[sel].ayuda}</p>
                  </>
                ) : (
                  <p className="text-sm text-suave">Toca una actividad para elegirla.</p>
                )}
              </div>
              {onVer && (
                <button
                  type="button"
                  disabled={!sel}
                  onClick={() => {
                    const id = sel;
                    cerrar();
                    onVer(id);
                  }}
                  className="rounded-lg px-3 py-2 text-sm font-bold text-marca-700 hover:bg-marca-50 disabled:opacity-40"
                >
                  Ver cómo se juega
                </button>
              )}
              <button type="button" disabled={!sel} onClick={() => agregar(sel)} className="ml-auto rounded-lg bg-marca-600 px-4 py-2 text-sm font-bold text-white hover:bg-marca-700 disabled:opacity-40 sm:ml-0">
                Agregar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export { CATEGORIAS, ICONO_TIPO, MAS_USADAS };
