import { useEffect, useRef, useState } from 'react';
import { sonar } from '../../../ui/sonido.js';
import { COLOR_ROL, FilaJugador, otroRol } from '../comunPareja.jsx';
import { PARES_MEMORIA, cerrarCartas, crearTablero, memoriaTerminada, paresParaMemoria, puntosMemoria, voltear } from '../../../dominio/pareja/parejaLogica.js';
import { actualizarTablero } from '../../../adaptadores/firebase/salas.js';

// Memoria en pareja (por turnos): voltea dos cartas; si son pareja sumas y sigues; si no, pasa el turno.

function Juego({ sala, rol, yo, rival, codigo, listo, onError }) {
  const tab = sala.tabla;
  const miTurno = sala.turno === rol;
  const puntos = puntosMemoria(tab);
  const [espera, setEspera] = useState(false); // bloquea mientras se guarda una jugada
  const ultimo = useRef(sala.tab);
  useEffect(() => {
    if (ultimo.current !== sala.tab) {
      ultimo.current = sala.tab;
      setEspera(false);
    }
  }, [sala.tab]);

  const tocar = async (i) => {
    if (!miTurno || espera || !listo || !rival) return;
    const { tab: nuevo, fase } = voltear(tab, i, rol);
    if (fase === 'invalida') return;
    setEspera(true);
    sonar(fase === 'pareja' ? 'correcto' : 'click');
    try {
      await actualizarTablero(codigo, nuevo);
      if (fase === 'fallo') {
        // Se ven las dos cartas un momento y pasa el turno.
        setTimeout(() => {
          actualizarTablero(codigo, cerrarCartas(nuevo), otroRol(rol)).catch(() => onError?.('Se perdió la conexión.'));
        }, 1300);
      }
    } catch {
      setEspera(false);
      onError?.('Se perdió la conexión: vuelve a intentarlo.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="tarjeta grid gap-1.5 p-2.5 sm:grid-cols-2">
        <FilaJugador jugador={yo} yo rol={rol} activo={miTurno} derecha={`${puntos[rol]} ⭐`} />
        <FilaJugador jugador={rival} rol={otroRol(rol)} activo={!miTurno} derecha={`${puntos[otroRol(rol)]} ⭐`} />
      </div>
      <p className={`text-center text-lg font-black ${miTurno ? 'text-emerald-600' : 'text-suave'}`} aria-live="polite">
        {miTurno ? (tab.abiertas.length === 1 ? 'Ahora busca su pareja…' : '¡Tu turno! Voltea dos cartas') : `Turno de ${rival?.nombre || 'tu compañero'}…`}
      </p>
      <div className={`grid gap-2 sm:gap-3 ${tab.cartas.length % 3 === 0 && tab.cartas.length <= 12 ? 'grid-cols-3 sm:grid-cols-4' : 'grid-cols-4'}`}>
        {tab.cartas.map((c, i) => {
          const dueño = tab.hechas[i];
          const abierta = dueño || tab.abiertas.includes(i);
          const fallo = tab.abiertas.length === 2 && tab.abiertas.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => tocar(i)}
              disabled={!miTurno || abierta || espera}
              aria-label={abierta ? c.t : `Carta ${i + 1} boca abajo`}
              className={`flex aspect-[4/3] min-h-20 items-center justify-center rounded-2xl p-1.5 text-center font-black transition [perspective:600px] ${
                abierta
                  ? `${dueño ? `${COLOR_ROL[dueño].fondo} text-white` : fallo ? 'bg-rose-100 text-rose-800 ring-2 ring-rose-300' : 'bg-white text-tinta ring-2 ring-marca-300'} animate-pop`
                  : `bg-linear-to-br from-violet-500 to-indigo-600 text-white shadow-[0_4px_0_0_#3730a3] ${miTurno ? 'hover:-translate-y-0.5 active:translate-y-0.5' : 'opacity-90'}`
              }`}
            >
              <span className={`${abierta ? 'text-base leading-tight sm:text-lg' : 'text-3xl'} [overflow-wrap:anywhere]`}>{abierta ? c.t : '❓'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default {
  id: 'memoria',
  nombre: 'Memoria en pareja',
  emoji: '🃏',
  descripcion: 'Por turnos, voltea dos cartas y encuentra parejas. Si aciertas, ¡sigues jugando!',
  gradiente: 'from-violet-600 to-indigo-600',
  contenido: (data, grado, cfg = {}) => ({ tab: crearTablero(paresParaMemoria(data, grado, cfg.cantidad || PARES_MEMORIA, Math.random, { materias: cfg.materias, propias: cfg.pares, soloPropias: cfg.soloPropias })) }),
  enCurso: (sala) => Boolean(sala.tabla && (sala.tabla.hechas.some(Boolean) || sala.tabla.abiertas.length)),
  final(sala, rol, { forzar }) {
    const tab = sala.tabla;
    if (!tab || (!memoriaTerminada(tab) && !forzar)) return null;
    const p = puntosMemoria(tab);
    const otro = otroRol(rol);
    const res = p[rol] === p[otro] ? 'empate' : p[rol] > p[otro] ? 'gano' : 'pierdo';
    const fila = (r) => sala[r] && { rol: r, valor: `${p[r]} ⭐`, detalle: p[r] === 1 ? 'pareja' : 'parejas' };
    return { res, filas: [fila(rol), fila(otro)].filter(Boolean), xp: p[rol] * 5 + (res === 'gano' ? 10 : 0) };
  },
  Juego,
};
