import { Avatar } from '../../../ui/componentes/Comunes.jsx';
import { Opciones, useRespuestaRapida } from '../comunPareja.jsx';
import { META_CUERDA, PREGUNTAS_CUERDA, finCuerda, posicionCuerda, preguntasParaDuelo } from '../../../dominio/pareja/parejaLogica.js';

// Tira y afloja: los dos responden a la vez; cada acierto jala la cuerda hacia tu lado.
// Tú siempre estás a la izquierda; el nudo se mueve hacia quien va ganando.

function Cuerda({ yo, rival, miPos }) {
  // miPos > 0: la cuerda viene hacia mí (izquierda).
  const pct = 50 - (Math.max(-META_CUERDA, Math.min(META_CUERDA, miPos)) / META_CUERDA) * 38;
  const tension = miPos === 0 ? '' : miPos > 0 ? '-rotate-6' : 'rotate-6';
  return (
    <div className="tarjeta overflow-hidden p-3 sm:p-4">
      <div className="flex items-center justify-between text-xs font-extrabold">
        <span className="text-marca-700">{yo?.nombre} (tú) · ✓ {yo?.aciertos || 0}</span>
        <span className="text-fuchsia-700">✓ {rival?.aciertos || 0} · {rival?.nombre || '…'}</span>
      </div>
      <div className="relative mt-2 h-24">
        {/* metas */}
        <div className="absolute inset-y-2 left-[12%] w-1 rounded bg-marca-400/70" aria-hidden="true" />
        <div className="absolute inset-y-2 right-[12%] w-1 rounded bg-fuchsia-400/70" aria-hidden="true" />
        <div className="absolute inset-y-4 left-1/2 w-px -translate-x-1/2 border-l-2 border-dashed border-slate-400/60" aria-hidden="true" />
        {/* cuerda */}
        <div className="absolute top-1/2 right-[6%] left-[6%] h-2.5 -translate-y-1/2 rounded-full bg-[repeating-linear-gradient(45deg,#a16207_0_6px,#ca8a04_6px_12px)] shadow" aria-hidden="true" />
        {/* nudo con banderín */}
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${pct}%`, transition: 'left .45s cubic-bezier(.3,1.4,.5,1)' }} aria-hidden="true">
          <span className="block text-3xl drop-shadow">🚩</span>
        </div>
        {/* jugadores tirando */}
        <div className={`absolute top-1/2 left-0 -translate-y-1/2 transition ${tension}`}>
          <Avatar nombre={yo?.nombre || '?'} color={yo?.avatar} emoji={yo?.emoji} tamano="size-12 text-base" />
        </div>
        <div className={`absolute top-1/2 right-0 -translate-y-1/2 transition ${tension}`}>
          <Avatar nombre={rival?.nombre || '?'} color={rival?.avatar} emoji={rival?.emoji} tamano="size-12 text-base" />
        </div>
      </div>
      <p className="text-center text-sm font-black" aria-live="polite">
        {miPos === 0 ? '¡Empatados! Jala con tus respuestas' : miPos > 0 ? `¡Vas ganando por ${miPos}! Faltan ${META_CUERDA - miPos} 💪` : `${rival?.nombre} va ganando por ${-miPos}. ¡Tú puedes!`}
      </p>
    </div>
  );
}

function Juego({ sala, rol, yo, rival, codigo, listo, tInicio, onError }) {
  const { prog, pregunta, elegida, responder, total, termine } = useRespuestaRapida({ sala, rol, codigo, listo, tInicio, onError });
  const yoAhora = { ...yo, ...prog };
  const pos = rol === 'j1' ? posicionCuerda(yoAhora, rival) : posicionCuerda(rival, yoAhora);
  const miPos = rol === 'j1' ? pos : -pos;
  return (
    <div className="space-y-3">
      <Cuerda yo={yoAhora} rival={rival} miPos={miPos} />
      {termine ? (
        <div className="tarjeta text-center">
          <p className="text-lg font-black">¡Respondiste todas! Esperando a {rival?.nombre}…</p>
        </div>
      ) : (
        pregunta && <Opciones pregunta={pregunta} elegida={elegida} onResponder={responder} deshabilitado={!listo} encabezado="¡Responde rápido para jalar la cuerda!" />
      )}
    </div>
  );
}

export default {
  id: 'cuerda',
  nombre: 'Tira y afloja',
  emoji: '🪢',
  descripcion: 'Responden a la vez: cada acierto jala la cuerda hacia tu lado. ¡Llévala hasta tu meta!',
  gradiente: 'from-amber-500 to-orange-600',
  contenido: (data, grado, cfg = {}) => ({ preguntas: preguntasParaDuelo(data, grado, cfg.cantidad || PREGUNTAS_CUERDA, Math.random, { materias: cfg.materias, propias: cfg.preguntas, soloPropias: cfg.soloPropias }) }),
  enCurso: (sala, rol) => (sala[rol]?.ronda || 0) > 0,
  final(sala, rol, { forzar }) {
    const total = sala.preguntas.length;
    let g = finCuerda(sala.j1, sala.j2, total);
    if (!g && forzar) {
      const pos = posicionCuerda(sala.j1, sala.j2);
      g = pos > 0 ? 'j1' : pos < 0 ? 'j2' : 'empate';
    }
    if (!g) return null;
    const res = g === 'empate' ? 'empate' : g === rol ? 'gano' : 'pierdo';
    const fila = (r) => sala[r] && { rol: r, valor: `✓ ${sala[r].aciertos}`, detalle: `${sala[r].ronda} respondidas` };
    return { res, filas: [fila(rol), fila(rol === 'j1' ? 'j2' : 'j1')].filter(Boolean), xp: (sala[rol]?.aciertos || 0) * 4 + (res === 'gano' ? 10 : 0) };
  },
  Juego,
};
