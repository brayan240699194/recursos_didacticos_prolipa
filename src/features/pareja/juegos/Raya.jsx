import { useEffect, useRef, useState } from 'react';
import { sonar } from '../../../ui/sonido.js';
import { COLOR_ROL, FilaJugador, Opciones, otroRol } from '../comunPareja.jsx';
import { PREGUNTAS_RAYA, crearRaya, elegirCelda, finRaya, ganadorRaya, preguntasParaDuelo, responderRaya } from '../../../dominio/pareja/parejaLogica.js';
import { actualizarTablero } from '../../../adaptadores/firebase/salas.js';

// Tres en raya del saber (por turnos): eliges casilla, respondes; si aciertas, la casilla es tuya.

const MARCA = { j1: 'X', j2: 'O' };

function Juego({ sala, rol, yo, rival, codigo, listo, onError }) {
  const tab = sala.tabla;
  const miTurno = sala.turno === rol;
  const otro = otroRol(rol);
  const [elegida, setElegida] = useState(null);
  const [espera, setEspera] = useState(false);
  const ultimo = useRef(sala.tab);
  useEffect(() => {
    if (ultimo.current !== sala.tab) {
      ultimo.current = sala.tab;
      setEspera(false);
      setElegida(null);
    }
  }, [sala.tab]);
  const linea = ganadorRaya(tab.celdas)?.linea || [];
  const pregunta = sala.preguntas[tab.q % Math.max(1, sala.preguntas.length)];
  const respondiendo = tab.pend != null;

  const guardar = (nuevo, turno) => {
    setEspera(true);
    actualizarTablero(codigo, nuevo, turno).catch(() => {
      setEspera(false);
      onError?.('Se perdió la conexión: vuelve a intentarlo.');
    });
  };
  const tocar = (i) => {
    if (!miTurno || espera || !listo || !rival) return;
    const nuevo = elegirCelda(tab, i);
    if (!nuevo) return;
    sonar('click');
    guardar(nuevo);
  };
  const responder = (k) => {
    if (!miTurno || elegida != null || !respondiendo) return;
    const ok = k === pregunta.correcta;
    setElegida(k);
    sonar(ok ? 'correcto' : 'incorrecto');
    setTimeout(() => guardar(responderRaya(tab, rol, ok), otro), ok ? 800 : 1400);
  };

  const ult = tab.ult;
  const textoUlt = ult && !respondiendo ? (ult.ok ? `${sala[ult.rol]?.nombre} ganó una casilla ✅` : `${sala[ult.rol]?.nombre} falló: la casilla sigue libre`) : '';

  return (
    <div className="space-y-3">
      <div className="tarjeta grid gap-1.5 p-2.5 sm:grid-cols-2">
        <FilaJugador jugador={yo} yo rol={rol} activo={miTurno} derecha={MARCA[rol]} />
        <FilaJugador jugador={rival} rol={otro} activo={!miTurno} derecha={MARCA[otro]} />
      </div>
      <p className={`text-center text-lg font-black ${miTurno ? 'text-emerald-600' : 'text-suave'}`} aria-live="polite">
        {miTurno ? (respondiendo ? '¡Responde para ganar la casilla!' : '¡Tu turno! Elige una casilla') : respondiendo ? `${rival?.nombre} está respondiendo…` : `Turno de ${rival?.nombre || 'tu compañero'}…`}
      </p>
      {textoUlt && <p className="text-center text-sm font-bold text-suave">{textoUlt}</p>}
      <div className="mx-auto grid w-full max-w-xs grid-cols-3 gap-2 sm:max-w-sm">
        {tab.celdas.map((c, i) => {
          const pend = tab.pend === i;
          const enLinea = linea.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => tocar(i)}
              disabled={!miTurno || Boolean(c) || respondiendo || espera}
              aria-label={c ? `Casilla ${i + 1}: ${sala[c]?.nombre}` : `Casilla ${i + 1} libre`}
              className={`flex aspect-square items-center justify-center rounded-2xl text-5xl font-black transition sm:text-6xl ${
                c
                  ? `${COLOR_ROL[c].fondo} text-white ${enLinea ? 'scale-105 ring-4 ring-amber-300' : ''} animate-pop`
                  : pend
                    ? `${COLOR_ROL[sala.turno].suave} animate-pulse ring-4 ${COLOR_ROL[sala.turno].anillo}`
                    : `bg-white ring-2 ring-borde ${miTurno && !respondiendo ? 'hover:bg-marca-50 hover:ring-marca-300' : ''}`
              }`}
            >
              {c ? MARCA[c] : pend ? '❓' : ''}
            </button>
          );
        })}
      </div>
      {respondiendo && pregunta && (
        <Opciones pregunta={pregunta} elegida={miTurno ? elegida : null} onResponder={responder} deshabilitado={!miTurno} encabezado={miTurno ? 'Si aciertas, la casilla es tuya' : `Pregunta para ${rival?.nombre}`} />
      )}
    </div>
  );
}

export default {
  id: 'raya',
  nombre: 'Tres en raya del saber',
  emoji: '⭕',
  descripcion: 'Por turnos: elige una casilla y responde. Si aciertas, es tuya. ¡Haz tres en línea!',
  gradiente: 'from-emerald-500 to-teal-600',
  contenido: (data, grado, cfg = {}) => ({ preguntas: preguntasParaDuelo(data, grado, cfg.cantidad || PREGUNTAS_RAYA, Math.random, { materias: cfg.materias, propias: cfg.preguntas, soloPropias: cfg.soloPropias }), tab: crearRaya() }),
  enCurso: (sala) => Boolean(sala.tabla && sala.tabla.q > 0),
  final(sala, rol, { forzar }) {
    const tab = sala.tabla;
    if (!tab) return null;
    let g = finRaya(tab);
    const cuenta = (r) => tab.celdas.filter((c) => c === r).length;
    if (!g && forzar) g = cuenta('j1') === cuenta('j2') ? 'empate' : cuenta('j1') > cuenta('j2') ? 'j1' : 'j2';
    if (!g) return null;
    const res = g === 'empate' ? 'empate' : g === rol ? 'gano' : 'pierdo';
    const fila = (r) => sala[r] && { rol: r, valor: `${MARCA[r]} · ${cuenta(r)}`, detalle: cuenta(r) === 1 ? 'casilla' : 'casillas' };
    return { res, filas: [fila(rol), fila(otroRol(rol))].filter(Boolean), xp: cuenta(rol) * 3 + (res === 'gano' ? 15 : 0) };
  },
  Juego,
};
