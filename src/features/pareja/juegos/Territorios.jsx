import { useEffect, useRef, useState } from 'react';
import { sonar } from '../../../ui/sonido.js';
import { COLOR_ROL, FilaJugador, Opciones, otroRol } from '../comunPareja.jsx';
import { TURNOS_TERRITORIOS, crearTerritorios, elegirTerritorio, finTerritorios, preguntasParaDuelo, puntosTerritorios, responderTerritorio } from '../../../dominio/pareja/parejaLogica.js';
import { actualizarTablero } from '../../../adaptadores/firebase/salas.js';

// Territorios (jóvenes, por turnos): mapa 4×4 con casillas de 1, 2 o 3 puntos. Elige una
// libre o roba una del rival; si aciertas la pregunta, es tuya. Gana quien sume más.

function Juego({ sala, rol, yo, rival, codigo, listo, onError }) {
  const tab = sala.tabla;
  const miTurno = sala.turno === rol;
  const otro = otroRol(rol);
  const puntos = puntosTerritorios(tab);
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
  const pregunta = sala.preguntas[tab.q % Math.max(1, sala.preguntas.length)];
  const respondiendo = tab.pend != null;
  const objetivo = respondiendo ? tab.celdas[tab.pend] : null;

  const guardar = (nuevo, turno) => {
    setEspera(true);
    actualizarTablero(codigo, nuevo, turno).catch(() => {
      setEspera(false);
      onError?.('Se perdió la conexión: vuelve a intentarlo.');
    });
  };
  const tocar = (i) => {
    if (!miTurno || espera || !listo || !rival) return;
    const nuevo = elegirTerritorio(tab, i, rol);
    if (!nuevo) return;
    sonar('click');
    guardar(nuevo);
  };
  const responder = (k) => {
    if (!miTurno || elegida != null || !respondiendo) return;
    const ok = k === pregunta.correcta;
    setElegida(k);
    sonar(ok ? 'correcto' : 'incorrecto');
    setTimeout(() => guardar(responderTerritorio(tab, rol, ok), otro), ok ? 800 : 1400);
  };

  const ult = tab.ult;
  const nombre = (r) => sala[r]?.nombre || 'Alguien';
  const textoUlt = ult && !respondiendo ? (ult.robo ? `🏴 ¡${nombre(ult.rol)} robó una casilla!` : ult.ok ? `${nombre(ult.rol)} conquistó una casilla ✅` : `${nombre(ult.rol)} falló: la casilla no cambió`) : '';
  const turno = Math.min(tab.turnos + 1, TURNOS_TERRITORIOS);

  return (
    <div className="space-y-3">
      <div className="tarjeta grid gap-1.5 p-2.5 sm:grid-cols-2">
        <FilaJugador jugador={yo} yo rol={rol} activo={miTurno} derecha={`${puntos[rol]} pts`} />
        <FilaJugador jugador={rival} rol={otro} activo={!miTurno} derecha={`${puntos[otro]} pts`} />
      </div>
      <p className={`text-center text-lg font-black ${miTurno ? 'text-emerald-600' : 'text-suave'}`} aria-live="polite">
        {miTurno
          ? respondiendo
            ? objetivo?.d ? '¡Responde para robar la casilla!' : '¡Responde para conquistarla!'
            : '¡Tu turno! Elige una casilla libre o roba una del rival'
          : respondiendo
            ? `${rival?.nombre} está respondiendo…`
            : `Turno de ${rival?.nombre || 'tu compañero'}…`}
      </p>
      <p className="text-center text-sm font-bold text-suave">
        Turno {turno} de {TURNOS_TERRITORIOS}
        {textoUlt && ` · ${textoUlt}`}
      </p>
      <div className="mx-auto grid w-full max-w-sm grid-cols-4 gap-1.5 sm:gap-2">
        {tab.celdas.map((c, i) => {
          const pend = tab.pend === i;
          const mia = c.d === rol;
          return (
            <button
              key={i}
              type="button"
              onClick={() => tocar(i)}
              disabled={!miTurno || mia || respondiendo || espera}
              aria-label={`Casilla ${i + 1}, vale ${c.v}: ${c.d ? `de ${nombre(c.d)}` : 'libre'}`}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-xl font-black transition ${
                pend
                  ? `${COLOR_ROL[sala.turno].suave} animate-pulse ring-4 ${COLOR_ROL[sala.turno].anillo}`
                  : c.d
                    ? `${COLOR_ROL[c.d].fondo} text-white animate-pop ${miTurno && !mia && !respondiendo ? 'hover:brightness-110' : ''}`
                    : `bg-white ring-2 ring-borde ${miTurno && !respondiendo ? 'hover:bg-marca-50 hover:ring-marca-300' : ''}`
              }`}
            >
              <span className="text-2xl leading-none tabular-nums sm:text-3xl">{c.v}</span>
              <span className="text-[10px] leading-none tracking-tight sm:text-xs" aria-hidden="true">
                {'★'.repeat(c.v)}
              </span>
              {c.d && <span className="absolute top-0.5 right-1 text-xs" aria-hidden="true">{c.d === 'j1' ? '🔷' : '🔶'}</span>}
            </button>
          );
        })}
      </div>
      {respondiendo && pregunta && (
        <Opciones
          pregunta={pregunta}
          elegida={miTurno ? elegida : null}
          onResponder={responder}
          deshabilitado={!miTurno}
          encabezado={miTurno ? `Casilla de ${objetivo?.v} ${objetivo?.v === 1 ? 'punto' : 'puntos'}${objetivo?.d ? ' · ¡robo!' : ''}` : `Pregunta para ${rival?.nombre}`}
        />
      )}
    </div>
  );
}

export default {
  id: 'territorios',
  nombre: 'Territorios',
  emoji: '🗺️',
  descripcion: 'Por turnos, conquista casillas de 1, 2 o 3 puntos respondiendo bien. También puedes robarle las suyas a tu rival. ¡Gana quien sume más!',
  gradiente: 'from-[#047857] to-[#0e7490]',
  contenido: (data, grado, cfg = {}) => ({ preguntas: preguntasParaDuelo(data, grado, cfg.cantidad || 20, Math.random, { materias: cfg.materias, propias: cfg.preguntas, soloPropias: cfg.soloPropias }), tab: crearTerritorios() }),
  enCurso: (sala) => Boolean(sala.tabla && (sala.tabla.turnos > 0 || sala.tabla.pend != null)),
  final(sala, rol, { forzar }) {
    const tab = sala.tabla;
    if (!tab) return null;
    let g = finTerritorios(tab);
    const p = puntosTerritorios(tab);
    if (!g && forzar) g = p.j1 === p.j2 ? 'empate' : p.j1 > p.j2 ? 'j1' : 'j2';
    if (!g) return null;
    const res = g === 'empate' ? 'empate' : g === rol ? 'gano' : 'pierdo';
    const fila = (r) => sala[r] && { rol: r, valor: `${p[r]} pts`, detalle: `${tab.celdas.filter((c) => c.d === r).length} casillas` };
    return { res, filas: [fila(rol), fila(otroRol(rol))].filter(Boolean), xp: p[rol] * 2 + (res === 'gano' ? 15 : 0) };
  },
  Juego,
};
