import { useEffect, useRef, useState } from 'react';
import { sonar } from '../../../ui/sonido.js';
import { FilaJugador, Opciones, otroRol } from '../comunPareja.jsx';
import { APUESTAS, preguntasParaDuelo, puntosApuesta, resultadoApuesta, termino } from '../../../dominio/pareja/parejaLogica.js';
import { actualizarJugador } from '../../../adaptadores/firebase/salas.js';

// Apuesta segura (jóvenes): ves la pregunta y, antes de ver las opciones, apuestas 1, 2 o 3
// puntos según lo seguro que estés. Si aciertas sumas tu apuesta; si fallas, la pierdes.

const TEXTO_APUESTA = { 1: 'Tengo dudas', 2: 'Creo que sí', 3: '¡Segurísimo!' };

function Juego({ sala, rol, yo, rival, codigo, listo, tInicio, setForzar, onError }) {
  const total = sala.preguntas.length;
  const guardado = sala[rol] || {};
  const [prog, setProg] = useState({ ronda: guardado.ronda || 0, aciertos: guardado.aciertos || 0, pts: guardado.pts || 0 });
  const [apuesta, setApuesta] = useState(null);
  const [elegida, setElegida] = useState(null);
  const [cambio, setCambio] = useState(null); // +3 / −2 que flota un momento
  const [esperaLarga, setEsperaLarga] = useState(false);
  const rev = useRef(sala.rev);
  useEffect(() => {
    if (rev.current === sala.rev) return;
    rev.current = sala.rev;
    setProg({ ronda: 0, aciertos: 0, pts: 0 });
    setApuesta(null);
    setElegida(null);
  }, [sala.rev]);
  const pregunta = sala.preguntas[prog.ronda];
  const termine = total > 0 && prog.ronda >= total;
  useEffect(() => {
    if (!termine) return undefined;
    const t = setTimeout(() => setEsperaLarga(true), 45000);
    return () => clearTimeout(t);
  }, [termine]);

  const apostar = (n) => {
    if (!listo || apuesta != null) return;
    sonar('click');
    setApuesta(n);
  };
  const responder = (k) => {
    if (elegida != null || apuesta == null || !pregunta || !listo) return;
    const ok = k === pregunta.correcta;
    setElegida(k);
    setCambio(ok ? apuesta : -apuesta);
    sonar(ok ? 'correcto' : 'incorrecto');
    const nuevo = { ronda: prog.ronda + 1, aciertos: prog.aciertos + (ok ? 1 : 0), pts: puntosApuesta(prog.pts, apuesta, ok) };
    actualizarJugador(codigo, rol, { ...nuevo, ms: Math.round(Date.now() - tInicio.current) }).catch(() => onError?.('Se perdió la conexión: tu avance puede no verse en el otro dispositivo.'));
    setTimeout(
      () => {
        setProg(nuevo);
        setElegida(null);
        setApuesta(null);
        setCambio(null);
      },
      ok ? 900 : 1500,
    );
  };

  const ptsRival = rival?.pts || 0;
  return (
    <div className="space-y-3">
      <div className="tarjeta grid gap-1.5 p-2.5 sm:grid-cols-2">
        <FilaJugador jugador={yo} yo rol={rol} activo derecha={`${prog.pts} pts · ${Math.min(prog.ronda, total)}/${total}`} />
        <FilaJugador jugador={rival} rol={otroRol(rol)} derecha={`${ptsRival} pts · ${rival?.ronda || 0}/${total}`} />
      </div>
      {termine ? (
        <div className="tarjeta text-center">
          <p className="text-4xl" aria-hidden="true">🎲</p>
          <p className="mt-2 text-lg font-black">
            ¡Terminaste con {prog.pts} puntos! ({prog.aciertos} de {total} correctas)
          </p>
          <p className="animate-pulse font-semibold text-suave">Esperando a {rival?.nombre}…</p>
          {esperaLarga && (
            <button type="button" onClick={() => setForzar(true)} className="mt-3 rounded-xl bg-slate-200 px-4 py-2 font-bold">
              Ver resultado sin esperar
            </button>
          )}
        </div>
      ) : (
        pregunta &&
        (apuesta == null ? (
          <div className="tarjeta">
            <p className="text-xs font-extrabold text-suave">
              Pregunta {prog.ronda + 1} de {total} · ¿Cuánto apuestas antes de ver las opciones?
            </p>
            <h2 className="mt-1 text-xl leading-snug font-black sm:text-2xl">{pregunta.pregunta}</h2>
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {APUESTAS.map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={!listo}
                  onClick={() => apostar(n)}
                  className={`flex min-h-20 flex-col items-center justify-center rounded-2xl px-2 py-2 font-black text-white shadow-[0_4px_0_0_rgb(0_0_0/0.2)] transition active:translate-y-1 active:shadow-none disabled:opacity-50 ${['bg-sky-600', 'bg-violet-600', 'bg-rose-600'][n - 1]}`}
                >
                  <span className="text-3xl tabular-nums">{n}</span>
                  <span className="text-xs leading-tight sm:text-sm">{TEXTO_APUESTA[n]}</span>
                </button>
              ))}
            </div>
            <p className="mt-3 text-center text-sm font-semibold text-suave">Si aciertas, sumas lo que apostaste; si fallas, lo pierdes.</p>
          </div>
        ) : (
          <div className="relative">
            <Opciones pregunta={pregunta} elegida={elegida} onResponder={responder} deshabilitado={!listo} encabezado={`Pregunta ${prog.ronda + 1} de ${total} · apostaste ${apuesta} ${apuesta === 1 ? 'punto' : 'puntos'}`} />
            {cambio != null && (
              <span className={`pointer-events-none absolute top-3 right-4 animate-pop text-3xl font-black tabular-nums ${cambio > 0 ? 'text-emerald-600' : 'text-rose-600'}`} aria-hidden="true">
                {cambio > 0 ? `+${cambio}` : `−${-cambio}`}
              </span>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export default {
  id: 'apuesta',
  nombre: 'Apuesta segura',
  emoji: '🎲',
  descripcion: 'Lee la pregunta y apuesta 1, 2 o 3 puntos antes de ver las opciones. Si aciertas, los ganas; si fallas, los pierdes. ¿Qué tan seguro estás?',
  gradiente: 'from-[#5b21b6] to-[#0369a1]',
  contenido: (data, grado, cfg = {}) => ({ preguntas: preguntasParaDuelo(data, grado, cfg.cantidad || 10, Math.random, { materias: cfg.materias, propias: cfg.preguntas, soloPropias: cfg.soloPropias }) }),
  enCurso: (sala, rol) => (sala[rol]?.ronda || 0) > 0,
  final(sala, rol, { forzar }) {
    const total = sala.preguntas.length;
    const yo = sala[rol];
    const rival = sala[otroRol(rol)];
    if (!termino(yo, total) && !forzar) return null;
    if (rival && !termino(rival, total) && !forzar) return null;
    const res = resultadoApuesta(yo, rival);
    const fila = (r) => sala[r] && { rol: r, valor: `${sala[r].pts || 0} pts`, detalle: `${sala[r].aciertos}/${total} correctas` };
    return { res, filas: [fila(rol), fila(otroRol(rol))].filter(Boolean), xp: Math.max(0, yo.pts || 0) * 3 + yo.aciertos * 2 + (res === 'gano' ? 10 : 0) };
  },
  Juego,
};
