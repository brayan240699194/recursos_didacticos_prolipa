import { useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { sonar } from '../../ui/sonido.js';
import { AvanceAuto, FinJuego, InicioJuego, Marcador } from '../games/comun.jsx';
import { AvisoJuego, AyudasJuego, EstilosArcade, PuntosFlotantes, enBoton, esTactil, prefiereReducido, useTeclado, vibrar } from '../lesson/activities/arcade.jsx';
import { mediaSegundos, puntosAcierto, teclaAOpcion, vidasDe } from '../../dominio/lecciones/arcadeLogica.js';
import { rondasDetective } from '../../dominio/juegos/detectiveLogica.js';

// Detective de ortografía: cada oración trae una palabra mal escrita.
// Rondas que se alternan: «toca la palabra mal escrita» y «¿cómo se escribe bien?».
// { tipo: "detective-ortografia", titulo, instruccion, vidas?, oraciones: [{ frase, bien, mal, otras?, regla? }] }
// (la lógica y el formato están en dominio/juegos/detectiveLogica.js). Teclado: 1-9.

// Tema infantil: violeta «detective» + amarillo lupa. Las palabras y opciones van en colores para tocarlas con gusto.
const ESTILOS_DET = `
.tarjeta.det { background: linear-gradient(160deg, #f5f3ff 0%, #fefce8 60%, #fff7ed 100%); border: 2px solid #ddd6fe; }
:root.oscuro .tarjeta.det { background: linear-gradient(160deg, #211b36 0%, #2a2618 70%, #2a2118 100%); border-color: #4c3a8a; }
.det .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.det .det-titulo { background: #7c3aed; color: #fff; border-radius: 1.25rem; padding: .55rem 1rem; box-shadow: 0 8px 18px -6px #5b21b6; font-size: clamp(1.1rem, 2.4vmin + .4rem, 1.7rem); }
.det .det-marco[data-estado=espera] { background-color: #fff; background-image: radial-gradient(#ddd6fe 1.6px, transparent 1.6px); background-size: 20px 20px; border: 2px solid #a78bfa; box-shadow: 0 11px 24px -9px #8b5cf6; }
:root.oscuro .det .det-marco[data-estado=espera] { background-color: #23262b; background-image: radial-gradient(#3b2f66 1.6px, transparent 1.6px); border-color: #6d4fd1; box-shadow: 0 11px 24px -9px #4c2fa6; }
.det .det-marco[data-estado=ok] { background: #dcfce7; border: 2px solid #22c55e; box-shadow: 0 11px 24px -9px #16a34a; }
.det .det-marco[data-estado=mal] { background: #ffe4e6; border: 2px solid #f43f5e; box-shadow: 0 11px 24px -9px #e11d48; }
:root.oscuro .det .det-marco[data-estado=ok] { background: #12301f; } :root.oscuro .det .det-marco[data-estado=mal] { background: #3a1620; }
.det .det-marco p { font-size: clamp(1.6rem, 3.6vmin + .5rem, 2.8rem); }
.det .det-pal, .det .det-op:not(:disabled) { --k: #7c3aed; border-color: var(--k); background: color-mix(in srgb, var(--k) 14%, var(--color-superficie)); box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 70%, transparent); }
.det .det-pal { font-size: clamp(1.5rem, 3.4vmin + .4rem, 2.6rem); }
/* Las palabras de la oración van todas del mismo color para que se lea como una frase; los colores son solo para las opciones. */
.det .det-op:nth-child(5n+2) { --k: #f97316; } .det .det-op:nth-child(5n+3) { --k: #0ea5e9; }
.det .det-op:nth-child(5n+4) { --k: #22c55e; } .det .det-op:nth-child(5n+5) { --k: #ec4899; }
.det .det-pal { --k: #7c3aed; background: var(--color-superficie); }
.det .det-marco > div:first-child { column-gap: .45rem; row-gap: 1rem; }
.det .det-pal:hover, .det .det-op:not(:disabled):hover { transform: translateY(-3px); background: color-mix(in srgb, var(--k) 26%, var(--color-superficie)); }
.det .det-pal:active, .det .det-op:not(:disabled):active { transform: translateY(2px); box-shadow: none; }
.det .det-op { font-size: clamp(1.8rem, 3.4vmin + .6rem, 2.8rem); border-bottom-width: 5px; }
/* Pantalla completa: la tarjeta toma todo el alto libre y el recuadro de la oración se estira */
.modo-juego > .tarjeta.det { --alto-juego: calc(100dvh - 7.5rem); height: var(--alto-juego); min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.ajuste-caja > .modo-juego > .tarjeta.det { height: 100% !important; min-height: 0 !important; justify-content: flex-start !important; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.det { background: linear-gradient(160deg, #f5f3ff 0%, #fefce8 60%, #fff7ed 100%) !important; border: 2px solid #ddd6fe !important; border-radius: 1.5rem; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.det { background: linear-gradient(160deg, #211b36 0%, #2a2618 70%, #2a2118 100%) !important; border-color: #4c3a8a !important; }
.det .det-marco { flex: 1 1 auto; min-height: 0; justify-content: center; align-content: center; overflow: auto; }
.det .det-titulo { flex-shrink: 0; }
@media (max-width: 640px) {
  .tarjeta.det { padding: .5rem; border-width: 2px; }
  .vista-completa .ajuste-caja > .modo-juego > .tarjeta.det { border-radius: 0; border-width: 0 !important; }
  .det .det-marco { padding: 1rem .5rem; border-width: 2px; gap: 1rem; }
  .det .det-marco > div:first-child { column-gap: .4rem; row-gap: 1rem; }
  .det .det-marco > p { gap: .5rem .5rem; }
  .det .det-pal { font-size: clamp(1.4rem, 6.8vw, 2.2rem); padding: .45rem .65rem; border-radius: .9rem; }
  .det .det-marco p { font-size: clamp(1.7rem, 8.5vw, 2.6rem); }
  .det .det-op { flex: 1 1 40%; min-height: 4.5rem; font-size: clamp(1.8rem, 9vw, 2.8rem); }
  .det .det-titulo { font-size: clamp(1.15rem, 5.5vw, 1.6rem); padding: .7rem 1rem; }
}
`;

export default function DetectiveOrtografia({ actividad, onComplete }) {
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);
  const maxVidas = vidasDe(actividad);
  const conVidas = maxVidas != null;
  const [partida, setPartida] = useState(0); // cambia al repetir: baraja otra vez
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rondas = useMemo(() => rondasDetective(actividad), [actividad, partida]);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null); // índice de la palabra o de la opción elegida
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
  const total = rondas.length;
  const r = rondas[i];
  const respondida = eleccion !== null;
  const ok = respondida && eleccion === (r.modo === 'tocar' ? r.objetivo : r.correcta);
  const sinVidas = conVidas && vidas <= 0;
  const nOpciones = r ? (r.modo === 'tocar' ? r.partes.length : r.opciones.length) : 0;

  const elegir = (k) => {
    if (respondida || fase !== 'juego') return;
    setEleccion(k);
    const bien = k === (r.modo === 'tocar' ? r.objetivo : r.correcta);
    if (bien) {
      const ms = performance.now() - inicio.current;
      const nueva = racha + 1;
      const pts = puntosAcierto({ racha: nueva });
      tiempos.current.push(ms);
      setAciertos((a) => a + 1);
      setRacha(nueva);
      setMejorRacha((m) => Math.max(m, nueva));
      setPuntos((p) => p + pts);
      setGanados(pts);
      if (nueva % 3 === 0) setConfeti((c) => c + 1);
      sonar(nueva > 2 ? 'racha' : 'correcto');
      vibrar([30, 30, 60]);
      setAviso({ tipo: 'ok', texto: `¡Correcto!${nueva > 1 ? ` · racha de ${nueva}` : ''}` });
    } else {
      setRacha(0);
      setGanados(0);
      const elegida = r.modo === 'tocar' ? r.partes[k].solo : r.opciones[k];
      setFallos((f) => [...f, { palabra: r.bien, elegida }]);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      if (conVidas) {
        const v = vidas - 1;
        setVidas(v);
        setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : '−1 vida' });
      } else setAviso({ tipo: 'mal', texto: 'Casi. Mira cómo se escribe bien.' });
    }
    hablar(r.frase);
  };

  const siguiente = () => {
    if (!respondida) return;
    if (!sinVidas && i + 1 < total) {
      setI(i + 1);
      setEleccion(null);
      setAviso(null);
      setGanados(0);
      inicio.current = performance.now();
    } else setFase('fin');
  };

  useTeclado(
    (e) => {
      if (!respondida) {
        const k = teclaAOpcion(e.key, nOpciones);
        if (k >= 0) {
          e.preventDefault();
          elegir(k);
        }
      } else if (e.key === 'Enter' && !enBoton(e)) {
        e.preventDefault();
        siguiente();
      }
    },
    fase === 'juego',
  );

  const reiniciar = () => {
    setPartida((p) => p + 1);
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

  if (!total)
    return (
      <div className="tarjeta text-center">
        <p className="font-bold">Esta actividad todavía no tiene oraciones válidas.</p>
        <button type="button" className="mt-3 font-extrabold text-marca-700 underline" onClick={() => onComplete({ aciertos: 1, total: 1 })}>
          Saltar
        </button>
      </div>
    );

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Search}
        titulo={actividad.titulo || 'Detective de ortografía'}
        instruccion={actividad.instruccion || 'Encuentra la palabra mal escrita y descubre cómo se escribe bien.'}
        color="#be123c"
        reglas={[conVidas ? `${maxVidas} vidas` : 'Sin vidas', `${total} oraciones`, 'Varias seguidas = más puntos', ...(tactil ? [] : ['Usa las teclas 1-9'])]}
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
        total={total}
        puntos={puntos}
        mensaje={sinVidas ? 'Te quedaste sin vidas' : mejorRacha > 2 ? `¡Racha máxima de ${mejorRacha}!` : undefined}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos, mejorRacha, fallos, sinVidas, tiempoMedio: mediaSegundos(tiempos.current) } })}
      />
    );

  const colorMarco = !respondida ? 'border-borde bg-slate-50' : ok ? 'border-emerald-300 bg-emerald-50' : 'border-rose-300 bg-rose-50';
  const fraseBien = r.frase;

  return (
    <div className="tarjeta det">
      <EstilosArcade />
      <style>{ESTILOS_DET}</style>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={conVidas ? vidas : null} maxVidas={maxVidas || 3} combo={racha} progreso={`${i + 1}/${total}`} />

      <p className="det-titulo mb-2 text-center text-lg font-black text-marca-700">{r.modo === 'tocar' ? 'Toca la palabra mal escrita' : '¿Cómo se escribe bien?'}</p>

      <div key={`i-${i}`} data-estado={!respondida ? 'espera' : ok ? 'ok' : 'mal'} className={`det-marco arc-entra relative flex flex-col items-center gap-3 rounded-3xl border-2 px-4 py-8 transition-colors ${colorMarco}`}>
        {respondida ? (
          <p className="text-center text-2xl font-black sm:text-3xl" aria-label={fraseBien}>
            {fraseBien}
          </p>
        ) : r.modo === 'tocar' ? (
          <div className="flex flex-wrap justify-center gap-x-2 gap-y-3" role="group" aria-label="Palabras de la oración">
            {r.partes.map((p, k) => (
              <button
                key={k}
                type="button"
                onClick={() => elegir(k)}
                aria-keyshortcuts={k < 9 ? String(k + 1) : undefined}
                className="arc-boton det-pal relative rounded-xl border-2 border-b-4 border-borde bg-superficie px-3 py-2 text-2xl font-black transition hover:-translate-y-0.5 hover:border-marca-400 hover:bg-marca-50 active:translate-y-0.5 sm:text-3xl"
              >
                {p.t}
                {!tactil && k < 9 && (
                  <span className="absolute top-0.5 right-1 text-[10px] font-bold text-suave" aria-hidden="true">
                    {k + 1}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-center text-2xl font-black sm:text-3xl">
            {r.partes.map((p, k) => (
              <span key={k} className={p.mal ? 'rounded-xl bg-rose-100 px-2 text-rose-700 underline decoration-wavy' : undefined}>
                {p.t}
              </span>
            ))}
          </p>
        )}
        {respondida && <BotonEscuchar texto={r.frase} etiqueta="Escuchar la oración" />}
        {respondida && ok && <PuntosFlotantes key={`g-${i}`} texto="¡Bien!" />}
      </div>

      {r.modo === 'elegir' && (
        <div className="mt-6 flex flex-wrap justify-center gap-3" role="group" aria-label="Opciones">
          {r.opciones.map((op, k) => {
            const esCorrecta = respondida && k === r.correcta;
            const esMala = respondida && eleccion === k && !ok;
            return (
              <button
                key={`${i}-${op}`}
                type="button"
                onClick={() => elegir(k)}
                disabled={respondida}
                aria-keyshortcuts={String(k + 1)}
                className={`arc-boton det-op arc-entra relative min-h-16 min-w-28 rounded-2xl border-2 border-b-4 px-6 py-3 text-3xl font-black transition ${
                  esCorrecta
                    ? 'arc-acierto border-emerald-500 bg-emerald-50 text-emerald-800'
                    : esMala
                      ? 'arc-tiembla border-rose-500 bg-rose-50 text-rose-800'
                      : respondida
                        ? 'border-borde bg-superficie opacity-50'
                        : 'border-borde bg-superficie hover:-translate-y-0.5 hover:border-marca-400 hover:bg-marca-50 active:translate-y-0.5'
                }`}
                style={{ animationDelay: reducido || respondida ? undefined : `${k * 60}ms` }}
              >
                {op}
                {!tactil && !respondida && (
                  <span className="absolute top-1 right-1.5 text-[11px] font-bold text-suave" aria-hidden="true">
                    {k + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {respondida ? (
        <Retroalimentacion
          tipo={ok ? 'ok' : 'error'}
          titulo={ok ? `¡Correcto! Se escribe «${r.bien}»` : `Se escribe «${r.bien}»`}
          accion={
            <AvanceAuto ultima={sinVidas || i + 1 >= total} ms={ok ? 2400 : 3800} onAvanzar={siguiente} />
          }
        >
          {aviso?.texto && <p className="font-black">{aviso.texto}</p>}
          {r.regla && <p>{r.regla}</p>}
        </Retroalimentacion>
      ) : (
        <AvisoJuego aviso={null} porDefecto={actividad.instruccion || 'Lee con calma, palabra por palabra.'} />
      )}
      <AyudasJuego racha={racha} tactil={tactil} teclas={respondida ? 'Enter para continuar' : 'Pulsa 1-9 para elegir'} />
    </div>
  );
}
