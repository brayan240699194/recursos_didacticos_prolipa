import { useEffect, useState } from 'react';
import { sonar } from '../../../ui/sonido.js';
import { FilaJugador, Opciones, otroRol } from '../comunPareja.jsx';
import { META_PULSADOR, crearPulsador, finPulsador, preguntasParaDuelo, pulsadorResuelto, pulsar, siguientePulsador } from '../../../dominio/pareja/parejaLogica.js';
import { jugarTablero } from '../../../adaptadores/firebase/salas.js';

// Pulsador (jóvenes): la misma pregunta aparece a los dos a la vez. El primero que acierta
// se lleva el punto; quien falla queda fuera de esa pregunta. Gana quien llega antes a 5.

function Juego({ sala, rol, yo, rival, codigo, listo, onError }) {
  const tab = sala.tabla;
  const otro = otroRol(rol);
  const pregunta = sala.preguntas[tab.q];
  const resuelto = pulsadorResuelto(tab);
  const fuera = tab.fuera.includes(rol);
  const [elegida, setElegida] = useState({ q: -1, k: null });
  const miRespuesta = elegida.q === tab.q ? elegida.k : null;

  // Pregunta resuelta: tras un momento pasa a la siguiente (lo hacen ambos; solo cuenta una vez).
  useEffect(() => {
    if (!resuelto || finPulsador(tab, sala.preguntas.length)) return undefined;
    const q = tab.q;
    const t = setTimeout(() => jugarTablero(codigo, (x) => siguientePulsador(x, q)).catch(() => {}), 1700);
    return () => clearTimeout(t);
  }, [resuelto, tab.q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tab.gano && tab.gano !== rol) sonar('incorrecto');
  }, [tab.gano, tab.q]); // eslint-disable-line react-hooks/exhaustive-deps

  const responder = (k) => {
    if (miRespuesta != null || fuera || resuelto || !listo || !rival || !pregunta) return;
    const ok = k === pregunta.correcta;
    setElegida({ q: tab.q, k });
    sonar(ok ? 'correcto' : 'incorrecto');
    const q = tab.q;
    jugarTablero(codigo, (x) => pulsar(x, rol, q, ok)).catch(() => onError?.('Se perdió la conexión: vuelve a intentarlo.'));
  };

  // Revela la respuesta cuando se resolvió aunque yo no haya respondido.
  const marcada = miRespuesta ?? (resuelto ? -1 : null);
  const estado = tab.gano === rol
    ? { t: '¡Punto para ti! ⚡', c: 'text-emerald-600' }
    : tab.gano === otro
      ? { t: `${rival?.nombre || 'Tu compañero'} fue más rápido`, c: 'text-rose-600' }
      : resuelto
        ? { t: 'Nadie acertó esta vez', c: 'text-suave' }
        : fuera
          ? { t: `Fallaste: ahora puede responder ${rival?.nombre || 'tu compañero'}…`, c: 'text-amber-600' }
          : tab.fuera.includes(otro)
            ? { t: `${rival?.nombre || 'Tu compañero'} falló: ¡es tu oportunidad!`, c: 'text-emerald-600' }
            : { t: '¡El primero que acierte gana el punto!', c: 'text-tinta' };

  return (
    <div className="space-y-3">
      <div className="tarjeta grid gap-1.5 p-2.5 sm:grid-cols-2">
        <FilaJugador jugador={yo} yo rol={rol} activo={tab.gano === rol} derecha={`${tab.pts[rol]} / ${META_PULSADOR} 🔔`} />
        <FilaJugador jugador={rival} rol={otro} activo={tab.gano === otro} derecha={`${tab.pts[otro]} / ${META_PULSADOR} 🔔`} />
      </div>
      <p className={`text-center text-lg font-black ${estado.c}`} aria-live="polite">
        {estado.t}
      </p>
      {pregunta && (
        <Opciones
          pregunta={pregunta}
          elegida={marcada}
          onResponder={responder}
          deshabilitado={!listo || fuera || resuelto}
          sinMensaje
          encabezado={`Pregunta ${tab.q + 1} de ${sala.preguntas.length} · gana quien llegue a ${META_PULSADOR}`}
        />
      )}
    </div>
  );
}

export default {
  id: 'pulsador',
  nombre: 'Pulsador',
  emoji: '🔔',
  descripcion: 'La misma pregunta a los dos a la vez: el primero que acierta gana el punto. Si fallas, quedas fuera de esa pregunta. ¡Llega a 5!',
  gradiente: 'from-rose-600 to-orange-500',
  contenido: (data, grado, cfg = {}) => ({ preguntas: preguntasParaDuelo(data, grado, cfg.cantidad || 15, Math.random, { materias: cfg.materias, propias: cfg.preguntas, soloPropias: cfg.soloPropias }), tab: crearPulsador() }),
  enCurso: (sala) => Boolean(sala.tabla && (sala.tabla.q > 0 || sala.tabla.pts.j1 + sala.tabla.pts.j2 > 0)),
  final(sala, rol, { forzar }) {
    const tab = sala.tabla;
    if (!tab) return null;
    let g = finPulsador(tab, sala.preguntas.length);
    if (!g && forzar) g = tab.pts.j1 === tab.pts.j2 ? 'empate' : tab.pts.j1 > tab.pts.j2 ? 'j1' : 'j2';
    if (!g) return null;
    const res = g === 'empate' ? 'empate' : g === rol ? 'gano' : 'pierdo';
    const fila = (r) => sala[r] && { rol: r, valor: `${tab.pts[r]} 🔔`, detalle: tab.pts[r] === 1 ? 'punto' : 'puntos' };
    return { res, filas: [fila(rol), fila(otroRol(rol))].filter(Boolean), xp: tab.pts[rol] * 4 + (res === 'gano' ? 12 : 0) };
  },
  Juego,
};
