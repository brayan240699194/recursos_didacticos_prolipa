import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Smile, X } from 'lucide-react';
import { Modal } from '../../components/ui/Comunes.jsx';

/* ---------------- Confirmación (reemplaza confirm() del navegador) ---------------- */
/** Modal de confirmación. `pedir` es { titulo, texto, boton, onSi } o null. */
export function Confirmar({ pedir, onCerrar }) {
  return (
    <Modal abierto={Boolean(pedir)} onCerrar={onCerrar} titulo={pedir?.titulo || '¿Seguro?'}>
      <p className="font-semibold text-suave">{pedir?.texto}</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={onCerrar} className="rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-extrabold">Cancelar</button>
        <button
          type="button"
          onClick={() => { const f = pedir?.onSi; onCerrar(); f?.(); }}
          className="rounded-xl bg-[#d94336] px-4 py-2.5 text-sm font-extrabold text-white hover:bg-[#c23a2e]"
        >
          {pedir?.boton || 'Sí, continuar'}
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

/** Campo de texto con selector de emojis integrado. */
export function EmojiInput({ value, onChange, className = '', placeholder }) {
  const [abierto, setAbierto] = useState(false);
  const [grupo, setGrupo] = useState('Escuela');
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const f = (e) => { if (!ref.current?.contains(e.target)) setAbierto(false); };
    document.addEventListener('pointerdown', f);
    return () => document.removeEventListener('pointerdown', f);
  }, [abierto]);
  return (
    <div className="relative" ref={ref}>
      <div className="flex gap-1">
        <input className={className} placeholder={placeholder} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
        <button type="button" aria-label="Elegir emoji" title="Elegir emoji" onClick={() => setAbierto(!abierto)} className="shrink-0 rounded-lg bg-slate-200 px-2 text-suave hover:text-marca-700">
          <Smile className="size-5" />
        </button>
      </div>
      {abierto && (
        <div className="absolute right-0 z-30 mt-1 w-72 max-w-[85vw] rounded-xl border border-borde bg-white p-2 shadow-elevada">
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
        </div>
      )}
    </div>
  );
}

/* ---------------- Selector visual de actividades ---------------- */
const CATEGORIAS = [
  { id: 'camara', nombre: 'Cámara', icono: '📷', tipos: ['camara-dedos', 'camara-globos', 'camara-clasificar'] },
  { id: 'preguntas', nombre: 'Preguntas', icono: '❓', tipos: ['opcion-multiple', 'desliza', 'tildes', 'completar-letra', 'calculo-rapido'] },
  { id: 'juegos', nombre: 'Juegos', icono: '🎮', tipos: ['globos', 'carrera', 'atrapar', 'sopa-letras', 'unir', 'memoria', 'clasificar', 'ordenar', 'ordenar-palabras', 'construir-palabra', 'patron'] },
  { id: 'lectura', nombre: 'Lectura y voz', icono: '📖', tipos: ['lectura-karaoke', 'pronunciacion', 'escucha', 'dictado'] },
  { id: 'otros', nombre: 'Otros', icono: '🧩', tipos: ['respiracion', 'robot', 'senas', 'entrenar-ia', 'simulador'] },
];
const ICONO_TIPO = {
  'camara-dedos': '🖐️', 'camara-globos': '🎈', 'camara-clasificar': '🤏', 'opcion-multiple': '🔘', desliza: '✅', tildes: 'á', 'completar-letra': '🔤', 'calculo-rapido': '🧮',
  globos: '🎈', carrera: '🏁', atrapar: '🧺', 'sopa-letras': '🔍', unir: '🔗', memoria: '🃏', clasificar: '🗂️', ordenar: '↕️', 'ordenar-palabras': '🧱', 'construir-palabra': '🔡', patron: '🔁',
  'lectura-karaoke': '🎤', pronunciacion: '🗣️', escucha: '👂', dictado: '✍️', respiracion: '🌬️', robot: '🤖', senas: '🤟', 'entrenar-ia': '🧠', simulador: '🔬',
};

/** Botón que abre un panel con las actividades por categorías, iconos y buscador. */
export function SelectorActividad({ tipos, onElegir }) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('todas');
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return CATEGORIAS.filter((c) => cat === 'todas' || cat === c.id)
      .map((c) => ({ ...c, items: c.tipos.filter((id) => tipos[id] && (!t || tipos[id].nombre.toLowerCase().includes(t) || id.includes(t))) }))
      .filter((c) => c.items.length);
  }, [q, cat, tipos]);
  const sueltos = Object.keys(tipos).filter((id) => !CATEGORIAS.some((c) => c.tipos.includes(id)));
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-marca-600 px-3 py-2 text-sm font-bold text-white hover:bg-marca-700">
        + Agregar actividad
      </button>
      {abierto && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Elegir actividad">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-t-3xl bg-white p-4 shadow-elevada sm:rounded-3xl">
            <div className="mb-3 flex items-center gap-2">
              <h2 className="flex-1 text-lg font-black">¿Qué actividad quieres agregar?</h2>
              <button type="button" aria-label="Cerrar" onClick={() => setAbierto(false)} className="rounded-full bg-slate-200 p-1.5"><X className="size-4" /></button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" />
              <input autoFocus className="w-full rounded-xl border border-borde bg-white py-2.5 pr-3 pl-9 text-sm" placeholder="Buscar: globos, unir, memoria…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[{ id: 'todas', nombre: 'Todas', icono: '✨' }, ...CATEGORIAS].map((c) => (
                <button key={c.id} type="button" onClick={() => setCat(c.id)} className={`rounded-full px-3 py-1 text-xs font-extrabold ${cat === c.id ? 'bg-marca-600 text-white' : 'bg-slate-100 text-suave'}`}>{c.icono} {c.nombre}</button>
              ))}
            </div>
            <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
              {lista.map((c) => (
                <section key={c.id}>
                  <h3 className="mb-1.5 text-xs font-extrabold tracking-wider text-suave uppercase">{c.icono} {c.nombre}</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {c.items.map((id) => (
                      <button key={id} type="button" onClick={() => { onElegir(id); setAbierto(false); setQ(''); }} className="flex items-start gap-3 rounded-xl border border-borde p-3 text-left hover:border-marca-400 hover:bg-marca-50">
                        <span className="text-2xl" aria-hidden="true">{ICONO_TIPO[id] || '🧩'}</span>
                        <span className="min-w-0">
                          <span className="block text-sm font-black">{tipos[id].nombre}</span>
                          <span className="block text-xs text-suave">{tipos[id].ayuda}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              {cat === 'todas' && !q && sueltos.length > 0 && (
                <section>
                  <h3 className="mb-1.5 text-xs font-extrabold tracking-wider text-suave uppercase">🧩 Más</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {sueltos.map((id) => (
                      <button key={id} type="button" onClick={() => { onElegir(id); setAbierto(false); }} className="rounded-xl border border-borde p-3 text-left text-sm font-black hover:border-marca-400">{tipos[id].nombre}</button>
                    ))}
                  </div>
                </section>
              )}
              {!lista.length && <p className="py-6 text-center text-sm text-suave">No hay actividades con ese nombre.</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export { ICONO_TIPO };
