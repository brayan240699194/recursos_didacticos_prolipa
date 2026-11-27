import { useMemo, useRef, useState } from 'react';
import Boton from '../../../components/ui/Boton.jsx';
import { Retroalimentacion } from '../../../components/ui/Comunes.jsx';
import { mezclar } from '../../../utils/text.js';
import { sonar } from '../../../utils/sound.js';
import Encabezado from './Encabezado.jsx';

/**
 * Clasificar con ARRASTRAR Y SOLTAR usando Pointer Events (funciona igual con dedo, lápiz y mouse,
 * a diferencia de HTML5 drag&drop que no funciona en pantallas táctiles).
 * Alternativa accesible: tocar una tarjeta y luego tocar la caja (también sirve con teclado).
 */
export default function Classify({ actividad, onComplete }) {
  const elementos = useMemo(() => mezclar(actividad.elementos.map((e, id) => ({ ...e, id }))), [actividad]);
  const [ubicacion, setUbicacion] = useState({}); // id -> categoriaId
  const [seleccion, setSeleccion] = useState(null);
  const [arrastre, setArrastre] = useState(null); // { id, x, y }
  const [verificado, setVerificado] = useState(false);
  const inicioRef = useRef(null);

  const pendientes = elementos.filter((e) => !ubicacion[e.id]);
  const aciertos = elementos.filter((e) => ubicacion[e.id] === e.categoria).length;

  const colocar = (id, cat) => {
    sonar('click');
    setUbicacion((u) => ({ ...u, [id]: cat }));
    setSeleccion(null);
  };

  const onPointerDown = (e, id) => {
    if (verificado) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    inicioRef.current = { x: e.clientX, y: e.clientY, id, movio: false };
  };
  const onPointerMove = (e) => {
    const ini = inicioRef.current;
    if (!ini) return;
    if (!ini.movio && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) < 8) return;
    ini.movio = true;
    setArrastre({ id: ini.id, x: e.clientX, y: e.clientY });
  };
  const onPointerUp = (e) => {
    const ini = inicioRef.current;
    inicioRef.current = null;
    setArrastre(null);
    if (!ini) return;
    if (!ini.movio) {
      // fue un toque: seleccionar / quitar de la caja
      if (ubicacion[ini.id]) setUbicacion(({ [ini.id]: _, ...resto }) => resto);
      else setSeleccion((s) => (s === ini.id ? null : ini.id));
      return;
    }
    const destino = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-caja]');
    if (destino) colocar(ini.id, destino.dataset.caja);
  };

  const tarjeta = (e, enCaja = false) => {
    const mal = verificado && ubicacion[e.id] !== e.categoria;
    const bien = verificado && ubicacion[e.id] === e.categoria;
    return (
      <button
        key={e.id}
        type="button"
        onClick={(ev) => ev.stopPropagation()}
        onPointerDown={(ev) => onPointerDown(ev, e.id)}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          inicioRef.current = null;
          setArrastre(null);
        }}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            if (ubicacion[e.id]) setUbicacion(({ [e.id]: _, ...resto }) => resto);
            else setSeleccion(e.id);
          }
        }}
        aria-pressed={seleccion === e.id}
        aria-label={`${e.texto}${enCaja ? ' (toca para sacar)' : ''}`}
        className={`flex touch-none select-none items-center gap-2 rounded-2xl border-2 border-b-4 bg-white px-3 py-2 text-left font-semibold transition ${
          seleccion === e.id ? 'border-marca-500 ring-2 ring-marca-300' : 'border-slate-200'
        } ${arrastre?.id === e.id ? 'opacity-30' : ''} ${mal ? 'border-rose-400 bg-rose-50' : ''} ${bien ? 'border-emerald-400 bg-emerald-50' : ''}`}
      >
        <span className="text-2xl" aria-hidden="true">{e.icono}</span>
        <span className="text-sm leading-tight">{e.texto}</span>
        {mal && <span aria-hidden="true">❌</span>}
      </button>
    );
  };

  const arrastrado = arrastre && elementos.find((e) => e.id === arrastre.id);

  return (
    <div className="tarjeta">
      <Encabezado tipo="🗂️ Clasificar" titulo={actividad.titulo} instruccion={actividad.instruccion} />

      <div className="flex min-h-16 flex-wrap gap-2 rounded-2xl bg-slate-50 p-3" aria-label="Tarjetas por clasificar">
        {pendientes.length ? pendientes.map((e) => tarjeta(e)) : <p className="m-auto text-slate-400">¡Todas clasificadas!</p>}
      </div>

      <div className={`mt-4 grid gap-3 ${actividad.categorias.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {actividad.categorias.map((c) => (
          <div
            key={c.id}
            data-caja={c.id}
            role="button"
            tabIndex={0}
            aria-label={`Caja ${c.nombre}${seleccion !== null ? '. Toca para colocar aquí' : ''}`}
            onClick={() => seleccion !== null && !verificado && colocar(seleccion, c.id)}
            onKeyDown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && seleccion !== null && colocar(seleccion, c.id)}
            className={`min-h-36 rounded-3xl border-4 border-dashed p-3 transition ${
              seleccion !== null ? 'border-marca-400 bg-marca-50' : 'border-slate-200 bg-white'
            }`}
          >
            <p className="mb-2 text-center text-lg font-bold">
              <span aria-hidden="true">{c.icono}</span> {c.nombre}
            </p>
            <div className="flex flex-col gap-2">
              {elementos.filter((e) => ubicacion[e.id] === c.id).map((e) => tarjeta(e, true))}
            </div>
          </div>
        ))}
      </div>

      {arrastrado && (
        <div
          className="pointer-events-none fixed z-50 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-2xl bg-white px-3 py-2 font-semibold shadow-xl ring-2 ring-marca-400"
          style={{ left: arrastre.x, top: arrastre.y }}
          aria-hidden="true"
        >
          <span className="text-2xl">{arrastrado.icono}</span>
          {arrastrado.texto}
        </div>
      )}

      {verificado ? (
        <Retroalimentacion
          tipo={aciertos === elementos.length ? 'ok' : 'error'}
          titulo={aciertos === elementos.length ? '¡Todo correcto!' : `Acertaste ${aciertos} de ${elementos.length}`}
          accion={
            <Boton variante="exito" onClick={() => onComplete({ aciertos, total: elementos.length, detalle: ubicacion })}>
              Continuar
            </Boton>
          }
        >
          {aciertos < elementos.length && 'Las tarjetas con ❌ estaban en la caja equivocada.'}
        </Retroalimentacion>
      ) : (
        <Boton
          className="mt-6 w-full"
          tamano="lg"
          disabled={pendientes.length > 0}
          onClick={() => {
            setVerificado(true);
            sonar(aciertos === elementos.length ? 'correcto' : 'incorrecto');
          }}
        >
          Comprobar
        </Boton>
      )}
    </div>
  );
}
