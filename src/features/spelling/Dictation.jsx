import { useEffect, useRef, useState } from 'react';
import { Snail, Volume2 } from 'lucide-react';
import Boton from '../../components/ui/Boton.jsx';
import { Retroalimentacion } from '../../components/ui/Comunes.jsx';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { diffLetras, pistaDeError } from './ortografia.js';

// Dictado: la voz dice una palabra/frase y el niño la escribe. Se evalúa letra por letra
// (tildes, mayúsculas y signos cuentan). Dos intentos por ítem.
// { tipo: "dictado", titulo, instruccion, idioma, items: [{ texto, pista? }] }
const ESPECIALES = ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', 'Á', 'É', 'Ñ', '¿', '¡'];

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

export default function Dictation({ actividad, onComplete }) {
  const lang = actividad.idioma || 'es-EC';
  const items = actividad.items;
  const [i, setI] = useState(0);
  const [texto, setTexto] = useState('');
  const [intentos, setIntentos] = useState(0);
  const [resultado, setResultado] = useState(null); // { correcto, letras, pista, final }
  const [aciertos, setAciertos] = useState(0);
  const [detalle, setDetalle] = useState([]);
  const { hablar, soportado } = useSpeechSynthesis();
  const inputRef = useRef(null);
  const item = items[i];

  const dictar = (lento = false) => hablar(item.texto, { lang, lento });

  useEffect(() => {
    const t = setTimeout(() => dictar(false), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  const insertar = (c) => {
    const el = inputRef.current;
    const ini = el?.selectionStart ?? texto.length;
    const fin = el?.selectionEnd ?? texto.length;
    setTexto(texto.slice(0, ini) + c + texto.slice(fin));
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
      sonar('correcto');
      if (n === 1) setAciertos((a) => a + 1);
      else setAciertos((a) => a + 0.5);
      setResultado({ correcto: true, final: true });
      setDetalle((d) => [...d, { esperado: item.texto, escrito: texto, intentos: n }]);
    } else {
      sonar('incorrecto');
      const final = n >= 2;
      setResultado({ correcto: false, letras: r.letras, pista: pistaDeError(item.texto, texto), final });
      if (final) setDetalle((d) => [...d, { esperado: item.texto, escrito: texto, intentos: n }]);
    }
  };

  const siguiente = () => {
    if (i + 1 < items.length) {
      setI(i + 1);
      setTexto('');
      setIntentos(0);
      setResultado(null);
    } else onComplete({ aciertos, total: items.length, detalle });
  };

  return (
    <div className="tarjeta">
      <Encabezado tipo={`Dictado · ${i + 1} de ${items.length}`} titulo={actividad.titulo} instruccion={actividad.instruccion || 'Escucha con atención y escribe lo que oyes.'} />

      <div className="flex flex-col items-center gap-4 rounded-2xl bg-slate-50 p-6">
        {item.pista && <p className="text-5xl" aria-hidden="true">{item.pista}</p>}
        <div className="flex gap-3">
          <Boton tamano="lg" onClick={() => dictar(false)} disabled={!soportado}>
            <Volume2 className="size-5" aria-hidden="true" /> Escuchar
          </Boton>
          <Boton tamano="lg" variante="secundario" onClick={() => dictar(true)} disabled={!soportado} aria-label="Escuchar lento">
            <Snail className="size-5" aria-hidden="true" /> Lento
          </Boton>
        </div>
        {!soportado && <p className="text-sm font-bold text-amber-700">Este navegador no tiene voz: pide a tu profe que te dicte «{item.texto}».</p>}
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
          className="w-full rounded-2xl border-2 border-borde bg-white px-5 py-4 text-center text-2xl font-bold tracking-wide focus:border-marca-500 focus:ring-4 focus:ring-marca-100 focus:outline-none disabled:bg-slate-50"
          placeholder="…"
        />
        <div className="mt-3 flex flex-wrap justify-center gap-1.5" aria-label="Letras especiales">
          {ESPECIALES.map((c) => (
            <button
              key={c}
              type="button"
              disabled={resultado?.final}
              onClick={() => insertar(c)}
              className="size-10 rounded-lg border border-borde bg-white text-lg font-bold hover:bg-marca-50 disabled:opacity-40"
            >
              {c}
            </button>
          ))}
        </div>
        {!resultado?.final && (
          <Boton type="submit" tamano="lg" className="mt-5 w-full" disabled={!texto.trim()}>
            Comprobar
          </Boton>
        )}
      </form>

      {resultado && (
        <Retroalimentacion
          tipo={resultado.correcto ? 'ok' : 'error'}
          titulo={resultado.correcto ? '¡Escrito perfecto!' : resultado.final ? 'Así se escribe:' : resultado.pista}
          accion={
            resultado.final && (
              <Boton variante={resultado.correcto ? 'exito' : 'primario'} onClick={siguiente} autoFocus>
                Continuar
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
    </div>
  );
}
