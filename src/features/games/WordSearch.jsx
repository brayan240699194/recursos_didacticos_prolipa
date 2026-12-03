import { useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Check, Grid3x3 } from 'lucide-react';
import Boton from '../../components/ui/Boton.jsx';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { generarSopa, lineaEntre, normalizarPalabra, palabraSeleccionada } from './sopa.js';

// Sopa de letras: se genera automáticamente con las palabras del JSON. Se juega arrastrando
// el dedo (o el mouse) desde la primera hasta la última letra.
// { tipo: "sopa-letras", titulo, instruccion?, palabras: [...], nivel?: facil|medio|dificil, idioma? }
const COLORES = ['#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#ddd6fe', '#fed7aa', '#a5f3fc', '#fecaca'];

export default function WordSearch({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  const sopa = useMemo(() => generarSopa(actividad.palabras, { nivel: actividad.nivel }), [actividad, partida]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fase, setFase] = useState('inicio');
  const [encontradas, setEncontradas] = useState([]); // [{ palabra, celdas, color }]
  const [seleccion, setSeleccion] = useState([]);
  const [puntos, setPuntos] = useState(0);
  const [error, setError] = useState(false);
  const gridRef = useRef(null);
  const { hablar } = useSpeechSynthesis();
  const visibles = Object.fromEntries(actividad.palabras.map((p) => [normalizarPalabra(p), p]));
  const total = sopa.ubicaciones.length;

  const celdaEn = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-celda]');
    return el ? el.dataset.celda.split(',').map(Number) : null;
  };

  const arriba = (sel) => {
    const palabra = palabraSeleccionada(sopa.ubicaciones, sel);
    if (palabra && !encontradas.some((f) => f.palabra === palabra)) {
      sonar('correcto');
      hablar(visibles[palabra] || palabra, { lang: actividad.idioma || 'es-EC' });
      const nuevas = [...encontradas, { palabra, celdas: sel, color: COLORES[encontradas.length % COLORES.length] }];
      setEncontradas(nuevas);
      setPuntos((p) => p + palabra.length * 20);
      if (nuevas.length === total) setTimeout(() => setFase('fin'), 700);
    } else if (sel.length > 1) {
      sonar('incorrecto');
      setError(true);
      setTimeout(() => setError(false), 350);
    }
    setSeleccion([]);
  };

  // Selección arrastrando con @use-gesture (captura del puntero, un dedo a la vez). Sin filterTaps: la
  // primera letra se marca al presionar, como antes. La celda inicial y la selección viajan en `memo`
  // (fiable en arrastres rápidos); el estado solo sirve para pintar.
  const bind = useDrag(
    ({ first, last, xy: [x, y], memo }) => {
      if (first) {
        const c = celdaEn(x, y);
        if (!c) return undefined;
        setSeleccion([c]);
        return { inicio: c, sel: [c] };
      }
      if (!memo) return memo;
      if (last) {
        arriba(memo.sel);
        return memo;
      }
      const c = celdaEn(x, y);
      if (!c) return memo;
      const linea = lineaEntre(memo.inicio, c);
      if (!linea) return memo;
      setSeleccion(linea);
      return { ...memo, sel: linea };
    },
    { pointer: { capture: true, keys: false } },
  );

  const colorDe = (x, y) => encontradas.find((f) => f.celdas.some(([a, b]) => a === x && b === y))?.color;
  const enSeleccion = (x, y) => seleccion.some(([a, b]) => a === x && b === y);

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Grid3x3}
        titulo={actividad.titulo || 'Sopa de letras'}
        instruccion={actividad.instruccion || 'Encuentra las palabras escondidas. Arrastra el dedo desde la primera hasta la última letra.'}
        color="#f59e0b"
        reglas={[`${total} palabras`, actividad.nivel === 'dificil' ? 'También al revés' : 'Horizontal, vertical y diagonal']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={encontradas.length}
        total={total}
        puntos={puntos}
        onRepetir={() => {
          setEncontradas([]);
          setPuntos(0);
          setPartida((n) => n + 1);
          setFase('juego');
        }}
        onContinuar={() => onComplete({ aciertos: encontradas.length, total, detalle: { puntos } })}
      />
    );

  return (
    <div className="tarjeta">
      <Marcador puntos={puntos} progreso={`${encontradas.length}/${total} palabras`} />
      <div className="grid gap-5 md:grid-cols-[1fr_220px]">
        <div
          ref={gridRef}
          className={`mx-auto grid w-full max-w-[520px] touch-none gap-1 rounded-2xl bg-slate-100 p-2 select-none ${error ? 'animate-temblor' : ''}`}
          style={{ gridTemplateColumns: `repeat(${sopa.tamano}, minmax(0, 1fr))` }}
          {...bind()}
          role="grid"
          aria-label="Sopa de letras"
        >
          {sopa.grilla.map((fila, y) =>
            fila.map((letra, x) => {
              const color = colorDe(x, y);
              const sel = enSeleccion(x, y);
              return (
                <span
                  key={`${x},${y}`}
                  data-celda={`${x},${y}`}
                  role="gridcell"
                  className={`flex aspect-square items-center justify-center rounded-lg text-base font-black transition sm:text-xl ${sel ? 'scale-110 bg-marca-600 text-white shadow' : 'bg-white'}`}
                  style={!sel && color ? { background: color, color: '#1d2330' } : undefined}
                >
                  {letra}
                </span>
              );
            }),
          )}
        </div>
        <div>
          <p className="etiqueta mb-2">Busca estas palabras</p>
          <ul className="flex flex-wrap gap-2 md:flex-col">
            {sopa.ubicaciones.map(({ palabra }) => {
              const f = encontradas.find((e) => e.palabra === palabra);
              return (
                <li
                  key={palabra}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 font-black ${f ? 'line-through decoration-2' : 'bg-slate-50'}`}
                  style={f ? { background: f.color, color: '#1d2330' } : undefined}
                >
                  {f && <Check className="size-4 text-emerald-700" aria-hidden="true" />}
                  {visibles[palabra] || palabra}
                </li>
              );
            })}
          </ul>
          <Boton variante="fantasma" className="mt-3" onClick={() => setFase('fin')}>
            Terminar
          </Boton>
        </div>
      </div>
    </div>
  );
}
