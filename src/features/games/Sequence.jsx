import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, ListOrdered } from 'lucide-react';
import Boton from '../../components/ui/Boton.jsx';
import { Retroalimentacion } from '../../components/ui/Comunes.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { InicioJuego } from './comun.jsx';

// Ordena la secuencia: líneas de tiempo, pasos de un proceso, números de menor a mayor…
// Arrastra las tarjetas (o usa las flechas) y comprueba. Dos intentos; las bien ubicadas se fijan.
// { tipo: "ordenar", titulo, instruccion, inicio?: "Más antiguo", fin?: "Más reciente",
//   items: [{ texto, dato? }]   ← en el ORDEN CORRECTO; "dato" (ej. un año) se revela al comprobar }
export default function Sequence({ actividad, onComplete }) {
  const correcto = actividad.items;
  const inicial = useMemo(() => {
    let m = mezclar(correcto.map((it, k) => ({ ...it, k })));
    for (let t = 0; t < 5 && m.every((x, idx) => x.k === idx); t++) m = mezclar(m);
    return m;
  }, [correcto]);
  const [fase, setFase] = useState('inicio');
  const [orden, setOrden] = useState(inicial);
  const [fijas, setFijas] = useState([]); // índices de posición ya correctos (tras comprobar)
  const [intentos, setIntentos] = useState(0);
  const [resultado, setResultado] = useState(null);
  const [arrastre, setArrastre] = useState(null); // { desde, y0, dy }
  const listaRef = useRef(null);

  const mover = (desde, hacia) => {
    if (hacia < 0 || hacia >= orden.length || desde === hacia) return;
    if (fijas.includes(desde) || fijas.includes(hacia)) return;
    const n = [...orden];
    const [x] = n.splice(desde, 1);
    n.splice(hacia, 0, x);
    setOrden(n);
    setResultado(null);
    sonar('click');
  };

  const comprobar = () => {
    const bien = orden.map((x, idx) => x.k === idx);
    const n = intentos + 1;
    setIntentos(n);
    setFijas(bien.map((b, idx) => (b ? idx : -1)).filter((x) => x >= 0));
    const todo = bien.every(Boolean);
    sonar(todo ? 'victoria' : 'incorrecto');
    setResultado({ todo, bien: bien.filter(Boolean).length, final: todo || n >= 2 });
    if (!todo && n >= 2) setOrden(correcto.map((it, k) => ({ ...it, k })));
  };

  // Arrastre vertical con Pointer Events (funciona en táctil)
  const alturaFila = () => (listaRef.current?.firstElementChild?.getBoundingClientRect().height || 64) + 8;
  const onDown = (e, idx) => {
    if (fijas.includes(idx) || resultado?.final) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setArrastre({ desde: idx, y0: e.clientY, dy: 0 });
  };
  const onMove = (e) => arrastre && setArrastre({ ...arrastre, dy: e.clientY - arrastre.y0 });
  const onUp = (e) => {
    if (!arrastre) return;
    const dy = e?.clientY != null ? e.clientY - arrastre.y0 : arrastre.dy; // del evento: fiable en arrastres rápidos
    const pasos = Math.round(dy / alturaFila());
    mover(arrastre.desde, Math.max(0, Math.min(orden.length - 1, arrastre.desde + pasos)));
    setArrastre(null);
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={ListOrdered}
        titulo={actividad.titulo || 'Ordena la secuencia'}
        instruccion={actividad.instruccion || 'Arrastra las tarjetas para ponerlas en el orden correcto.'}
        color="#0ea5e9"
        reglas={[`${correcto.length} tarjetas`, '2 intentos']}
        onJugar={() => setFase('juego')}
      />
    );

  return (
    <div className="tarjeta">
      <Encabezado tipo="Ordena la secuencia" titulo={actividad.titulo} />
      {actividad.inicio && (
        <p className="mb-2 flex items-center gap-1.5 text-sm font-black text-sky-700">
          <ArrowUp className="size-4" aria-hidden="true" /> {actividad.inicio}
        </p>
      )}
      <ol ref={listaRef} className="space-y-2 select-none" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setArrastre(null)}>
        {orden.map((it, idx) => {
          const fija = fijas.includes(idx);
          const mal = resultado && !fija && !resultado.todo;
          const arrastrando = arrastre?.desde === idx;
          return (
            <li
              key={it.k}
              className={`flex items-center gap-2 rounded-2xl border-2 bg-white p-2 pr-3 transition-shadow ${arrastrando ? 'relative z-10 shadow-elevada' : ''} ${
                fija ? 'border-emerald-400 bg-emerald-50' : mal ? 'border-rose-300' : 'border-borde'
              }`}
              style={arrastrando ? { transform: `translateY(${arrastre.dy}px) scale(1.02)` } : undefined}
            >
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-black ${fija ? 'bg-emerald-500 text-white' : 'bg-sky-100 text-sky-700'}`}>{idx + 1}</span>
              <button
                type="button"
                onPointerDown={(e) => onDown(e, idx)}
                className={`touch-none rounded-lg p-1.5 text-slate-400 ${fija ? 'invisible' : 'cursor-grab hover:bg-slate-100 active:cursor-grabbing'}`}
                aria-label={`Arrastrar ${it.texto}`}
              >
                <GripVertical className="size-5" />
              </button>
              <span className="flex-1 font-extrabold">{it.texto}</span>
              {resultado && it.dato && (fija || resultado.final) && <span className="chip bg-sky-100 text-sky-800">{it.dato}</span>}
              {!fija && !resultado?.final && (
                <span className="flex gap-1">
                  <button type="button" onClick={() => mover(idx, idx - 1)} className="rounded-lg p-1.5 text-suave hover:bg-slate-100" aria-label={`Subir ${it.texto}`}>
                    <ArrowUp className="size-4" />
                  </button>
                  <button type="button" onClick={() => mover(idx, idx + 1)} className="rounded-lg p-1.5 text-suave hover:bg-slate-100" aria-label={`Bajar ${it.texto}`}>
                    <ArrowDown className="size-4" />
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {actividad.fin && (
        <p className="mt-2 flex items-center gap-1.5 text-sm font-black text-sky-700">
          <ArrowDown className="size-4" aria-hidden="true" /> {actividad.fin}
        </p>
      )}

      {resultado ? (
        <Retroalimentacion
          tipo={resultado.todo ? 'ok' : 'error'}
          titulo={resultado.todo ? '¡Orden perfecto!' : resultado.final ? 'Este es el orden correcto' : `${resultado.bien} de ${orden.length} en su lugar`}
          accion={
            resultado.final ? (
              <Boton
                variante={resultado.todo ? 'exito' : 'primario'}
                onClick={() => onComplete({ aciertos: resultado.todo ? (intentos === 1 ? correcto.length : Math.ceil(correcto.length * 0.7)) : resultado.bien, total: correcto.length, detalle: { intentos } })}
                autoFocus
              >
                Continuar
              </Boton>
            ) : (
              <Boton variante="aviso" onClick={() => setResultado(null)}>
                Corregir
              </Boton>
            )
          }
        >
          {!resultado.final && 'Las tarjetas en verde ya están bien. Mueve las demás (último intento).'}
        </Retroalimentacion>
      ) : (
        <Boton tamano="lg" className="mt-5 w-full" onClick={comprobar}>
          Comprobar
        </Boton>
      )}
    </div>
  );
}
