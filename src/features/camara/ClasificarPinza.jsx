import { useEffect, useMemo, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import Boton from '../../components/ui/Boton.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import ModoCamara, { Escenario } from './Escenario.jsx';

const AGARRE = 0.18; // distancia máxima (fracción del ancho) para agarrar una tarjeta

function Juego({ actividad, camara, pasarATocar, onComplete }) {
  const cats = actividad.categorias;
  const elementos = useMemo(() => mezclar(actividad.elementos.map((e, id) => ({ ...e, id }))), [actividad]);
  const n = elementos.length;
  // posiciones base: cajas arriba, tarjetas abajo
  const cajas = cats.map((c, k) => ({ ...c, x: (k + 0.5) / cats.length, y: 0.26 }));
  const inicial = [];
  elementos.forEach((e, k) => {
    const fila = n > 4 ? k % 2 : 0;
    const porFila = n > 4 ? Math.ceil(n / 2) : n;
    const col = n > 4 ? Math.floor(k / 2) : k;
    inicial[e.id] = { x: (col + 0.5) / porFila, y: n > 4 ? 0.66 + fila * 0.18 : 0.78 }; // indexado por id
  });
  const [pos, setPos] = useState(inicial);
  const [puestos, setPuestos] = useState({}); // id -> categoria
  const [agarrado, setAgarrado] = useState(null);
  const [errores, setErrores] = useState(0);
  const [aviso, setAviso] = useState('');
  const cursorRef = useRef(null);
  const st = useRef({ agarrado: null, pinchAntes: false, puestos: {}, pos: inicial });
  const [fin, setFin] = useState(false);

  useEffect(() => {
    if (fin) return undefined;
    let id;
    const bucle = () => {
      id = requestAnimationFrame(bucle);
      const c = cursorRef.current?.current;
      const s = st.current;
      if (!c) return;
      const cx = c.sx ?? c.x;
      const cy = c.sy ?? c.y;
      const pinza = c.visible && c.pinch;
      if (pinza && !s.pinchAntes && s.agarrado == null) {
        // empezar a agarrar la tarjeta más cercana
        let mejor = null;
        let md = AGARRE;
        elementos.forEach((e) => {
          if (s.puestos[e.id]) return;
          const d = Math.hypot((s.pos[e.id].x - cx) * 4, (s.pos[e.id].y - cy) * 3) / 4;
          if (d < md) {
            md = d;
            mejor = e.id;
          }
        });
        if (mejor != null) {
          s.agarrado = mejor;
          setAgarrado(mejor);
          sonar('click');
        }
      }
      if (s.agarrado != null && pinza) {
        s.pos = s.pos.map((p, k) => (k === s.agarrado ? { x: cx, y: cy } : p));
        setPos(s.pos);
      }
      if (s.agarrado != null && !pinza) {
        // soltar: ¿sobre una caja?
        const e = elementos.find((x) => x.id === s.agarrado);
        const caja = cajas.find((b) => Math.abs(b.x - cx) < 0.5 / cats.length && cy < 0.5);
        if (caja) {
          if (caja.id === e.categoria) {
            sonar('correcto');
            s.puestos = { ...s.puestos, [e.id]: caja.id };
            setPuestos(s.puestos);
            setAviso('');
            if (Object.keys(s.puestos).length === n) setTimeout(() => setFin(true), 700);
          } else {
            sonar('incorrecto');
            setErrores((x) => x + 1);
            setAviso(`«${e.texto}» no va en «${caja.nombre}». ¡Inténtalo otra vez!`);
            s.pos = s.pos.map((p, k) => (k === e.id ? inicial[k] : p));
            setPos(s.pos);
          }
        } else {
          s.pos = s.pos.map((p, k) => (k === e.id ? inicial[k] : p));
          setPos(s.pos);
        }
        s.agarrado = null;
        setAgarrado(null);
      }
      s.pinchAntes = pinza;
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fin]);

  if (fin)
    return (
      <div className="text-center">
        <Trophy className="mx-auto size-16 text-amber-500" aria-hidden="true" />
        <p className="mt-2 text-2xl font-black">¡Todo clasificado!</p>
        <p className="mt-1 font-semibold text-suave">{errores === 0 ? 'Sin ningún error' : `${errores} intento(s) equivocado(s)`}</p>
        <Boton className="mt-5" tamano="lg" variante="exito" onClick={() => onComplete({ aciertos: Math.max(0, n - errores), total: n })}>Continuar</Boton>
      </div>
    );

  return (
    <div>
      <Encabezado tipo="Clasifica con la pinza" titulo={actividad.titulo} />
      <Escenario camara={camara} onSinCamara={pasarATocar}>
        {(c) => {
          cursorRef.current = c;
          return (
          <>
            {cajas.map((b) => (
              <div key={b.id} className="pointer-events-none absolute flex flex-col items-center justify-center rounded-2xl border-4 border-dashed border-white/90 bg-white/60 p-1 text-center font-black text-slate-800" style={{ left: `${(b.x - 0.45 / cats.length) * 100}%`, top: '4%', width: `${(0.9 / cats.length) * 100}%`, height: '40%' }}>
                <span className="text-3xl sm:text-5xl">{b.icono}</span>
                <span className="text-xs sm:text-base">{b.nombre}</span>
              </div>
            ))}
            {elementos.map((e) => {
              const colocado = puestos[e.id];
              const caja = colocado && cajas.find((b) => b.id === colocado);
              const p = caja ? { x: caja.x, y: 0.4 } : pos[e.id];
              return (
                <div key={e.id} className={`pointer-events-none absolute flex items-center gap-1 rounded-xl bg-white px-2 py-1 text-sm font-extrabold shadow-lg sm:text-lg ${agarrado === e.id ? 'z-20 scale-110 ring-4 ring-emerald-400' : ''} ${caja ? 'scale-75 opacity-90 ring-2 ring-emerald-400' : ''}`} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: `translate(-50%,-50%)${agarrado === e.id ? ' scale(1.1)' : ''}` }}>
                  <span>{e.icono}</span>
                  <span>{e.texto}</span>
                </div>
              );
            })}
          </>
          );
        }}
      </Escenario>
      <p className="mt-2 min-h-6 text-sm font-bold text-rose-600" aria-live="polite">{aviso}</p>
      <p className="text-sm font-semibold text-suave">{camara ? 'Junta pulgar e índice sobre una tarjeta, muévela a su caja y abre los dedos para soltarla.' : 'Mantén presionada una tarjeta, arrástrala a su caja y suéltala.'}</p>
    </div>
  );
}

export default function ClasificarPinza({ actividad, onComplete }) {
  return (
    <ModoCamara actividad={actividad} etiqueta="Clasifica con la pinza" instruccion={actividad.instruccion || 'Agarra cada objeto y suéltalo en su caja.'}>
      {(p) => <Juego actividad={actividad} onComplete={onComplete} {...p} />}
    </ModoCamara>
  );
}
