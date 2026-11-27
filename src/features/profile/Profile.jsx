import { useState } from 'react';
import { Download, LogOut, MonitorSmartphone, Moon, Pencil, Sun, Trash2 } from 'lucide-react';
import { useTema } from '../../app/tema.js';
import { useCurriculum } from '../../context/CurriculumContext.jsx';
import { useProgress } from '../../context/ProgressContext.jsx';
import Boton from '../../components/ui/Boton.jsx';
import { Avatar, COLORES_AVATAR, Modal } from '../../components/ui/Comunes.jsx';

function SelectorTema() {
  const { tema, cambiarTema } = useTema();
  const opciones = [
    ['claro', 'Claro', Sun],
    ['oscuro', 'Nocturno', Moon],
    ['sistema', 'Automático', MonitorSmartphone],
  ];
  return (
    <div className="py-3">
      <p className="font-extrabold">Apariencia</p>
      <p className="text-sm font-semibold text-suave">«Automático» usa el mismo modo que tu dispositivo.</p>
      <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Apariencia">
        {opciones.map(([id, texto, Icono]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={tema === id}
            onClick={() => cambiarTema(id)}
            className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 px-2 py-3 text-sm font-extrabold transition ${tema === id ? 'border-marca-500 bg-marca-50 text-marca-700' : 'border-borde hover:border-marca-300'}`}
          >
            <Icono className="size-6" aria-hidden="true" />
            {texto}
          </button>
        ))}
      </div>
    </div>
  );
}

function Interruptor({ etiqueta, descripcion, valor, onCambio }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
      <span>
        <span className="block font-extrabold">{etiqueta}</span>
        {descripcion && <span className="text-sm font-semibold text-suave">{descripcion}</span>}
      </span>
      <input type="checkbox" role="switch" checked={valor} onChange={(e) => onCambio(e.target.checked)} className="peer sr-only" />
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-marca-600 peer-focus-visible:ring-4 peer-focus-visible:ring-marca-200 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

export default function Profile() {
  const { perfil, progreso, actualizarPerfil, actualizarAjustes, seleccionarPerfil, eliminarPerfil, exportar } = useProgress();
  const { grados } = useCurriculum();
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(perfil.nombre);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);

  const descargarRespaldo = async () => {
    const datos = await exportar();
    const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `aula-aventura-${perfil.nombre.replace(/\W+/g, '_')}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-black">Perfil</h1>

      <section className="tarjeta">
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <Avatar nombre={perfil.nombre} color={perfil.avatar} tamano="size-20 text-2xl" />
          <div className="w-full flex-1 text-center sm:text-left">
            {editando ? (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (nombre.trim()) actualizarPerfil({ nombre: nombre.trim() });
                  setEditando(false);
                }}
              >
                <input
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value.slice(0, 20))}
                  className="min-w-0 flex-1 rounded-xl border border-borde px-3 py-2 text-lg font-bold focus:border-marca-500 focus:outline-none"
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
                  onClick={() => actualizarPerfil({ avatar: c })}
                  aria-pressed={perfil.avatar === c}
                  aria-label={`Color ${c}`}
                  className={`size-9 rounded-full transition ${perfil.avatar === c ? 'ring-4 ring-offset-2' : 'hover:scale-110'}`}
                  style={{ background: c, '--tw-ring-color': c }}
                />
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="etiqueta mb-2 block">Grado</span>
            <select
              value={perfil.grado}
              onChange={(e) => actualizarPerfil({ grado: e.target.value })}
              className="w-full rounded-xl border border-borde bg-white px-3 py-2.5 font-bold focus:border-marca-500 focus:outline-none"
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
          Apariencia, accesibilidad y sonido
        </h2>
        <div className="mt-2 divide-y divide-borde">
          <SelectorTema />
          <Interruptor etiqueta="Efectos de sonido" valor={progreso.ajustes.sonido} onCambio={(v) => actualizarAjustes({ sonido: v })} />
          <Interruptor etiqueta="Voz lenta" descripcion="Las lecturas en voz alta van más despacio" valor={progreso.ajustes.vozLenta} onCambio={(v) => actualizarAjustes({ vozLenta: v })} />
          <Interruptor etiqueta="Letra grande" descripcion="Aumenta el tamaño de todo el texto" valor={progreso.ajustes.letraGrande} onCambio={(v) => actualizarAjustes({ letraGrande: v })} />
        </div>
      </section>

      <section className="tarjeta space-y-4" aria-labelledby="t-datos">
        <div>
          <h2 id="t-datos" className="text-xl font-black">
            Mis datos
          </h2>
          <p className="text-sm font-semibold text-suave">Tu progreso se guarda solo en este equipo. Descarga un respaldo para llevarlo a otro dispositivo.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Boton variante="secundario" onClick={descargarRespaldo}>
            <Download className="size-4" aria-hidden="true" /> Descargar respaldo
          </Boton>
          <Boton variante="secundario" onClick={() => seleccionarPerfil(null)}>
            <LogOut className="size-4" aria-hidden="true" /> Cambiar de estudiante
          </Boton>
          <Boton variante="fantasma" className="text-rose-600 hover:bg-rose-50" onClick={() => setConfirmarBorrar(true)}>
            <Trash2 className="size-4" aria-hidden="true" /> Borrar perfil
          </Boton>
        </div>
      </section>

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
