import { useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { LayoutGrid } from 'lucide-react';
import Boton from '../../../ui/componentes/Boton.jsx';
import { Retroalimentacion } from '../../../ui/componentes/Comunes.jsx';
import Confetti from '../../../ui/componentes/Confetti.jsx';
import { sonar } from '../../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from '../../games/comun.jsx';
import { AvisoJuego, AyudasJuego, EstilosArcade, esTactil, prefiereReducido, useTeclado, vibrar } from './arcade.jsx';
import { mediaSegundos, puntosAcierto, vidasDe } from '../../../dominio/lecciones/arcadeLogica.js';
import { mezclar } from '../../../dominio/comun/utilidades.js';

/**
 * Clasificar arrastrando tarjetas a sus cajas (useDrag de @use-gesture: dedo, lápiz y mouse por igual).
 * Alternativa accesible: tocar una tarjeta y luego tocar la caja (también con teclado: Enter para
 * elegir la tarjeta y 1-4 o Enter sobre la caja para soltarla).
 *
 * Modo arcade: cada tarjeta se comprueba al soltarla. Bien → se queda en la caja (+puntos, racha).
 * Mal → la caja tiembla, la tarjeta vuelve, −1 vida (3 por defecto, `vidas` opcional) y se puede
 * reintentar. `aciertos` = tarjetas clasificadas bien al primer intento (de `total` = tarjetas).
 * Campo opcional por elemento: `explicacion` (se muestra si se coloca mal).
 */
export default function Classify({ actividad, onComplete }) {
  const elementos = useMemo(() => mezclar(actividad.elementos.map((e, id) => ({ ...e, id }))), [actividad]);
  const categorias = actividad.categorias;
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);
  const maxVidas = vidasDe(actividad);
  const conVidas = maxVidas != null;

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [ubicacion, setUbicacion] = useState({}); // id -> categoriaId (solo las bien colocadas)
  const [falladas, setFalladas] = useState({}); // id -> nº de intentos fallidos
  const [seleccion, setSeleccion] = useState(null);
  const [arrastre, setArrastre] = useState(null); // { id, x, y }
  const [sobre, setSobre] = useState(null); // categoría bajo el puntero al arrastrar
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aviso, setAviso] = useState(null);
  const [efecto, setEfecto] = useState(null); // { cat, tipo: 'ok'|'mal', n, texto }
  const [confeti, setConfeti] = useState(0);
  const [partida, setPartida] = useState(0);
  const ignorarClick = useRef(false);
  const ultimo = useRef(0);
  const tiempos = useRef([]);
  const efectoN = useRef(0);

  const pendientes = elementos.filter((e) => !ubicacion[e.id]);
  const aciertos = elementos.filter((e) => ubicacion[e.id] && !falladas[e.id]).length;
  const sinVidas = conVidas && vidas <= 0;
  const nombreCat = (id) => categorias.find((c) => c.id === id)?.nombre || id;

  const terminar = () => setTimeout(() => setFase('fin'), reducido ? 300 : 1100);

  const colocar = (id, cat) => {
    if (fase !== 'juego' || sinVidas || ubicacion[id] || cat == null) return;
    const el = elementos.find((e) => e.id === id);
    if (!el) return;
    setSeleccion(null);
    const n = ++efectoN.current;
    setTimeout(() => setEfecto((e) => (e?.n === n ? null : e)), 900);
    if (el.categoria === cat) {
      const ms = performance.now() - ultimo.current;
      ultimo.current = performance.now();
      const primer = !falladas[id];
      const nueva = racha + 1;
      const pts = puntosAcierto({ ms, objetivo: 8000, racha: nueva, primerIntento: primer });
      tiempos.current.push(ms);
      setUbicacion((u) => ({ ...u, [id]: cat }));
      setRacha(nueva);
      setMejorRacha((m) => Math.max(m, nueva));
      setPuntos((p) => p + pts);
      setEfecto({ cat, tipo: 'ok', n, texto: `+${pts}` });
      sonar(nueva > 2 ? 'racha' : 'correcto');
      vibrar(30);
      setAviso({ tipo: 'ok', texto: `¡Bien! «${el.texto}» va en «${nombreCat(cat)}». +${pts}${nueva > 1 ? ` · racha de ${nueva}` : ''}` });
      if (pendientes.length === 1) {
        setConfeti((c) => c + 1);
        terminar();
      } else if (nueva % 4 === 0) setConfeti((c) => c + 1);
    } else {
      setFalladas((f) => ({ ...f, [id]: (f[id] || 0) + 1 }));
      setRacha(0);
      setEfecto({ cat, tipo: 'mal', n });
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      const extra = el.explicacion ? ` ${el.explicacion}` : '';
      if (conVidas) {
        const v = vidas - 1;
        setVidas(v);
        setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : `«${el.texto}» no va en «${nombreCat(cat)}». −1 vida.${extra}` });
      } else setAviso({ tipo: 'mal', texto: `«${el.texto}» no va en «${nombreCat(cat)}». ¡Prueba otra caja!${extra}` });
    }
  };

  const cajaEn = (x, y) => document.elementFromPoint(x, y)?.closest?.('[data-caja]')?.dataset.caja ?? null;

  // Arrastre: se levanta al moverse más de unos píxeles (filterTaps); un toque sin moverse cae en onClick.
  const bind = useDrag(
    ({ args: [id], xy: [x, y], first, last, tap, canceled, event }) => {
      if (tap || fase !== 'juego' || sinVidas || ubicacion[id]) return;
      if (last) {
        const destino = canceled || event?.type === 'pointercancel' ? null : cajaEn(x, y);
        setArrastre(null);
        setSobre(null);
        ignorarClick.current = true;
        setTimeout(() => (ignorarClick.current = false), 0);
        if (destino) colocar(id, destino);
        return;
      }
      if (first) {
        sonar('paso');
        setSeleccion(null);
      }
      setArrastre({ id, x, y });
      setSobre(cajaEn(x, y));
    },
    { pointer: { capture: true, keys: false }, filterTaps: true },
  );

  const tocarTarjeta = (id) => {
    if (ignorarClick.current || fase !== 'juego' || sinVidas || ubicacion[id]) return;
    sonar('click');
    setSeleccion((s) => (s === id ? null : id));
  };

  useTeclado(
    (e) => {
      if (seleccion == null) return;
      const k = /^[1-9]$/.test(e.key) ? Number(e.key) - 1 : -1;
      if (k >= 0 && k < categorias.length) {
        e.preventDefault();
        colocar(seleccion, categorias[k].id);
      } else if (e.key === 'Escape') setSeleccion(null);
    },
    fase === 'juego',
  );

  const reiniciar = () => {
    setUbicacion({});
    setFalladas({});
    setSeleccion(null);
    setPuntos(0);
    setRacha(0);
    setMejorRacha(0);
    setVidas(maxVidas);
    setAviso(null);
    setEfecto(null);
    tiempos.current = [];
    ultimo.current = performance.now();
    setPartida((p) => p + 1);
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={LayoutGrid}
        titulo={actividad.titulo || 'Clasificar'}
        instruccion={actividad.instruccion || 'Arrastra cada tarjeta a la caja donde corresponde.'}
        color="#0891b2"
        reglas={[conVidas ? `${maxVidas} vidas` : 'Sin vidas', `${elementos.length} tarjetas`, 'Arrastra o toca y elige caja', 'Racha = más puntos']}
        onJugar={() => {
          ultimo.current = performance.now();
          setFase('juego');
        }}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={elementos.length}
        puntos={puntos}
        mensaje={sinVidas ? 'Te quedaste sin vidas' : aciertos === elementos.length ? '¡Todo clasificado sin fallos!' : undefined}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: elementos.length,
            detalle: { ubicacion, falladas, puntos, mejorRacha, sinVidas, tiempoMedio: mediaSegundos(tiempos.current) },
          })
        }
      />
    );

  const tarjeta = (e, enCaja = false) => {
    const elegida = seleccion === e.id;
    const fallos = falladas[e.id] || 0;
    return (
      <button
        key={e.id}
        type="button"
        {...(enCaja ? {} : bind(e.id))}
        onClick={() => !enCaja && tocarTarjeta(e.id)}
        disabled={enCaja}
        aria-pressed={enCaja ? undefined : elegida}
        aria-label={enCaja ? `${e.texto}: bien clasificada` : `${e.texto}${elegida ? ' (elegida: ahora toca una caja)' : ''}${fallos ? `, ${fallos} ${fallos === 1 ? 'intento fallido' : 'intentos fallidos'}` : ''}`}
        className={`arc-boton flex min-h-12 items-center gap-2 rounded-2xl border-2 border-b-4 px-3 py-2 text-left font-semibold transition select-none ${
          enCaja
            ? 'arc-acierto w-full cursor-default border-emerald-400 bg-emerald-50 text-emerald-900'
            : `touch-none cursor-grab active:cursor-grabbing ${elegida ? 'arc-brilla -translate-y-0.5 border-marca-500 bg-marca-50 ring-2 ring-marca-300' : 'border-borde bg-superficie hover:-translate-y-0.5 hover:border-marca-400'} ${arrastre?.id === e.id ? 'opacity-30' : ''}`
        }`}
      >
        <span className="text-2xl" aria-hidden="true">
          {e.icono}
        </span>
        <span className="flex-1 text-sm leading-tight sm:text-base">{e.texto}</span>
        {enCaja && (
          <span className="text-emerald-600" aria-hidden="true">
            ✓
          </span>
        )}
      </button>
    );
  };

  const arrastrado = arrastre && elementos.find((e) => e.id === arrastre.id);
  const colocadas = elementos.length - pendientes.length;

  return (
    <div className="tarjeta" key={partida}>
      <EstilosArcade />
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={conVidas ? vidas : null} maxVidas={maxVidas || 3} combo={racha} progreso={`${colocadas}/${elementos.length}`} />

      <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
        <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${(colocadas / elementos.length) * 100}%` }} />
      </div>

      <div className="flex min-h-16 flex-wrap justify-center gap-2 rounded-2xl border-2 border-dashed border-borde bg-slate-50 p-3" aria-label="Tarjetas por clasificar">
        {pendientes.length ? (
          pendientes.map((e) => tarjeta(e))
        ) : (
          <p className="m-auto font-bold text-emerald-700">¡Todas clasificadas!</p>
        )}
      </div>

      <div className={`mt-4 grid gap-3 ${categorias.length === 3 ? 'sm:grid-cols-3' : categorias.length >= 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2'}`}>
        {categorias.map((c, k) => {
          const activa = sobre === c.id || (seleccion !== null && !arrastre);
          const ef = efecto?.cat === c.id ? efecto : null;
          return (
            <div
              key={c.id}
              data-caja={c.id}
              role="button"
              tabIndex={0}
              aria-keyshortcuts={k < 9 ? String(k + 1) : undefined}
              aria-label={`Caja ${c.nombre}${seleccion !== null ? '. Toca para colocar aquí' : ''}`}
              onClick={() => seleccion !== null && colocar(seleccion, c.id)}
              onKeyDown={(ev) => {
                if ((ev.key === 'Enter' || ev.key === ' ') && seleccion !== null) {
                  ev.preventDefault();
                  colocar(seleccion, c.id);
                }
              }}
              className={`arc-boton relative min-h-36 rounded-3xl border-4 border-dashed p-3 transition ${
                ef?.tipo === 'mal' ? 'arc-tiembla border-rose-400 bg-rose-50' : sobre === c.id ? 'scale-[1.02] border-marca-500 bg-marca-100' : activa ? 'border-marca-400 bg-marca-50' : 'border-borde bg-superficie'
              }`}
            >
              <p className="mb-2 flex items-center justify-center gap-2 text-center text-lg font-bold">
                <span aria-hidden="true">{c.icono}</span> {c.nombre}
                {!tactil && k < 9 && (
                  <kbd className="rounded-md border border-borde px-1.5 text-xs font-bold text-suave" aria-hidden="true">
                    {k + 1}
                  </kbd>
                )}
              </p>
              <div className="flex flex-col gap-2">{elementos.filter((e) => ubicacion[e.id] === c.id).map((e) => tarjeta(e, true))}</div>
              {ef?.tipo === 'ok' && <Chispas key={ef.n} x="50%" y="40%" color="#10b981" texto={ef.texto} />}
            </div>
          );
        })}
      </div>

      {arrastrado && (
        <div
          className="pointer-events-none fixed z-50 flex -translate-x-1/2 -translate-y-1/2 rotate-3 items-center gap-2 rounded-2xl border-2 border-marca-400 bg-superficie px-3 py-2 font-semibold shadow-xl"
          style={{ left: arrastre.x, top: arrastre.y }}
          aria-hidden="true"
        >
          <span className="text-2xl">{arrastrado.icono}</span>
          {arrastrado.texto}
        </div>
      )}

      {sinVidas ? (
        <Retroalimentacion tipo="error" titulo="¡Se acabaron las vidas!" accion={<Boton onClick={() => setFase('fin')}>Ver resultado</Boton>} />
      ) : (
        <AvisoJuego
          aviso={aviso}
          porDefecto={seleccion !== null ? 'Ahora toca la caja correcta.' : tactil ? 'Arrastra una tarjeta a su caja (o tócala y luego toca la caja).' : 'Arrastra una tarjeta a su caja, o haz clic en ella y elige la caja.'}
        />
      )}
      <AyudasJuego racha={racha} tactil={tactil} teclas={seleccion !== null ? `Teclas 1-${Math.min(categorias.length, 9)} para elegir caja · Esc para soltar` : 'Tab y Enter para elegir tarjeta'} />
    </div>
  );
}
