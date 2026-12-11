import { useEffect, useRef, useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { AvanceAuto } from '../games/comun.jsx';
import { Retroalimentacion } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import { Preguntas } from '../lesson/activities/MultipleChoice.jsx';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import TutorAyuda, { SelectorTutor, useTutorActivo } from '../lesson/activities/Tutor.jsx';
import ModoCamara, { Escenario } from './Escenario.jsx';

const DWELL_MS = 1300; // apuntar a una respuesta ~1 s = elegirla (o juntar pulgar e índice)
const COLORES = ['bg-rose-500', 'bg-sky-500', 'bg-amber-500', 'bg-emerald-500', 'bg-violet-500', 'bg-pink-500'];

/** Posición (fracción del escenario) de la opción k de n: cuadrícula de 2 columnas. */
function celda(k, n) {
  const filas = Math.ceil(n / 2);
  const col = k % 2;
  const fila = Math.floor(k / 2);
  const ancho = n === 1 ? 1 : 0.46;
  return { x: n % 2 === 1 && k === n - 1 ? 0.5 : 0.27 + col * 0.46, y: (fila + 0.5) / filas, w: ancho, h: 0.9 / filas };
}

function Pregunta({ p, i, onResponder, onSinCamara }) {
  const [elegida, setElegida] = useState(null);
  const [prog, setProg] = useState({});
  const cursorRef = useRef(null);
  const st = useRef({ dwell: {}, hecho: false });

  useEffect(() => {
    st.current = { dwell: {}, hecho: false };
    setElegida(null);
    setProg({});
  }, [p]);

  useEffect(() => {
    let id;
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const c = cursorRef.current?.current;
      const s = st.current;
      if (!c || s.hecho) return;
      const cx = c.sx ?? c.x;
      const cy = c.sy ?? c.y;
      let sobre = -1;
      if (c.visible) {
        p.opciones.forEach((_, k) => {
          const r = celda(k, p.opciones.length);
          if (Math.abs(cx - r.x) < r.w / 2 && Math.abs(cy - r.y) < r.h / 2) sobre = k;
        });
      }
      const nuevo = {};
      if (sobre >= 0) {
        s.dwell[sobre] = s.dwell[sobre] || t;
        nuevo[sobre] = c.pinch ? 1 : Math.min(1, (t - s.dwell[sobre]) / DWELL_MS);
        Object.keys(s.dwell).forEach((k) => +k !== sobre && delete s.dwell[k]);
        c.dwell = c.pinch ? 0 : nuevo[sobre];
        if (nuevo[sobre] >= 1) {
          s.hecho = true;
          setElegida(sobre);
          onResponder(sobre);
        }
      } else {
        s.dwell = {};
        c.dwell = 0;
      }
      setProg((prev) => (Object.keys(prev).length === Object.keys(nuevo).length && Object.keys(nuevo).every((k) => Math.abs((prev[k] ?? -1) - nuevo[k]) < 0.03) ? prev : nuevo));
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p]);

  return (
    <Escenario camara onSinCamara={onSinCamara}>
      {(c) => {
        cursorRef.current = c;
        return p.opciones.map((op, k) => {
          const r = celda(k, p.opciones.length);
          const esCorrecta = elegida != null && k === p.correcta;
          const esMala = elegida === k && k !== p.correcta;
          return (
            <div
              key={`${i}-${k}`}
              className={`pointer-events-none absolute flex items-center justify-center overflow-hidden rounded-2xl px-3 text-center text-lg leading-tight font-black text-white shadow-lg transition sm:text-2xl ${esCorrecta ? 'bg-emerald-600 ring-4 ring-white' : esMala ? 'bg-rose-700 opacity-80' : COLORES[k % COLORES.length]}`}
              style={{ left: `${(r.x - r.w / 2) * 100}%`, top: `${(r.y - r.h / 2) * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%`, paddingBottom: '0.5rem' }}
            >
              <span className="absolute top-1 left-2 text-xs opacity-80">{String.fromCharCode(65 + k)}</span>
              {op}
              <span className="absolute inset-x-0 bottom-0 h-2 bg-black/20">
                <span className="block h-full bg-white transition-[width] duration-75" style={{ width: `${(prog[k] || 0) * 100}%` }} />
              </span>
            </div>
          );
        });
      }}
    </Escenario>
  );
}

function PruebaCamara({ actividad, onComplete, onSinCamara }) {
  const preguntas = actividad.preguntas;
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [detalle, setDetalle] = useState([]);
  const [tutorElegido, setConTutor] = useTutorActivo();
  const conTutor = actividad.tutor !== false && tutorElegido;
  const p = preguntas[i];
  const verificado = eleccion != null;
  const correcta = eleccion === p.correcta;

  const responder = (k) => {
    setEleccion(k);
    sonar(k === p.correcta ? 'correcto' : 'incorrecto');
    setDetalle((d) => [...d, { pregunta: p.pregunta, elegida: p.opciones[k], correcta: k === p.correcta }]);
  };
  const siguiente = () => {
    if (i + 1 < preguntas.length) {
      setI(i + 1);
      setEleccion(null);
    } else onComplete({ aciertos: detalle.filter((d) => d.correcta).length, total: preguntas.length, detalle });
  };

  return (
    <div>
      <Encabezado tipo="Prueba con cámara" titulo={actividad.titulo} />
      {actividad.tutor !== false && <SelectorTutor activo={conTutor} onChange={setConTutor} />}
      {conTutor && <TutorAyuda pregunta={p} eleccion={eleccion} verificado={verificado} lang={actividad.idioma} />}
      <p className="mb-1 text-sm font-bold text-suave">Pregunta {i + 1} de {preguntas.length}</p>
      <p className="mb-3 text-xl font-black">{p.pregunta}</p>
      <Pregunta p={p} i={i} onResponder={responder} onSinCamara={onSinCamara} />
      <p className="mt-2 text-sm font-semibold text-suave">Apunta con el dedo índice a tu respuesta y mantenla un momento (o junta pulgar e índice).</p>
      {verificado && (
        <Retroalimentacion
          tipo={correcta ? 'ok' : 'error'}
          titulo={correcta ? '¡Correcto!' : `La respuesta era: ${p.opciones[p.correcta]}`}
          accion={<AvanceAuto ms={correcta ? 2400 : 3800} onAvanzar={siguiente} />}
        >
          {p.explicacion}
        </Retroalimentacion>
      )}
    </div>
  );
}

/** Prueba de opción múltiple respondida con visión artificial (el admin la activa con `vision: true`). */
export default function TestVision({ actividad, onComplete }) {
  return (
    <ModoCamara actividad={actividad} etiqueta="Prueba con cámara" instruccion="Responde apuntando con el dedo a la respuesta correcta.">
      {({ camara, pasarATocar }) =>
        camara ? (
          <PruebaCamara actividad={actividad} onComplete={onComplete} onSinCamara={pasarATocar} />
        ) : (
          <>
            <Encabezado tipo="Preguntas" titulo={actividad.titulo} />
            <Preguntas preguntas={actividad.preguntas} lang={actividad.idioma} tutor={actividad.tutor !== false} onFin={onComplete} />
          </>
        )
      }
    </ModoCamara>
  );
}
