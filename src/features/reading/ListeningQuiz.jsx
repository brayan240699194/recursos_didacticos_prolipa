import { useEffect, useMemo, useRef, useState } from 'react';
import { Ear, Eye, EyeOff, Headphones, Play, RotateCcw, Snail, Square } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { useSpeechSynthesis } from '../../ui/hooks/useSpeechSynthesis.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { Preguntas } from '../lesson/activities/MultipleChoice.jsx';
import { FinJuego } from '../games/comun.jsx';
import { EstilosArcade, esTactil, prefiereReducido, useTeclado } from '../lesson/activities/arcade.jsx';

// Comprensión auditiva: reproduce un diálogo (audio grabado opcional o voces sintetizadas
// con distinto tono por personaje) y luego hace preguntas.
// Fases: escuchar → preguntas (con puntos y racha) → fin (estrellas). Sin vidas: se puede volver a
// escuchar las veces que haga falta, porque castigar la escucha repetida no ayuda a comprender.
const BASE = import.meta.env.BASE_URL;

/** Ecualizador decorativo: se anima mientras suena el diálogo. */
function Ondas({ activo }) {
  return (
    <span className="flex h-6 items-end gap-0.5" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((k) => (
        <span
          key={k}
          className={`w-1.5 rounded-full bg-marca-500 ${activo ? 'arc-onda' : ''}`}
          style={{ height: activo ? '100%' : `${30 + ((k * 23) % 40)}%`, animationDelay: `${k * 0.12}s` }}
        />
      ))}
    </span>
  );
}

export default function ListeningQuiz({ actividad, onComplete }) {
  const lang = actividad.idioma || 'en-US';
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);
  const { hablar, cancelar, soportado } = useSpeechSynthesis();
  const [linea, setLinea] = useState(-1);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [veces, setVeces] = useState(0);
  const [mostrarTexto, setMostrarTexto] = useState(false);
  const [fase, setFase] = useState('escuchar'); // escuchar | preguntas | fin
  const [res, setRes] = useState(null);
  const [partida, setPartida] = useState(0);
  const detenerRef = useRef(false);
  const audioRef = useRef(null);
  const listaRef = useRef(null);

  const reproducir = async (lento = false) => {
    if (actividad.audio) {
      audioRef.current.playbackRate = lento ? 0.75 : 1;
      audioRef.current.currentTime = 0;
      audioRef.current.play();
      return;
    }
    detenerRef.current = false;
    setReproduciendo(true);
    for (let k = 0; k < actividad.dialogo.length; k++) {
      if (detenerRef.current) break;
      setLinea(k);
      const l = actividad.dialogo[k];
      await hablar(l.texto, { lang, voz: l.voz, lento });
      await new Promise((r) => setTimeout(r, 350));
    }
    setLinea(-1);
    setReproduciendo(false);
    setVeces((v) => v + 1);
  };

  const detener = () => {
    detenerRef.current = true;
    cancelar();
    setReproduciendo(false);
    setLinea(-1);
  };

  // Al desmontar se corta la voz para que no siga hablando en la siguiente actividad
  useEffect(
    () => () => {
      detenerRef.current = true;
      cancelar();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // La burbuja que suena se mantiene a la vista
  useEffect(() => {
    if (linea < 0) return;
    listaRef.current?.children[linea]?.scrollIntoView?.({ block: 'nearest', behavior: reducido ? 'auto' : 'smooth' });
  }, [linea, reducido]);

  const puedeResponder = !((!veces && soportado) || reproduciendo);
  const irAPreguntas = () => {
    detener();
    setFase('preguntas');
  };

  // Teclado en la fase de escucha: Espacio reproduce/detiene, Enter pasa a las preguntas
  useTeclado(
    (e) => {
      if (e.target?.closest?.('button, a, audio')) return;
      if (e.key === ' ' && !actividad.audio && soportado) {
        e.preventDefault();
        if (reproduciendo) detener();
        else reproducir();
      } else if (e.key === 'Enter' && (veces > 0 || !soportado) && !reproduciendo) {
        e.preventDefault();
        irAPreguntas();
      }
    },
    fase === 'escuchar',
  );

  if (fase === 'fin' && res)
    return (
      <FinJuego
        aciertos={res.aciertos}
        total={res.total}
        puntos={res.puntos}
        mensaje={res.aciertos === res.total ? '¡Oído de campeón!' : undefined}
        onRepetir={() => {
          setRes(null);
          setPartida((n) => n + 1);
          setFase('preguntas');
        }}
        onContinuar={() =>
          onComplete({
            aciertos: res.aciertos,
            total: res.total,
            detalle: { preguntas: res.detalle, puntos: res.puntos, mejorRacha: res.mejorRacha, vecesEscuchado: veces, tiempoMedio: res.tiempoMedio },
          })
        }
      />
    );

  if (fase === 'preguntas')
    return (
      <div className="tarjeta">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="chip bg-marca-50 text-marca-700">
            <Headphones className="size-4" aria-hidden="true" /> {actividad.titulo || 'Comprensión auditiva'}
          </span>
          <span className="flex-1" />
          {!actividad.audio && (
            <Boton variante="secundario" tamano="sm" onClick={reproduciendo ? detener : () => reproducir()} disabled={!soportado}>
              {reproduciendo ? <Square className="size-4" aria-hidden="true" /> : <RotateCcw className="size-4" aria-hidden="true" />}
              {reproduciendo ? 'Detener' : 'Escuchar otra vez'}
              {reproduciendo && <Ondas activo />}
            </Boton>
          )}
        </div>
        {actividad.audio && (
          <audio ref={audioRef} src={`${BASE}${actividad.audio.replace(/^\//, '')}`} onEnded={() => setVeces((v) => v + 1)} controls className="mb-4 w-full" preload="auto" />
        )}
        <Preguntas
          key={partida}
          preguntas={actividad.preguntas}
          onFin={(r) => {
            detener();
            setRes(r);
            setFase('fin');
          }}
        />
      </div>
    );

  return (
    <div className="tarjeta">
      <EstilosArcade />
      <Encabezado tipo="🎧 Comprensión auditiva" titulo={actividad.titulo} instruccion="Escucha con atención el diálogo. Después responderás preguntas." />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className={`chip ${reproduciendo ? 'bg-marca-100 text-marca-700' : 'bg-slate-100 text-suave'}`}>
          <Ondas activo={reproduciendo} />
          {reproduciendo ? 'Sonando…' : veces ? 'Listo para responder' : 'Aún no lo escuchas'}
        </span>
        <span className="chip bg-amber-100 text-amber-800" aria-label={`Escuchado ${veces} ${veces === 1 ? 'vez' : 'veces'}`}>
          <Ear className="size-4" aria-hidden="true" /> {veces}×
        </span>
      </div>

      {actividad.audio && (
        <audio
          ref={audioRef}
          src={`${BASE}${actividad.audio.replace(/^\//, '')}`}
          onEnded={() => setVeces((v) => v + 1)}
          controls
          className="mb-4 w-full"
          preload="auto"
        />
      )}

      {actividad.dialogo && (
        <ul ref={listaRef} className="max-h-[50dvh] space-y-3 overflow-y-auto pr-1" lang={lang}>
          {actividad.dialogo.map((l, k) => {
            const derecha = k % 2 === 1;
            const activa = linea === k;
            return (
              <li key={k} className={`arc-entra flex items-end gap-2 ${derecha ? 'flex-row-reverse' : ''}`} style={{ animationDelay: reducido ? undefined : `${k * 70}ms` }}>
                <span
                  className={`flex size-12 shrink-0 items-center justify-center rounded-full text-3xl transition ${activa ? 'arc-brilla scale-110 bg-yellow-200' : 'bg-slate-100'}`}
                  aria-hidden="true"
                >
                  {l.avatar || '🙂'}
                </span>
                <div
                  className={`max-w-[80%] rounded-3xl px-4 py-3 transition ${derecha ? 'rounded-br-md' : 'rounded-bl-md'} ${activa ? 'bg-yellow-100 ring-2 ring-yellow-300' : 'bg-slate-100'}`}
                >
                  <p className="flex items-center gap-2 text-xs font-bold text-slate-600">
                    {l.personaje}
                    {activa && <Ondas activo />}
                  </p>
                  <p className={`text-lg ${mostrarTexto ? '' : 'blur-sm select-none'}`} aria-hidden={!mostrarTexto}>
                    {l.texto}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {!actividad.audio && (
          <>
            <Boton tamano="lg" onClick={reproduciendo ? detener : () => reproducir()} disabled={!soportado} className={!veces && !reproduciendo && soportado ? 'arc-brilla' : ''}>
              {reproduciendo ? <Square className="size-5" aria-hidden="true" /> : veces ? <RotateCcw className="size-5" aria-hidden="true" /> : <Play className="size-5 fill-current" aria-hidden="true" />}
              {reproduciendo ? 'Detener' : veces ? 'Escuchar otra vez' : 'Escuchar diálogo'}
            </Boton>
            <Boton variante="secundario" tamano="lg" onClick={() => reproducir(true)} disabled={reproduciendo || !soportado}>
              <Snail className="size-5" aria-hidden="true" /> Lento
            </Boton>
          </>
        )}
        {actividad.dialogo && (
          <Boton variante="fantasma" onClick={() => setMostrarTexto((m) => !m)} disabled={!veces && soportado}>
            {mostrarTexto ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
            {mostrarTexto ? 'Ocultar texto' : 'Ver texto'}
          </Boton>
        )}
      </div>
      {!soportado && !actividad.audio && <p className="mt-3 text-center text-sm font-bold text-amber-700">Este navegador no tiene voces. Lee el texto del diálogo.</p>}
      {!tactil && !actividad.audio && soportado && (
        <p className="mt-3 text-center text-xs font-bold text-suave">Espacio: escuchar o detener · Enter: responder</p>
      )}

      <Boton className="mt-6 w-full" variante="exito" tamano="lg" disabled={!puedeResponder} onClick={irAPreguntas}>
        Responder preguntas →
      </Boton>
    </div>
  );
}
