import { useEffect, useState } from 'react';
import { Opciones, Pista, useRespuestaRapida } from '../comunPareja.jsx';
import { PREGUNTAS_POR_DUELO, preguntasParaDuelo, resultado, termino, textoTiempo } from '../../../dominio/pareja/parejaLogica.js';

// Duelo de cohetes: las mismas preguntas a tu ritmo; gana quien acierta más (y luego el más rápido).

function Juego({ sala, rol, yo, rival, codigo, listo, tInicio, setForzar, onError }) {
  const { prog, pregunta, elegida, responder, total, termine } = useRespuestaRapida({ sala, rol, codigo, listo, tInicio, onError });
  const [espera, setEspera] = useState(false);
  useEffect(() => {
    if (!termine) return undefined;
    const t = setTimeout(() => setEspera(true), 45000);
    return () => clearTimeout(t);
  }, [termine]);
  return (
    <div className="space-y-3">
      <div className="tarjeta space-y-2.5 p-3 sm:p-4">
        <Pista jugador={{ ...yo, ...prog }} total={total} yo />
        <Pista jugador={rival} total={total} />
      </div>
      {termine ? (
        <div className="tarjeta text-center">
          <p className="text-4xl" aria-hidden="true">🏁</p>
          <p className="mt-2 text-lg font-black">
            ¡Terminaste! {prog.aciertos} de {total} correctas.
          </p>
          <p className="animate-pulse font-semibold text-suave">Esperando a {rival?.nombre}…</p>
          {espera && (
            <button type="button" onClick={() => setForzar(true)} className="mt-3 rounded-xl bg-slate-200 px-4 py-2 font-bold">
              Ver resultado sin esperar
            </button>
          )}
        </div>
      ) : (
        pregunta && <Opciones pregunta={pregunta} elegida={elegida} onResponder={responder} deshabilitado={!listo} encabezado={`Pregunta ${prog.ronda + 1} de ${total}`} />
      )}
    </div>
  );
}

export default {
  id: 'cohetes',
  nombre: 'Duelo de cohetes',
  emoji: '🚀',
  descripcion: 'Las mismas preguntas a tu ritmo: ve en vivo el cohete de tu compañero. Gana quien acierte más.',
  gradiente: 'from-indigo-600 to-fuchsia-600',
  contenido: (data, grado, cfg = {}) => ({ preguntas: preguntasParaDuelo(data, grado, cfg.cantidad || PREGUNTAS_POR_DUELO, Math.random, { materias: cfg.materias, propias: cfg.preguntas, soloPropias: cfg.soloPropias }) }),
  enCurso: (sala, rol) => (sala[rol]?.ronda || 0) > 0,
  final(sala, rol, { forzar }) {
    const total = sala.preguntas.length;
    const yo = sala[rol];
    const rival = sala[rol === 'j1' ? 'j2' : 'j1'];
    if (!termino(yo, total) && !forzar) return null;
    if (rival && !termino(rival, total) && !forzar) return null;
    const res = resultado(yo, rival);
    const fila = (r) => sala[r] && { rol: r, valor: `${sala[r].aciertos}/${total}`, detalle: termino(sala[r], total) ? textoTiempo(sala[r].ms) : 'sin terminar' };
    return { res, filas: [fila(rol), fila(rol === 'j1' ? 'j2' : 'j1')].filter(Boolean), xp: yo.aciertos * 5 + (res === 'gano' ? 10 : 0) };
  },
  Juego,
};
