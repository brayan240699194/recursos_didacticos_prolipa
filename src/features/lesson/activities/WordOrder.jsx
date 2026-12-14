import { useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Blocks, Undo2 } from 'lucide-react';
import Boton from '../../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../../ui/componentes/Comunes.jsx';
import Confetti from '../../../ui/componentes/Confetti.jsx';
import { useSpeechSynthesis } from '../../../ui/hooks/useSpeechSynthesis.js';
import { normalizar } from '../../../dominio/comun/texto.js';
import { sonar } from '../../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from '../../games/comun.jsx';
import { AvisoJuego, AyudasJuego, EstilosArcade, PuntosFlotantes, enBoton, esTactil, useTeclado, vibrar } from './arcade.jsx';
import { indiceInsercion, insertarEn, moverEn, palabrasEnSuLugar, puntosAcierto, vidasDe } from '../../../dominio/lecciones/arcadeLogica.js';
import { mezclar } from '../../../dominio/comun/utilidades.js';

/**
 * Construir una frase con fichas de palabras (formación de oraciones en inglés/español).
 * Tocar una ficha la agrega al final (o la devuelve); arrastrarla (useDrag) la coloca en cualquier
 * posición y permite reordenar. Teclado: flechas ←/→ sobre una ficha de la frase para moverla,
 * Retroceso para quitar la última y Enter para comprobar.
 * Modo arcade: 3 vidas (`vidas` opcional); cada comprobación fallida resta una y marca en verde las
 * palabras que ya están en su lugar. `aciertos` como siempre: 1 al primer intento, 0.5 después
 * (0 si se acaban las vidas), de `total` 1.
 */

// Estilo infantil de «Ordenar palabras» (rosa + amarillo). Las palabras van del mismo color para que se lean como frase.
const ESTILOS_ORDENAR = `
.tarjeta.ki-ordenar, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-ordenar { background: linear-gradient(160deg, #fce7f3 0%, #fef9c3 60%, #fdf2f8 100%) !important; border: 2px solid #f9a8d4 !important; }
:root.oscuro .tarjeta.ki-ordenar, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-ordenar { background: linear-gradient(160deg, #2a1322 0%, #2a1f1a 60%, #1f1520 100%) !important; border-color: #9d174d !important; }
.ki-ordenar span.tabular-nums.font-extrabold { background: #fff; color: #3730a3; box-shadow: inset 0 0 0 2px #c7d2fe; border-radius: 999px; padding: .05rem .6rem; font-weight: 900; }
.ki-ordenar .chip { background: #fff; color: #3730a3; box-shadow: inset 0 0 0 2px #c7d2fe; font-weight: 900; }
.ki-ordenar .ki-wo-cons { background: #be185d; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #9d174d; padding: .55rem .8rem; text-align: center; font-weight: 900; font-size: 1.15rem; animation: wo-baja .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-ordenar .ki-wo-zona { border: 4px dashed #f472b6; background: var(--color-superficie); border-radius: 1.5rem; box-shadow: 0 10px 22px -8px #f9a8d4; min-height: 6.5rem; }
:root.oscuro .ki-ordenar .ki-wo-zona { border-color: #be185d; box-shadow: 0 10px 22px -8px #831843; }
.ki-ordenar .ki-wo-zona.ki-ok { border: 2px solid #22c55e; background: #dcfce7; box-shadow: 0 10px 22px -8px #15803d; }
.ki-ordenar .ki-wo-zona.ki-mal { border-style: solid; border-color: #fb7185; }
:root.oscuro .ki-ordenar .ki-wo-zona.ki-ok { background: #052e16; }
.ki-ordenar :is(.ki-wo-ficha, .ki-wo-banco) { border: 2px solid #db2777; border-radius: 1rem; font-weight: 900; font-size: 1.3rem; color: var(--color-tinta); box-shadow: 0 8px 18px -6px #9d174d; }
.ki-ordenar .ki-wo-banco:not(.ki-usada) { background: color-mix(in srgb, #db2777 14%, var(--color-superficie)); animation: wo-pop .4s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-ordenar .ki-wo-banco:nth-child(2) { animation-delay: .05s; } .ki-ordenar .ki-wo-banco:nth-child(3) { animation-delay: .1s; } .ki-ordenar .ki-wo-banco:nth-child(4) { animation-delay: .15s; } .ki-ordenar .ki-wo-banco:nth-child(n+5) { animation-delay: .2s; }
.ki-ordenar .ki-wo-banco:not(:disabled):active { transform: translateY(4px); box-shadow: none; }
.ki-ordenar .ki-wo-banco.ki-usada { border: 3px dashed #f9a8d4; background: transparent; box-shadow: none; }
.ki-ordenar .ki-wo-ficha { background: #fff; }
:root.oscuro .ki-ordenar .ki-wo-ficha { background: #3b1830; }
.ki-ordenar .ki-wo-ficha.ki-ok { background: #15803d; border-color: #15803d; color: #fff; box-shadow: 0 8px 18px -6px #15803d; }
.ki-ordenar .ki-wo-ficha.ki-mal { background: #ffe4e6; border-color: #e11d48; color: #881337; box-shadow: 0 8px 18px -6px #be123c; }
:root.oscuro .ki-ordenar .ki-wo-ficha.ki-mal { background: #4c0519; color: #fecdd3; }
@keyframes wo-pop { from { opacity: 0; transform: scale(.8) translateY(10px); } 70% { opacity: 1; transform: scale(1.05); } }
@keyframes wo-baja { from { opacity: 0; transform: translateY(-12px) scale(.97); } }
@media (max-width: 640px) { .modo-juego > .tarjeta.ki-ordenar { padding: .5rem; border-width: 2px !important; } .ki-ordenar :is(.ki-wo-ficha, .ki-wo-banco) { font-size: 1.15rem; } }
@media (prefers-reduced-motion: reduce) { .ki-ordenar :is(.ki-wo-cons, .ki-wo-banco) { animation: none; } }
`;

export default function WordOrder({ actividad, onComplete }) {
  const palabras = useMemo(() => {
    const base = actividad.frase.split(/\s+/).map((texto, id) => ({ id, texto }));
    let m = mezclar(base);
    // evita que salga ya ordenada
    for (let k = 0; k < 5 && m.every((p, i) => p.id === i); k++) m = mezclar(base);
    return m;
  }, [actividad.frase]);
  const tactil = useMemo(esTactil, []);
  const maxVidas = vidasDe(actividad);
  const conVidas = maxVidas != null;
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [elegidas, setElegidas] = useState([]);
  const [resultado, setResultado] = useState(null); // null | 'ok' | 'error'
  const [intentos, setIntentos] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [puntos, setPuntos] = useState(0);
  const [ganados, setGanados] = useState(0);
  const [marcas, setMarcas] = useState(null); // bool[] por posición tras un intento fallido
  const [aviso, setAviso] = useState(null);
  const [arrastre, setArrastre] = useState(null); // { id, origen: 'banco'|'frase', x, y }
  const [cursor, setCursor] = useState(null); // { indice, x, top, alto } (relativo a la zona de la frase)
  const [partida, setPartida] = useState(0);
  const zonaRef = useRef(null);
  const ignorarClick = useRef(false);
  const inicio = useRef(0);
  const { hablar } = useSpeechSynthesis();
  const lang = actividad.idioma || 'en-US';
  const sinVidas = conVidas && vidas <= 0;
  const bloqueado = resultado === 'ok' || sinVidas;

  const textoDe = (id) => palabras.find((p) => p.id === id).texto;
  const respuesta = elegidas.map(textoDe).join(' ');

  const cambiar = (fn) => {
    if (bloqueado) return;
    setElegidas(fn);
    setResultado(null);
    setMarcas(null);
    setAviso(null);
  };

  const comprobar = () => {
    if (bloqueado || resultado === 'error' || elegidas.length !== palabras.length) return;
    const ok = normalizar(respuesta) === normalizar(actividad.frase);
    const n = intentos + 1;
    setIntentos(n);
    if (ok) {
      const pts = puntosAcierto({ ms: performance.now() - inicio.current, objetivo: 4000 + palabras.length * 1500, primerIntento: n === 1 });
      setPuntos((p) => p + pts);
      setGanados(pts);
      setResultado('ok');
      sonar('victoria');
      vibrar([30, 30, 60]);
      setAviso({ tipo: 'ok', texto: `¡Frase correcta!` });
      hablar(actividad.frase, { lang });
    } else {
      const m = palabrasEnSuLugar(elegidas.map(textoDe), actividad.frase, normalizar);
      const bien = m.filter(Boolean).length;
      setMarcas(m);
      setResultado('error');
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      if (conVidas) {
        const v = vidas - 1;
        setVidas(v);
        setAviso({ tipo: 'mal', texto: v <= 0 ? '¡Se acabaron las vidas!' : `${bien} de ${palabras.length} palabras en su lugar. −1 vida` });
      } else setAviso({ tipo: 'mal', texto: `${bien} de ${palabras.length} palabras en su lugar.` });
    }
  };

  /** Dónde caería la ficha: índice de inserción y posición del cursor, o null si está fuera de la frase. */
  const calcularDestino = (id, x, y) => {
    const zona = zonaRef.current;
    if (!zona) return null;
    const z = zona.getBoundingClientRect();
    const margen = 28;
    if (x < z.left - margen || x > z.right + margen || y < z.top - margen || y > z.bottom + margen) return null;
    const fichas = [...zona.querySelectorAll('[data-ficha]')].filter((el) => Number(el.dataset.ficha) !== id);
    const cajas = fichas.map((el) => el.getBoundingClientRect());
    const indice = indiceInsercion(cajas, x, y);
    const ref = cajas[indice] || cajas[cajas.length - 1];
    if (!ref) return { indice: 0, x: 12, top: 12, alto: 44 };
    const cx = cajas[indice] ? ref.left - 5 : ref.right + 5;
    return { indice, x: cx - z.left, top: ref.top - z.top, alto: ref.height };
  };

  const bind = useDrag(
    ({ args: [id, origen], xy: [x, y], first, last, tap, canceled, event }) => {
      if (tap || bloqueado || fase !== 'juego') return;
      if (last) {
        const destino = canceled || event?.type === 'pointercancel' ? null : calcularDestino(id, x, y);
        setArrastre(null);
        setCursor(null);
        ignorarClick.current = true;
        setTimeout(() => (ignorarClick.current = false), 0);
        if (destino) {
          sonar('click');
          cambiar((e) => (origen === 'frase' ? moverEn(e, e.indexOf(id), destino.indice) : insertarEn(e, id, destino.indice)));
        } else if (origen === 'frase' && !canceled) {
          sonar('paso');
          cambiar((e) => e.filter((x2) => x2 !== id));
        }
        return;
      }
      if (first) sonar('paso');
      setArrastre({ id, origen, x, y });
      setCursor(calcularDestino(id, x, y));
    },
    { pointer: { capture: true, keys: false }, filterTaps: true },
  );

  const tocarBanco = (id) => {
    if (ignorarClick.current || bloqueado) return;
    sonar('click');
    cambiar((e) => (e.includes(id) ? e : [...e, id]));
  };
  const tocarFrase = (id) => {
    if (ignorarClick.current || bloqueado) return;
    sonar('paso');
    cambiar((e) => e.filter((x) => x !== id));
  };

  useTeclado(
    (e) => {
      if (e.key === 'Enter' && !enBoton(e)) {
        if (resultado === 'ok' || sinVidas) setFase('fin');
        else comprobar();
      } else if (e.key === 'Backspace' && !enBoton(e) && elegidas.length) {
        e.preventDefault();
        cambiar((l) => l.slice(0, -1));
      }
    },
    fase === 'juego',
  );

  const moverConTeclado = (ev, id) => {
    const k = elegidas.indexOf(id);
    const d = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0;
    if (!d || bloqueado) return;
    ev.preventDefault();
    const a = k + d;
    if (a < 0 || a >= elegidas.length) return;
    sonar('paso');
    cambiar((l) => moverEn(l, k, a));
    requestAnimationFrame(() => zonaRef.current?.querySelector(`[data-ficha="${id}"]`)?.focus());
  };

  const reiniciar = () => {
    setElegidas([]);
    setResultado(null);
    setIntentos(0);
    setVidas(maxVidas);
    setPuntos(0);
    setGanados(0);
    setMarcas(null);
    setAviso(null);
    inicio.current = performance.now();
    setPartida((p) => p + 1);
    setFase('juego');
  };

  const valor = resultado === 'ok' ? (intentos === 1 ? 1 : 0.5) : 0;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Blocks}
        titulo={actividad.titulo || 'Ordena la frase'}
        instruccion={actividad.instruccion || 'Toca o arrastra las palabras para formar la frase en el orden correcto.'}
        color="#ea580c"
        reglas={[conVidas ? `${maxVidas} vidas` : 'Sin vidas', `${palabras.length} palabras`, 'Arrastra para reordenar', 'Al primer intento = más puntos']}
        onJugar={() => {
          inicio.current = performance.now();
          setFase('juego');
        }}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={resultado === 'ok' ? 1 : 0}
        total={1}
        puntos={puntos}
        mensaje={resultado === 'ok' ? (intentos === 1 ? '¡Al primer intento!' : `¡Lo lograste en ${intentos} intentos!`) : `La frase era: «${actividad.frase}»`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos: valor, total: 1, detalle: { intentos, puntos, sinVidas } })}
      />
    );

  const completa = elegidas.length === palabras.length;

  return (
    <div className="tarjeta ki-ordenar" key={partida}>
      <EstilosArcade />
      <style>{ESTILOS_ORDENAR}</style>
      <Confetti activo={resultado === 'ok'} />
      <Marcador puntos={puntos} vidas={conVidas ? vidas : null} maxVidas={maxVidas || 3} progreso={`${elegidas.length}/${palabras.length}`} />

      {actividad.instruccion && <p className="ki-wo-cons mb-3 font-semibold text-suave">{actividad.instruccion}</p>}
      {actividad.traduccion && (
        <p className="mb-4 flex flex-wrap items-center gap-2 text-lg">
          <span className="chip bg-marca-100 text-marca-700">Significa</span> «{actividad.traduccion}»
          <BotonEscuchar texto={actividad.traduccion} etiqueta="Escuchar significado" />
        </p>
      )}

      <div
        ref={zonaRef}
        className={`ki-wo-zona relative flex min-h-24 flex-wrap items-center gap-2 rounded-2xl border-2 p-3 transition-colors ${resultado === 'ok' ? 'ki-ok' : resultado === 'error' ? 'ki-mal' : ''} ${
          resultado === 'ok'
            ? 'arc-acierto border-emerald-400 bg-emerald-50'
            : resultado === 'error'
              ? 'arc-tiembla border-rose-300 bg-rose-50'
              : cursor
                ? 'border-marca-400 bg-marca-50'
                : 'border-dashed border-borde bg-slate-50'
        }`}
        aria-label="Tu frase"
        aria-live="polite"
        lang={lang}
      >
        {!elegidas.length && <p className="pointer-events-none m-auto text-center font-bold text-suave">{tactil ? 'Toca o arrastra las palabras aquí' : 'Haz clic o arrastra las palabras aquí'}</p>}
        {elegidas.map((id, k) => {
          const marca = marcas?.[k];
          return (
            <button
              key={id}
              type="button"
              data-ficha={id}
              disabled={bloqueado}
              {...bind(id, 'frase')}
              onClick={() => tocarFrase(id)}
              onKeyDown={(ev) => moverConTeclado(ev, id)}
              aria-label={`${textoDe(id)}, posición ${k + 1}${marca === true ? ', en su lugar' : marca === false ? ', fuera de lugar' : ''}. Toca para quitar; flechas para mover`}
              className={`ki-wo-ficha ${resultado === 'ok' || marca === true ? 'ki-ok' : marca === false ? 'ki-mal' : ''} arc-boton animate-pop min-h-12 rounded-xl border-2 border-b-4 px-4 py-2 text-lg font-semibold transition select-none disabled:cursor-default ${bloqueado ? '' : 'touch-none cursor-grab active:cursor-grabbing'} ${
                resultado === 'ok'
                  ? 'border-emerald-500 bg-emerald-100 text-emerald-900'
                  : marca === true
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : marca === false
                      ? 'border-rose-400 bg-rose-50 text-rose-900'
                      : 'border-marca-300 bg-marca-50 text-tinta'
              } ${arrastre?.id === id ? 'opacity-30' : ''}`}
            >
              {textoDe(id)}
            </button>
          );
        })}
        {cursor && (
          <span
            className="pointer-events-none absolute w-1 rounded-full bg-marca-500 motion-safe:animate-pulse"
            style={{ left: cursor.x - 2, top: cursor.top, height: cursor.alto }}
            aria-hidden="true"
          />
        )}
        {resultado === 'ok' && <PuntosFlotantes texto="¡Bien!" />}
      </div>

      <div className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Palabras disponibles" lang={lang}>
        {palabras.map((p) => {
          const usada = elegidas.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              disabled={usada || bloqueado}
              {...(usada ? {} : bind(p.id, 'banco'))}
              onClick={() => tocarBanco(p.id)}
              aria-label={usada ? `${p.texto} (ya usada)` : p.texto}
              className={`ki-wo-banco ${usada ? 'ki-usada' : ''} arc-boton min-h-12 rounded-xl border-2 border-b-4 px-4 py-2 text-lg font-semibold transition select-none ${
                usada
                  ? 'border-slate-200 bg-slate-200 text-transparent'
                  : `border-borde bg-superficie hover:-translate-y-0.5 hover:border-marca-400 ${bloqueado ? '' : 'touch-none cursor-grab active:cursor-grabbing'}`
              } ${arrastre?.id === p.id ? 'opacity-30' : ''}`}
            >
              {p.texto}
            </button>
          );
        })}
      </div>

      {arrastre && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 -rotate-2 rounded-xl border-2 border-b-4 border-marca-500 bg-superficie px-4 py-2 text-lg font-semibold shadow-xl"
          style={{ left: arrastre.x, top: arrastre.y }}
          aria-hidden="true"
        >
          {textoDe(arrastre.id)}
        </div>
      )}

      {resultado === 'ok' ? (
        <Retroalimentacion
          tipo="ok"
          titulo={intentos === 1 ? `¡Frase correcta al primer intento!` : `¡Frase correcta!`}
          accion={
            <div className="flex gap-2">
              <BotonEscuchar texto={actividad.frase} lang={lang} />
              <Boton variante="exito" onClick={() => setFase('fin')} autoFocus>
                Continuar
              </Boton>
            </div>
          }
        />
      ) : sinVidas ? (
        <Retroalimentacion
          tipo="error"
          titulo="¡Se acabaron las vidas!"
          accion={
            <Boton variante="peligro" onClick={() => setFase('fin')} autoFocus>
              Ver resultado
            </Boton>
          }
        >
          <p>
            La frase correcta es: <span lang={lang}>«{actividad.frase}»</span>
          </p>
        </Retroalimentacion>
      ) : (
        <>
          <div className="mt-6 flex gap-2">
            <Boton variante="secundario" tamano="lg" onClick={() => cambiar(() => [])} disabled={!elegidas.length} aria-label="Quitar todas las palabras">
              <Undo2 className="size-5" aria-hidden="true" />
            </Boton>
            <Boton className={`flex-1 ${completa && !resultado ? 'arc-brilla' : ''}`} tamano="lg" disabled={!completa || resultado === 'error'} onClick={comprobar}>
              Comprobar
            </Boton>
          </div>
          <AvisoJuego aviso={aviso} porDefecto={completa ? '¡Lista! Comprueba tu frase.' : ''} />
          {resultado === 'error' && <p className="text-center text-sm font-bold text-suave">Mueve las palabras en rojo y vuelve a comprobar.</p>}
        </>
      )}
      <AyudasJuego tactil={tactil} teclas="Enter: comprobar · ←/→: mover ficha · Retroceso: quitar" />
    </div>
  );
}
