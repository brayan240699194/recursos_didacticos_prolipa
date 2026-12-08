import { useMemo, useRef, useState } from 'react';
import { SpellCheck } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from '../games/comun.jsx';
import { AvisoJuego, AyudasJuego, BarraBonus, EstilosArcade, PuntosFlotantes, enBoton, esTactil, prefiereReducido, useTeclado, vibrar } from '../lesson/activities/arcade.jsx';
import { OBJETIVO_RAPIDEZ, mediaSegundos, puntosAcierto, teclaAOpcion, vidasDe } from '../../dominio/lecciones/arcadeLogica.js';

// Completar la letra que falta (b/v, c/s/z, g/j, ll/y, h, r/rr…).
// { tipo: "completar-letra", titulo, instruccion, vidas?, items: [{ plantilla: "_apato", opciones: ["z","s"], respuesta: "z", pista?, regla? }] }
// Cada "_" de la plantilla se reemplaza por la respuesta.
// Modo arcade: 3 vidas (`vidas` opcional), puntos por rapidez y racha. Teclado: 1-9 o la propia letra.

/** Opción que corresponde a la tecla: la letra exacta (b, v, ll…) o su número. */
function opcionDeTecla(tecla, opciones) {
  const t = String(tecla).toLowerCase();
  const exacta = opciones.findIndex((o) => o.toLowerCase() === t);
  if (exacta >= 0) return exacta;
  // una sola opción que empiece por esa letra (p. ej. «l» → «ll» si no existe «l»)
  const empiezan = opciones.map((o, k) => (o.toLowerCase().startsWith(t) && /^\p{L}$/u.test(t) ? k : -1)).filter((k) => k >= 0);
  if (empiezan.length === 1) return empiezan[0];
  return /^[1-9]$/.test(t) ? teclaAOpcion(t, opciones.length) : -1;
}

export default function FillLetter({ actividad, onComplete }) {
  const items = actividad.items;
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);
  const maxVidas = vidasDe(actividad);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [ganados, setGanados] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const [fallos, setFallos] = useState([]);
  const inicio = useRef(0);
  const tiempos = useRef([]);
  const { hablar } = useSpeechSynthesis();
  const item = items[i];
  const palabra = item.plantilla.split('_').join(item.respuesta);
  const ok = eleccion === item.respuesta;
  const partes = item.plantilla.split('_');
  const conVidas = maxVidas != null;
  const sinVidas = conVidas && vidas <= 0;

  const elegir = (op) => {
    if (eleccion || fase !== 'juego') return;
    setEleccion(op);
    const bien = op === item.respuesta;
    if (bien) {
      const ms = performance.now() - inicio.current;
      const nueva = racha + 1;
      const pts = puntosAcierto({ ms, racha: nueva });
      tiempos.current.push(ms);
      setAciertos((a) => a + 1);
      setRacha(nueva);
      setMejorRacha((m) => Math.max(m, nueva));
      setPuntos((p) => p + pts);
      setGanados(pts);
      if (nueva % 3 === 0) setConfeti((c) => c + 1);
      sonar(nueva > 2 ? 'racha' : 'correcto');
      vibrar([30, 30, 60]);
      setAviso({ tipo: 'ok', texto: `¡Correcto! +${pts}${nueva > 1 ? ` · racha de ${nueva}` : ''}` });
    } else {
      setRacha(0);
      setGanados(0);
      setFallos((f) => [...f, { palabra, elegida: op }]);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      if (conVidas) {
        const v = vidas - 1;
        setVidas(v);
        setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : `Era «${item.respuesta}». −1 vida` });
      } else setAviso({ tipo: 'mal', texto: `Era «${item.respuesta}».` });
    }
    hablar(palabra);
  };

  const siguiente = () => {
    if (!eleccion) return;
    if (!sinVidas && i + 1 < items.length) {
      setI(i + 1);
      setEleccion(null);
      setAviso(null);
      setGanados(0);
      inicio.current = performance.now();
    } else setFase('fin');
  };

  useTeclado(
    (e) => {
      if (!eleccion) {
        const k = opcionDeTecla(e.key, item.opciones);
        if (k >= 0) {
          e.preventDefault();
          elegir(item.opciones[k]);
        }
      } else if (e.key === 'Enter' && !enBoton(e)) {
        e.preventDefault();
        siguiente();
      }
    },
    fase === 'juego',
  );

  const reiniciar = () => {
    setI(0);
    setEleccion(null);
    setAciertos(0);
    setPuntos(0);
    setRacha(0);
    setMejorRacha(0);
    setVidas(maxVidas);
    setAviso(null);
    setGanados(0);
    setFallos([]);
    tiempos.current = [];
    inicio.current = performance.now();
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={SpellCheck}
        titulo={actividad.titulo || 'Completa la palabra'}
        instruccion={actividad.instruccion || '¿Qué letra falta? Toca la letra correcta para completar cada palabra.'}
        color="#0f766e"
        reglas={[conVidas ? `${maxVidas} vidas` : 'Sin vidas', `${items.length} palabras`, 'Rápido y en racha = más puntos', ...(tactil ? [] : ['Escribe la letra o usa 1-9'])]}
        onJugar={() => {
          inicio.current = performance.now();
          setFase('juego');
        }}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={items.length}
        puntos={puntos}
        mensaje={sinVidas ? 'Te quedaste sin vidas' : mejorRacha > 2 ? `¡Racha máxima de ${mejorRacha}!` : undefined}
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({ aciertos, total: items.length, detalle: { puntos, mejorRacha, fallos, sinVidas, tiempoMedio: mediaSegundos(tiempos.current) } })
        }
      />
    );

  return (
    <div className="tarjeta">
      <EstilosArcade />
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={conVidas ? vidas : null} maxVidas={maxVidas || 3} combo={racha} progreso={`${i + 1}/${items.length}`} />
      <BarraBonus duracion={OBJETIVO_RAPIDEZ} reinicio={i} activo={!eleccion} reducido={reducido} />

      <div
        key={`i-${i}`}
        className={`arc-entra relative flex flex-col items-center gap-3 rounded-3xl border-2 px-4 py-8 transition-colors ${
          !eleccion ? 'border-borde bg-slate-50' : ok ? 'border-emerald-300 bg-emerald-50' : 'border-rose-300 bg-rose-50'
        }`}
      >
        {item.pista && (
          <p className="text-6xl" aria-hidden="true">
            {item.pista}
          </p>
        )}
        <p
          className="flex flex-wrap items-center justify-center text-4xl font-black tracking-wide sm:text-5xl"
          aria-label={eleccion ? palabra : item.plantilla.split('_').join(' espacio ')}
          style={{ perspective: '400px' }}
        >
          {partes.map((p, k) => (
            <span key={k} className="flex items-center">
              {p}
              {k < partes.length - 1 && (
                <span
                  key={eleccion ? 'lleno' : 'vacio'}
                  className={`mx-1 inline-flex min-w-[1.3em] justify-center rounded-xl border-b-4 px-1.5 ${
                    !eleccion
                      ? 'border-marca-400 bg-marca-50 text-marca-600 motion-safe:animate-pulse'
                      : ok
                        ? 'arc-voltea border-emerald-500 bg-emerald-100 text-emerald-800'
                        : 'arc-voltea border-rose-500 bg-rose-100 text-rose-800'
                  }`}
                >
                  {eleccion ? item.respuesta : '?'}
                </span>
              )}
            </span>
          ))}
        </p>
        {eleccion && <BotonEscuchar texto={palabra} etiqueta="Escuchar palabra" />}
        {eleccion && ok && <PuntosFlotantes key={`g-${i}`} texto={`+${ganados}`} />}
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3" role="group" aria-label="Letras para elegir">
        {item.opciones.map((op, k) => {
          const esCorrecta = eleccion && op === item.respuesta;
          const esMala = eleccion === op && !ok;
          return (
            <button
              key={`${i}-${op}`}
              type="button"
              onClick={() => elegir(op)}
              disabled={Boolean(eleccion)}
              aria-keyshortcuts={`${op.length === 1 ? `${op} ` : ''}${k + 1}`}
              className={`arc-boton arc-entra relative min-h-16 min-w-20 rounded-2xl border-2 border-b-4 px-6 py-3 text-3xl font-black transition ${
                esCorrecta
                  ? 'arc-acierto border-emerald-500 bg-emerald-50 text-emerald-800'
                  : esMala
                    ? 'arc-tiembla border-rose-500 bg-rose-50 text-rose-800'
                    : eleccion
                      ? 'border-borde bg-superficie opacity-50'
                      : 'border-borde bg-superficie hover:-translate-y-0.5 hover:border-marca-400 hover:bg-marca-50 active:translate-y-0.5'
              }`}
              style={{ animationDelay: reducido || eleccion ? undefined : `${k * 60}ms` }}
            >
              {op}
              {!tactil && !eleccion && (
                <span className="absolute top-1 right-1.5 text-[11px] font-bold text-suave" aria-hidden="true">
                  {k + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {eleccion ? (
        <Retroalimentacion
          tipo={ok ? 'ok' : 'error'}
          titulo={ok ? `¡Correcto! Se escribe «${palabra}»` : `Se escribe «${palabra}»`}
          accion={
            <Boton variante={ok ? 'exito' : sinVidas ? 'peligro' : 'primario'} onClick={siguiente} autoFocus>
              {sinVidas || i + 1 >= items.length ? 'Ver resultado' : 'Continuar'}
            </Boton>
          }
        >
          {aviso?.texto && <p className="font-black">{aviso.texto}</p>}
          {item.regla && <p>{item.regla}</p>}
        </Retroalimentacion>
      ) : (
        <AvisoJuego aviso={null} porDefecto={actividad.instruccion || '¿Qué letra falta?'} />
      )}
      <AyudasJuego racha={racha} tactil={tactil} teclas={eleccion ? 'Enter para continuar' : 'Escribe la letra o pulsa 1-9'} />
    </div>
  );
}
