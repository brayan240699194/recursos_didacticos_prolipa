import { useEffect, useMemo, useRef, useState } from 'react';
import { PenLine, Pencil, Snail, Volume2 } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { Retroalimentacion } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador } from '../games/comun.jsx';
import { AyudasJuego, EstilosArcade, PuntosFlotantes, esTactil, vibrar } from '../lesson/activities/arcade.jsx';
import { medallaDe, puntosAcierto } from '../../dominio/lecciones/arcadeLogica.js';
import { diffLetras, pistaDeError } from '../../dominio/ortografia/ortografia.js';

// Dictado: la voz dice una palabra/frase y el niño la escribe. Se evalúa letra por letra
// (tildes, mayúsculas y signos cuentan). Dos intentos por ítem.
// { tipo: "dictado", titulo, instruccion, idioma, items: [{ texto, pista? }] }
//
// Modo arcade SIN vidas: los dos intentos por palabra ya cumplen ese papel, y cortar el dictado a la
// mitad dejaría palabras sin practicar. En su lugar: medalla por palabra (oro al primer intento,
// plata al segundo), puntos, racha de palabras perfectas y lápices que muestran los intentos que quedan.
// No hay bonus por rapidez: en ortografía importa escribir con calma.
const ESPECIALES = ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', 'Á', 'É', 'Ñ', '¿', '¡'];
const INTENTOS = 2;

/**
 * modo "intento": muestra lo que escribió el niño marcando dónde se equivocó (sin revelar la respuesta).
 * modo "solucion": muestra la forma correcta resaltando las letras que debía corregir.
 */
export function LetrasMarcadas({ letras, modo = 'solucion' }) {
  const visible = (l) => (modo === 'solucion' || l.estado === 'ok' ? l.letra : l.estado === 'mal' ? l.escrita : '_');
  return (
    <span className="inline-flex flex-wrap font-mono text-2xl font-bold sm:text-3xl" aria-label={modo === 'solucion' ? 'Respuesta correcta' : 'Tu respuesta con errores marcados'}>
      {letras.map((l, k) => (
        <span
          key={k}
          className={`${l.letra === ' ' ? 'w-3' : 'min-w-[0.7em] px-px'} ${l.estado === 'ok' ? 'text-emerald-700' : 'rounded bg-rose-100 text-rose-700 underline decoration-2'}`}
        >
          {visible(l)}
        </span>
      ))}
    </span>
  );
}

const MEDALLA = {
  oro: { icono: '🥇', clase: 'bg-amber-100 ring-amber-400', texto: 'perfecta al primer intento' },
  plata: { icono: '🥈', clase: 'bg-slate-100 ring-slate-400', texto: 'correcta al segundo intento' },
  nada: { icono: '✗', clase: 'bg-rose-100 text-rose-700 ring-rose-300', texto: 'por repasar' },
};

export default function Dictation({ actividad, onComplete }) {
  const lang = actividad.idioma || 'es-EC';
  const items = actividad.items;
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [i, setI] = useState(0);
  const [texto, setTexto] = useState('');
  const [intentos, setIntentos] = useState(0);
  const [resultado, setResultado] = useState(null); // { correcto, letras, pista, final }
  const [aciertos, setAciertos] = useState(0);
  const [detalle, setDetalle] = useState([]);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [ganados, setGanados] = useState(0);
  const [confeti, setConfeti] = useState(0);
  const { hablar, soportado, hablando } = useSpeechSynthesis();
  const inputRef = useRef(null);
  const item = items[i];

  const dictar = (lento = false) => hablar(item.texto, { lang, lento });

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const t = setTimeout(() => dictar(false), 400);
    if (!tactil) inputRef.current?.focus();
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, fase]);

  const insertar = (c) => {
    const el = inputRef.current;
    const ini = el?.selectionStart ?? texto.length;
    const fin = el?.selectionEnd ?? texto.length;
    setTexto(texto.slice(0, ini) + c + texto.slice(fin));
    if (resultado && !resultado.final) setResultado(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(ini + c.length, ini + c.length);
    });
  };

  const comprobar = () => {
    const r = diffLetras(item.texto, texto);
    const n = intentos + 1;
    setIntentos(n);
    if (r.correcto) {
      const primero = n === 1;
      const nueva = primero ? racha + 1 : 0;
      const pts = puntosAcierto({ racha: Math.max(nueva, 1), primerIntento: primero });
      if (primero) setAciertos((a) => a + 1);
      else setAciertos((a) => a + 0.5);
      setRacha(nueva);
      setMejorRacha((m) => Math.max(m, nueva));
      setPuntos((p) => p + pts);
      setGanados(pts);
      if (primero && (nueva % 3 === 0 || i + 1 === items.length)) setConfeti((c) => c + 1);
      sonar(primero && nueva > 2 ? 'racha' : 'correcto');
      vibrar([30, 30, 60]);
      setResultado({ correcto: true, final: true, pts, primero });
      setDetalle((d) => [...d, { esperado: item.texto, escrito: texto, intentos: n, correcto: true }]);
    } else {
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setRacha(0);
      setGanados(0);
      const final = n >= INTENTOS;
      setResultado({ correcto: false, letras: r.letras, pista: pistaDeError(item.texto, texto), final });
      if (final) setDetalle((d) => [...d, { esperado: item.texto, escrito: texto, intentos: n, correcto: false }]);
      else if (!tactil) requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const siguiente = () => {
    if (i + 1 < items.length) {
      setI(i + 1);
      setTexto('');
      setIntentos(0);
      setResultado(null);
      setGanados(0);
    } else setFase('fin');
  };

  const reiniciar = () => {
    setI(0);
    setTexto('');
    setIntentos(0);
    setResultado(null);
    setAciertos(0);
    setDetalle([]);
    setPuntos(0);
    setRacha(0);
    setMejorRacha(0);
    setGanados(0);
    setFase('juego');
  };

  const medallas = detalle.map((d) => medallaDe(d.correcto, d.intentos));

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={PenLine}
        titulo={actividad.titulo || 'Dictado'}
        instruccion={actividad.instruccion || 'Escucha con atención y escribe lo que oyes.'}
        color="#9333ea"
        reglas={[`${items.length} ${items.length === 1 ? 'palabra' : 'palabras'}`, '2 intentos por palabra', 'Tildes y mayúsculas cuentan', 'Al primer intento = 🥇']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin') {
    const oros = medallas.filter((m) => m === 'oro').length;
    const platas = medallas.filter((m) => m === 'plata').length;
    return (
      <FinJuego
        aciertos={aciertos}
        total={items.length}
        puntos={puntos}
        mensaje={`🥇 ${oros} perfecta${oros === 1 ? '' : 's'}${platas ? ` · 🥈 ${platas} al segundo intento` : ''}`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: items.length, detalle: { items: detalle, puntos, mejorRacha, perfectas: oros, segundoIntento: platas } })}
      />
    );
  }

  const quedan = INTENTOS - intentos;

  return (
    <div className="tarjeta">
      <EstilosArcade />
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} combo={racha} progreso={`${i + 1}/${items.length}`} />

      <div className="mb-4 flex items-center gap-2">
        <ol className="flex flex-1 flex-wrap gap-1.5" aria-label="Medallas por palabra">
          {items.map((_, k) => {
            const m = medallas[k];
            return (
              <li
                key={k}
                className={`flex size-8 items-center justify-center rounded-full text-sm font-black ring-2 ${m ? MEDALLA[m].clase : k === i ? 'bg-marca-50 text-marca-700 ring-marca-400' : 'bg-slate-100 text-suave ring-transparent'}`}
                aria-label={`Palabra ${k + 1}: ${m ? MEDALLA[m].texto : k === i ? 'actual' : 'pendiente'}`}
              >
                {m ? MEDALLA[m].icono : k + 1}
              </li>
            );
          })}
        </ol>
        <span className="chip bg-slate-100 text-suave" aria-label={`Te ${quedan === 1 ? 'queda 1 intento' : `quedan ${quedan} intentos`}`}>
          {Array.from({ length: INTENTOS }, (_, k) => (
            <Pencil key={k} className={`size-4 ${k < quedan ? 'text-marca-600' : 'opacity-30'}`} aria-hidden="true" />
          ))}
        </span>
      </div>

      <div key={`d-${i}`} className="arc-entra relative flex flex-col items-center gap-4 rounded-3xl bg-slate-50 p-6">
        {item.pista && (
          <p className="text-6xl" aria-hidden="true">
            {item.pista}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          <Boton tamano="lg" onClick={() => dictar(false)} disabled={!soportado} className={hablando ? 'arc-brilla' : ''}>
            <Volume2 className={`size-5 ${hablando ? 'animate-latido' : ''}`} aria-hidden="true" /> Escuchar
          </Boton>
          <Boton tamano="lg" variante="secundario" onClick={() => dictar(true)} disabled={!soportado} aria-label="Escuchar lento">
            <Snail className="size-5" aria-hidden="true" /> Lento
          </Boton>
        </div>
        {!soportado && <p className="text-sm font-bold text-amber-700">Este navegador no tiene voz: pide a tu profe que te dicte «{item.texto}».</p>}
        {resultado?.correcto && <PuntosFlotantes key={`g-${i}`} texto={`+${ganados}`} />}
      </div>

      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (texto.trim() && !resultado?.final) comprobar();
        }}
      >
        <label className="etiqueta mb-2 block" htmlFor="dictado">
          Escribe aquí
        </label>
        <input
          id="dictado"
          ref={inputRef}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            if (resultado && !resultado.final) setResultado(null);
          }}
          disabled={resultado?.final}
          lang={lang}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-describedby="dictado-ayuda"
          className={`w-full rounded-2xl border-2 bg-superficie px-5 py-4 text-center text-2xl font-bold tracking-wide transition focus:ring-4 focus:outline-none disabled:opacity-90 ${
            resultado?.correcto
              ? 'arc-acierto border-emerald-500 bg-emerald-50 text-emerald-900 focus:ring-emerald-100'
              : resultado && !resultado.correcto
                ? 'arc-tiembla border-rose-400 focus:border-rose-500 focus:ring-rose-100'
                : 'border-borde focus:border-marca-500 focus:ring-marca-100'
          }`}
          autoFocus={!tactil}
          placeholder="…"
        />
        <div className="mt-3 flex flex-wrap justify-center gap-1.5" aria-label="Letras especiales">
          {ESPECIALES.map((c) => (
            <button
              key={c}
              type="button"
              disabled={resultado?.final}
              onClick={() => {
                sonar('paso');
                insertar(c);
              }}
              aria-label={`Escribir ${c}`}
              className="arc-boton min-h-12 min-w-12 rounded-xl border-2 border-b-4 border-borde bg-superficie text-xl font-bold transition hover:border-marca-400 hover:bg-marca-50 active:translate-y-0.5 disabled:opacity-40"
            >
              {c}
            </button>
          ))}
        </div>
        {!resultado?.final && (
          <Boton type="submit" tamano="lg" className="mt-5 w-full" disabled={!texto.trim()}>
            Comprobar {intentos > 0 && '(último intento)'}
          </Boton>
        )}
        <p id="dictado-ayuda" className="sr-only">
          Escribe lo que escuchas y pulsa Enter para comprobar. Tienes {INTENTOS} intentos por palabra.
        </p>
      </form>

      {resultado && (
        <Retroalimentacion
          tipo={resultado.correcto ? 'ok' : 'error'}
          titulo={
            resultado.correcto
              ? `${resultado.primero ? '¡Escrito perfecto! 🥇' : '¡Ahora sí! 🥈'} +${resultado.pts}`
              : resultado.final
                ? 'Así se escribe:'
                : resultado.pista
          }
          accion={
            resultado.final && (
              <Boton variante={resultado.correcto ? 'exito' : 'primario'} onClick={siguiente} autoFocus>
                {i + 1 < items.length ? 'Continuar' : 'Ver resultado'}
              </Boton>
            )
          }
        >
          {!resultado.correcto && resultado.letras && (
            <div className="mt-2">
              <LetrasMarcadas letras={resultado.letras} modo={resultado.final ? 'solucion' : 'intento'} />
              {!resultado.final && <p className="mt-1">Las letras en rojo están mal o faltan. Corrige y vuelve a comprobar (último intento).</p>}
            </div>
          )}
        </Retroalimentacion>
      )}
      <AyudasJuego racha={racha} tactil={tactil} teclas={resultado?.final ? 'Enter para continuar' : 'Enter para comprobar'} />
    </div>
  );
}
