import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import Boton from '../../components/ui/Boton.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import ModoCamara, { Escenario } from './Escenario.jsx';

const COLORES = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#ec4899'];
const RADIO = 0.13; // fracción del ancho del escenario
const DWELL_MS = 800; // apuntar un instante con el dedo = reventar

const crearGlobos = (ronda) =>
  mezclar([...ronda.correctos.map((t) => ({ t, ok: true })), ...ronda.incorrectos.map((t) => ({ t, ok: false }))]).map((g, k, arr) => ({
    ...g,
    id: k,
    x: 0.12 + (0.76 * (k + 0.5)) / arr.length,
    y: 0.45 + (k % 2) * 0.3 + Math.random() * 0.12,
    v: 0.045 + Math.random() * 0.03,
    color: COLORES[k % COLORES.length],
    vivo: true,
  }));

function Juego({ actividad, camara, pasarATocar, onComplete }) {
  const rondas = actividad.rondas;
  const [r, setR] = useState(0);
  const [globos, setGlobos] = useState(() => crearGlobos(rondas[0]));
  const [errores, setErrores] = useState(0);
  const [mensaje, setMensaje] = useState('');
  const [fin, setFin] = useState(false);
  const cursorRef = useRef(null);
  const estado = useRef({ globos, dwell: {}, pausa: false });
  estado.current.globos = globos;

  const totalCorrectos = rondas.reduce((n, x) => n + x.correctos.length, 0);

  useEffect(() => {
    if (fin) return undefined;
    let id;
    let t0 = performance.now();
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      const c = cursorRef.current?.current;
      const st = estado.current;
      if (st.pausa) return;
      let cambio = false;
      let hits = 0;
      let mayor = 0;
      const sig = st.globos.map((g) => {
        if (!g.vivo) return g;
        let y = g.y - g.v * dt;
        if (y < -0.2) y = 1.15; // vuelve a subir
        let vivo = true;
        if (c?.visible) {
          const dx = ((c.sx ?? c.x) - g.x) * 4;
          const dy = ((c.sy ?? c.y) - y) * 3; // 4:3 → mismas unidades
          const cerca = Math.hypot(dx, dy) < RADIO * 4;
          if (cerca) {
            st.dwell[g.id] = st.dwell[g.id] || t;
            mayor = Math.max(mayor, Math.min(1, (t - st.dwell[g.id]) / DWELL_MS));
            if (c.pinch || t - st.dwell[g.id] > DWELL_MS) {
              vivo = false;
              hits++;
              st.reventado = g;
            }
          } else delete st.dwell[g.id];
        }
        if (y !== g.y || !vivo) cambio = true;
        return { ...g, y, vivo };
      });
      if (c) c.dwell = c.pinch ? 0 : mayor;
      if (!cambio) return;
      if (hits) {
        const g = st.reventado;
        if (g.ok) {
          sonar('correcto');
        } else {
          sonar('incorrecto');
          setErrores((e) => e + 1);
          setMensaje(`«${g.t}» no era. ¡Sigue buscando!`);
        }
        if (g.ok) setMensaje('');
      }
      st.globos = sig;
      setGlobos(sig);
      if (!sig.some((g) => g.vivo && g.ok)) {
        st.pausa = true;
        setTimeout(() => {
          if (r + 1 < rondas.length) {
            const n = crearGlobos(rondas[r + 1]);
            st.globos = n;
            st.dwell = {};
            st.pausa = false;
            setR(r + 1);
            setGlobos(n);
            setMensaje('');
          } else setFin(true);
        }, 900);
      }
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, fin]);

  if (fin) {
    const aciertos = Math.max(0, totalCorrectos - errores);
    return (
      <div className="text-center">
        <Trophy className="mx-auto size-16 text-amber-500" aria-hidden="true" />
        <p className="mt-2 text-2xl font-black">¡Todos los globos correctos!</p>
        <p className="mt-1 font-semibold text-suave">{errores === 0 ? 'Sin ningún error' : `${errores} globo(s) equivocado(s)`}</p>
        <Boton className="mt-5" tamano="lg" variante="exito" onClick={() => onComplete({ aciertos, total: totalCorrectos })}>Continuar</Boton>
      </div>
    );
  }

  return (
    <div>
      <Encabezado tipo="Revienta los globos" titulo={actividad.titulo} />
      <p className="mb-1 text-sm font-bold text-suave">Ronda {r + 1} de {rondas.length}</p>
      <p className="mb-3 rounded-2xl bg-amber-50 p-3 text-center text-2xl font-black">{rondas[r].consigna}</p>
      <Escenario camara={camara} onSinCamara={pasarATocar}>
        {(c) => {
          cursorRef.current = c;
          return globos.map((g) =>
            g.vivo ? (
              <div
                key={`${r}-${g.id}`}
                className="pointer-events-none absolute flex items-center justify-center rounded-[50%_50%_50%_50%/60%_60%_40%_40%] px-2 text-center text-base leading-tight font-black text-white shadow-lg sm:text-xl"
                style={{ left: `${g.x * 100}%`, top: `${g.y * 100}%`, width: '19%', aspectRatio: '0.85', background: g.color, transform: 'translate(-50%,-50%)' }}
              >
                {g.t}
              </div>
            ) : null,
          );
        }}
      </Escenario>
      <p className="mt-2 min-h-6 text-sm font-bold text-rose-600" aria-live="polite">{mensaje}</p>
      <p className="text-sm font-semibold text-suave">{camara ? 'Apunta con el dedo índice (o junta pulgar e índice) para reventar.' : 'Toca el globo correcto para reventarlo.'}</p>
    </div>
  );
}

export default function GlobosCamara({ actividad, onComplete }) {
  return (
    <ModoCamara actividad={actividad} etiqueta="Revienta los globos" instruccion="Revienta solo los globos que cumplen la consigna.">
      {(p) => <Juego actividad={actividad} onComplete={onComplete} {...p} />}
    </ModoCamara>
  );
}
