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
const CATEGORIAS = [
  { id: 'camara', nombre: 'Cámara', icono: '📷', tipos: ['camara-dedos', 'camara-globos', 'camara-clasificar'] },
  { id: 'preguntas', nombre: 'Preguntas', icono: '❓', tipos: ['opcion-multiple', 'desliza', 'completar-letra', 'detective-ortografia', 'calculo-rapido'] },
  { id: 'juegos', nombre: 'Juegos', icono: '🎮', tipos: ['laberinto-sensor', 'sopla', 'sintonizador', 'esquiva-atrapa', 'catapulta', 'pesca', 'alimenta', 'carrera-carriles', 'linterna', 'chat-misterio', 'ritmo', 'caja-fuerte', 'emergencias', 'stream-chat', 'oferta-relampago', 'dj-mezclas', 'kart', 'zona-segura', 'globos', 'carrera', 'atrapar', 'sopa-letras', 'unir', 'memoria', 'clasificar', 'ordenar', 'ordenar-palabras', 'patron'] },
  { id: 'lectura', nombre: 'Lectura y voz', icono: '📖', tipos: ['lectura-karaoke', 'pronunciacion', 'escucha', 'dictado'] },
  { id: 'otros', nombre: 'Otros', icono: '🧩', tipos: ['respiracion', 'robot', 'senas', 'simulador'] },
];
const ICONO_TIPO = {
  'camara-dedos': '🖐️', 'camara-globos': '🎈', 'camara-clasificar': '🤏', 'opcion-multiple': '🔘', desliza: '✅', 'completar-letra': '🔤', 'calculo-rapido': '🧮', 'laberinto-sensor': '⚽', 'sopla': '🌬️', 'sintonizador': '📻', 'esquiva-atrapa': '🚀', 'catapulta': '🎯', 'pesca': '🎣', 'alimenta': '👾', 'carrera-carriles': '🏃', linterna: '🔦', 'zona-segura': '🪂', kart: '🏎️', 'dj-mezclas': '🎧', 'oferta-relampago': '🛒', 'stream-chat': '📺', emergencias: '🚨', 'caja-fuerte': '🔐', ritmo: '🎵', 'chat-misterio': '💬',
  globos: '🎈', carrera: '🏁', atrapar: '🧺', 'sopa-letras': '🔍', unir: '🔗', memoria: '🃏', clasificar: '🗂️', ordenar: '↕️', 'ordenar-palabras': '🧱', patron: '🔁',
  'detective-ortografia': '🕵️', 'lectura-karaoke': '🎤', pronunciacion: '🗣️', escucha: '👂', dictado: '✍️', respiracion: '🌬️', robot: '🤖', senas: '🤟', simulador: '🔬',
};

/** Botón que abre un panel con las actividades por categorías y buscador. `onVer(id)` abre la vista previa. */
export function SelectorActividad({ tipos, onElegir, onVer }) {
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
  const elegir = (id) => {
    onElegir(id);
    setAbierto(false);
    setQ('');
  };
  const Tarjeta = ({ id }) => (
    <div className="flex items-start gap-2 rounded-xl border border-borde p-3 transition hover:border-marca-400">
      <button type="button" onClick={() => elegir(id)} className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-black">{tipos[id].nombre}</span>
        <span className="line-clamp-2 block text-xs text-suave">{tipos[id].ayuda}</span>
      </button>
      {onVer && (
        <button type="button" onClick={() => { setAbierto(false); onVer(id); }} className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-marca-700 hover:bg-marca-50" aria-label={`Ver cómo se juega: ${tipos[id].nombre}`}>
          Ver
        </button>
      )}
    </div>
  );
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
              <button type="button" aria-label="Cerrar" onClick={() => setAbierto(false)} className="rounded-full p-1.5 text-suave hover:bg-slate-100"><X className="size-4" /></button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-suave" />
              <input autoFocus className="w-full rounded-xl border border-borde bg-white py-2.5 pr-3 pl-9 text-sm" placeholder="Buscar: globos, unir, memoria…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {[{ id: 'todas', nombre: 'Todas' }, ...CATEGORIAS].map((c) => (
                <button key={c.id} type="button" onClick={() => setCat(c.id)} className={`rounded-lg px-3 py-1 text-xs font-extrabold ${cat === c.id ? 'bg-marca-600 text-white' : 'text-suave hover:bg-slate-100'}`}>{c.nombre}</button>
              ))}
            </div>
            {onVer && <p className="mt-2 text-xs text-suave">Toca una actividad para agregarla, o «Ver» para probarla antes.</p>}
            <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
              {lista.map((c) => (
                <section key={c.id}>
                  <h3 className="mb-1.5 text-xs font-extrabold tracking-wider text-suave uppercase">{c.nombre}</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {c.items.map((id) => <Tarjeta key={id} id={id} />)}
                  </div>
                </section>
              ))}
              {cat === 'todas' && !q && sueltos.length > 0 && (
                <section>
                  <h3 className="mb-1.5 text-xs font-extrabold tracking-wider text-suave uppercase">Más</h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {sueltos.map((id) => <Tarjeta key={id} id={id} />)}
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
export { CATEGORIAS, ICONO_TIPO };
